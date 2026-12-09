"""Laboratório: qual a chance de cada bandeira tarifária no próximo mês, com regressão logística multinomial.

A ANEEL decide a bandeira de cada mês no fim do mês anterior, olhando principalmente quanto vai custar gerar
energia: com os reservatórios das hidrelétricas baixos, entram as térmicas, mais caras, e a bandeira sobe.

Dados que o site já coleta:
- energia armazenada nos reservatórios (ONS), por subsistema e dia, somada para o país (SIN) em %;
- bandeira de cada mês (ANEEL).

Para prever a bandeira do mês M, o modelo usa só o que se sabia no fim do mês anterior (até o dia 20,
quando a decisão costuma ser tomada):
- nível dos reservatórios do país (%);
- quanto o nível mudou nos 30 dias anteriores (pontos percentuais);
- a bandeira do mês anterior (a ANEEL raramente pula de verde para vermelha);
- a época do ano (seno e cosseno do mês, para dezembro ficar perto de janeiro).

As bandeiras viram três classes: verde, amarela e vermelha (patamares 1 e 2 e escassez hídrica juntos).

Validação honesta: o modelo é treinado sem os últimos 24 meses e prevê cada um deles. Comparamos com dois
atalhos: repetir a bandeira do mês anterior e dizer sempre a bandeira mais comum.
"""

from __future__ import annotations

import logging
import math

import numpy as np
import pandas as pd

log = logging.getLogger(__name__)

CLASSES = ["verde", "amarela", "vermelha"]
ORDEM = {"verde": 0, "amarela": 1, "vermelha1": 2, "vermelha2": 2, "escassez": 2}
DIA_DECISAO = 20
MESES_TESTE = 24
FEATURES = ["ear", "ear_var30", "anterior", "mes_sen", "mes_cos"]
MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro",
         "novembro", "dezembro"]  # fmt: skip


def ear_pais(ear: pd.DataFrame) -> pd.Series:
    """% de energia armazenada no país por dia (soma dos subsistemas), só dias com os 4 subsistemas."""
    d = (
        ear.dropna(subset=["ear_max", "ear_verificada"])
        .groupby("data")
        .agg(verificada=("ear_verificada", "sum"), maximo=("ear_max", "sum"), n=("local", "nunique"))
    )
    d = d[d["n"] == d["n"].max()]
    s = (100 * d["verificada"] / d["maximo"]).sort_index()
    s.index = pd.to_datetime(s.index)
    return s


def _no_dia(s: pd.Series, dia: pd.Timestamp) -> float | None:
    antes = s[s.index <= dia]
    if antes.empty or (dia - antes.index[-1]).days > 10:
        return None
    return float(antes.iloc[-1])


def montar(ear: pd.Series, bandeiras: pd.DataFrame) -> pd.DataFrame:
    """Uma linha por mês com bandeira conhecida: as variáveis do fim do mês anterior e a classe do mês."""
    b = bandeiras.dropna(subset=["bandeira"]).copy()
    b["competencia"] = pd.to_datetime(b["competencia"])
    b = b.set_index("competencia").sort_index()
    linhas = []
    for mes, row in b.iterrows():
        anterior = mes - pd.offsets.MonthBegin(1)
        if anterior not in b.index:
            continue
        dia = anterior + pd.Timedelta(days=DIA_DECISAO - 1)
        nivel, antes = _no_dia(ear, dia), _no_dia(ear, dia - pd.Timedelta(days=30))
        if nivel is None or antes is None:
            continue
        linhas.append(
            {
                "mes": mes.strftime("%Y-%m"),
                "ear": nivel,
                "ear_var30": nivel - antes,
                "anterior": ORDEM[b.loc[anterior, "bandeira"]],
                "mes_sen": math.sin(2 * math.pi * mes.month / 12),
                "mes_cos": math.cos(2 * math.pi * mes.month / 12),
                "classe": min(ORDEM[row["bandeira"]], 2),
            }
        )
    return pd.DataFrame(linhas)


