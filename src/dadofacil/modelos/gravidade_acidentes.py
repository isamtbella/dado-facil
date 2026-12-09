"""Laboratório: se acontecer um acidente numa rodovia federal, qual a chance de ser grave (regressão logística).

Por que esta pergunta e não "quando acontecem mais acidentes": a PRF não informa quantos veículos passaram,
então contar acidentes por horário mostraria só onde há mais trânsito. Já a gravidade de um acidente que
aconteceu não depende do volume: dá para comparar a madrugada com a tarde de forma justa.

Grave = com pelo menos uma morte ou um ferido grave.

Dados: os acidentes da PRF que o site já coleta (um registro por ocorrência), agrupados por mês, rodovia,
estado, faixa de horário e dia da semana, com o número de acidentes graves e não graves.

Modelo: regressão logística (scikit-learn) com variáveis em one-hot: rodovia (as de mais acidentes; o
resto vira "outras"), estado, faixa de horário e dia da semana. Cada combinação entra duas vezes, uma
como grave (peso = acidentes graves) e outra como não grave, o que equivale a treinar acidente a acidente.

Validação honesta: o modelo é treinado sem os 3 meses mais recentes e testado neles (AUC, erro de Brier e
calibração). Depois é treinado com tudo, e os coeficientes vão para o site, que calcula a chance no navegador.
"""

from __future__ import annotations

import logging
import math

import numpy as np
import pandas as pd

log = logging.getLogger(__name__)

N_RODOVIAS = 30
MESES_TESTE = 3
FAIXAS = [(0, 5, "Madrugada (0h às 5h59)"), (6, 11, "Manhã (6h às 11h59)"), (12, 17, "Tarde (12h às 17h59)"),
          (18, 23, "Noite (18h às 23h59)")]  # fmt: skip
DIAS = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"]
VARIAVEIS = ["rodovia", "uf", "faixa", "dia"]


def _faixa(hora: int) -> str:
    return next(nome for ini, fim, nome in FAIXAS if ini <= hora <= fim)


def agrupar(acidentes: pd.DataFrame) -> pd.DataFrame:
    """acidentes: data, hora, uf, br, mortos, feridos_graves (um por ocorrência) -> contagens agrupadas."""
    df = acidentes.dropna(subset=["data", "hora", "uf", "br"]).copy()
    df["data"] = pd.to_datetime(df["data"])
    df["grave"] = (df["mortos"].fillna(0) + df["feridos_graves"].fillna(0)) > 0
    df["mes"] = df["data"].dt.strftime("%Y-%m")
    df["faixa"] = df["hora"].astype(int).clip(0, 23).map(_faixa)
    df["dia"] = df["data"].dt.dayofweek.map(lambda d: DIAS[d])
    top = df["br"].value_counts().nlargest(N_RODOVIAS).index
    df["rodovia"] = np.where(df["br"].isin(top), "BR-" + df["br"].astype(str), "OUTRAS")
    g = df.groupby(["mes", *VARIAVEIS])["grave"].agg(graves="sum", total="count").reset_index()
    g["nao_graves"] = g["total"] - g["graves"]
    return g.drop(columns="total")


def _xy(df: pd.DataFrame, colunas: list[str] | None = None):
    x = pd.get_dummies(df[VARIAVEIS], prefix_sep="=", dtype=float)
    if colunas is not None:
        x = x.reindex(columns=colunas, fill_value=0.0)
    xx = pd.concat([x, x], ignore_index=True)
    y = np.r_[np.ones(len(df)), np.zeros(len(df))]
    w = np.r_[df["graves"].to_numpy(float), df["nao_graves"].to_numpy(float)]
    manter = w > 0
    return xx[manter], y[manter], w[manter], list(x.columns)


def _treinar(x, y, w):
    from sklearn.linear_model import LogisticRegression

    modelo = LogisticRegression(C=1.0, max_iter=2000)
    modelo.fit(x, y, sample_weight=w)
    return modelo


