"""Coletor de dólar e inflação.

- Dólar: cotação PTAX de venda do Banco Central (Sistema Gerenciador de Séries Temporais, série 1),
  um valor por dia útil. A API limita séries diárias a 10 anos por consulta.
  https://api.bcb.gov.br/dados/serie/bcdata.sgs.1/dados?formato=json&dataInicial=dd/mm/aaaa&dataFinal=dd/mm/aaaa
- Inflação: IPCA do IBGE pela API do SIDRA, tabela 1737 (índice geral do Brasil desde 1979),
  com a variação no mês (variável 63) e a acumulada em 12 meses (variável 2265).
  O IPCA por grupo e por região vem do coletor de alimentos (tabela 7060), que já é baixado.

As duas APIs às vezes recusam acessos de fora do Brasil. Por isso cada coleta boa fica guardada em
data/cache/economia/ e é usada quando a API não responde.
"""

from __future__ import annotations

import json
import logging
import time
import urllib.error
from datetime import date, timedelta

import pandas as pd

from dadofacil import config
from dadofacil.http import abrir

log = logging.getLogger(__name__)

URL_DOLAR = "https://api.bcb.gov.br/dados/serie/bcdata.sgs.1/dados?formato=json&dataInicial={inicio}&dataFinal={fim}"
URL_IPCA = "https://apisidra.ibge.gov.br/values/t/1737/n1/all/v/{variavel}/p/last%20{meses}"
ANOS_DOLAR = 10
MESES_IPCA = 12 * 11  # 11 anos: dá 10 anos completos de acumulado em 12 meses
VARIAVEIS_IPCA = {"63": "mes", "2265": "12m"}

COLUNAS_DOLAR = ["data", "valor"]
COLUNAS_IPCA = ["periodo", "variavel", "valor"]
# Salário mínimo nacional (SGS 1619), um valor por mês: entra na página Custo de vida
# (o atalho "ultimos/N" da API só aceita até 20 valores; por isso o período vai por datas)
URL_SALARIO = (
    "https://api.bcb.gov.br/dados/serie/bcdata.sgs.1619/dados?formato=json&dataInicial={inicio}&dataFinal={fim}"
)
COLUNAS_SALARIO = ["data", "valor"]
# IGP-M (FGV, SGS 189): variação no mês, em %; é o índice de reajuste de muitos contratos de aluguel
URL_IGPM = "https://api.bcb.gov.br/dados/serie/bcdata.sgs.189/dados?formato=json&dataInicial={inicio}&dataFinal={fim}"
COLUNAS_IGPM = ["data", "valor"]


def _get_json(url: str):
    for tentativa in range(1, 4):
        try:
            return json.loads(abrir(url, timeout=120))
        except urllib.error.HTTPError as e:
            if e.code < 500 or tentativa == 3:
                raise
        except urllib.error.URLError:
            if tentativa == 3:
                raise
        time.sleep(10 * tentativa)
    return []


def ler_dolar(dados: list[dict]) -> pd.DataFrame:
    """[{"data": "02/01/2026", "valor": "5.4321"}] -> data ISO e valor numérico."""
    df = pd.DataFrame(dados, columns=["data", "valor"])
    df["data"] = pd.to_datetime(df["data"], format="%d/%m/%Y", errors="coerce").dt.strftime("%Y-%m-%d")
    df["valor"] = pd.to_numeric(df["valor"], errors="coerce")
    return df.dropna().drop_duplicates("data").sort_values("data").reset_index(drop=True)


def ler_ipca(dados: list[dict], variavel: str) -> pd.DataFrame:
    """Resposta do SIDRA: a primeira linha descreve as colunas; o mês vem em D3C (ex.: 202611)."""
    if len(dados) < 2:
        return pd.DataFrame(columns=COLUNAS_IPCA)
    cabecalho, linhas = dados[0], dados[1:]
    coluna_mes = next(
        k[:-1] + "C" for k, v in cabecalho.items() if k.endswith("N") and str(v).lower().startswith("mês")
    )
    df = pd.DataFrame(linhas)
    return pd.DataFrame(
        {
            "periodo": df[coluna_mes].astype(str),
            "variavel": VARIAVEIS_IPCA[variavel],
            "valor": pd.to_numeric(df["V"], errors="coerce"),
        }
    ).dropna()


