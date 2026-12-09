"""Desastres registrados em cada cidade: Atlas Digital de Desastres no Brasil (MIDR / Defesa Civil Nacional).

O Atlas reúne os registros que as prefeituras fazem no S2iD (Sistema Integrado de Informações sobre
Desastres) desde 1991, já revisados: enchentes, enxurradas, alagamentos, secas, vendavais, deslizamentos,
com as pessoas afetadas, desabrigadas, desalojadas e mortas em cada um. A base sai uma vez por ano
(a versão de 2026 cobre até 2025), então este coletor fica fora da atualização semanal. Roda uma vez,
num computador no Brasil, e grava o resultado pronto para o site em web/public/dados/desastres/:

    python -m dadofacil.coletores.atlas_desastres

O endereço do arquivo muda a cada versão: o coletor lê a página de downloads do Atlas e pega o CSV de lá.
"""

from __future__ import annotations

import io
import json
import logging
import re
import unicodedata
import urllib.parse
from pathlib import Path

import pandas as pd

from dadofacil import config
from dadofacil.http import abrir

log = logging.getLogger(__name__)

PAGINA = "https://atlasdigital.mdr.gov.br/paginas/downloads.xhtml"
ANOS_RECENTES = 10  # janela dos números em destaque
ULTIMOS = 8  # registros mais recentes listados por cidade

COLUNAS = {
    "Protocolo_S2iD": "protocolo",
    "Cod_IBGE_Mun": "codigo",
    "Nome_Municipio": "municipio",
    "Sigla_UF": "uf",
    "Data_Evento": "data",
    "descricao_tipologia": "tipo",
    "grupo_de_desastre": "grupo",
    "Status": "status",
    "DH_MORTOS": "mortos",
    "DH_DESABRIGADOS": "desabrigados",
    "DH_DESALOJADOS": "desalojados",
    "DH_total_danos_humanos_diretos": "afetados",
}
NUMEROS = ["mortos", "desabrigados", "desalojados", "afetados"]


def normalizar(texto: str) -> str:
    sem_acento = unicodedata.normalize("NFKD", str(texto)).encode("ascii", "ignore").decode()
    return re.sub(r"\s+", " ", sem_acento).strip().lower()


def descobrir_csv(html: str, base: str = PAGINA) -> tuple[str, str]:
    """(endereço do CSV da base completa, nome do arquivo) a partir da página de downloads."""
    achados = re.findall(r'href="([^"]*BD_Atlas[^"]*\.csv)"', html, flags=re.IGNORECASE)
    if not achados:
        raise RuntimeError("Página de downloads do Atlas sem o CSV da base (o site mudou?)")
    url = urllib.parse.urljoin(base, achados[0])
    return url, url.rsplit("/", 1)[-1]


def ler(conteudo: bytes) -> pd.DataFrame:
    """CSV do Atlas (ponto e vírgula, com textos longos entre aspas) -> um registro por linha, já tipado."""
    for cod in ("utf-8-sig", "latin-1"):
        try:
            texto = conteudo.decode(cod)
            break
        except UnicodeDecodeError:
            continue
    cabecalho = pd.read_csv(io.StringIO(texto), sep=";", nrows=0).columns
    nomes = {c.strip(): c for c in cabecalho}
    faltam = sorted(set(COLUNAS) - set(nomes))
    if faltam:
        raise RuntimeError(f"Formato do Atlas mudou: faltam as colunas {faltam}")
    df = pd.read_csv(io.StringIO(texto), sep=";", dtype=str, keep_default_na=False, usecols=[nomes[c] for c in COLUNAS])
    df = df.rename(columns={nomes[c]: novo for c, novo in COLUNAS.items()})
    for c in ("codigo", "municipio", "uf", "tipo", "grupo", "status", "protocolo"):
        df[c] = df[c].str.strip()
    df["uf"] = df["uf"].str.upper()  # alguns registros vêm com a sigla em minúsculas ("pa")
    df["codigo"] = df["codigo"].str.extract(r"(\d{7})", expand=False)
    df["data"] = pd.to_datetime(df["data"].str[:10], format="%d/%m/%Y", errors="coerce")
    for c in NUMEROS:
        df[c] = pd.to_numeric(df[c].str.replace(",", ".", regex=False), errors="coerce").fillna(0).clip(lower=0)
        df[c] = df[c].round().astype(int)
    df = df.dropna(subset=["codigo", "data"])
    df = df[df["tipo"] != ""]
    df["reconhecido"] = df["status"].map(normalizar).eq("reconhecido")
    df["ano"] = df["data"].dt.year
    # um mesmo protocolo não pode contar duas vezes
    df = df.drop_duplicates("protocolo", keep="last") if df["protocolo"].ne("").all() else df.drop_duplicates()
    return df.drop(columns=["status", "protocolo"]).sort_values("data", ignore_index=True)


def _por_tipo(df: pd.DataFrame) -> list[list]:
    contagem = df["tipo"].value_counts()
    return [[t, int(n)] for t, n in sorted(contagem.items(), key=lambda x: (-x[1], x[0]))]


