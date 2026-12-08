"""Coletor de acidentes (sinistros) nas rodovias federais, registrados pela PRF.

A PRF publica um arquivo por ano ("Agrupados por ocorrência": uma linha por acidente) na página
https://www.gov.br/prf/pt-br/acesso-a-informacao/dados-abertos/dados-abertos-da-prf
Os arquivos ficam no Google Drive (um zip com um CSV separado por ponto e vírgula) e o link muda
quando o arquivo é atualizado. Por isso o coletor lê a página e procura o link de cada ano; se não
achar, usa os últimos links conhecidos.

Cada ano vira uma versão reduzida em data/cache/rodovias/acidentes_AAAA.csv.gz. O ano corrente é
baixado de novo a cada execução; o ano anterior, até março (a PRF ainda corrige os dados no início
do ano); anos mais antigos só uma vez. Se o download falhar, vale o que está no cache.
"""

from __future__ import annotations

import html as html_lib
import io
import logging
import re
import unicodedata
import urllib.parse
import zipfile
from datetime import date

import pandas as pd

from dadofacil import config
from dadofacil.http import abrir

log = logging.getLogger(__name__)

PAGINA = "https://www.gov.br/prf/pt-br/acesso-a-informacao/dados-abertos/dados-abertos-da-prf"
DRIVE = "https://drive.usercontent.google.com/download?id={id}&export=download&confirm=t"
ANOS = 3  # ano corrente + 2 anteriores
# Últimos links conhecidos (página consultada em dezembro de 2026)
CONHECIDOS = {
    2024: "14lB0vqMFkaZj8HZ44b0njYgxs9nAN8KO",
    2025: "1-G3MdmHBt6CprDwcW99xxC4BZ2DU5ryR",
    2026: "1A3IirNm0AzRaSosA1IS94DOVmvKsn0Ol",
}
COLUNAS = [
    "id",
    "data",
    "horario",
    "uf",
    "br",
    "km",
    "municipio",
    "causa",
    "tipo",
    "classificacao",
    "mortos",
    "feridos_graves",
    "feridos_leves",
    "veiculos",
]
# nome normalizado no arquivo da PRF -> nome no projeto
ORIGEM = {
    "id": "id",
    "data_inversa": "data",
    "horario": "horario",
    "uf": "uf",
    "br": "br",
    "km": "km",
    "municipio": "municipio",
    "causa_acidente": "causa",
    "tipo_acidente": "tipo",
    "classificacao_acidente": "classificacao",
    "mortos": "mortos",
    "feridos_graves": "feridos_graves",
    "feridos_leves": "feridos_leves",
    "veiculos": "veiculos",
}


def _norm(texto: str) -> str:
    t = unicodedata.normalize("NFKD", str(texto)).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "_", t).strip("_")


def _pasta_cache():
    pasta = config.CACHE_DIR / "rodovias"
    pasta.mkdir(parents=True, exist_ok=True)
    return pasta


def links_da_pagina(pagina: str) -> dict[int, str]:
    """{ano: id no Google Drive} do arquivo "Agrupados por ocorrência" de cada ano."""
    texto = html_lib.unescape(pagina)
    achados: dict[int, str] = {}
    marcas = list(re.finditer(r"Acidentes\s+(\d{4})\s*\(\s*Agrupados\s+por\s+ocorr", texto, re.I))
    for i, m in enumerate(marcas):
        ano = int(m.group(1))
        fim = marcas[i + 1].start() if i + 1 < len(marcas) else len(texto)
        # o link fica logo depois do título; não passa do próximo título nem de "por pessoa"
        trecho = texto[m.end() : fim]
        corte = re.search(r"Agrupados\s+por\s+pessoa", trecho, re.I)
        trecho = trecho[: corte.start()] if corte else trecho
        link = re.search(r"drive\.google\.com/(?:file/d/|open\?id=|uc\?[^\"']*id=)([\w-]{20,})", trecho)
        if link and ano not in achados:
            achados[ano] = link.group(1)
    return achados


def descobrir() -> dict[int, str]:
    try:
        achados = links_da_pagina(abrir(PAGINA).decode("utf-8", "ignore"))
    except OSError as e:
        log.warning("Página de dados abertos da PRF indisponível: %s", e)
        achados = {}
    if not achados:
        log.warning("Nenhum link de acidentes encontrado na página da PRF; usando os últimos conhecidos.")
    return CONHECIDOS | achados


