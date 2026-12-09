"""Laboratório: casos de dengue esperados nas próximas 4 semanas em cada capital (regressão de Poisson).

Dados: a série semanal do InfoDengue que o site já coleta (casos estimados, que corrigem o atraso das
notificações mais recentes), dos últimos 2 anos, nas 27 capitais.

Para cada horizonte (1, 2, 3 e 4 semanas à frente) há um modelo de Poisson próprio, treinado com todas as
capitais juntas, que usa só o que se sabe na semana mais recente:
- nível atual: ln(1 + casos da última semana);
- tendência: quanto os casos cresceram ou caíram nas 2 semanas anteriores, em log;
- época do ano da semana prevista (seno e cosseno, para a semana 52 ficar perto da 1).
Contas com poucos números, fáceis de mostrar, e que não decoram cada capital.

Faixa provável: percentis 10 e 90 dos erros reais do modelo no treino (em log), por horizonte.

Validação honesta: o modelo é treinado sem as últimas 26 semanas e prevê cada uma delas a partir do que
se sabia 1 a 4 semanas antes. O erro é comparado com o atalho "repetir a última semana".
"""

from __future__ import annotations

import logging
import math

import numpy as np
import pandas as pd

log = logging.getLogger(__name__)

HORIZONTES = [1, 2, 3, 4]
SEMANAS_TESTE = 26
SEMANAS_SERIE = 16
FEATURES = ["nivel", "tendencia", "sem_sen", "sem_cos"]
PERCENTIS = (10, 90)


def preparar(df: pd.DataFrame) -> pd.DataFrame:
    """df: geocode, se (AAAASS), data_inicio, casos. Devolve uma linha por capital, semana de origem e horizonte."""
    df = df.sort_values(["geocode", "data_inicio"]).copy()
    df["log"] = np.log1p(df["casos"].clip(lower=0))
    partes = []
    for _geocode, d in df.groupby("geocode"):
        d = d.reset_index(drop=True)
        for h in HORIZONTES:
            alvo = d.shift(-h)
            partes.append(
                pd.DataFrame(
                    {
                        "geocode": d["geocode"],
                        "origem": d["data_inicio"],
                        "alvo_data": alvo["data_inicio"],
                        "h": h,
                        "nivel": d["log"],
                        "tendencia": d["log"] - d["log"].shift(2),
                        "sem_sen": np.sin(2 * np.pi * (alvo["se"] % 100) / 52.18),
                        "sem_cos": np.cos(2 * np.pi * (alvo["se"] % 100) / 52.18),
                        "casos_origem": d["casos"],
                        "casos": alvo["casos"],
                    }
                )
            )
    return pd.concat(partes, ignore_index=True).dropna(subset=["tendencia"])


def _treinar(df: pd.DataFrame):
    from sklearn.linear_model import PoissonRegressor

    modelo = PoissonRegressor(alpha=1e-4, max_iter=1000)
    modelo.fit(df[FEATURES].to_numpy(float), df["casos"].to_numpy(float))
    return modelo


def _faixa(modelo, df: pd.DataFrame) -> tuple[float, float]:
    r = np.log1p(df["casos"].to_numpy(float)) - np.log1p(modelo.predict(df[FEATURES].to_numpy(float)))
    return float(np.percentile(r, PERCENTIS[0])), float(np.percentile(r, PERCENTIS[1]))


def _limites(esperado, faixa):
    esperado = np.asarray(esperado, float)
    return np.maximum((1 + esperado) * math.exp(faixa[0]) - 1, 0), (1 + esperado) * math.exp(faixa[1]) - 1


def _erro(y, p) -> float:
    return float(np.abs(np.asarray(y) - np.asarray(p)).sum() / max(float(np.sum(y)), 1))


def avaliar(prep: pd.DataFrame) -> tuple[dict, pd.DataFrame]:
    completos = prep.dropna(subset=["casos"])
    datas = sorted(completos["alvo_data"].unique())
    if len(datas) < SEMANAS_TESTE + 40:
        raise RuntimeError("Poucas semanas de histórico para separar treino e teste")
    corte = datas[-SEMANAS_TESTE]
    # treino: só pares cuja semana prevista já tinha acontecido antes do período de teste
    treino = completos[completos["alvo_data"] < corte]
    teste = completos[completos["alvo_data"] >= corte].copy()
    por_h = []
    for h in HORIZONTES:
        tr, te = treino[treino["h"] == h], teste[teste["h"] == h].copy()
        modelo = _treinar(tr)
        faixa = _faixa(modelo, tr)
        te["previsto"] = modelo.predict(te[FEATURES].to_numpy(float))
        te["baixo"], te["alto"] = _limites(te["previsto"], faixa)
        y = te["casos"].to_numpy(float)
        dentro = (y >= np.floor(te["baixo"])) & (y <= np.ceil(te["alto"]))
        por_h.append(
            {
                "h": h,
                "erro_modelo": round(_erro(y, te["previsto"]) * 100, 1),
                "erro_repetir": round(_erro(y, te["casos_origem"]) * 100, 1),
                "cobertura": round(float(dentro.mean()) * 100, 1),
                "previsoes": int(len(te)),
            }
        )
        teste.loc[te.index, ["previsto", "baixo", "alto"]] = te[["previsto", "baixo", "alto"]]
    validacao = {
        "semanas_teste": [pd.Timestamp(corte).strftime("%Y-%m-%d"), pd.Timestamp(datas[-1]).strftime("%Y-%m-%d")],
        "por_horizonte": por_h,
    }
    return validacao, teste


