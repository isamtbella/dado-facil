"""Coletor do preço dos alimentos: IPCA do IBGE pela API do SIDRA (tabela 7060).

A tabela 7060 traz, para o índice geral e cada grupo, subgrupo, item e subitem (ex.: arroz, café
moído), a variação no mês (variável 63) e a acumulada em 12 meses (variável 2265). Vem para o Brasil
(n1), as regiões metropolitanas (n7) e os municípios (n6) pesquisados pelo IPCA.

A API limita cada consulta a 100 mil valores, então a coleta é feita por nível territorial e variável.
"""

from __future__ import annotations

import json
import logging
import time
import urllib.error
import urllib.request

import pandas as pd

from dadofacil import config

log = logging.getLogger(__name__)

API = "https://apisidra.ibge.gov.br/values/t/7060/{nivel}/all/v/{variavel}/p/last%20{meses}/c315/all"
NIVEIS = ["n1", "n7", "n6"]
VARIAVEIS = {"63": "mes", "2265": "12m"}
MESES = 13
COLUNAS = ["local", "local_nome", "variavel", "periodo", "categoria", "valor"]


def _get_json(url: str) -> list[dict]:
    req = urllib.request.Request(url, headers={"User-Agent": config.USER_AGENT})
    for tentativa in range(1, 4):
        try:
            with urllib.request.urlopen(req, timeout=180) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code < 500 or tentativa == 3:
                raise
        except urllib.error.URLError:
            if tentativa == 3:
                raise
        time.sleep(10 * tentativa)
    return []


def ler_resposta(dados: list[dict], variavel: str) -> pd.DataFrame:
    """A primeira linha da resposta descreve as colunas (D1, D2...); a ordem das dimensões pode variar."""
    if len(dados) < 2:
        return pd.DataFrame(columns=COLUNAS)
    cabecalho, linhas = dados[0], dados[1:]
    dim = {}
    for chave, descricao in cabecalho.items():
        if not (chave.startswith("D") and chave.endswith("N")):
            continue
        d = descricao.lower()
        if d.startswith("variável"):
            dim["variavel"] = chave
        elif d.startswith("mês"):
            dim["periodo"] = chave[:-1] + "C"
        elif "grupo" in d:
            dim["categoria"] = chave
        else:
            dim["local"] = chave[:-1] + "C"
            dim["local_nome"] = chave
    df = pd.DataFrame(linhas)
    return pd.DataFrame(
        {
            "local": df[dim["local"]],
            "local_nome": df[dim["local_nome"]],
            "variavel": VARIAVEIS[variavel],
            "periodo": df[dim["periodo"]],
            "categoria": df[dim["categoria"]],
            "valor": pd.to_numeric(df["V"], errors="coerce"),  # "..." e "-" viram vazio
        }
    )


def _cache():
    pasta = config.CACHE_DIR / "ipca"
    pasta.mkdir(parents=True, exist_ok=True)
    return pasta / "ipca.csv.gz"


def coletar() -> pd.DataFrame:
    """Baixa da API do SIDRA; se ela não responder (às vezes recusa acessos de fora do Brasil),
    usa a última coleta guardada em data/cache/ipca/."""
    try:
        df = _baixar()
    except (OSError, RuntimeError, ValueError, KeyError) as e:
        if not _cache().exists():
            raise
        log.warning("API do SIDRA indisponível (%s); usando o cache", e)
        print(f"::warning::API do IBGE (SIDRA) indisponível: usando a última coleta guardada. Detalhe: {e}")
        return pd.read_csv(_cache(), dtype={"local": str, "periodo": str})
    df.to_csv(_cache(), index=False, compression="gzip")
    return df


def _baixar() -> pd.DataFrame:
    partes = []
    for nivel in NIVEIS:
        for variavel in VARIAVEIS:
            dados = _get_json(API.format(nivel=nivel, variavel=variavel, meses=MESES))
            df = ler_resposta(dados, variavel)
            if nivel == "n1":
                df["local"] = "BR"
            partes.append(df)
            time.sleep(1)
    df = pd.concat(partes, ignore_index=True).dropna(subset=["valor"])
    if df.empty:
        raise RuntimeError("API do SIDRA não devolveu dados do IPCA")
    log.info("IPCA: %d valores, %d locais, até %s", len(df), df["local"].nunique(), df["periodo"].max())
    return df[COLUNAS]


if __name__ == "__main__":
    # Rodar no computador (no Brasil) para alimentar o cache: python -m dadofacil.coletores.ibge_ipca
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    df = _baixar()
    df.to_csv(_cache(), index=False, compression="gzip")
    print(f"IPCA salvo em {_cache()}: {len(df)} valores até {df['periodo'].max()}")
