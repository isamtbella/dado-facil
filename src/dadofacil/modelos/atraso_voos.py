"""Laboratório: chance de um voo doméstico decolar atrasado (mais de 15 minutos), por regressão logística.

Dados: contagens do VRA da ANAC guardadas pelo coletor de voos (data/cache/voos/modelo/AAAAMM.csv.gz),
com voos no horário e atrasados por mês, companhia, aeroporto de origem, hora prevista e dia da semana.

Modelo: regressão logística (scikit-learn) com variáveis categóricas em one-hot: aeroporto (os de maior
movimento; o resto vira "outros"), companhia, faixa de horário, dia da semana e mês do ano. Como os dados
vêm agrupados, cada combinação entra duas vezes, uma com y=1 e peso = atrasados, outra com y=0 e
peso = no horário, o que equivale a treinar voo a voo.

Validação honesta: o modelo é treinado sem os 2 meses mais recentes e testado neles (AUC, erro de Brier
e calibração). Depois é treinado de novo com tudo, e os coeficientes vão para o site, que calcula a
probabilidade no navegador: p = 1 / (1 + e^-(intercepto + soma dos coeficientes escolhidos)).
"""

from __future__ import annotations

import logging
import math

import numpy as np
import pandas as pd

from dadofacil import config

log = logging.getLogger(__name__)

N_AEROPORTOS = 40
N_COMPANHIAS = 6
MESES_TESTE = 2
FAIXAS = [(0, 5, "Madrugada (0h às 5h59)"), (6, 8, "Início da manhã (6h às 8h59)"), (9, 11, "Manhã (9h às 11h59)"),
          (12, 14, "Início da tarde (12h às 14h59)"), (15, 17, "Fim da tarde (15h às 17h59)"),
          (18, 20, "Noite (18h às 20h59)"), (21, 23, "Fim da noite (21h às 23h59)")]  # fmt: skip
DIAS = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"]
MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro",
         "Novembro", "Dezembro"]  # fmt: skip
VARIAVEIS = ["aeroporto", "companhia", "faixa", "dia", "mes_ano"]


def carregar() -> pd.DataFrame:
    arquivos = sorted((config.CACHE_DIR / "voos" / "modelo").glob("*.csv.gz"))[-config.VOOS_MESES_HISTORICO :]
    if not arquivos:
        return pd.DataFrame()
    return pd.concat([pd.read_csv(a, dtype={"empresa": str, "origem": str, "mes": str}) for a in arquivos])


def _faixa(hora: int) -> str:
    return next(nome for ini, fim, nome in FAIXAS if ini <= hora <= fim)


def preparar(df: pd.DataFrame) -> pd.DataFrame:
    df = df.copy()
    total = df["no_horario"] + df["atrasados"]
    top_aero = df.assign(t=total).groupby("origem")["t"].sum().nlargest(N_AEROPORTOS).index
    top_cia = df.assign(t=total).groupby("empresa")["t"].sum().nlargest(N_COMPANHIAS).index
    df["aeroporto"] = df["origem"].where(df["origem"].isin(top_aero), "OUTROS")
    df["companhia"] = df["empresa"].where(df["empresa"].isin(top_cia), "OUTRAS")
    df["faixa"] = df["hora"].astype(int).map(_faixa)
    df["dia"] = df["dia_semana"].astype(int).map(lambda d: DIAS[d])
    df["mes_ano"] = df["mes"].str[5:7].astype(int).map(lambda m: MESES[m - 1])
    return df.groupby(["mes", *VARIAVEIS], as_index=False)[["no_horario", "atrasados"]].sum()


def _xy(df: pd.DataFrame, colunas: list[str] | None = None):
    x = pd.get_dummies(df[VARIAVEIS], prefix_sep="=", dtype=float)
    if colunas is not None:
        x = x.reindex(columns=colunas, fill_value=0.0)
    # cada combinação vira duas linhas: atrasou (y=1) e no horário (y=0), com o número de voos como peso
    xx = pd.concat([x, x], ignore_index=True)
    y = np.r_[np.ones(len(df)), np.zeros(len(df))]
    w = np.r_[df["atrasados"].to_numpy(float), df["no_horario"].to_numpy(float)]
    manter = w > 0
    return xx[manter], y[manter], w[manter], list(x.columns)


def _treinar(x, y, w):
    from sklearn.linear_model import LogisticRegression

    modelo = LogisticRegression(C=1.0, max_iter=2000)
    modelo.fit(x, y, sample_weight=w)
    return modelo