def treinar_final(prep: pd.DataFrame, serie: pd.DataFrame, teste: pd.DataFrame, nomes: dict[str, dict]) -> dict:
    completos = prep.dropna(subset=["casos"])
    modelos, faixas, coef = {}, {}, {}
    for h in HORIZONTES:
        d = completos[completos["h"] == h]
        modelos[h] = _treinar(d)
        faixas[h] = _faixa(modelos[h], d)
        coef[str(h)] = {
            "intercepto": round(float(modelos[h].intercept_), 4),
            **{f: round(float(c), 4) for f, c in zip(FEATURES, modelos[h].coef_, strict=True)},
            "faixa_log": [round(faixas[h][0], 4), round(faixas[h][1], 4)],
        }
    capitais = {}
    for geocode, d in serie.sort_values("data_inicio").groupby("geocode"):
        if len(d) < 3:
            continue
        ultima = d.iloc[-1]
        previsoes = []
        for h in HORIZONTES:
            # variáveis da semana mais recente; a semana prevista é h semanas depois
            nivel = math.log1p(max(float(ultima["casos"]), 0))
            tendencia = nivel - math.log1p(max(float(d.iloc[-3]["casos"]), 0))
            semana = (int(ultima["se"]) % 100 + h - 1) % 52 + 1
            x = [[nivel, tendencia, math.sin(2 * math.pi * semana / 52.18), math.cos(2 * math.pi * semana / 52.18)]]
            esperado = float(modelos[h].predict(np.asarray(x, float))[0])
            baixo, alto = _limites([esperado], faixas[h])
            data = (pd.Timestamp(ultima["data_inicio"]) + pd.Timedelta(weeks=h)).strftime("%Y-%m-%d")
            previsoes.append([data, round(esperado, 1), round(float(baixo[0]), 1), round(float(alto[0]), 1)])
        info = nomes.get(str(geocode), {})
        pop = float(ultima.get("populacao") or 0)
        testes = teste[(teste["geocode"] == geocode) & (teste["h"] == 1)].sort_values("alvo_data").tail(SEMANAS_SERIE)
        capitais[str(geocode)] = {
            "nome": info.get("capital", str(geocode)),
            "uf": info.get("uf", ""),
            "populacao": int(pop) if pop else None,
            "historico": [
                [pd.Timestamp(r.data_inicio).strftime("%Y-%m-%d"), round(float(r.casos), 1)]
                for r in d.tail(SEMANAS_SERIE).itertuples()
            ],
            "previsao": previsoes,
            # 1 semana à frente nas semanas de teste: o que aconteceu x o que o modelo previa
            "teste": [
                [pd.Timestamp(r.alvo_data).strftime("%Y-%m-%d"), round(float(r.casos), 1), round(float(r.previsto), 1)]
                for r in testes.itertuples()
            ],
        }
    return {"coef": coef, "capitais": capitais}


def exportar_de(serie: pd.DataFrame, nomes: dict[str, dict]) -> dict[str, dict]:
    serie = serie.dropna(subset=["casos", "data_inicio"]).copy()
    serie["data_inicio"] = pd.to_datetime(serie["data_inicio"])
    prep = preparar(serie)
    try:
        validacao, teste = avaliar(prep)
    except RuntimeError as e:
        log.info("Laboratório (dengue): %s", e)
        return {}
    final = treinar_final(prep, serie, teste, nomes)
    h1 = validacao["por_horizonte"][0]
    log.info("Laboratório (dengue): 1 semana: erro %.0f%% (repetir %.0f%%)", h1["erro_modelo"], h1["erro_repetir"])
    ultima = serie["data_inicio"].max().strftime("%Y-%m-%d")
    return {
        "laboratorio/dengue.json": {
            "data_ref": ultima,
            "modelo": "Regressão de Poisson (scikit-learn), um modelo para cada horizonte de 1 a 4 semanas",
            "variaveis": FEATURES,
            "semanas": [serie["data_inicio"].min().strftime("%Y-%m-%d"), ultima],
            "capitais_treino": int(serie["geocode"].nunique()),
            **final,
            "validacao": validacao,
        }
    }


def exportar(con) -> dict[str, dict]:
    from dadofacil.coletores.infodengue import capitais

    serie = con.execute(
        """select cast(geocode as varchar) as geocode, se, data_inicio, casos_estimados as casos, populacao
           from staging.stg_arboviroses where doenca = 'dengue' and casos_estimados is not null"""
    ).df()
    if serie.empty:
        return {}
    nomes = {str(c["geocode"]): c for c in capitais()}
    return exportar_de(serie, nomes)
