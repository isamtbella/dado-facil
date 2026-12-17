"""Desmatamento (INPE: PRODES e DETER): monta os arquivos do site a partir das tabelas staging."""

from __future__ import annotations

from datetime import date

import duckdb
import pandas as pd

ANOS_SERIE = 15  # anos de área mapeada por bioma e município
ANOS_MUNICIPIO = 10
MAX_MUNICIPIOS = 60
NOMES_BIOMA = {
    "amazonia": "Amazônia Legal",
    "cerrado": "Cerrado",
    "caatinga": "Caatinga",
    "mata_atlantica": "Mata Atlântica",
    "pampa": "Pampa",
    "pantanal": "Pantanal",
}


def nome_municipio(nome) -> str:
    """O INPE escreve parte dos municípios como "Canto do Buriti_Piauí" (nome_estado): fica só o nome."""
    return str(nome).split("_", 1)[0].strip() if nome is not None else ""


def _r(v) -> float | None:
    return None if v is None or pd.isna(v) else round(float(v), 1)


def ano_monitoramento(mes: str) -> int:
    """O ano PRODES/DETER vai de agosto a julho e leva o nome do ano em que termina (ago/2025 a jul/2026 = 2026)."""
    a, m = int(mes[:4]), int(mes[5:7])
    return a + 1 if m >= 8 else a


def comparar_avisos(av: pd.DataFrame, ultimo_mes: str) -> dict | None:
    """Avisos do ano de monitoramento atual, mês a mês, contra os mesmos meses do ano anterior."""
    if av.empty:
        return None
    atual = ano_monitoramento(ultimo_mes)
    por_mes = av.groupby("mes")["area_km2"].sum()
    meses = [str(m) for m in pd.period_range(f"{atual - 1}-08", f"{atual}-07", freq="M")]
    linhas = []
    for m in meses:
        anterior = f"{int(m[:4]) - 1}{m[4:]}"
        linhas.append([m, _r(por_mes.get(m)) if m <= ultimo_mes else None, _r(por_mes.get(anterior, 0.0))])
    feitos = [m for m in meses if m <= ultimo_mes]
    acumulado = float(sum(por_mes.get(m, 0.0) for m in feitos))
    anterior = float(sum(por_mes.get(f"{int(m[:4]) - 1}{m[4:]}", 0.0) for m in feitos))
    return {
        "ano": atual,
        "meses": linhas,  # [mês, km² neste ano de monitoramento, km² no mesmo mês do ano anterior]
        "ate": ultimo_mes,
        "acumulado": _r(acumulado),
        "acumulado_anterior": _r(anterior),
        "variacao": round((acumulado / anterior - 1) * 100, 1) if anterior > 0 else None,
    }


