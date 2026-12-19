"""Laboratório: para onde vai o preço da gasolina nas próximas 4 semanas, por estado.

Dados (cache do coletor anp_semanal, mais o dólar que o site já guarda):
- preço médio da gasolina comum em cada estado, semana a semana (ANP, desde 2013);
- petróleo Brent (US$ por barril, EIA) convertido em reais pelo dólar PTAX do Banco Central.

O que o modelo olha, para cada estado e semana (tudo que já se sabia naquela semana):
- quanto o preço do estado mudou em 1, 4 e 12 semanas;
- quanto a média dos estados mudou em 4 semanas (reajustes de refinaria e impostos chegam a todos);
- se o estado está mais caro ou mais barato que o normal dele em relação à média (52 semanas): quem
  se afasta muito costuma voltar;
- quanto o Brent em reais mudou em 4 e 12 semanas, e o dólar em 4 semanas;
- a "defasagem": o Brent em reais comparado com o preço na bomba, em relação ao normal dos dois anos
  anteriores. Quando o petróleo encarece e a bomba não acompanha, a pressão é de alta.

Modelo: árvores de decisão em sequência (HistGradientBoostingRegressor do scikit-learn) com perda
absoluta, que prevê a mediana da variação em 4 semanas (em log). Árvores rasas e muitas folhas mínimas,
para não decorar o passado.

Faixa provável: vem dos erros reais do modelo nas 52 semanas de teste mais recentes (todos os estados
juntos), do 10º ao 90º percentil desses erros. Tendência: "sobe" se a previsão passa de +1%, "desce" se
fica abaixo de -1%, "fica parecido" no meio. Testamos também dar chances (%) de subir, ficar parecido e
cair, a partir dos mesmos erros: elas não foram melhores que usar a frequência de cada caso no passado
(erro de Brier), então o site mostra só a tendência e, na validação, o que aconteceu de fato cada vez que
o modelo apontou cada uma.

Validação honesta, como o site roda: o histórico é percorrido em blocos de 4 semanas; cada bloco é previsto
por um modelo treinado só com semanas cujo resultado já era conhecido antes do bloco. As primeiras 52
semanas de teste só servem para medir os erros que montam a faixa; as 104 seguintes (as mais recentes) são
as que aparecem no site. O atalho de comparação é "fica igual" (o preço daqui a 4 semanas é o de hoje), que
é difícil de bater: reajustes da Petrobras e mudanças de imposto são decisões anunciadas, sem aviso nos
dados.
"""

from __future__ import annotations

import logging

import numpy as np
import pandas as pd

from dadofacil import config

log = logging.getLogger(__name__)

HORIZONTE = 4  # semanas à frente
BLOCO = 4  # semanas por retreino na validação
SEMANAS_TESTE = 104
SEMANAS_ERROS = 52  # erros mais recentes que montam a faixa provável
SEMANAS_SERIE = 52
LIMIAR = 0.01  # variação de até 1% conta como "fica parecido"
PERCENTIS = (10, 90)
MAX_ATRASO_DIAS = 21  # petróleo ou dólar mais velhos que isso em relação ao preço: modelo sem eles
CLASSES = ["desce", "estavel", "sobe"]

VAR_PRECO = ["var1", "var4", "var12", "media4", "relativo"]
VAR_PETROLEO = ["brent4", "brent12", "defasagem", "dolar4"]

NOMES = {
    "AC": "Acre", "AL": "Alagoas", "AP": "Amapá", "AM": "Amazonas", "BA": "Bahia", "CE": "Ceará",
    "DF": "Distrito Federal", "ES": "Espírito Santo", "GO": "Goiás", "MA": "Maranhão", "MT": "Mato Grosso",
    "MS": "Mato Grosso do Sul", "MG": "Minas Gerais", "PA": "Pará", "PB": "Paraíba", "PR": "Paraná",
    "PE": "Pernambuco", "PI": "Piauí", "RJ": "Rio de Janeiro", "RN": "Rio Grande do Norte",
    "RS": "Rio Grande do Sul", "RO": "Rondônia", "RR": "Roraima", "SC": "Santa Catarina", "SP": "São Paulo",
    "SE": "Sergipe", "TO": "Tocantins",
}  # fmt: skip


# ---------- dados ----------
def carregar() -> tuple[pd.DataFrame, pd.Series | None, pd.Series | None]:
    """Preços semanais por estado (linhas = semana de início, colunas = UF), Brent e dólar diários."""
    pasta = config.CACHE_DIR / "combustiveis"
    arq = pasta / "semanal_gasolina.csv.gz"
    if not arq.exists():
        return pd.DataFrame(), None, None
    df = pd.read_csv(arq, parse_dates=["semana"])
    precos = df.pivot_table(index="semana", columns="uf", values="preco")

    def diaria(caminho):
        if not caminho.exists():
            return None
        s = pd.read_csv(caminho, parse_dates=["data"]).set_index("data")["valor"].astype(float).sort_index()
        return s if len(s) else None

    return precos, diaria(pasta / "brent.csv.gz"), diaria(config.CACHE_DIR / "economia" / "dolar.csv.gz")


