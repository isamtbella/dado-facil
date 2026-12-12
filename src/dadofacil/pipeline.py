"""Ingestão: grava a camada raw no DuckDB, um módulo (tema) por vez.

Uso:
    python -m dadofacil.pipeline            # dados reais
    python -m dadofacil.pipeline --sample   # dados de exemplo fictícios (sem internet)

Se um módulo falhar, os outros seguem: a tabela raw dele fica vazia e o exportador
mantém no site a última versão publicada daquele tema.
"""

from __future__ import annotations

import argparse
import logging
from collections.abc import Callable
from datetime import UTC, datetime

import duckdb
import pandas as pd

from dadofacil import amostra, config
from dadofacil.coletores import (
    ana_rios,
    anac_vra,
    aneel_tarifas,
    anp_combustiveis,
    clima_calor,
    economia,
    ibge_ipca,
    infodengue,
    inpe_desmatamento,
    inpe_queimadas,
    moradia,
    novo_caged,
    ons_aneel,
    prf_acidentes,
    qualidade_ar,
)

log = logging.getLogger("pipeline")

COLUNAS_INFODENGUE = [
    "data_iniSE", "SE", "casos_est", "casos", "p_inc100k", "nivel", "Rt", "pop", "receptivo", "transmissao",
    "geocode", "doenca",
]  # fmt: skip


def _uma(tabela: str, funcao: Callable[[], pd.DataFrame]) -> Callable[[], dict[str, pd.DataFrame]]:
    return lambda: {tabela: funcao()}


# módulo -> (tabelas raw com as colunas mínimas se vierem vazias, coletor real, gerador de exemplo).
# Coletor e gerador devolvem {tabela: DataFrame}.
Coletor = Callable[[], dict[str, pd.DataFrame]]
MODULOS: dict[str, tuple[dict[str, list[str]], Coletor, Coletor]] = {
    "arboviroses": (
        {"infodengue": COLUNAS_INFODENGUE},
        _uma("infodengue", infodengue.coletar),
        _uma("infodengue", amostra.gerar),
    ),
    "queimadas": (
        {"queimadas": ["mes", "uf", "municipio", "focos", "fechado"]},
        _uma("queimadas", inpe_queimadas.coletar),
        _uma("queimadas", amostra.gerar_queimadas),
    ),
    "voos": (
        {"voos": anac_vra.COLUNAS},
        _uma("voos", anac_vra.coletar),
        _uma("voos", amostra.gerar_voos),
    ),
    "energia": (
        {"ear": ons_aneel.COLUNAS_EAR, "bandeiras": ons_aneel.COLUNAS_BANDEIRA, "cmo": ons_aneel.COLUNAS_CMO},
        ons_aneel.coletar,
        amostra.gerar_energia,
    ),
    "emprego": (
        {"emprego": novo_caged.COLUNAS, "emprego_perfil": novo_caged.COLUNAS_PERFIL, "municipios": ["codigo", "nome"]},
        novo_caged.coletar,
        amostra.gerar_emprego,
    ),
    "alimentos": (
        {"ipca": ibge_ipca.COLUNAS},
        _uma("ipca", ibge_ipca.coletar),
        _uma("ipca", amostra.gerar_alimentos),
    ),
    "economia": (
        {
            "dolar": economia.COLUNAS_DOLAR,
            "ipca_historico": economia.COLUNAS_IPCA,
            "salario_minimo": economia.COLUNAS_SALARIO,
            "igpm": economia.COLUNAS_IGPM,
        },
        economia.coletar,
        amostra.gerar_economia,
    ),
    "tarifas": (
        {"tarifas": aneel_tarifas.COLUNAS},
        _uma("tarifas", aneel_tarifas.coletar),
        _uma("tarifas", amostra.gerar_tarifas),
    ),
    "combustiveis": (
        {
            "combustiveis": anp_combustiveis.COLUNAS,
            "postos": anp_combustiveis.COLUNAS_POSTOS,
            "postos_acima": anp_combustiveis.COLUNAS_ACIMA,
        },
        anp_combustiveis.coletar,
        amostra.gerar_combustiveis,
    ),
    "ar": (
        {"ar": qualidade_ar.COLUNAS},
        _uma("ar", qualidade_ar.coletar),
        _uma("ar", amostra.gerar_ar),
    ),
    "desmatamento": (
        {
            "desmatamento_taxas": inpe_desmatamento.COLUNAS_TAXAS,
            "desmatamento_incrementos": inpe_desmatamento.COLUNAS_INCREMENTOS,
            "desmatamento_avisos": inpe_desmatamento.COLUNAS_AVISOS,
        },
        inpe_desmatamento.coletar,
        amostra.gerar_desmatamento,
    ),
    "moradia": (
        {"moradia_bcb": moradia.COLUNAS_BCB, "moradia_sinapi": moradia.COLUNAS_SINAPI},
        moradia.coletar,
        amostra.gerar_moradia,
    ),
    "calor": (
        {"calor": clima_calor.COLUNAS},
        _uma("calor", clima_calor.coletar),
        _uma("calor", amostra.gerar_calor),
    ),
    "rios": (
        {"rios_estacoes": ana_rios.COLUNAS_ESTACOES, "rios_niveis": ana_rios.COLUNAS_NIVEIS},
        ana_rios.coletar,
        amostra.gerar_rios,
    ),
    "rodovias": (
        {"acidentes": prf_acidentes.COLUNAS},
        _uma("acidentes", prf_acidentes.coletar),
        _uma("acidentes", amostra.gerar_acidentes),
    ),
}


def gravar_raw(con: duckdb.DuckDBPyConnection, tabela: str, df: pd.DataFrame) -> None:
    df = df.astype("string")  # raw sempre texto: a tipagem acontece no dbt
    df["_carregado_em"] = datetime.now(UTC).isoformat()
    con.execute("create schema if not exists raw")
    con.register("df_tmp", df)
    con.execute(f"create or replace table raw.{tabela} as select * from df_tmp")
    con.unregister("df_tmp")
    log.info("raw.%s: %d linhas", tabela, len(df))


def rodar(sample: bool = False) -> list[str]:
    """Roda todos os módulos. Devolve a lista dos que falharam."""
    config.DUCKDB_PATH.parent.mkdir(parents=True, exist_ok=True)
    falhas, origem = [], []
    with duckdb.connect(str(config.DUCKDB_PATH)) as con:
        for modulo, (tabelas, coletor, exemplo) in MODULOS.items():
            try:
                dados = exemplo() if sample else coletor()
                fonte = "amostra" if sample else "oficial"
            except Exception as e:  # noqa: BLE001 - um tema com problema não derruba os outros
                log.error("Módulo %s falhou: %s", modulo, e)
                print(f"::warning::Módulo {modulo} não foi atualizado: {e}")
                falhas.append(modulo)
                dados, fonte = {t: pd.DataFrame(columns=c) for t, c in tabelas.items()}, "falhou"
            for tabela, df in dados.items():
                gravar_raw(con, tabela, df)
            origem.append((modulo, fonte))
        # A origem de cada módulo vai para o site, que avisa quando os dados são fictícios
        con.execute("create or replace table raw.origem (modulo varchar, fonte varchar)")
        con.executemany("insert into raw.origem values (?, ?)", origem)
    return falhas


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    parser = argparse.ArgumentParser()
    parser.add_argument("--sample", action="store_true", help="usa dados de exemplo fictícios")
    falhas = rodar(sample=parser.parse_args().sample)
    if len(falhas) == len(MODULOS):
        raise SystemExit("Todos os módulos falharam")


if __name__ == "__main__":
    main()