def exportar_de(taxas: pd.DataFrame, inc: pd.DataFrame, avisos: pd.DataFrame, hoje: date | None = None) -> dict:
    hoje = hoje or date.today()
    # mês corrente ainda está em andamento: as comparações vão até o mês anterior
    mes_hoje = f"{hoje.year}-{hoje.month:02d}"
    avisos = avisos[avisos["mes"] < mes_hoje] if len(avisos) else avisos
    ultimo_mes = str(avisos["mes"].max()) if len(avisos) else None
    ultimo_ano_inc = int(inc["ano"].max())
    ultimo_ano_taxa = int(taxas["ano"].max()) if len(taxas) else None

    ufs: dict[str, dict] = {}
    arquivos: dict[str, dict] = {}
    for uf in sorted(set(inc["uf"].dropna()) | set(taxas["uf"]) | set(avisos["uf"] if len(avisos) else [])):
        t = taxas[taxas["uf"] == uf].sort_values("ano")
        i_uf = inc[(inc["uf"] == uf) & (inc["nivel"] == "uf")]
        biomas = {
            b: [
                [int(a), _r(v)]
                for a, v in g.sort_values("ano").tail(ANOS_SERIE)[["ano", "area_km2"]].itertuples(index=False)
            ]
            for b, g in i_uf.groupby("bioma")
        }
        av_uf = avisos[avisos["uf"] == uf] if len(avisos) else avisos
        ufs[uf] = {
            "taxa": [[int(a), _r(v)] for a, v in t[["ano", "taxa_km2"]].itertuples(index=False)] or None,
            "biomas": biomas,
            "avisos": comparar_avisos(av_uf, ultimo_mes) if ultimo_mes and len(av_uf) else None,
        }

        # municípios: área mapeada nos últimos anos (somando os biomas) e avisos dos últimos 12 meses
        mun_uf = inc[(inc["uf"] == uf) & (inc["nivel"] == "mun")]
        if mun_uf.empty:
            continue
        # último ano em que todos os biomas do estado já saíram (o PRODES de cada bioma sai numa época)
        ano_uf = int(mun_uf.groupby("bioma")["ano"].max().min())
        mun = mun_uf[(mun_uf["ano"] <= ano_uf) & (mun_uf["ano"] > ano_uf - ANOS_MUNICIPIO)]
        nomes = mun.sort_values("ano").groupby("codigo")["nome"].last()
        total = mun.groupby(["codigo", "ano"])["area_km2"].sum().unstack(fill_value=0.0)
        por_bioma = mun[mun["ano"] == ano_uf].groupby(["codigo", "bioma"])["area_km2"].sum()
        av12 = pd.Series(dtype=float)
        if ultimo_mes and len(av_uf):
            desde = str(pd.Period(ultimo_mes, freq="M") - 11)
            recentes = av_uf[(av_uf["mes"] >= desde) & av_uf["codigo"].notna()]
            av12 = recentes.groupby("codigo")["area_km2"].sum()
        linhas = []
        for codigo, serie in total.iterrows():
            ultimo = float(serie.get(ano_uf, 0.0))
            anterior = float(serie.get(ano_uf - 1, 0.0))
            linhas.append({
                "codigo": str(codigo),
                "nome": nome_municipio(nomes.get(codigo, str(codigo))),
                "ultimo": _r(ultimo),
                "anterior": _r(anterior),
                "biomas": {b: _r(v) for (c, b), v in por_bioma.items() if c == codigo},
                "serie": [[int(a), _r(v)] for a, v in serie.items()],
                "avisos_12m": _r(av12.get(str(codigo))) if len(av12) else None,
            })  # fmt: skip
        linhas.sort(key=lambda m: -(m["ultimo"] or 0))
        arquivos[f"desmatamento/uf/{uf}.json"] = {
            "uf": uf,
            "ano": ano_uf,
            "municipios": linhas[:MAX_MUNICIPIOS],
            "total_municipios": len(linhas),
        }

    taxa_br = taxas.groupby("ano")["taxa_km2"].sum().sort_index()
    resumo = {
        "data_ref": ultimo_mes or str(ultimo_ano_inc),
        "referencias": {"taxa": ultimo_ano_taxa, "mapeamento": ultimo_ano_inc, "avisos": ultimo_mes},
        "fonte": "INPE, TerraBrasilis: PRODES (taxas e área mapeada) e DETER (avisos)",
        "biomas": NOMES_BIOMA,
        "brasil": {
            "taxa_amazonia": [[int(a), _r(v)] for a, v in taxa_br.items()],
            "avisos": {b: comparar_avisos(g, ultimo_mes) for b, g in avisos.groupby("bioma")} if ultimo_mes else {},
        },
        "ufs": ufs,
    }
    return {"desmatamento/resumo.json": resumo, **arquivos}


def exportar(con: duckdb.DuckDBPyConnection) -> dict[str, dict]:
    taxas = con.execute("select ano, uf, taxa_km2 from staging.stg_desmatamento_taxas").df()
    inc = con.execute("select * from staging.stg_desmatamento_incrementos").df()
    avisos = con.execute("select * from staging.stg_desmatamento_avisos").df()
    if inc.empty:
        raise RuntimeError("Sem dados do PRODES")
    return exportar_de(taxas, inc, avisos)
