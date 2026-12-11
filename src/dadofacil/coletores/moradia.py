"""Coletor de moradia: imóveis financiados (Banco Central) e custo de construção (IBGE/SINAPI).

- Banco Central, "Informações do Mercado Imobiliário" (dados abertos, API Olinda), mensal e por estado:
  o valor de compra dos imóveis financiados (valor típico do mês), quantos foram financiados (casas e
  apartamentos), a área privativa, o crédito contratado por pessoas físicas no SFH e com FGTS e os juros
  médios. Os dois meses mais recentes costumam chegar incompletos e são revisados depois; quem decide o
  que publicar é o exportador (moradia.py).
  https://olinda.bcb.gov.br/olinda/servico/MercadoImobiliario/versao/v1/odata/mercadoimobiliario
- IBGE, SINAPI (tabela 2296 do SIDRA, variável 48): custo médio do metro quadrado da construção,
  em reais, por estado e no Brasil, mensal.

As APIs às vezes recusam acessos de fora do Brasil. Cada coleta boa fica em data/cache/moradia/ e é
usada quando a API não responde. As casas vazias (Censo) vêm de outro coletor, ibge_domicilios.py.
"""

from __future__ import annotations

import csv
import json
import logging
import urllib.parse

import pandas as pd

from dadofacil import config
from dadofacil.http import abrir_insistindo

log = logging.getLogger(__name__)

OLINDA = "https://olinda.bcb.gov.br/olinda/servico/MercadoImobiliario/versao/v1/odata/mercadoimobiliario"
SINAPI = "https://apisidra.ibge.gov.br/values/t/2296/n1/all/n3/all/v/48/p/last%20{meses}"
MESES_SINAPI = 12 * 11
# série no site -> prefixo da série do Banco Central (o fim do nome é o estado em minúsculas, ou "br")
SERIES = {
    "valor_compra": "imoveis_valor_compra_",
    "apartamentos": "imoveis_tipo_apartamento_",
    "casas": "imoveis_tipo_casa_",
    "area": "imoveis_area_privativa_",
    "credito_sfh": "credito_contratacao_contratado_pf_sfh_",
    "credito_fgts": "credito_contratacao_contratado_pf_fgts_",
    "juros_sfh": "credito_contratacao_taxa_pf_sfh_",
    "juros_fgts": "credito_contratacao_taxa_pf_fgts_",
}
COLUNAS_BCB = ["mes", "local", "serie", "valor"]
COLUNAS_SINAPI = ["mes", "local", "custo_m2"]


def _ufs() -> dict[str, str]:
    with open(config.ROOT / "transform" / "seeds" / "estados.csv", encoding="utf-8") as f:
        return {r["codigo"]: r["uf"] for r in csv.DictReader(f)}


def ler_bcb(linhas: list[dict], serie: str, prefixo: str) -> pd.DataFrame:
    """[{"Info": "imoveis_valor_compra_ro", "Data": "2026-08-31", "Valor": 280000}] -> mês, local, série, valor."""
    ufs = set(_ufs().values()) | {"BR"}
    saida = []
    for r in linhas:
        info = str(r.get("Info", ""))
        if not info.startswith(prefixo):
            continue
        local = info[len(prefixo) :].upper()
        if local not in ufs or r.get("Valor") is None:
            continue  # o prefixo de "casa" não pode pegar outra série, e só entram estados e Brasil
        saida.append({"mes": str(r["Data"])[:7], "local": local, "serie": serie, "valor": float(r["Valor"])})
    return pd.DataFrame(saida, columns=COLUNAS_BCB)


def ler_sinapi(dados: list[dict]) -> pd.DataFrame:
    """Resposta do SIDRA: a primeira linha descreve as colunas. O local vem como código do IBGE (1 = Brasil)."""
    if len(dados) < 2:
        return pd.DataFrame(columns=COLUNAS_SINAPI)
    cabecalho, linhas = dados[0], dados[1:]
    codigos = {k: str(v).lower() for k, v in cabecalho.items() if k.startswith("D") and k.endswith("C")}
    col_mes = next(k for k, v in codigos.items() if v.startswith("mês"))
    col_local = next(k for k, v in codigos.items() if "brasil" in v or "unidade da federa" in v)
    ufs = {**_ufs(), "1": "BR"}
    df = pd.DataFrame(linhas)
    saida = pd.DataFrame(
        {
            "mes": df[col_mes].astype(str).str[:4] + "-" + df[col_mes].astype(str).str[4:6],
            "local": df[col_local].astype(str).map(ufs),
            "custo_m2": pd.to_numeric(df["V"], errors="coerce"),
        }
    )
    return saida.dropna().reset_index(drop=True)


def _baixar_bcb() -> pd.DataFrame:
    """Uma consulta por série, com os 27 estados e o Brasil nomeados um a um.

    (Filtrar por começo do nome, com startswith, faz a API devolver erro 500 quando a consulta é paginada.)
    """
    locais = [uf.lower() for uf in sorted(set(_ufs().values()))] + ["br"]
    partes = []
    for serie, prefixo in SERIES.items():
        filtro = urllib.parse.quote(" or ".join(f"Info eq '{prefixo}{loc}'" for loc in locais))
        url = f"{OLINDA}?$format=json&$filter={filtro}&$select=Info,Data,Valor"
        linhas = json.loads(abrir_insistindo(url, timeout=180)).get("value", [])
        partes.append(ler_bcb(linhas, serie, prefixo))
    df = pd.concat(partes, ignore_index=True)
    log.info("Banco Central (imóveis): %d valores, até %s", len(df), df["mes"].max() if len(df) else "-")
    return df


def _baixar_sinapi() -> pd.DataFrame:
    df = ler_sinapi(json.loads(abrir_insistindo(SINAPI.format(meses=MESES_SINAPI), timeout=180)))
    log.info("SINAPI: %d valores, até %s", len(df), df["mes"].max() if len(df) else "-")
    return df


def _cache(nome: str):
    pasta = config.CACHE_DIR / "moradia"
    pasta.mkdir(parents=True, exist_ok=True)
    return pasta / f"{nome}.csv.gz"


def _com_cache(nome: str, baixar, rotulo: str) -> pd.DataFrame:
    try:
        df = baixar()
        if df.empty:
            raise RuntimeError(f"{rotulo}: a API não devolveu dados")
    except (OSError, RuntimeError, ValueError, KeyError, StopIteration) as e:
        if not _cache(nome).exists():
            raise
        log.warning("%s indisponível (%s); usando o cache", rotulo, e)
        print(f"::warning::{rotulo} indisponível: usando a última coleta guardada. Detalhe: {e}")
        return pd.read_csv(_cache(nome), dtype={"mes": str})
    df.to_csv(_cache(nome), index=False, compression="gzip")
    return df


def coletar() -> dict[str, pd.DataFrame]:
    return {
        "moradia_bcb": _com_cache("bcb", _baixar_bcb, "API do Banco Central (mercado imobiliário)"),
        "moradia_sinapi": _com_cache("sinapi", _baixar_sinapi, "API do IBGE (SINAPI)"),
    }


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    for tabela, df in coletar().items():
        print(f"{tabela}: {len(df)} linhas")