def _semanal(diaria: pd.Series, semanas: pd.DatetimeIndex) -> pd.Series:
    """Média de domingo a sábado, com a data do domingo (igual à semana da ANP)."""
    s = diaria.resample("W-SAT").mean()
    s.index = s.index - pd.Timedelta(days=6)
    return s.reindex(semanas)


def montar(precos: pd.DataFrame, brent: pd.Series | None, dolar: pd.Series | None) -> tuple[pd.DataFrame, list[str]]:
    """Uma linha por estado e semana: as variáveis e o alvo (variação em log nas 4 semanas seguintes)."""
    semanas = pd.date_range(precos.index.min(), precos.index.max(), freq="W-SUN")
    p = precos.reindex(semanas)  # semanas sem pesquisa (ago-out/2020) ficam vazias
    lp = np.log(p)
    media = lp.mean(axis=1)

    usa_petroleo = brent is not None and dolar is not None
    if usa_petroleo:
        ultimo = semanas[-1]
        if min(brent.index.max(), dolar.index.max()) < ultimo - pd.Timedelta(days=MAX_ATRASO_DIAS):
            log.warning("Laboratório (gasolina): Brent ou dólar desatualizado, modelo sem petróleo")
            usa_petroleo = False
    if usa_petroleo:
        rs = (brent * dolar.reindex(brent.index).ffill(limit=5)).dropna()
        lb = np.log(_semanal(rs, semanas))
        ld = np.log(_semanal(dolar, semanas))
        gap = lb.rolling(4, min_periods=3).mean() - media
        petroleo = {
            "brent4": lb - lb.shift(4),
            "brent12": lb - lb.shift(12),
            "defasagem": gap - gap.rolling(104, min_periods=52).mean(),
            "dolar4": ld - ld.shift(4),
        }

    partes = []
    for uf in p.columns:
        lu = lp[uf]
        rel = lu - media
        d = pd.DataFrame(
            {
                "semana": semanas,
                "uf": uf,
                "preco": p[uf].to_numpy(),
                "var1": (lu - lu.shift(1)).to_numpy(),
                "var4": (lu - lu.shift(4)).to_numpy(),
                "var12": (lu - lu.shift(12)).to_numpy(),
                "media4": (media - media.shift(4)).to_numpy(),
                "relativo": (rel - rel.rolling(52, min_periods=26).mean()).to_numpy(),
                "alvo": (lu.shift(-HORIZONTE) - lu).to_numpy(),
            }
        )
        if usa_petroleo:
            for k, s in petroleo.items():
                d[k] = s.to_numpy()
        partes.append(d)
    variaveis = VAR_PRECO + (VAR_PETROLEO if usa_petroleo else [])
    df = pd.concat(partes, ignore_index=True).dropna(subset=["preco", *variaveis])
    return df.reset_index(drop=True), variaveis


# ---------- modelo ----------
def _novo_modelo():
    from sklearn.ensemble import HistGradientBoostingRegressor

    return HistGradientBoostingRegressor(
        loss="absolute_error", max_iter=300, learning_rate=0.03, max_depth=2, min_samples_leaf=100, random_state=0
    )


def _classe(v: np.ndarray) -> np.ndarray:
    return np.where(v > LIMIAR, 2, np.where(v < -LIMIAR, 0, 1))


def tendencia(variacao_log: float) -> str:
    return CLASSES[int(_classe(np.array([variacao_log]))[0])]