def _cache(nome: str):
    pasta = config.CACHE_DIR / "economia"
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
        return pd.read_csv(_cache(nome), dtype={"periodo": str})
    df.to_csv(_cache(nome), index=False, compression="gzip")
    return df


def _baixar_dolar(hoje: date | None = None) -> pd.DataFrame:
    hoje = hoje or date.today()
    inicio = hoje - timedelta(days=365 * ANOS_DOLAR - 5)  # um pouco menos de 10 anos: limite da API
    url = URL_DOLAR.format(inicio=inicio.strftime("%d/%m/%Y"), fim=hoje.strftime("%d/%m/%Y"))
    df = ler_dolar(_get_json(url))
    log.info("Dólar PTAX: %d dias, de %s a %s", len(df), df["data"].min(), df["data"].max())
    return df


def _baixar_ipca() -> pd.DataFrame:
    partes = []
    for variavel in VARIAVEIS_IPCA:
        partes.append(ler_ipca(_get_json(URL_IPCA.format(variavel=variavel, meses=MESES_IPCA)), variavel))
        time.sleep(1)
    df = pd.concat(partes, ignore_index=True)
    log.info("IPCA histórico: %d valores, até %s", len(df), df["periodo"].max() if len(df) else "-")
    return df


def _baixar_salario() -> pd.DataFrame:
    hoje = date.today()
    inicio = date(hoje.year - 3, 1, 1)
    url = URL_SALARIO.format(inicio=inicio.strftime("%d/%m/%Y"), fim=hoje.strftime("%d/%m/%Y"))
    df = ler_dolar(_get_json(url))  # mesmo formato do dólar: data e valor
    log.info("Salário mínimo: %d meses, até %s", len(df), df["data"].max() if len(df) else "-")
    return df


def _baixar_igpm() -> pd.DataFrame:
    hoje = date.today()
    inicio = date(hoje.year - 4, 1, 1)
    url = URL_IGPM.format(inicio=inicio.strftime("%d/%m/%Y"), fim=hoje.strftime("%d/%m/%Y"))
    df = ler_dolar(_get_json(url))
    log.info("IGP-M: %d meses, até %s", len(df), df["data"].max() if len(df) else "-")
    return df


def _igpm() -> pd.DataFrame:
    """Extra, como o salário mínimo: se falhar sem cache, o resto da economia segue."""
    try:
        return _com_cache("igpm", _baixar_igpm, "API do Banco Central (IGP-M)")
    except (OSError, RuntimeError, ValueError, KeyError) as e:
        log.warning("IGP-M indisponível: %s", e)
        return pd.DataFrame(columns=COLUNAS_IGPM)


def _salario() -> pd.DataFrame:
    """O salário mínimo é um extra: se a API e o cache falharem, o dólar e o IPCA seguem normalmente."""
    try:
        return _com_cache("salario_minimo", _baixar_salario, "API do Banco Central (salário mínimo)")
    except (OSError, RuntimeError, ValueError, KeyError) as e:
        log.warning("Salário mínimo indisponível: %s", e)
        return pd.DataFrame(columns=COLUNAS_SALARIO)


def coletar() -> dict[str, pd.DataFrame]:
    return {
        "dolar": _com_cache("dolar", _baixar_dolar, "API do Banco Central (dólar)"),
        "ipca_historico": _com_cache("ipca_historico", _baixar_ipca, "API do IBGE (IPCA histórico)"),
        "salario_minimo": _salario(),
        "igpm": _igpm(),
    }


if __name__ == "__main__":
    # Rodar no computador (no Brasil) para alimentar o cache: python -m dadofacil.coletores.economia
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    for tabela, df in coletar().items():
        print(f"{tabela}: {len(df)} linhas, salvo em {_cache(tabela)}")