def avaliar(prep: pd.DataFrame) -> dict:
    from sklearn.metrics import brier_score_loss, roc_auc_score

    meses = sorted(prep["mes"].unique())
    if len(meses) <= MESES_TESTE + 2:
        raise RuntimeError("Poucos meses para separar treino e teste")
    teste_meses = meses[-MESES_TESTE:]
    treino, teste = prep[~prep["mes"].isin(teste_meses)], prep[prep["mes"].isin(teste_meses)]
    x, y, w, colunas = _xy(treino)
    modelo = _treinar(x, y, w)
    xt, yt, wt, _ = _xy(teste, colunas)
    p = modelo.predict_proba(xt)[:, 1]
    base = float(np.average(yt, weights=wt))
    # calibração: 10 faixas com o mesmo número de voos, previsto x o que aconteceu
    ordem = np.argsort(p)
    acumulado = np.cumsum(wt[ordem]) / wt.sum()
    grupos = np.minimum((acumulado * 10).astype(int), 9)
    calibracao = []
    for g in range(10):
        sel = ordem[grupos == g]
        if wt[sel].sum() > 0:
            calibracao.append(
                [round(float(np.average(p[sel], weights=wt[sel])) * 100, 1),
                 round(float(np.average(yt[sel], weights=wt[sel])) * 100, 1)]
            )  # fmt: skip
    return {
        "meses_treino": [meses[0], meses[-MESES_TESTE - 1]],
        "meses_teste": [teste_meses[0], teste_meses[-1]],
        "voos_teste": int(wt.sum()),
        "auc": round(float(roc_auc_score(yt, p, sample_weight=wt)), 3),
        "brier": round(float(brier_score_loss(yt, p, sample_weight=wt)), 4),
        "brier_sem_modelo": round(base * (1 - base), 4),  # erro de quem chutasse sempre a taxa média
        "taxa_teste": round(base * 100, 1),
        "calibracao": calibracao,
    }


ROTULOS_VARIAVEIS = {
    "aeroporto": "Aeroporto de saída",
    "companhia": "Companhia",
    "faixa": "Horário previsto",
    "dia": "Dia da semana",
    "mes_ano": "Mês do ano",
}


def _auc(y, p, w) -> float:
    from sklearn.metrics import roc_auc_score

    return float(roc_auc_score(y, p, sample_weight=w))


def comparar(prep: pd.DataFrame) -> dict:
    """Mesma divisão treino/teste do avaliar(): regressão logística x árvores (gradient boosting).

    Também mede quanto cada fator importa: embaralha os valores de um fator nos voos de teste e vê quanto o
    AUC cai (importância por permutação). Quanto maior a queda, mais o modelo depende daquele fator.
    """
    import time

    from sklearn.ensemble import HistGradientBoostingClassifier
    from sklearn.metrics import brier_score_loss

    meses = sorted(prep["mes"].unique())
    teste_meses = meses[-MESES_TESTE:]
    treino, teste = prep[~prep["mes"].isin(teste_meses)], prep[prep["mes"].isin(teste_meses)]

    # regressão logística (one-hot), como no simulador
    x, y, w, colunas = _xy(treino)
    inicio = time.perf_counter()
    logistica = _treinar(x, y, w)
    tempo_log = time.perf_counter() - inicio

    # árvores: as variáveis entram como categorias (códigos), sem one-hot
    categorias = {v: sorted(prep[v].unique()) for v in VARIAVEIS}

    def codigos(df: pd.DataFrame) -> pd.DataFrame:
        return pd.DataFrame({v: pd.Categorical(df[v], categories=categorias[v]).codes for v in VARIAVEIS})

    def duplicar(df: pd.DataFrame):
        xc = codigos(df)
        xx = pd.concat([xc, xc], ignore_index=True)
        yy = np.r_[np.ones(len(df)), np.zeros(len(df))]
        ww = np.r_[df["atrasados"].to_numpy(float), df["no_horario"].to_numpy(float)]
        manter = ww > 0
        return xx[manter], yy[manter], ww[manter]

    xa, ya, wa = duplicar(treino)
    arvores = HistGradientBoostingClassifier(
        categorical_features=list(range(len(VARIAVEIS))), max_iter=300, learning_rate=0.08, max_leaf_nodes=31,
        l2_regularization=1.0, early_stopping=False, random_state=0,
    )  # fmt: skip
    inicio = time.perf_counter()
    arvores.fit(xa, ya, sample_weight=wa)
    tempo_arv = time.perf_counter() - inicio

    xt_log, yt, wt, _ = _xy(teste, colunas)
    xt_arv, _, _ = duplicar(teste)
    p_log = logistica.predict_proba(xt_log)[:, 1]
    p_arv = arvores.predict_proba(xt_arv)[:, 1]

    rnd = np.random.default_rng(0)
    importancia = []
    auc_log, auc_arv = _auc(yt, p_log, wt), _auc(yt, p_arv, wt)
    for v in VARIAVEIS:
        embaralhado = teste.copy()
        embaralhado[v] = rnd.permutation(embaralhado[v].to_numpy())
        xl, _, _, _ = _xy(embaralhado, colunas)
        xr, _, _ = duplicar(embaralhado)
        importancia.append(
            {
                "variavel": v,
                "rotulo": ROTULOS_VARIAVEIS[v],
                "logistica": round((auc_log - _auc(yt, logistica.predict_proba(xl)[:, 1], wt)) * 100, 2),
                "arvores": round((auc_arv - _auc(yt, arvores.predict_proba(xr)[:, 1], wt)) * 100, 2),
            }
        )
    importancia.sort(key=lambda i: -max(i["logistica"], i["arvores"]))
    return {
        "modelos": [
            {
                "nome": "Regressão logística",
                "auc": round(auc_log, 3),
                "brier": round(float(brier_score_loss(yt, p_log, sample_weight=wt)), 4),
                "segundos": round(tempo_log, 1),
                "explicavel": True,
            },
            {
                "nome": "Árvores (gradient boosting)",
                "auc": round(auc_arv, 3),
                "brier": round(float(brier_score_loss(yt, p_arv, sample_weight=wt)), 4),
                "segundos": round(tempo_arv, 1),
                "explicavel": False,
            },
        ],
        "importancia": importancia,
    }


