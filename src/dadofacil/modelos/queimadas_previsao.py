"""Laboratório: quantos focos de queimada esperar no mês, por estado, com regressão de Poisson.

Dados: focos do satélite de referência do INPE por mês e estado, a partir do cache que o coletor de
queimadas já guarda (data/cache/queimadas/AAAAMM.csv.gz, só meses fechados).

A ideia em duas partes:
1. O "normal" do mês: a média de focos daquele mês nos anos anteriores, no mesmo estado. Ele carrega
   a estação seca (julho a outubro na Amazônia) e o tamanho de cada estado.
2. A "anomalia" do mês anterior: quanto o último mês fechado ficou acima ou abaixo do normal dele.
   Ano seco tende a continuar seco por algumas semanas, então essa informação ajuda a prever o próximo.

Modelo: regressão de Poisson (scikit-learn), feita para contagens:
    focos esperados = e^(b0 + b1 × ln(1 + normal do mês) + b2 × anomalia do mês anterior)
com anomalia = ln((1 + focos do mês anterior) / (1 + normal do mês anterior)).
São só três números, o que deixa a conta fácil de mostrar e difícil de "decorar" o passado.

Faixa provável: a contagem de focos varia mais do que a Poisson supõe, então a faixa vem dos erros
reais do modelo no treino (percentis 10 e 90 da razão entre observado e esperado). No teste, conferimos
quantas vezes o valor real caiu dentro dela.

Validação honesta: o modelo é treinado sem os últimos 24 meses e prevê cada um deles, mês a mês,
usando só o que já se sabia (o mês anterior real). Comparamos o erro com dois atalhos: usar a média
histórica do mês e repetir o mês anterior. Depois o modelo é treinado com tudo para a previsão publicada.
"""

from __future__ import annotations

import csv
import logging
import math

import numpy as np
import pandas as pd

from dadofacil import config

log = logging.getLogger(__name__)

MESES_TESTE = 24
ANOS_MINIMOS = 3  # o "normal" de um mês só vale com pelo menos 3 anos anteriores
PERCENTIS = (10, 90)  # faixa provável: 8 em cada 10 meses deveriam cair dentro dela
MESES_SERIE = 24
MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro",
         "novembro", "dezembro"]  # fmt: skip


def carregar() -> pd.DataFrame:
    """Focos por mês e estado (meses fechados), com zero onde o estado não teve foco no mês."""
    arquivos = sorted((config.CACHE_DIR / "queimadas").glob("*.csv.gz"))
    if not arquivos:
        return pd.DataFrame(columns=["mes", "uf", "focos"])
    df = pd.concat([pd.read_csv(a, usecols=["mes", "uf", "focos"]) for a in arquivos], ignore_index=True)
    df = df.groupby(["mes", "uf"], as_index=False)["focos"].sum()
    meses = pd.period_range(df["mes"].min(), df["mes"].max(), freq="M").strftime("%Y-%m")
    grade = pd.MultiIndex.from_product([meses, sorted(df["uf"].unique())], names=["mes", "uf"])
    return df.set_index(["mes", "uf"]).reindex(grade, fill_value=0).reset_index()


def preparar(df: pd.DataFrame) -> pd.DataFrame:
    """Acrescenta o normal do mês (só anos anteriores) e a anomalia do mês anterior."""
    df = df.sort_values(["uf", "mes"]).copy()
    df["ano"] = df["mes"].str[:4].astype(int)
    df["m"] = df["mes"].str[5:7].astype(int)
    # normal: média dos anos anteriores para o mesmo estado e mês (nunca usa o próprio ano)
    grupo = df.groupby(["uf", "m"])["focos"]
    anteriores = grupo.cumcount()
    df["normal"] = (grupo.cumsum() - df["focos"]) / anteriores.replace(0, np.nan)
    df.loc[anteriores < ANOS_MINIMOS, "normal"] = np.nan
    por_uf = df.groupby("uf")
    df["focos_ant"] = por_uf["focos"].shift(1)
    df["normal_ant"] = por_uf["normal"].shift(1)
    df["x_normal"] = np.log1p(df["normal"])
    df["anomalia"] = np.log1p(df["focos_ant"]) - np.log1p(df["normal_ant"])
    return df


def _xy(df: pd.DataFrame):
    return df[["x_normal", "anomalia"]].to_numpy(float), df["focos"].to_numpy(float)


def _treinar(df: pd.DataFrame):
    from sklearn.linear_model import PoissonRegressor

    x, y = _xy(df)
    modelo = PoissonRegressor(alpha=0.0, max_iter=1000)
    modelo.fit(x, y)
    return modelo


def _faixa_de_erro(modelo, df: pd.DataFrame) -> tuple[float, float]:
    """Percentis da razão (1 + observado) / (1 + esperado), em log, nos dados de treino."""
    x, y = _xy(df)
    r = np.log1p(y) - np.log1p(modelo.predict(x))
    return float(np.percentile(r, PERCENTIS[0])), float(np.percentile(r, PERCENTIS[1]))


def _limites(esperado: np.ndarray, faixa: tuple[float, float]) -> tuple[np.ndarray, np.ndarray]:
    baixo = np.maximum((1 + esperado) * math.exp(faixa[0]) - 1, 0)
    alto = (1 + esperado) * math.exp(faixa[1]) - 1
    return baixo, alto


def _erro_relativo(y: np.ndarray, previsto: np.ndarray) -> float:
    """Erro absoluto total dividido pelo total de focos (quanto do total o método errou)."""
    return float(np.abs(y - previsto).sum() / max(y.sum(), 1))


