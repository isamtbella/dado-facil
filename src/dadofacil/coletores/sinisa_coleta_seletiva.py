"""Coleta seletiva por município: SINISA (Ministério das Cidades), módulo Resíduos Sólidos.

O SINISA (antigo SNIS) junta o que cada prefeitura informa uma vez por ano. O indicador usado é o
IRS0005, "cobertura da população total com coleta seletiva" (população atendida pela coleta seletiva
dividida pela população total do município, em %). Prefeitura que não respondeu fica sem número.

Sai uma vez por ano, então fica fora da atualização semanal. Rodar no computador:

    python -m dadofacil.coletores.sinisa_coleta_seletiva            # baixa o .zip do Ministério
    python -m dadofacil.coletores.sinisa_coleta_seletiva arquivo.zip  # ou usa um arquivo já baixado

e enviar web/public/dados/saneamento/coleta_seletiva.json. A planilha não tem um formato fixo entre um
ano e outro, então a coluna do indicador e a do código do município são achadas pelo conteúdo.
"""

from __future__ import annotations

import io
import json
import logging
import sys
import zipfile
from pathlib import Path

import pandas as pd

from dadofacil import config
from dadofacil.http import abrir

log = logging.getLogger(__name__)

URL = (
    "https://www.gov.br/cidades/pt-br/acesso-a-informacao/acoes-e-programas/saneamento/sinisa/"
    "resultados-sinisa/SINISA_RESIDUOS_planilhas_2024.zip"
)
ANO_REFERENCIA = 2024  # coleta SINISA 2025, ano de referência 2024
INDICADOR = "IRS0005"


def _planilhas(conteudo: bytes, nome: str) -> list[tuple[str, bytes]]:
    """Arquivos .xlsx de dentro do .zip (ou o próprio arquivo, se já for uma planilha)."""
    if nome.lower().endswith((".xlsx", ".xls")):
        return [(nome, conteudo)]
    with zipfile.ZipFile(io.BytesIO(conteudo)) as z:
        return [(n, z.read(n)) for n in z.namelist() if n.lower().endswith((".xlsx", ".xls"))]


def achar_tabela(bruto: pd.DataFrame) -> pd.DataFrame | None:
    """Recebe uma aba lida sem cabeçalho. Procura a linha que tem o código do indicador e devolve
    {codigo IBGE (6 ou 7 dígitos): valor} como DataFrame, ou None se a aba não tiver o indicador."""
    for i, linha in bruto.iterrows():
        cols = [j for j, v in linha.items() if isinstance(v, str) and INDICADOR in v.upper()]
        if not cols:
            continue
        dados = bruto.iloc[i + 1 :]
        # coluna do código do município: a que mais tem números de 7 dígitos
        melhor, melhor_n = None, 0
        for j in bruto.columns:
            n = dados[j].astype(str).str.fullmatch(r"\d{6,7}(\.0)?").sum()
            if n > melhor_n:
                melhor, melhor_n = j, n
        if melhor is None or melhor_n < 10:
            continue
        codigo = dados[melhor].astype(str).str.replace(r"\.0$", "", regex=True)
        valor = pd.to_numeric(
            dados[cols[0]].astype(str).str.replace(",", ".", regex=False).str.strip(), errors="coerce"
        )
        tabela = pd.DataFrame({"codigo": codigo, "valor": valor})
        return tabela[tabela["codigo"].str.fullmatch(r"\d{6,7}")]
    return None


def ler(conteudo: bytes, nome: str) -> pd.DataFrame:
    for arquivo, dados in _planilhas(conteudo, nome):
        abas = pd.read_excel(io.BytesIO(dados), sheet_name=None, header=None, dtype=object)
        for aba, bruto in abas.items():
            tabela = achar_tabela(bruto.reset_index(drop=True))
            if tabela is not None and len(tabela):
                log.info("%s encontrado em %s, aba %s: %d municípios", INDICADOR, arquivo, aba, len(tabela))
                return tabela
    raise RuntimeError(f"Indicador {INDICADOR} não encontrado nas planilhas do SINISA")


def codigos_censo() -> dict[str, str]:
    """Códigos de 6 dígitos -> 7 dígitos, a partir dos arquivos do Censo já publicados."""
    mapa = {}
    for arq in (config.PUBLICADO_DIR / "saneamento" / "uf").glob("*.json"):
        for m in json.loads(arq.read_text(encoding="utf-8"))["municipios"]:
            mapa[m["codigo"][:6]] = m["codigo"]
    return mapa


def montar(tabela: pd.DataFrame, seis_para_sete: dict[str, str] | None = None) -> dict:
    """{"municipios": {codigo: % da população com coleta seletiva}}; sem resposta = fora do arquivo."""
    seis_para_sete = codigos_censo() if seis_para_sete is None else seis_para_sete
    municipios = {}
    for codigo, valor in tabela.dropna(subset=["valor"]).drop_duplicates("codigo").itertuples(index=False):
        if len(codigo) == 6:
            codigo = seis_para_sete.get(codigo)
            if codigo is None:
                continue
        municipios[codigo] = round(min(max(float(valor), 0.0), 100.0), 1)
    return {
        "fonte": "SINISA (Ministério das Cidades), módulo Resíduos Sólidos",
        "indicador": INDICADOR,
        "ano": ANO_REFERENCIA,
        "municipios": dict(sorted(municipios.items())),
    }


def destino() -> Path:
    return config.PUBLICADO_DIR / "saneamento" / "coleta_seletiva.json"


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    if len(sys.argv) > 1:
        caminho = Path(sys.argv[1])
        conteudo, nome = caminho.read_bytes(), caminho.name
    else:
        conteudo, nome = abrir(URL, timeout=300), URL.rsplit("/", 1)[-1]
    saida = montar(ler(conteudo, nome))
    destino().parent.mkdir(parents=True, exist_ok=True)
    destino().write_text(json.dumps(saida, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    m = saida["municipios"]
    com = sum(1 for v in m.values() if v > 0)
    print(f"{len(m)} municípios com resposta; {com} com coleta seletiva (cobertura acima de 0%)")
    for codigo, nome_cidade in (("1100205", "Porto Velho"), ("3550308", "São Paulo"), ("4106902", "Curitiba")):
        print(f"  {nome_cidade}: {m.get(codigo, 'sem resposta')}")
    print(f"Gravado em {destino()}")