def _treinar(df: pd.DataFrame):
    from sklearn.linear_model import LogisticRegression

    x = df[FEATURES].to_numpy(float)
    media, desvio = x.mean(axis=0), x.std(axis=0)
    desvio[desvio == 0] = 1
    modelo = LogisticRegression(C=1.0, max_iter=2000)
    modelo.fit((x - media) / desvio, df["classe"].to_numpy(int))
    return modelo, media, desvio


def _probabilidades(modelo, media, desvio, df: pd.DataFrame) -> np.ndarray:
    """Probabilidade das 3 classes, mesmo se alguma não apareceu no treino."""
    p = modelo.predict_proba((df[FEATURES].to_numpy(float) - media) / desvio)
    completo = np.zeros((len(df), 3))
    for i, c in enumerate(modelo.classes_):
        completo[:, c] = p[:, i]
    return completo


def _brier(p: np.ndarray, y: np.ndarray) -> float:
    real = np.eye(3)[y]
    return float(((p - real) ** 2).sum(axis=1).mean())


def avaliar(df: pd.DataFrame) -> dict:
    if len(df) < MESES_TESTE + 36:
        raise RuntimeError("Poucos meses com bandeira e reservatório para separar treino e teste")
    treino, teste = df.iloc[:-MESES_TESTE], df.iloc[-MESES_TESTE:]
    modelo, media, desvio = _treinar(treino)
    p = _probabilidades(modelo, media, desvio, teste)
    y = teste["classe"].to_numpy(int)
    previsto = p.argmax(axis=1)
    repetir = np.minimum(teste["anterior"].to_numpy(int), 2)
    mais_comum = int(np.bincount(treino["classe"], minlength=3).argmax())
    freq = np.bincount(treino["classe"], minlength=3) / len(treino)
    return {
        "meses_treino": [treino["mes"].iloc[0], treino["mes"].iloc[-1]],
        "meses_teste": [teste["mes"].iloc[0], teste["mes"].iloc[-1]],
        "acerto_modelo": round(float((previsto == y).mean()) * 100, 1),
        "acerto_repetir": round(float((repetir == y).mean()) * 100, 1),
        "acerto_mais_comum": round(float((mais_comum == y).mean()) * 100, 1),
        "mais_comum": CLASSES[mais_comum],
        "brier_modelo": round(_brier(p, y), 3),
        "brier_frequencia": round(_brier(np.tile(freq, (len(y), 1)), y), 3),
        "meses": [
            [m, CLASSES[int(r)], CLASSES[int(pr)], [round(float(v) * 100) for v in pp]]
            for m, r, pr, pp in zip(teste["mes"], y, previsto, p, strict=True)
        ],
    }


def prever(ear: pd.Series, bandeiras: pd.DataFrame, modelo, media, desvio) -> dict | None:
    """Próximo mês ainda sem bandeira anunciada, com o reservatório mais recente até o dia 20 do mês anterior."""
    b = bandeiras.dropna(subset=["bandeira"]).copy()
    b["competencia"] = pd.to_datetime(b["competencia"])
    b = b.sort_values("competencia")
    ultimo = b.iloc[-1]
    alvo = ultimo["competencia"] + pd.offsets.MonthBegin(1)
    limite = ultimo["competencia"] + pd.Timedelta(days=DIA_DECISAO - 1)
    disponivel = ear[ear.index <= limite]
    if disponivel.empty:
        return None
    dia = disponivel.index[-1]
    nivel, antes = float(disponivel.iloc[-1]), _no_dia(ear, dia - pd.Timedelta(days=30))
    if antes is None or (limite - dia).days > 45:
        return None
    linha = pd.DataFrame(
        [
            {
                "ear": nivel,
                "ear_var30": nivel - antes,
                "anterior": ORDEM[ultimo["bandeira"]],
                "mes_sen": math.sin(2 * math.pi * alvo.month / 12),
                "mes_cos": math.cos(2 * math.pi * alvo.month / 12),
            }
        ]
    )
    p = _probabilidades(modelo, media, desvio, linha)[0]
    return {
        "mes": alvo.strftime("%Y-%m"),
        "rotulo": f"{MESES[alvo.month - 1]} de {alvo.year}",
        "ear": round(nivel, 1),
        "ear_data": dia.strftime("%Y-%m-%d"),
        "ear_var30": round(nivel - antes, 1),
        "bandeira_atual": str(ultimo["bandeira"]),
        "bandeira_atual_mes": ultimo["competencia"].strftime("%Y-%m"),
        "probabilidades": {c: round(float(v) * 100, 1) for c, v in zip(CLASSES, p, strict=True)},
    }