def avaliar(prep: pd.DataFrame) -> tuple[dict, pd.DataFrame]:
    completos = prep.dropna(subset=["x_normal", "anomalia"])
    meses = sorted(completos["mes"].unique())
    if len(meses) < MESES_TESTE + 24:
        raise RuntimeError("Poucos meses de histórico para separar treino e teste")
    teste_meses = meses[-MESES_TESTE:]
    treino = completos[~completos["mes"].isin(teste_meses)]
    teste = completos[completos["mes"].isin(teste_meses)].copy()
    modelo = _treinar(treino)
    faixa = _faixa_de_erro(modelo, treino)
    teste["previsto"] = modelo.predict(_xy(teste)[0])
    teste["baixo"], teste["alto"] = _limites(teste["previsto"].to_numpy(), faixa)
    y = teste["focos"].to_numpy(float)
    dentro = (y >= np.floor(teste["baixo"])) & (y <= np.ceil(teste["alto"]))
    validacao = {
        "meses_treino": [treino["mes"].min(), treino["mes"].max()],
        "meses_teste": [teste_meses[0], teste_meses[-1]],
        "previsoes_teste": int(len(teste)),
        "focos_teste": int(y.sum()),
        "erro_modelo": round(_erro_relativo(y, teste["previsto"].to_numpy()) * 100, 1),
        "erro_media_historica": round(_erro_relativo(y, teste["normal"].to_numpy()) * 100, 1),
        "erro_mes_anterior": round(_erro_relativo(y, teste["focos_ant"].to_numpy()) * 100, 1),
        "cobertura_faixa": round(float(dentro.mean()) * 100, 1),
    }
    return validacao, teste


def _nomes() -> dict[str, str]:
    with open(config.SEEDS_DIR / "estados.csv", encoding="utf-8") as f:
        return {r["uf"]: r["nome"] for r in csv.DictReader(f)}


def _proximo(mes: str) -> str:
    return (pd.Period(mes, freq="M") + 1).strftime("%Y-%m")


def treinar_final(prep: pd.DataFrame, teste: pd.DataFrame) -> dict:
    completos = prep.dropna(subset=["x_normal", "anomalia"])
    modelo = _treinar(completos)
    faixa = _faixa_de_erro(modelo, completos)
    b0, (b1, b2) = float(modelo.intercept_), modelo.coef_.tolist()
    ultimo_mes = prep["mes"].max()
    alvo = _proximo(ultimo_mes)
    m_alvo = int(alvo[5:7])
    nomes = _nomes()
    estados = {}
    for uf, d in prep.groupby("uf"):
        d = d.set_index("mes")
        hist = d[d["m"] == m_alvo]["focos"]
        if len(hist) < ANOS_MINIMOS or ultimo_mes not in d.index:
            continue
        ult = d.loc[ultimo_mes]
        normal_alvo = float(hist.mean())  # todos os anos fechados daquele mês
        if pd.isna(ult["normal"]):
            continue
        anomalia = math.log1p(ult["focos"]) - math.log1p(ult["normal"])
        esperado = math.exp(b0 + b1 * math.log1p(normal_alvo) + b2 * anomalia)
        baixo, alto = _limites(np.array([esperado]), faixa)
        serie = teste[teste["uf"] == uf].sort_values("mes").tail(MESES_SERIE)
        estados[uf] = {
            "nome": nomes.get(uf, uf),
            "ultimo": {
                "mes": ultimo_mes,
                "focos": int(ult["focos"]),
                "normal": round(float(ult["normal"]), 1),
            },
            "previsao": {
                "mes": alvo,
                "normal": round(normal_alvo, 1),
                "anomalia_anterior": round(anomalia, 4),
                "esperado": round(esperado, 1),
                "baixo": round(float(baixo[0]), 1),
                "alto": round(float(alto[0]), 1),
            },
            "focos_12m": int(d["focos"].tail(12).sum()),
            # meses de teste: o que aconteceu x o que o modelo (sem ver esses meses) previa
            "serie": [
                [r.mes, int(r.focos), round(float(r.previsto), 1), round(float(r.baixo), 1), round(float(r.alto), 1)]
                for r in serie.itertuples()
            ],
        }
    return {
        "coef": {"intercepto": round(b0, 4), "normal": round(b1, 4), "anomalia": round(b2, 4)},
        "faixa_log": [round(faixa[0], 4), round(faixa[1], 4)],
        "meses": [prep["mes"].min(), ultimo_mes],
        "focos_treino": int(completos["focos"].sum()),
        "linhas_treino": int(len(completos)),
        "estados": estados,
    }


def exportar() -> dict[str, dict]:
    df = carregar()
    if df.empty:
        log.info("Laboratório (queimadas): sem focos no cache ainda")
        return {}
    prep = preparar(df)
    try:
        validacao, teste = avaliar(prep)
    except RuntimeError as e:
        log.info("Laboratório (queimadas): %s", e)
        return {}
    final = treinar_final(prep, teste)
    log.info(
        "Laboratório (queimadas): erro %.1f%% (média histórica %.1f%%), cobertura da faixa %.0f%%",
        validacao["erro_modelo"],
        validacao["erro_media_historica"],
        validacao["cobertura_faixa"],
    )
    return {
        "laboratorio/queimadas.json": {
            "data_ref": f"{final['meses'][1]}-01",
            "modelo": "Regressão de Poisson (scikit-learn), sem regularização",
            "satelite": config.QUEIMADAS_SATELITE,
            **final,
            "validacao": validacao,
        }
    }


def esperado(modelo: dict, normal: float, anomalia: float) -> float:
    """A mesma conta que o site faz no navegador (usada nos testes)."""
    c = modelo["coef"]
    return math.exp(c["intercepto"] + c["normal"] * math.log1p(normal) + c["anomalia"] * anomalia)