def _numeros(df: pd.DataFrame) -> dict:
    return {
        "eventos": len(df),
        "reconhecidos": int(df["reconhecido"].sum()),
        "fora_de_casa": int((df["desabrigados"] + df["desalojados"]).sum()),
        "mortos": int(df["mortos"].sum()),
        "por_tipo": _por_tipo(df),
    }


def _serie(df: pd.DataFrame, inicio: int, fim: int) -> list[list[int]]:
    contagem = df["ano"].value_counts()
    return [[a, int(contagem.get(a, 0))] for a in range(inicio, fim + 1)]


def montar_arquivos(df: pd.DataFrame, versao: str) -> dict[str, dict]:
    fim = int(df["ano"].max())
    inicio_recente = fim - ANOS_RECENTES + 1
    primeiro = int(df["ano"].min())
    recentes = df[df["ano"] >= inicio_recente]
    fonte = {
        "fonte": "Atlas Digital de Desastres no Brasil (MIDR, Defesa Civil Nacional), a partir do S2iD",
        "versao": versao,
        "ano_inicio": primeiro,
        "ano_fim": fim,
        "anos_recentes": [inicio_recente, fim],
    }
    resumo = {
        **fonte,
        "brasil": {**_numeros(recentes), "serie": _serie(df, primeiro, fim)},
        "ufs": {},
    }
    arquivos: dict[str, dict] = {}
    for uf, d_uf in df.groupby("uf"):
        r_uf = d_uf[d_uf["ano"] >= inicio_recente]
        resumo["ufs"][uf] = {k: v for k, v in _numeros(r_uf).items() if k != "por_tipo"} | {
            "tipo_mais_comum": _por_tipo(r_uf)[0][0] if len(r_uf) else None
        }
        municipios = []
        for codigo, d_m in d_uf.groupby("codigo"):
            r_m = d_m[d_m["ano"] >= inicio_recente]
            ultimos = d_m.sort_values("data").tail(ULTIMOS).iloc[::-1]
            municipios.append(
                {
                    "codigo": codigo,
                    "nome": d_m["municipio"].iloc[-1],
                    "total": len(d_m),
                    **_numeros(r_m),
                    "ultimos": [
                        [
                            u.data.strftime("%Y-%m-%d"),
                            u.tipo,
                            int(u.reconhecido),
                            int(u.afetados),
                            int(u.desabrigados + u.desalojados),
                            int(u.mortos),
                        ]
                        for u in ultimos.itertuples()
                    ],
                }
            )
        municipios.sort(key=lambda m: normalizar(m["nome"]))
        arquivos[f"desastres/uf/{uf}.json"] = {
            **fonte,
            "uf": uf,
            "estado": {**_numeros(r_uf), "serie": _serie(d_uf, primeiro, fim)},
            "municipios": municipios,
        }
    return {"desastres/resumo.json": resumo, **dict(sorted(arquivos.items()))}


def baixar(pasta: Path | None = None) -> tuple[pd.DataFrame, str]:
    """Baixa a versão mais recente (uns 90 MB). Guarda uma cópia enxuta em data/cache/desastres para não repetir."""
    pasta = pasta or config.CACHE_DIR / "desastres"
    pasta.mkdir(parents=True, exist_ok=True)
    url, nome = descobrir_csv(abrir(PAGINA).decode("utf-8", "replace"))
    cache = pasta / (nome.removesuffix(".csv") + ".enxuto.csv.gz")
    if cache.exists():
        log.info("Atlas %s já baixado: usando a cópia em %s", nome, cache)
        df = pd.read_csv(cache, dtype={"codigo": str}, parse_dates=["data"])
        df["uf"] = df["uf"].str.upper()
        return df, nome
    log.info("Baixando %s", url)
    df = ler(abrir(url, timeout=600))
    df.to_csv(cache, index=False, compression="gzip")
    return df, nome


def gravar(arquivos: dict[str, dict], destino: Path | None = None) -> None:
    destino = destino or config.PUBLICADO_DIR
    for nome, conteudo in arquivos.items():
        caminho = destino / nome
        caminho.parent.mkdir(parents=True, exist_ok=True)
        caminho.write_text(json.dumps(conteudo, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    df, versao = baixar()
    arquivos = montar_arquivos(df, versao)
    gravar(arquivos)
    resumo = arquivos["desastres/resumo.json"]
    br = resumo["brasil"]
    print(f"{len(df)} registros de {resumo['ano_inicio']} a {resumo['ano_fim']} ({versao})")
    print(f"Brasil, {resumo['anos_recentes'][0]}-{resumo['anos_recentes'][1]}: {br['eventos']} registros, "
          f"{br['fora_de_casa']} pessoas fora de casa, {br['mortos']} mortes")  # fmt: skip
    print("  tipos mais comuns:", br["por_tipo"][:5])
    ro = arquivos.get("desastres/uf/RO.json", {}).get("municipios", [])
    pvh = next((m for m in ro if m["codigo"] == "1100205"), None)
    if pvh:
        print(f"Porto Velho: {pvh['total']} registros desde {resumo['ano_inicio']}; últimos: {pvh['ultimos'][:3]}")
    print(f"{len(arquivos)} arquivos gravados em {config.PUBLICADO_DIR / 'desastres'}")
