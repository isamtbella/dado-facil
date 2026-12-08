"""Ingestão: grava a camada raw no DuckDB, um módulo (tema) por vez.

Uso:
    python -m monitora.pipeline            # dados reais
    python -m monitora.pipeline --sample   # dados de exemplo fictícios (sem internet)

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

from monitora import amostra, config
from monitora.coletores import anac_vra, infodengue, inpe_queimadas

log = logging.getLogger("pipeline")

# módulo -> (tabela raw, coletor real, gerador de exemplo, colunas mínimas se vier vazio)
MODULOS: dict[str, tuple[str, Callable[[], pd.DataFrame], Callable[[], pd.DataFrame], list[str]]] = {
    "arboviroses": (
        "infodengue",
        infodengue.coletar,
        amostra.gerar,
        [
            "data_iniSE",
            "SE",
            "casos_est",
            "casos",
            "p_inc100k",
            "nivel",
            "Rt",
            "pop",
            "receptivo",
            "transmissao",
            "geocode",
            "doenca",
        ],  # fmt: skip
    ),
    "queimadas": (
        "queimadas",
        inpe_queimadas.coletar,
        amostra.gerar_queimadas,
        ["mes", "uf", "municipio", "focos", "fechado"],
    ),
    "voos": (
        "voos",
        anac_vra.coletar,
        amostra.gerar_voos,
        anac_vra.COLUNAS,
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
        for modulo, (tabela, coletor, exemplo, colunas) in MODULOS.items():
            try:
                df = exemplo() if sample else coletor()
                fonte = "amostra" if sample else "oficial"
            except Exception as e:  # noqa: BLE001 - um tema com problema não derruba os outros
                log.error("Módulo %s falhou: %s", modulo, e)
                print(f"::warning::Módulo {modulo} não foi atualizado: {e}")
                falhas.append(modulo)
                df, fonte = pd.DataFrame(columns=colunas), "falhou"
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
