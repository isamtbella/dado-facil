"""Nível dos rios: monta os arquivos do site a partir das tabelas staging (ANA)."""

from __future__ import annotations

import duckdb
import numpy as np
import pandas as pd

from dadofacil.coletores.cnes_ubs import titulo

JANELA = 7  # dias para cada lado ao calcular o normal de um dia do ano
MIN_ANOS_NORMAL = 5
ANOS_NORMAL = 10  # o normal da época usa só os anos mais recentes (o rio de hoje, com as barragens de hoje)
MIN_DIAS_ANO_EVENTO = 300  # um ano só entra no ranking de cheias e secas se tiver quase todos os dias medidos
EVENTOS = 3
LIMITE_REFERENCIA = 30.0  # cm: se histórico e telemetria discordam mais que isso, a régua não é a mesma


def _m(cm: float | None) -> float | None:
    return None if cm is None or pd.isna(cm) else round(float(cm) / 100, 2)


def normal_por_dia(hist: pd.DataFrame) -> pd.DataFrame:
    """Para cada dia do ano (1 a 366): percentis 10, 50 e 90 do nível nos anos anteriores,
    usando os dias até JANELA antes e depois. Só onde há pelo menos MIN_ANOS_NORMAL anos."""
    if hist.empty:
        return pd.DataFrame(columns=["dia", "p10", "p50", "p90"])
    h = hist.assign(dia=hist["data"].dt.dayofyear, ano=hist["data"].dt.year)
    linhas = []
    for dia in range(1, 367):
        distancia = np.minimum((h["dia"] - dia).abs(), 366 - (h["dia"] - dia).abs())
        janela = h[distancia <= JANELA]
        if janela["ano"].nunique() < MIN_ANOS_NORMAL:
            continue
        p10, p50, p90 = np.percentile(janela["cota"], [10, 50, 90])
        linhas.append({"dia": dia, "p10": p10, "p50": p50, "p90": p90})
    # sem nenhum dia com anos suficientes (estação nova), a tabela vem vazia mas com as colunas
    return pd.DataFrame(linhas, columns=["dia", "p10", "p50", "p90"])


def situacao(cota: float, normal: pd.DataFrame, dia: int) -> str | None:
    linha = normal[normal["dia"] == dia]
    if linha.empty:
        return None
    p10, p90 = float(linha["p10"].iloc[0]), float(linha["p90"].iloc[0])
    return "acima" if cota > p90 else "abaixo" if cota < p10 else "normal"


def juntar(niveis: pd.DataFrame) -> tuple[pd.DataFrame, bool]:
    """Uma série só (data, cota) com o histórico e a telemetria da estação; nos dias em comum vale a
    telemetria. Se as duas usam réguas diferentes, fica só a telemetria. Devolve (série, régua diferente)."""
    hist = niveis[niveis["fonte"] == "historico"][["data", "cota"]]
    tele = niveis[niveis["fonte"] == "telemetria"][["data", "cota"]]
    # telemetria e histórico usam a mesma régua? confere nos dias em comum
    comum = hist.merge(tele, on="data", suffixes=("_h", "_t"))
    referencia_diferente = (
        len(comum) >= 5 and float((comum["cota_h"] - comum["cota_t"]).abs().median()) > LIMITE_REFERENCIA
    )
    if referencia_diferente:
        serie = tele.copy()
    else:
        serie = pd.concat([hist[~hist["data"].isin(tele["data"])], tele], ignore_index=True)
    serie = serie[serie["cota"].notna() & (serie["cota"] != 0)].sort_values("data")
    return serie, referencia_diferente


def cheias_e_secas(serie: pd.DataFrame, n: int = EVENTOS) -> dict | None:
    """As n maiores cheias (maior nível do ano) e as n maiores secas (menor nível do ano), cada uma num
    ano diferente, só com anos quase completos."""
    if serie.empty:
        return None
    s = serie.assign(ano=serie["data"].dt.year)
    completos = s.groupby("ano")["cota"].count()
    s = s[s["ano"].isin(completos[completos >= MIN_DIAS_ANO_EVENTO].index)]
    if s["ano"].nunique() < MIN_ANOS_NORMAL:
        return None

    def lista(idx) -> list[list]:
        return [[_m(s.loc[i, "cota"]), s.loc[i, "data"].date().isoformat()] for i in idx]

    maximos = s.loc[s.groupby("ano")["cota"].idxmax()].nlargest(n, "cota").index
    minimos = s.loc[s.groupby("ano")["cota"].idxmin()].nsmallest(n, "cota").index
    return {"cheias": lista(maximos), "secas": lista(minimos), "anos": int(s["ano"].nunique())}


