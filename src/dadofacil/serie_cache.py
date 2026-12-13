"""Séries diárias guardadas em cache, para baixar só os dias novos a cada execução.

Usado pelos coletores do Open-Meteo (calor e qualidade do ar): a cota gratuita conta cada 14 dias de
dados como uma chamada, e baixar o período inteiro toda semana estoura o limite por minuto (o servidor
responde 429 e o coletor espera). Com o cache, cada capital pede só as últimas semanas.
"""

from __future__ import annotations

from collections.abc import Callable
from datetime import date, timedelta
from pathlib import Path

import pandas as pd

REFAZER_DIAS = 7  # os últimos dias guardados são pedidos de novo (a fonte pode corrigir o fim da série)


def ler(arquivo: Path) -> pd.DataFrame | None:
    if not arquivo.exists():
        return None
    df = pd.read_csv(arquivo, dtype={"data": str})
    return df if len(df) else None


def inicio_do_pedido(guardado: pd.DataFrame | None, inicio: date) -> date:
    """Primeiro dia a pedir: o período todo sem cache; senão, a partir do fim do cache menos REFAZER_DIAS."""
    if guardado is None:
        return inicio
    ultimo = date.fromisoformat(str(guardado["data"].max()))
    return max(inicio, ultimo - timedelta(days=REFAZER_DIAS))


def juntar(guardado: pd.DataFrame | None, novo: pd.DataFrame, inicio: date) -> pd.DataFrame:
    """Cache + dias novos (os novos valem nos dias repetidos), sem nada antes de `inicio`."""
    partes = [p for p in (guardado, novo) if p is not None and len(p)]
    if not partes:
        return novo
    df = pd.concat(partes, ignore_index=True).drop_duplicates("data", keep="last")
    return df[df["data"] >= inicio.isoformat()].sort_values("data").reset_index(drop=True)


def atualizar(arquivo: Path, inicio: date, fim: date, baixar: Callable[[date, date], pd.DataFrame]) -> pd.DataFrame:
    """Lê o cache, baixa de onde ele para até `fim`, grava e devolve a série de `inicio` a `fim`."""
    guardado = ler(arquivo)
    desde = inicio_do_pedido(guardado, inicio)
    if desde > fim:
        return juntar(guardado, pd.DataFrame(columns=["data"]), inicio)
    df = juntar(guardado, baixar(desde, fim), inicio)
    arquivo.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(arquivo, index=False)
    return df