def _rotulos() -> dict[str, dict[str, str]]:
    sementes = config.ROOT / "transform" / "seeds"
    aero = pd.read_csv(sementes / "aeroportos.csv", dtype=str)
    cias = pd.read_csv(sementes / "companhias.csv", dtype=str)
    return {
        "aeroporto": {r.icao: f"{r.cidade} – {r.nome} ({r.iata})" for r in aero.itertuples()}
        | {"OUTROS": "Outros aeroportos"},
        "companhia": dict(zip(cias["icao"], cias["nome"], strict=True)) | {"OUTRAS": "Outras companhias"},
    }


def treinar_final(prep: pd.DataFrame) -> dict:
    x, y, w, colunas = _xy(prep)
    modelo = _treinar(x, y, w)
    coef = dict(zip(colunas, modelo.coef_[0].round(4).tolist(), strict=True))
    rotulos = _rotulos()
    opcoes: dict[str, list] = {}
    for v in VARIAVEIS:
        valores = prep.groupby(v)[["no_horario", "atrasados"]].sum().sum(axis=1).sort_values(ascending=False)
        nomes = rotulos.get(v, {})
        opcoes[v] = [
            {"valor": k, "rotulo": nomes.get(k, k), "voos": int(n), "coef": coef.get(f"{v}={k}", 0.0)}
            for k, n in valores.items()
        ]
    opcoes["aeroporto"].sort(key=lambda o: (o["valor"] == "OUTROS", o["rotulo"]))  # alfabética, "outros" no fim
    for v in ("faixa", "dia", "mes_ano"):  # ordem natural, não por volume
        ordem = {"faixa": [f[2] for f in FAIXAS], "dia": DIAS, "mes_ano": MESES}[v]
        opcoes[v].sort(key=lambda o, ordem=ordem: ordem.index(o["valor"]))
    total = float(w.sum())
    return {
        "intercepto": round(float(modelo.intercept_[0]), 4),
        "opcoes": opcoes,
        "voos_treino": int(total),
        "taxa_media": round(float(np.average(y, weights=w)) * 100, 1),
        "meses": [prep["mes"].min(), prep["mes"].max()],
    }


def exportar() -> dict[str, dict]:
    df = carregar()
    if df.empty:
        log.info("Laboratório: sem contagens de voos no cache ainda")
        return {}
    prep = preparar(df)
    try:
        validacao = avaliar(prep)
    except RuntimeError as e:
        log.info("Laboratório: %s", e)
        return {}
    try:
        comparacao = comparar(prep)
    except Exception as e:  # noqa: BLE001 - a comparação é um extra: se falhar, o simulador continua
        log.warning("Laboratório: comparação de modelos falhou: %s", e)
        comparacao = None
    final = treinar_final(prep)
    log.info("Laboratório: AUC %.3f nos meses de teste, %d voos no treino", validacao["auc"], final["voos_treino"])
    return {
        "laboratorio/atraso_voos.json": {
            "data_ref": f"{final['meses'][1]}-01",
            "tolerancia_min": config.VOOS_TOLERANCIA_MIN,
            "modelo": "Regressão logística (scikit-learn), variáveis em one-hot, regularização L2 (C = 1)",
            **final,
            "validacao": validacao,
            "comparacao": comparacao,
        }
    }


def probabilidade(modelo: dict, escolhas: dict[str, str]) -> float:
    """A mesma conta que o site faz no navegador (usada nos testes)."""
    z = modelo["intercepto"]
    for v, valor in escolhas.items():
        z += next((o["coef"] for o in modelo["opcoes"][v] if o["valor"] == valor), 0.0)
    return 1 / (1 + math.exp(-z))
