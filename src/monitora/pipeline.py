"""Ingestão: grava a camada raw no DuckDB.

Uso:
    python -m monitora.pipeline            # dados reais (InfoDengue)
    python -m monitora.pipeline --sample   # dados de exemplo fictícios (sem internet)
"""

from __future__ import annotations

import argparse
import logging
from datetime import UTC, datetime

import duckdb
import pandas as pd

from monitora import amostra, config
from monitora.coletores import infodengue

log = logging.getLogger("pipeline")


def gravar_raw(con: duckdb.DuckDBPyConnection, tabela: str, df: pd.DataFrame) -> None:
    df = df.astype("string")  # raw sempre texto: a tipagem acontece no dbt
    df["_carregado_em"] = datetime.now(UTC).isoformat()
    con.execute("create schema if not exists raw")
    con.register("df_tmp", df)
    con.execute(f"create or replace table raw.{tabela} as select * from df_tmp")
    con.unregister("df_tmp")
    log.info("raw.%s: %d linhas", tabela, len(df))


def rodar(sample: bool = False) -> None:
    df = amostra.gerar() if sample else infodengue.coletar()
    config.DUCKDB_PATH.parent.mkdir(parents=True, exist_ok=True)
    with duckdb.connect(str(config.DUCKDB_PATH)) as con:
        gravar_raw(con, "infodengue", df)
        # Marca a origem para o site avisar quando estiver exibindo dados fictícios
        con.execute("create or replace table raw.origem as select ? as fonte", ["amostra" if sample else "infodengue"])


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    parser = argparse.ArgumentParser()
    parser.add_argument("--sample", action="store_true", help="usa dados de exemplo fictícios")
    rodar(sample=parser.parse_args().sample)


if __name__ == "__main__":
    main()