def avaliar(df: pd.DataFrame, variaveis: list[str]) -> tuple[dict, pd.DataFrame, np.ndarray]:
    """Origem móvel em blocos de 4 semanas. Devolve as medidas, as previsões de teste e os erros recentes."""
    com_alvo = df.dropna(subset=["alvo"])
    semanas = sorted(com_alvo["semana"].unique())
    total = SEMANAS_ERROS + SEMANAS_TESTE
    if len(semanas) < total + 104:
        raise RuntimeError("Poucas semanas com preço e petróleo para separar treino e teste")
    alvo_semanas = semanas[-total:]
    previsoes = []
    for i in range(0, total, BLOCO):
        bloco = alvo_semanas[i : i + BLOCO]
        # só treina com semanas cujo resultado (4 semanas depois) já era conhecido no início do bloco
        corte = bloco[0] - pd.Timedelta(weeks=HORIZONTE)
        treino = com_alvo[com_alvo["semana"] <= corte]
        teste = com_alvo[com_alvo["semana"].isin(bloco)]
        modelo = _novo_modelo().fit(treino[variaveis], treino["alvo"])
        previsoes.append(teste.assign(previsto=modelo.predict(teste[variaveis])))
    prev = pd.concat(previsoes, ignore_index=True)
    prev["erro"] = prev["alvo"] - prev["previsto"]

    inicio_teste = alvo_semanas[SEMANAS_ERROS]
    linhas = []
    # cada semana de teste usa só os erros das 52 semanas de teste anteriores a ela (já conhecidos)
    for semana, g in prev[prev["semana"] >= inicio_teste].groupby("semana"):
        conhecidos = prev[
            (prev["semana"] <= semana - pd.Timedelta(weeks=HORIZONTE))
            & (prev["semana"] > semana - pd.Timedelta(weeks=HORIZONTE + SEMANAS_ERROS))
        ]["erro"].to_numpy()
        lo, hi = np.percentile(conhecidos, PERCENTIS)
        for r in g.itertuples():
            linhas.append(
                {
                    "semana": semana,
                    "uf": r.uf,
                    "preco": r.preco,
                    "alvo": r.alvo,
                    "previsto": r.previsto,
                    "baixo": r.previsto + lo,
                    "alto": r.previsto + hi,
                }
            )
    teste = pd.DataFrame(linhas)
    real = teste["preco"] * np.exp(teste["alvo"])
    prev_rs = teste["preco"] * np.exp(teste["previsto"])
    y = _classe(teste["alvo"].to_numpy())
    disse = _classe(teste["previsto"].to_numpy())

    def contagem(mascara) -> dict:
        n = int(mascara.sum())
        cont = np.bincount(y[mascara], minlength=3)
        return {"n": n, **{c: round(float(v) / n * 100, 1) if n else None for c, v in zip(CLASSES, cont, strict=True)}}

    mudou = np.abs(teste["alvo"]) > LIMIAR
    acerto_direcao = (np.sign(teste["previsto"]) == np.sign(teste["alvo"]))[mudou]
    dentro = (teste["alvo"] >= teste["baixo"]) & (teste["alvo"] <= teste["alto"])
    validacao = {
        "semanas_teste": [teste["semana"].min().strftime("%Y-%m-%d"), teste["semana"].max().strftime("%Y-%m-%d")],
        "previsoes_teste": int(len(teste)),
        "erro_modelo_rs": round(float((prev_rs - real).abs().mean()), 3),
        "erro_fica_igual_rs": round(float((teste["preco"] - real).abs().mean()), 3),
        "erro_modelo_pct": round(float((teste["previsto"] - teste["alvo"]).abs().mean()) * 100, 2),
        "erro_fica_igual_pct": round(float(teste["alvo"].abs().mean()) * 100, 2),
        "acerto_direcao": round(float(acerto_direcao.mean()) * 100, 1),
        "semanas_com_mudanca": round(float(mudou.mean()) * 100, 1),
        "cobertura_faixa": round(float(dentro.mean()) * 100, 1),
        # o que aconteceu de fato (sobe/estável/desce, em %) cada vez que o modelo apontou cada tendência
        "quando_disse": {c: contagem(disse == i) for i, c in enumerate(CLASSES)},
        "geral": contagem(np.ones(len(y), dtype=bool)),
    }
    recentes = prev[prev["semana"] > prev["semana"].max() - pd.Timedelta(weeks=SEMANAS_ERROS)]["erro"].to_numpy()
    return validacao, teste, recentes


def _importancia(modelo, df: pd.DataFrame, variaveis: list[str]) -> dict[str, float]:
    """Quanto o erro (em %) aumenta ao embaralhar cada variável nas últimas 104 semanas (só para mostrar)."""
    recorte = df.dropna(subset=["alvo"])
    recorte = recorte[recorte["semana"] > recorte["semana"].max() - pd.Timedelta(weeks=SEMANAS_TESTE)]
    base = np.abs(modelo.predict(recorte[variaveis]) - recorte["alvo"]).mean()
    rng = np.random.default_rng(0)
    saida = {}
    for v in variaveis:
        x = recorte[variaveis].copy()
        x[v] = rng.permutation(x[v].to_numpy())
        saida[v] = round(float((np.abs(modelo.predict(x) - recorte["alvo"]).mean() - base) * 100), 3)
    return saida


def _sem(d: pd.Timestamp) -> str:
    return d.strftime("%Y-%m-%d")