def ear_normal(ear: pd.Series, mes: int) -> float | None:
    """Nível médio do país nos dias 1 a 20 desse mês, nos anos do histórico (para comparar)."""
    s = ear[(ear.index.month == mes) & (ear.index.day <= DIA_DECISAO)]
    return round(float(s.mean()), 1) if len(s) else None


def exportar_de(ear_df: pd.DataFrame, bandeiras: pd.DataFrame) -> dict[str, dict]:
    ear = ear_pais(ear_df)
    df = montar(ear, bandeiras)
    try:
        validacao = avaliar(df)
    except RuntimeError as e:
        log.info("Laboratório (bandeira): %s", e)
        return {}
    modelo, media, desvio = _treinar(df)
    previsao = prever(ear, bandeiras, modelo, media, desvio)
    if previsao is None:
        log.info("Laboratório (bandeira): sem reservatório recente para prever")
        return {}
    mes_decisao = (pd.Timestamp(previsao["mes"] + "-01") - pd.offsets.MonthBegin(1)).month
    previsao["ear_normal"] = ear_normal(ear, mes_decisao)
    coef = np.zeros((3, len(FEATURES)))
    intercepto = np.zeros(3)
    for i, c in enumerate(modelo.classes_):
        coef[c], intercepto[c] = modelo.coef_[i], modelo.intercept_[i]
    log.info(
        "Laboratório (bandeira): acerto %.0f%% (repetir %.0f%%), %s: %s",
        validacao["acerto_modelo"],
        validacao["acerto_repetir"],
        previsao["rotulo"],
        previsao["probabilidades"],
    )
    return {
        "laboratorio/bandeira.json": {
            "data_ref": previsao["ear_data"],
            "modelo": "Regressão logística multinomial (scikit-learn), regularização L2 (C = 1)",
            "classes": CLASSES,
            "variaveis": FEATURES,
            "media": [round(float(v), 5) for v in media],
            "desvio": [round(float(v), 5) for v in desvio],
            "coef": [[round(float(v), 5) for v in linha] for linha in coef],
            "intercepto": [round(float(v), 5) for v in intercepto],
            "meses_treino": [df["mes"].iloc[0], df["mes"].iloc[-1]],
            "linhas_treino": int(len(df)),
            "previsao": previsao,
            "validacao": validacao,
        }
    }


def exportar(con) -> dict[str, dict]:
    ear = con.execute("select data, local, ear_max, ear_verificada from staging.stg_ear").df()
    bandeiras = con.execute(
        "select strftime(competencia, '%Y-%m') as competencia, bandeira from staging.stg_bandeiras"
    ).df()
    if ear.empty or bandeiras.empty:
        return {}
    return exportar_de(ear, bandeiras)


def probabilidade(modelo: dict, valores: dict[str, float]) -> list[float]:
    """A mesma conta que o site faz no navegador (usada nos testes): softmax das três classes."""
    x = [(valores[v] - m) / d for v, m, d in zip(modelo["variaveis"], modelo["media"], modelo["desvio"], strict=True)]
    z = [
        b + sum(c * xi for c, xi in zip(linha, x, strict=True))
        for linha, b in zip(modelo["coef"], modelo["intercepto"], strict=True)
    ]
    topo = max(z)
    e = [math.exp(v - topo) for v in z]
    return [v / sum(e) for v in e]
