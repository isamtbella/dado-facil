"""Moradia: imóveis financiados (Banco Central) e custo de construção (SINAPI), por estado.

O Banco Central publica os meses mais recentes ainda incompletos (os registros chegam aos poucos e são
revisados): um mês só entra quando o número de imóveis financiados chega a pelo menos 60% da mediana
dos 12 meses anteriores. Os meses incompletos do fim da série são deixados de fora.

As casas vazias do Censo vêm prontas de coletores/ibge_domicilios.py (moradia/domicilios/).
"""

from __future__ import annotations

import duckdb
import pandas as pd

MIN_COMPLETO = 0.6  # fração da mediana dos 12 meses anteriores para um mês contar como completo
MESES_SERIE = 72  # meses nos gráficos (6 anos)


def _ate_completo(s: pd.Series, minimo: float = MIN_COMPLETO) -> pd.Series:
    """Tira do fim da série os meses com bem menos registros que o normal (ainda chegando)."""
    s = s.dropna().sort_index()
    while len(s) > 12:
        referencia = s.iloc[-13:-1].median()
        if referencia > 0 and s.iloc[-1] < minimo * referencia:
            s = s.iloc[:-1]
        else:
            break
    return s


def _variacao(atual, anterior) -> float | None:
    if atual is None or anterior is None or not anterior:
        return None
    return round(float(100 * (atual / anterior - 1)), 1)


def _r(v, casas=0):
    if v is None or pd.isna(v):
        return None
    return round(float(v), casas) if casas else int(round(float(v)))


def bloco_bcb(d: pd.DataFrame) -> dict:
    """d: índice mês, colunas = séries do Banco Central de um lugar."""
    for c in (
        "valor_compra",
        "apartamentos",
        "casas",
        "area",
        "credito_sfh",
        "credito_fgts",
        "juros_sfh",
        "juros_fgts",
    ):
        if c not in d:
            d[c] = float("nan")
    saida: dict = {}
    n = (d["apartamentos"].fillna(0) + d["casas"].fillna(0)).where(d[["apartamentos", "casas"]].notna().any(axis=1))
    n = _ate_completo(n)
    if len(n) >= 24:
        meses = n.index
        valor = d.loc[meses, "valor_compra"]
        ult, ant = meses[-12:], meses[-24:-12]
        v_ult, v_ant = valor.loc[ult].median(), valor.loc[ant].median()
        total = n.loc[ult].sum()
        saida["imoveis"] = {
            "ate": meses[-1],
            "valor": _r(v_ult),
            "valor_antes": _r(v_ant),
            "variacao": _variacao(v_ult, v_ant),
            "financiados": _r(n.loc[ult].sum()),
            "financiados_antes": _r(n.loc[ant].sum()),
            "apartamentos_pct": _r(100 * d.loc[ult, "apartamentos"].sum() / total, 1) if total else None,
            "area": _r(d.loc[ult, "area"].median(), 1),
            "serie": [[m, _r(valor.loc[m]), _r(n.loc[m])] for m in meses[-MESES_SERIE:] if not pd.isna(valor.loc[m])],
        }
    credito = (d["credito_sfh"].fillna(0) + d["credito_fgts"].fillna(0)).where(
        d[["credito_sfh", "credito_fgts"]].notna().any(axis=1)
    )
    credito = _ate_completo(credito, 0.5)
    if len(credito) >= 24:
        meses = credito.index
        ult, ant = meses[-12:], meses[-24:-12]
        saida["credito"] = {
            "ate": meses[-1],
            "total": _r(credito.loc[ult].sum()),
            "total_antes": _r(credito.loc[ant].sum()),
            "variacao": _variacao(credito.loc[ult].sum(), credito.loc[ant].sum()),
            "juros_sfh": _r(d.loc[meses[-1], "juros_sfh"], 2),
            "juros_fgts": _r(d.loc[meses[-1], "juros_fgts"], 2),
        }
    return saida


def bloco_sinapi(s: pd.Series) -> dict | None:
    s = s.dropna().sort_index()
    if s.empty:
        return None
    ultimo = s.index[-1]
    ano_antes = f"{int(ultimo[:4]) - 1}{ultimo[4:]}"
    antes = s.get(ano_antes)
    return {
        "mes": ultimo,
        "valor": _r(s.iloc[-1], 2),
        "valor_antes": _r(antes, 2),
        "variacao": _variacao(s.iloc[-1], antes),
        "serie": [[m, _r(v, 2)] for m, v in s.iloc[-MESES_SERIE:].items()],
    }


def exportar_de(bcb: pd.DataFrame, sinapi: pd.DataFrame) -> dict[str, dict]:
    if bcb.empty and sinapi.empty:
        raise RuntimeError("Sem dados de moradia")
    largo = bcb.pivot_table(index=["local", "mes"], columns="serie", values="valor", aggfunc="last")
    custo = sinapi.pivot_table(index="mes", columns="local", values="custo_m2", aggfunc="last")
    lugares = sorted(set(largo.index.get_level_values(0)) | set(custo.columns))
    locais = {}
    for local in lugares:
        b = bloco_bcb(largo.loc[local].copy()) if local in largo.index.get_level_values(0) else {}
        c = bloco_sinapi(custo[local]) if local in custo else None
        if c:
            b["construcao"] = c
        if b:
            locais[local] = b
    br = locais.pop("BR", {})
    referencias = {
        "imoveis": br.get("imoveis", {}).get("ate"),
        "credito": br.get("credito", {}).get("ate"),
        "construcao": br.get("construcao", {}).get("mes"),
    }
    datas = [v for v in referencias.values() if v]
    return {
        "moradia/resumo.json": {
            "fonte": "Banco Central (Informações do Mercado Imobiliário) e IBGE (SINAPI)",
            "data_ref": max(datas) if datas else None,
            "referencias": referencias,
            "brasil": br,
            "ufs": locais,
        }
    }


def exportar(con: duckdb.DuckDBPyConnection) -> dict[str, dict]:
    bcb = con.execute("select mes, local, serie, valor from staging.stg_moradia_bcb").df()
    sinapi = con.execute("select mes, local, custo_m2 from staging.stg_moradia_sinapi").df()
    return exportar_de(bcb, sinapi)