def avaliar(g: pd.DataFrame) -> dict:
    from sklearn.metrics import brier_score_loss, roc_auc_score

    meses = sorted(g["mes"].unique())
    if len(meses) <= MESES_TESTE + 6:
        raise RuntimeError("Poucos meses de acidentes para separar treino e teste")
    teste_meses = meses[-MESES_TESTE:]
    treino, teste = g[~g["mes"].isin(teste_meses)], g[g["mes"].isin(teste_meses)]
    x, y, w, colunas = _xy(treino)
    modelo = _treinar(x, y, w)
    xt, yt, wt, _ = _xy(teste, colunas)
    p = modelo.predict_proba(xt)[:, 1]
    base = float(np.average(yt, weights=wt))
    ordem = np.argsort(p)
    acumulado = np.cumsum(wt[ordem]) / wt.sum()
    grupos = np.minimum((acumulado * 10).astype(int), 9)
    calibracao = []
    for k in range(10):
        sel = ordem[grupos == k]
        if wt[sel].sum() > 0:
            calibracao.append(
                [round(float(np.average(p[sel], weights=wt[sel])) * 100, 1),
                 round(float(np.average(yt[sel], weights=wt[sel])) * 100, 1)]
            )  # fmt: skip
    return {
        "meses_treino": [meses[0], meses[-MESES_TESTE - 1]],
        "meses_teste": [teste_meses[0], teste_meses[-1]],
        "acidentes_teste": int(wt.sum()),
        "auc": round(float(roc_auc_score(yt, p, sample_weight=wt)), 3),
        "brier": round(float(brier_score_loss(yt, p, sample_weight=wt)), 4),
        "brier_sem_modelo": round(base * (1 - base), 4),
        "taxa_teste": round(base * 100, 1),
        "calibracao": calibracao,
    }


def treinar_final(g: pd.DataFrame, nomes_uf: dict[str, str]) -> dict:
    x, y, w, colunas = _xy(g)
    modelo = _treinar(x, y, w)
    coef = dict(zip(colunas, modelo.coef_[0].round(4).tolist(), strict=True))
    opcoes: dict[str, list] = {}
    for v in VARIAVEIS:
        por_valor = g.groupby(v)[["graves", "nao_graves"]].sum()
        opcoes[v] = [
            {
                "valor": k,
                "rotulo": nomes_uf.get(k, k) if v == "uf" else ("Outras rodovias" if k == "OUTRAS" else k),
                "acidentes": int(r.graves + r.nao_graves),
                "graves_pct": round(float(100 * r.graves / max(r.graves + r.nao_graves, 1)), 1),
                "coef": coef.get(f"{v}={k}", 0.0),
            }
            for k, r in por_valor.iterrows()
        ]
    opcoes["rodovia"].sort(key=lambda o: (o["valor"] == "OUTRAS", int(o["valor"][3:]) if o["valor"] != "OUTRAS" else 0))
    opcoes["uf"].sort(key=lambda o: o["rotulo"])
    opcoes["faixa"].sort(key=lambda o: [f[2] for f in FAIXAS].index(o["valor"]))
    opcoes["dia"].sort(key=lambda o: DIAS.index(o["valor"]))
    # quais rodovias passam em cada estado (para o simulador só oferecer combinações que existem)
    rodovias_uf = (
        g.groupby(["uf", "rodovia"])[["graves", "nao_graves"]].sum().sum(axis=1).reset_index(name="n")
        .query("n >= 30").groupby("uf")["rodovia"].apply(sorted).to_dict()
    )  # fmt: skip
    return {
        "intercepto": round(float(modelo.intercept_[0]), 4),
        "opcoes": opcoes,
        "rodovias_uf": rodovias_uf,
        "acidentes_treino": int(w.sum()),
        "taxa_media": round(float(np.average(y, weights=w)) * 100, 1),
        "meses": [g["mes"].min(), g["mes"].max()],
    }


def exportar_de(acidentes: pd.DataFrame, nomes_uf: dict[str, str]) -> dict[str, dict]:
    g = agrupar(acidentes)
    if g.empty:
        return {}
    try:
        validacao = avaliar(g)
    except RuntimeError as e:
        log.info("Laboratório (acidentes): %s", e)
        return {}
    final = treinar_final(g, nomes_uf)
    log.info("Laboratório (acidentes): AUC %.3f, %d acidentes no treino", validacao["auc"], final["acidentes_treino"])
    return {
        "laboratorio/gravidade_acidentes.json": {
            "data_ref": f"{final['meses'][1]}-01",
            "modelo": "Regressão logística (scikit-learn), variáveis em one-hot, regularização L2 (C = 1)",
            **final,
            "validacao": validacao,
        }
    }


def exportar(con) -> dict[str, dict]:
    import csv

    from dadofacil import config

    acidentes = con.execute(
        "select data, hora, uf, br, mortos, feridos_graves from staging.stg_acidentes where hora is not null"
    ).df()
    if acidentes.empty:
        return {}
    with open(config.SEEDS_DIR / "estados.csv", encoding="utf-8") as f:
        nomes = {r["uf"]: r["nome"] for r in csv.DictReader(f)}
    return exportar_de(acidentes, nomes)


def probabilidade(modelo: dict, escolhas: dict[str, str]) -> float:
    """A mesma conta que o site faz no navegador (usada nos testes)."""
    z = modelo["intercepto"]
    for v, valor in escolhas.items():
        z += next((o["coef"] for o in modelo["opcoes"][v] if o["valor"] == valor), 0.0)
    return 1 / (1 + math.exp(-z))
