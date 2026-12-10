"""Temperatura nas capitais (calor e frio): monta os arquivos do site a partir da tabela staging
(Open-Meteo: reanálise ERA5 e previsão)."""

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


def normal_por_dia(era5: pd.DataFrame, anos: list[int], coluna: str = "tmax") -> pd.DataFrame:
    """Para cada dia do ano: percentis 10, 50 e 90 da coluna (máxima ou mínima) nos anos dados, com
    JANELA dias de cada lado."""
    h = era5[era5["data"].dt.year.isin(anos)].dropna(subset=[coluna])
    dia = h["data"].dt.dayofyear.to_numpy()
    valores = h[coluna].to_numpy()
    linhas = []
    for d in range(1, 367):
        dist = np.minimum(np.abs(dia - d), 366 - np.abs(dia - d))
        janela = valores[dist <= JANELA]
        if len(janela) < 30:
            continue
        p10, p50, p90 = np.percentile(janela, [10, 50, 90])
        linhas.append({"dia": d, "p10": p10, "p50": p50, "p90": p90})
    return pd.DataFrame(linhas, columns=["dia", "p10", "p50", "p90"]).set_index("dia")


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


def _por_dia(normal: pd.DataFrame | None, coluna: str) -> np.ndarray | None:
    """Coluna do normal para os 366 dias do ano (falhas preenchidas), ou None."""
    if normal is None:
        return None
    return normal[coluna].reindex(range(1, 367)).interpolate().bfill().ffill().to_numpy()


def capital(info: dict, dados: pd.DataFrame, hoje: pd.Timestamp) -> dict | None:
    era5 = dados[dados["fonte"] == "era5"].sort_values("data")
    prev = dados[dados["fonte"] == "previsao"].sort_values("data")
    if era5.empty:
        return None
    completos = anos_completos(era5)
    anos_normal = completos[-ANOS_NORMAL:]
    tem_normal = len(anos_normal) >= MIN_ANOS_NORMAL
    nmax = normal_por_dia(era5, anos_normal, "tmax") if tem_normal else None
    nmin = normal_por_dia(era5, anos_normal, "tmin") if tem_normal and era5["tmin"].notna().any() else None
    max_p50, max_p90 = (_por_dia(nmax, c) for c in ("p50", "p90"))
    min_p10, min_p50 = (_por_dia(nmin, c) for c in ("p10", "p50"))

    # a previsão vem de outro modelo: tira a diferença típica para o ERA5 antes de comparar com o normal
    ajuste = {c: diferenca_previsao(era5, prev, c) for c in ("tmax", "tmin", "sensacao")}
    prev = prev.assign(**{c: prev[c] - ajuste[c] for c in ajuste})

    def normal_do_dia(serie: np.ndarray | None, data: pd.Timestamp) -> float | None:
        return _r(serie[data.dayofyear - 1]) if serie is not None else None

    def calor(data: pd.Timestamp, tmax: float) -> str | None:
        if max_p90 is None:
            return None
        i = data.dayofyear - 1
        return "muito_acima" if tmax > max_p90[i] else "acima" if tmax > max_p50[i] + 1 else "normal"

    def frio(data: pd.Timestamp, tmin: float) -> str | None:
        if min_p10 is None or pd.isna(tmin):
            return None
        i = data.dayofyear - 1
        return "muito_abaixo" if tmin < min_p10[i] else "abaixo" if tmin < min_p50[i] - 1 else "normal"

    proximos = [
        {
            "data": r.data.date().isoformat(),
            "tmax": _r(r.tmax),
            "tmin": _r(r.tmin),
            "sensacao": _r(r.sensacao),
            "normal_max": normal_do_dia(max_p50, r.data),
            "normal_min": normal_do_dia(min_p50, r.data),
            "calor": calor(r.data, r.tmax),
            "frio": frio(r.data, r.tmin),
        }
        for r in prev[prev["data"] >= hoje].head(7).itertuples()
    ]
    # dias recentes: ERA5 onde já saiu; nos últimos dias, a previsão (já ajustada)
    observado = pd.concat([era5, prev[(prev["data"] < hoje) & (prev["data"] > era5["data"].max())]])
    recentes = observado[observado["data"] >= hoje - pd.Timedelta(days=DIAS_RECENTES)]

    # dia "muito quente para a época": máxima acima do p90 do normal daquele dia; "muito frio": mínima abaixo do p10
    anos = []
    por_ano = era5[era5["data"].dt.year.isin(completos)]
    for ano, g in por_ano.groupby(por_ano["data"].dt.year):
        i = g["data"].dt.dayofyear.to_numpy() - 1
        tmax, tmin = g["tmax"].to_numpy(), g["tmin"].to_numpy()
        quentes = int((tmax > max_p90[i]).sum()) if max_p90 is not None else None
        frios = int((tmin < min_p10[i]).sum()) if min_p10 is not None else None
        anos.append(
            [int(ano), _r(np.nanmean(tmax)), int((tmax >= LIMIAR_CALOR).sum()), quentes, _r(np.nanmean(tmin)), frios]
        )
    return {
        "geocode": str(info["geocode"]),
        "capital": info["capital"],
        "uf": info["uf"],
        "desde": int(era5["data"].dt.year.min()),
        "normal_periodo": [anos_normal[0], anos_normal[-1]] if tem_normal else None,
        "ajuste_previsao": _r(ajuste["tmax"]),
        "proximos": proximos,
        # [data, máxima, normal da máxima, mínima, normal da mínima]
        "recentes": [
            [
                r.data.date().isoformat(),
                _r(r.tmax),
                normal_do_dia(max_p50, r.data),
                _r(r.tmin),
                normal_do_dia(min_p50, r.data),
            ]
            for r in recentes.itertuples()
        ],
        # [ano, média da máxima, dias >= 35 °C, dias muito quentes, média da mínima, noites muito frias]
        "anos": anos,
        "mais_quentes": [
            [_r(r.tmax), r.data.date().isoformat()] for r in era5.nlargest(MAIS_QUENTES, "tmax").itertuples()
        ],
        "mais_frias": [
            [_r(r.tmin), r.data.date().isoformat()]
            for r in era5.dropna(subset=["tmin"]).nsmallest(MAIS_QUENTES, "tmin").itertuples()
        ],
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