def estacao(meta: dict, niveis: pd.DataFrame) -> dict | None:
    serie, referencia_diferente = juntar(niveis)
    if serie.empty:
        return None
    ultimo = serie.iloc[-1]
    data_atual, cota_atual = ultimo["data"], float(ultimo["cota"])
    ano = data_atual.year
    antes = serie[serie["data"] <= data_atual - pd.Timedelta(days=7)]
    var7 = (
        cota_atual - float(antes["cota"].iloc[-1])
        if len(antes) and (data_atual - antes["data"].iloc[-1]).days <= 10
        else None
    )
    anos_serie = serie["data"].dt.year
    passado = (
        serie[(anos_serie < ano) & (anos_serie >= ano - ANOS_NORMAL)] if not referencia_diferente else serie.iloc[0:0]
    )
    normal = normal_por_dia(passado)
    base_recorde = serie if not referencia_diferente else serie.iloc[0:0]
    recorde = {}
    if base_recorde["data"].dt.year.nunique() >= MIN_ANOS_NORMAL:
        imax, imin = base_recorde["cota"].idxmax(), base_recorde["cota"].idxmin()
        recorde = {
            "max": {
                "nivel": _m(base_recorde.loc[imax, "cota"]),
                "data": base_recorde.loc[imax, "data"].date().isoformat(),
            },
            "min": {
                "nivel": _m(base_recorde.loc[imin, "cota"]),
                "data": base_recorde.loc[imin, "data"].date().isoformat(),
            },
        }

    eventos = cheias_e_secas(base_recorde)

    def do_ano(a: int) -> list[list]:
        s = serie[serie["data"].dt.year == a]
        return [[int(d.dayofyear), _m(c)] for d, c in zip(s["data"], s["cota"], strict=True)]

    return {
        "codigo": str(meta["codigo"]),
        "rio": titulo(meta["rio"] or ""),
        "municipio": titulo(meta["municipio"] or ""),
        "capital": bool(meta["capital"]),
        "nivel": _m(cota_atual),
        "data": data_atual.date().isoformat(),
        "var7": _m(var7),
        "situacao": situacao(cota_atual, normal, data_atual.dayofyear),
        "anos_historico": int(passado["data"].dt.year.nunique()),
        "referencia_diferente": referencia_diferente,
        "recorde": recorde or None,
        "desde": int(base_recorde["data"].dt.year.min()) if len(base_recorde) else None,
        "eventos": eventos,
        "ano": do_ano(ano),
        "ano_passado": do_ano(ano - 1),
        "normal": [[int(r.dia), _m(r.p10), _m(r.p50), _m(r.p90)] for r in normal.itertuples()],
    }


RESUMO = ["codigo", "rio", "municipio", "capital", "nivel", "data", "var7", "situacao"]


def exportar(con: duckdb.DuckDBPyConnection) -> dict[str, dict]:
    meta = con.execute("select * from staging.stg_rios_estacoes order by uf, ordem").df()
    niveis = con.execute("select codigo, data, cota, fonte from staging.stg_rios_niveis").df()
    if meta.empty or niveis.empty:
        raise RuntimeError("Sem estações de rio")
    niveis["data"] = pd.to_datetime(niveis["data"])
    por_codigo = dict(tuple(niveis.groupby("codigo")))
    arquivos, resumo_ufs, datas = {}, {}, []
    for uf, grupo in meta.groupby("uf", sort=True):
        estacoes = []
        for m in grupo.to_dict("records"):
            e = estacao(m, por_codigo.get(m["codigo"], niveis.iloc[0:0]))
            if e:
                estacoes.append(e)
                datas.append(e["data"])
        if not estacoes:
            continue
        resumo_ufs[uf] = [{k: e[k] for k in RESUMO} for e in estacoes]
        arquivos[f"rios/uf/{uf}.json"] = {"uf": uf, "data_ref": max(e["data"] for e in estacoes), "estacoes": estacoes}
    if not resumo_ufs:
        raise RuntimeError("Nenhuma estação de rio com dados")
    resumo = {
        "data_ref": max(datas),
        "fonte": "ANA, HidroWebService (estações telemétricas e série histórica de cotas)",
        "ufs": resumo_ufs,
    }
    return {"rios/resumo.json": resumo, **arquivos}
