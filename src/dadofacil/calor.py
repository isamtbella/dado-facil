"""Calor nas capitais: monta os arquivos do site a partir da tabela staging (Open-Meteo, ERA5 e previsão)."""

from __future__ import annotations

import duckdb
import numpy as np
import pandas as pd

JANELA = 7  # dias para cada lado ao calcular o normal de um dia do ano
ANOS_NORMAL = 30  # o normal usa os 30 anos completos mais recentes (ou os que houver)
MIN_ANOS_NORMAL = 10
LIMIAR_CALOR = 35.0  # °C: "dia acima de 35 graus"
MIN_DIAS_ANO = 360  # ano completo, para contar dias quentes e a média do ano
DIAS_RECENTES = 30
MAIS_QUENTES = 5
DIAS_BIAS = 20  # mínimo de dias em comum para corrigir a diferença entre previsão e ERA5


def normal_por_dia(era5: pd.DataFrame, anos: list[int]) -> pd.DataFrame:
    """Para cada dia do ano: mediana e percentil 90 da máxima nos anos dados, com JANELA dias de cada lado."""
    h = era5[era5["data"].dt.year.isin(anos)]
    dia = h["data"].dt.dayofyear.to_numpy()
    tmax = h["tmax"].to_numpy()
    linhas = []
    for d in range(1, 367):
        dist = np.minimum(np.abs(dia - d), 366 - np.abs(dia - d))
        janela = tmax[dist <= JANELA]
        if len(janela) < 30:
            continue
        p50, p90 = np.percentile(janela, [50, 90])
        linhas.append({"dia": d, "p50": p50, "p90": p90})
    return pd.DataFrame(linhas, columns=["dia", "p50", "p90"]).set_index("dia")


def anos_completos(era5: pd.DataFrame) -> list[int]:
    contagem = era5.groupby(era5["data"].dt.year)["tmax"].count()
    return [int(a) for a, n in contagem.items() if n >= MIN_DIAS_ANO]


def diferenca_previsao(era5: pd.DataFrame, previsao: pd.DataFrame, coluna: str) -> float:
    """Quanto o modelo de previsão fica acima (+) ou abaixo do ERA5 nos dias em comum (mediana)."""
    comum = previsao.merge(era5, on="data", suffixes=("_p", "_e")).dropna(subset=[f"{coluna}_p", f"{coluna}_e"])
    if len(comum) < DIAS_BIAS:
        return 0.0
    return float((comum[f"{coluna}_p"] - comum[f"{coluna}_e"]).median())


def _r(v) -> float | None:
    return None if v is None or pd.isna(v) else round(float(v), 1)


def capital(info: dict, dados: pd.DataFrame, hoje: pd.Timestamp) -> dict | None:
    era5 = dados[dados["fonte"] == "era5"].sort_values("data")
    prev = dados[dados["fonte"] == "previsao"].sort_values("data")
    if era5.empty:
        return None
    completos = anos_completos(era5)
    anos_normal = completos[-ANOS_NORMAL:]
    normal = normal_por_dia(era5, anos_normal) if len(anos_normal) >= MIN_ANOS_NORMAL else None

    # a previsão vem de outro modelo: tira a diferença típica para o ERA5 antes de comparar com o normal
    ajuste = {c: diferenca_previsao(era5, prev, c) for c in ("tmax", "sensacao")}
    prev = prev.assign(tmax=prev["tmax"] - ajuste["tmax"], sensacao=prev["sensacao"] - ajuste["sensacao"])

    def situacao(data: pd.Timestamp, tmax: float) -> str | None:
        if normal is None or data.dayofyear not in normal.index:
            return None
        n = normal.loc[data.dayofyear]
        return "muito_acima" if tmax > n["p90"] else "acima" if tmax > n["p50"] + 1 else "normal"

    def linha_normal(data: pd.Timestamp) -> float | None:
        return _r(normal.loc[data.dayofyear, "p50"]) if normal is not None and data.dayofyear in normal.index else None

    proximos = [
        {
            "data": r.data.date().isoformat(),
            "tmax": _r(r.tmax),
            "sensacao": _r(r.sensacao),
            "normal": linha_normal(r.data),
            "situacao": situacao(r.data, r.tmax),
        }
        for r in prev[prev["data"] >= hoje].head(7).itertuples()
    ]
    # dias recentes: ERA5 onde já saiu; nos últimos dias, a previsão (já ajustada)
    observado = pd.concat([era5, prev[(prev["data"] < hoje) & (prev["data"] > era5["data"].max())]])
    recentes = observado[observado["data"] >= hoje - pd.Timedelta(days=DIAS_RECENTES)]

    # dia "muito quente para a época": máxima acima do percentil 90 do normal daquele dia do ano
    p90 = normal["p90"].reindex(range(1, 367)).interpolate().bfill().ffill().to_numpy() if normal is not None else None
    anos = []
    por_ano = era5[era5["data"].dt.year.isin(completos)]
    for ano, g in por_ano.groupby(por_ano["data"].dt.year):
        tmax = g["tmax"].to_numpy()
        quentes = int((tmax > p90[g["data"].dt.dayofyear.to_numpy() - 1]).sum()) if p90 is not None else None
        anos.append([int(ano), _r(tmax.mean()), int((tmax >= LIMIAR_CALOR).sum()), quentes])
    top = era5.nlargest(MAIS_QUENTES, "tmax")
    return {
        "geocode": str(info["geocode"]),
        "capital": info["capital"],
        "uf": info["uf"],
        "desde": int(era5["data"].dt.year.min()),
        "normal_periodo": [anos_normal[0], anos_normal[-1]] if normal is not None else None,
        "ajuste_previsao": _r(ajuste["tmax"]),
        "proximos": proximos,
        "recentes": [[r.data.date().isoformat(), _r(r.tmax), linha_normal(r.data)] for r in recentes.itertuples()],
        "anos": anos,  # [ano, média da máxima, dias >= 35 °C, dias muito quentes para a época]
        "mais_quentes": [[_r(r.tmax), r.data.date().isoformat()] for r in top.itertuples()],
    }


def exportar(con: duckdb.DuckDBPyConnection) -> dict[str, dict]:
    from dadofacil.coletores.infodengue import capitais

    df = con.execute("select geocode, data, tmax, tmin, sensacao, fonte from staging.stg_calor").df()
    if df.empty:
        raise RuntimeError("Sem dados de temperatura")
    df["data"] = pd.to_datetime(df["data"])
    prev = df[df["fonte"] == "previsao"]
    # "hoje": o primeiro dia da previsão que ainda não aconteceu (a previsão traz 7 dias à frente)
    hoje = prev["data"].max() - pd.Timedelta(days=6) if len(prev) else df["data"].max()
    por_geocode = dict(tuple(df.groupby("geocode")))
    saida = []
    for info in capitais():
        dados = por_geocode.get(str(info["geocode"]))
        if dados is not None:
            c = capital(info, dados, hoje)
            if c:
                saida.append(c)
    if not saida:
        raise RuntimeError("Sem capitais com temperatura")
    return {
        "calor/capitais.json": {
            "data_ref": hoje.date().isoformat(),
            "fonte": "Open-Meteo: reanálise ERA5 (Copernicus) e modelos de previsão do tempo",
            "limiar": LIMIAR_CALOR,
            "capitais": saida,
        }
    }