def exportar_de(precos: pd.DataFrame, brent: pd.Series | None, dolar: pd.Series | None) -> dict[str, dict]:
    df, variaveis = montar(precos, brent, dolar)
    try:
        validacao, teste, erros = avaliar(df, variaveis)
    except RuntimeError as e:
        log.info("Laboratório (gasolina): %s", e)
        return {}
    treino = df.dropna(subset=["alvo"])
    modelo = _novo_modelo().fit(treino[variaveis], treino["alvo"])
    lo, hi = np.percentile(erros, PERCENTIS)

    ultima = df["semana"].max()
    agora = df[df["semana"] == ultima]
    centro = modelo.predict(agora[variaveis])
    estados = {}
    for (_, r), c in zip(agora.iterrows(), centro, strict=True):
        uf = r["uf"]
        if uf not in NOMES:
            continue
        hist = df[df["uf"] == uf].set_index("semana")["preco"]
        t = teste[teste["uf"] == uf].set_index("semana")
        serie = []
        for semana in pd.date_range(ultima - pd.Timedelta(weeks=SEMANAS_SERIE - 1), ultima, freq="W-SUN"):
            real = hist.get(semana)
            feita = semana - pd.Timedelta(weeks=HORIZONTE)  # previsão feita 4 semanas antes para esta semana
            if feita in t.index:
                b = t.loc[feita]
                pv = [round(float(b["preco"] * np.exp(b[k])), 3) for k in ("previsto", "baixo", "alto")]
            else:
                pv = [None, None, None]
            if real is None and pv[0] is None:
                continue
            serie.append([_sem(semana), None if real is None or pd.isna(real) else round(float(real), 3), *pv])
        preco = float(r["preco"])
        estados[uf] = {
            "nome": NOMES[uf],
            "atual": {"semana": _sem(ultima), "preco": round(preco, 3)},
            "previsao": {
                "semana": _sem(ultima + pd.Timedelta(weeks=HORIZONTE)),
                "variacao_pct": round(float(np.expm1(c)) * 100, 2),
                "preco": round(preco * float(np.exp(c)), 3),
                "baixo": round(preco * float(np.exp(c + lo)), 3),
                "alto": round(preco * float(np.exp(c + hi)), 3),
                "tendencia": tendencia(float(c)),
            },
            # sinais em % (para o "por que"): variação em 4 e 12 semanas e distância do normal do estado
            "sinais": {
                "var4_pct": round(float(np.expm1(r["var4"])) * 100, 2),
                "var12_pct": round(float(np.expm1(r["var12"])) * 100, 2),
                "relativo_pct": round(float(np.expm1(r["relativo"])) * 100, 2),
            },
            "serie": serie,  # [semana, preço real, previsto 4 semanas antes, faixa baixa, faixa alta]
        }

    sinais_brasil = {"media4_pct": round(float(np.expm1(agora["media4"].mean())) * 100, 2)}
    if "brent12" in variaveis:
        sinais_brasil |= {
            "brent4_pct": round(float(np.expm1(agora["brent4"].mean())) * 100, 1),
            "brent12_pct": round(float(np.expm1(agora["brent12"].mean())) * 100, 1),
            "dolar4_pct": round(float(np.expm1(agora["dolar4"].mean())) * 100, 1),
            "defasagem_pct": round(float(np.expm1(agora["defasagem"].mean())) * 100, 1),
        }
    log.info(
        "Laboratório (gasolina): erro R$ %.3f (fica igual R$ %.3f), sentido %.0f%%, faixa %.0f%%",
        validacao["erro_modelo_rs"],
        validacao["erro_fica_igual_rs"],
        validacao["acerto_direcao"],
        validacao["cobertura_faixa"],
    )
    return {
        "laboratorio/gasolina.json": {
            "data_ref": _sem(ultima),
            "modelo": "Árvores de decisão em sequência (HistGradientBoostingRegressor, scikit-learn), perda absoluta",
            "horizonte_semanas": HORIZONTE,
            "usa_petroleo": "brent12" in variaveis,
            "variaveis": variaveis,
            "importancia": _importancia(modelo, df, variaveis),
            "semanas": [_sem(treino["semana"].min()), _sem(ultima)],
            "linhas_treino": int(len(treino)),
            "faixa_pct": [round(float(np.expm1(lo)) * 100, 2), round(float(np.expm1(hi)) * 100, 2)],
            "sinais_brasil": sinais_brasil,
            "estados": estados,
            "validacao": validacao,
        }
    }


def exportar() -> dict[str, dict]:
    precos, brent, dolar = carregar()
    if precos.empty:
        log.info("Laboratório (gasolina): sem a série semanal da ANP no cache ainda")
        return {}
    return exportar_de(precos, brent, dolar)