def baixar(id_drive: str) -> bytes:
    conteudo = abrir(DRIVE.format(id=id_drive), timeout=300)
    if conteudo[:2] == b"PK":
        return conteudo
    # Arquivo grande: o Drive devolve uma página de confirmação com um formulário
    pagina = conteudo.decode("utf-8", "ignore")
    acao = re.search(r'<form[^>]+action="([^"]+)"', pagina)
    campos = dict(re.findall(r'<input[^>]+name="([^"]+)"[^>]+value="([^"]*)"', pagina))
    if not acao or "id" not in campos:
        raise RuntimeError(f"Google Drive não entregou o arquivo {id_drive} (resposta não é zip)")
    conteudo = abrir(f"{html_lib.unescape(acao.group(1))}?{urllib.parse.urlencode(campos)}", timeout=300)
    if conteudo[:2] != b"PK":
        raise RuntimeError(f"Google Drive não entregou o arquivo {id_drive} depois da confirmação")
    return conteudo


def ler(conteudo: bytes) -> pd.DataFrame:
    with zipfile.ZipFile(io.BytesIO(conteudo)) as z:
        nome = next(n for n in z.namelist() if n.lower().endswith(".csv"))
        bruto = z.read(nome)
    for codificacao in ("utf-8", "latin-1"):
        try:
            texto = bruto.decode(codificacao)
            break
        except UnicodeDecodeError:
            continue
    sep = ";" if texto[:2000].count(";") > texto[:2000].count(",") else ","
    return pd.read_csv(io.StringIO(texto), sep=sep, dtype=str, keep_default_na=False)


def _datas(serie: pd.Series) -> pd.Series:
    iso = pd.to_datetime(serie, format="%Y-%m-%d", errors="coerce")
    br = pd.to_datetime(serie, format="%d/%m/%Y", errors="coerce")
    return iso.fillna(br).dt.strftime("%Y-%m-%d")


def preparar(df: pd.DataFrame) -> pd.DataFrame:
    df = df.rename(columns={c: _norm(c) for c in df.columns})
    faltando = [c for c in ORIGEM if c not in df.columns]
    if faltando:
        raise RuntimeError(f"Colunas não encontradas no arquivo da PRF: {faltando}. Colunas: {list(df.columns)}")
    df = df[list(ORIGEM)].rename(columns=ORIGEM)
    df["data"] = _datas(df["data"].str.strip())
    df["km"] = df["km"].str.replace(",", ".", regex=False)
    df["uf"] = df["uf"].str.strip().str.upper()
    df["br"] = df["br"].str.strip().str.replace(r"\.0$", "", regex=True)
    for coluna in ("municipio", "causa", "tipo", "classificacao"):
        df[coluna] = df[coluna].str.strip()
    return df[df["data"].notna() & (df["uf"].str.len() == 2)].drop_duplicates("id")


def coletar(hoje: date | None = None) -> pd.DataFrame:
    hoje = hoje or date.today()
    pasta = _pasta_cache()
    links = descobrir()
    anos = range(hoje.year - ANOS + 1, hoje.year + 1)
    partes = []
    for ano in anos:
        destino = pasta / f"acidentes_{ano}.csv.gz"
        atualizar = ano == hoje.year or (ano == hoje.year - 1 and hoje.month <= 3) or not destino.exists()
        if atualizar and ano in links:
            try:
                df = preparar(ler(baixar(links[ano])))
                df.to_csv(destino, index=False, compression="gzip")
                log.info("PRF %d: %d acidentes (até %s)", ano, len(df), df["data"].max())
            except (OSError, RuntimeError, zipfile.BadZipFile, StopIteration) as e:
                log.warning("PRF %d: download falhou (%s); usando o cache, se houver.", ano, e)
        if destino.exists():
            partes.append(pd.read_csv(destino, dtype=str, keep_default_na=False))
    if not partes:
        raise RuntimeError("Nenhum arquivo de acidentes da PRF disponível (nem no cache)")
    return pd.concat(partes, ignore_index=True)[COLUNAS]


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    print("Links:", descobrir())
    dados = coletar()
    print(f"{len(dados)} acidentes, de {dados['data'].min()} a {dados['data'].max()}")
    print(dados.head(3).T)
