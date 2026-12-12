"""Laboratório: quanto o rio vai subir ou descer em 7 e 14 dias, em cada estação da página de rios.

Dados: as mesmas séries da ANA da página "Nível dos rios" (histórico diário dos últimos anos + telemetria
dos últimos 30 dias), já juntadas por estação.

Para cada estação e cada antecedência (7 e 14 dias) há uma regressão linear (ridge) própria, que prevê a
VARIAÇÃO do nível e usa só o que se sabe no dia:
- quanto o rio subiu ou desceu em 1, 3, 7 e 14 dias;
- o que o rio costuma fazer nesta época (mediana da variação nos anos anteriores, no mesmo dia do ano);
- onde o nível está em relação ao normal da época (acima ou abaixo da mediana, e dentro da faixa p10–p90);
- época do ano (seno e cosseno);
- nas estações com rios acima monitorados (Porto Velho), quanto eles subiram em 3 e 7 dias: a água que
  passa por Guajará-Mirim e Nova Mamoré chega a Porto Velho dias depois.
Tudo dividido pela variação semanal típica da estação, para o mesmo modelo servir a rios grandes e pequenos.

Faixa provável: percentis 5 e 95 dos erros do modelo no treino; a cobertura real é medida no teste.

Validação honesta, ano a ano: para cada um dos últimos anos com dados, o modelo é treinado só com os anos
anteriores e prevê todos os dias daquele ano. O erro médio (cm) é comparado com três atalhos:
"fica igual", "segue a tendência da última semana" e "faz o que costuma fazer nesta época".
Uma estação só ganha previsão publicada se o modelo erra pelo menos 10% menos que "fica igual" e que
"segue a tendência", e não erra mais que "o que costuma fazer", em pelo menos 3 anos de teste.
"""

from __future__ import annotations

import logging

import numpy as np
import pandas as pd

log = logging.getLogger(__name__)

HORIZONTES = (7, 14)
DIAS = (1, 3, 7, 14)
ANOS_TESTE = 6
MIN_ANOS_TREINO = 3
MAX_ANOS_TREINO = 15  # o histórico pode ir até 1990; o modelo aprende com o rio dos anos mais recentes
MIN_DIAS_ANO = 200  # um ano só conta se tiver pelo menos tantos dias medidos
MIN_TESTES = 3
GANHO_MINIMO = 0.10
LACUNA_MAX = 3  # dias seguidos sem medida que ainda são completados por interpolação
DIAS_RECENTES = 60
PERCENTIS = (5, 95)
ALPHA = 1.0
# estação -> estações rio acima (código), na ordem do rio
RIOS_ACIMA = {15400000: (15318000, 15250001, 15200010)}


def diaria(serie: pd.DataFrame) -> pd.Series:
    """(data, cota) -> série diária, com lacunas curtas completadas."""
    s = serie.set_index("data")["cota"].astype(float).sort_index()
    s = s[~s.index.duplicated(keep="last")].asfreq("D")
    return s.interpolate(limit=LACUNA_MAX, limit_area="inside")


def anos_validos(d: pd.Series) -> list[int]:
    contagem = d.notna().groupby(d.index.year).sum()
    return [int(a) for a, n in contagem.items() if n >= MIN_DIAS_ANO]


def _suave(valores: pd.Series) -> np.ndarray:
    """Média móvel de 15 dias, circular (31/12 encosta em 1/1)."""
    v = valores.reindex(range(1, 367))
    estendido = pd.concat([v.iloc[-15:], v, v.iloc[:15]])
    return estendido.rolling(15, center=True, min_periods=5).mean().iloc[15:-15].to_numpy()


def epoca(d: pd.Series, anos: list[int], h: int) -> dict[str, np.ndarray]:
    """Por dia do ano (índice 0 a 365), só com os anos dados: mediana, p10 e p90 do nível e mediana da
    variação em h dias."""
    futuro = d.shift(-h)
    # a variação só conta se o dia de chegada também está nos anos dados (senão olharia o ano de teste)
    futuro[~(d.index + pd.Timedelta(days=h)).year.isin(anos)] = np.nan
    x = pd.DataFrame({"c": d, "f": futuro - d})
    x = x[x.index.year.isin(anos)]
    dia = x.index.dayofyear
    g = x["c"].groupby(dia)
    return {
        "mediana": _suave(g.median()),
        "p10": _suave(g.quantile(0.1)),
        "p90": _suave(g.quantile(0.9)),
        "variacao": _suave(x["f"].groupby(dia).median()),
    }


def escala(d: pd.Series, anos: list[int]) -> float:
    """Variação semanal típica da estação (cm), para pôr todas na mesma escala."""
    variacao = (d.shift(-7) - d)[(d.index + pd.Timedelta(days=7)).year.isin(anos) & d.index.year.isin(anos)]
    valor = float(variacao.abs().median())
    return valor if valor > 0 and np.isfinite(valor) else 1.0


def variaveis(d: pd.Series, h: int, anos: list[int], acima: list[pd.Series] | None = None):
    """Tabela de variáveis (uma linha por dia), alvo (variação em h dias, na escala) e escala."""
    ep = epoca(d, anos, h)
    esc = escala(d, anos)
    i = d.index.dayofyear.to_numpy() - 1
    X = pd.DataFrame(index=d.index)
    for k in DIAS:
        X[f"d{k}"] = (d - d.shift(k)) / esc
    X["anomalia"] = (d.to_numpy() - ep["mediana"][i]) / esc
    X["posicao"] = (d.to_numpy() - ep["p10"][i]) / np.maximum(ep["p90"][i] - ep["p10"][i], 1.0)
    X["epoca"] = ep["variacao"][i] / esc
    X["sen"] = np.sin(2 * np.pi * i / 366)
    X["cos"] = np.cos(2 * np.pi * i / 366)
    for n, u in enumerate(acima or []):
        u = u.reindex(d.index)
        for k in (3, 7):
            X[f"acima{n}_d{k}"] = (u - u.shift(k)) / esc
    y = (d.shift(-h) - d) / esc
    return X, y, esc


def _treinar(X: pd.DataFrame, y: pd.Series):
    from sklearn.linear_model import Ridge

    ok = X.notna().all(axis=1) & y.notna()
    if ok.sum() < 300:
        return None
    modelo = Ridge(alpha=ALPHA).fit(X[ok].to_numpy(float), y[ok].to_numpy(float))
    erros = y[ok].to_numpy(float) - modelo.predict(X[ok].to_numpy(float))
    modelo.faixa_ = tuple(float(np.percentile(erros, p)) for p in PERCENTIS)
    modelo.colunas_ = list(X.columns)
    # a previsão não sai da maior subida/descida vista no treino: dados estranhos (saltos de régua,
    # telemetria com erro) faziam a reta extrapolar dezenas de metros
    modelo.limites_ = (float(y[ok].min()), float(y[ok].max()))
    return modelo


class Previsor:
    """Dois modelos: com os rios acima (quando há) e sem eles; usa o primeiro quando os dados dos rios acima
    estão completos no dia."""

    def __init__(self, d, h, anos, acima, ate: pd.Timestamp | None = None):
        self.X, self.y, self.escala = variaveis(d, h, anos, acima)
        self.base = [c for c in self.X.columns if not c.startswith("acima")]
        treino = self.X.index.year.isin(anos) | (self.X.index.year > max(anos))  # sem os anos velhos demais
        if ate is not None:
            treino &= self.X.index + pd.Timedelta(days=h) < ate
        self.sem = _treinar(self.X.loc[treino, self.base], self.y[treino])
        extras = [c for c in self.X.columns if c.startswith("acima")]
        self.com = _treinar(self.X.loc[treino], self.y[treino]) if extras else None

    def prever(self, linhas: pd.Index) -> pd.DataFrame:
        """Variação prevista (cm) e faixa, para as datas pedidas que têm as variáveis completas."""
        saida = pd.DataFrame(index=linhas, columns=["previsto", "baixo", "alto", "acima"], dtype=float)
        if self.sem is None:
            return saida.dropna()
        X = self.X.loc[linhas]
        usar_com = X.notna().all(axis=1) if self.com is not None else pd.Series(False, index=linhas)
        for modelo, linhas_m in ((self.com, usar_com), (self.sem, ~usar_com & X[self.base].notna().all(axis=1))):
            if modelo is None or not linhas_m.any():
                continue
            p = np.clip(modelo.predict(X.loc[linhas_m, modelo.colunas_].to_numpy(float)), *modelo.limites_)
            saida.loc[linhas_m[linhas_m].index, "previsto"] = p * self.escala
            saida.loc[linhas_m[linhas_m].index, "baixo"] = (p + modelo.faixa_[0]) * self.escala
            saida.loc[linhas_m[linhas_m].index, "alto"] = (p + modelo.faixa_[1]) * self.escala
            saida.loc[linhas_m[linhas_m].index, "acima"] = float(modelo is self.com)
        return saida.dropna(subset=["previsto"])


def validar(d: pd.Series, h: int, acima: list[pd.Series] | None) -> dict | None:
    """Teste ano a ano. Devolve os erros médios (cm) do modelo e dos atalhos, e a cobertura da faixa."""
    anos = anos_validos(d)
    linhas = []
    for ano in anos[-ANOS_TESTE:]:
        anteriores = [a for a in anos if a < ano][-MAX_ANOS_TREINO:]
        if len(anteriores) < MIN_ANOS_TREINO:
            continue
        prev = Previsor(d, h, anteriores, acima, ate=pd.Timestamp(f"{ano}-01-01"))
        alvo = prev.y[(prev.y.index.year == ano) & prev.y.notna()]
        p = prev.prever(alvo.index)
        if len(p) < 60:
            continue
        real = alvo.loc[p.index] * prev.escala
        X = prev.X.loc[p.index]
        linhas.append(
            {
                "ano": ano,
                "dias": len(p),
                "modelo": float((p["previsto"] - real).abs().mean()),
                "fica_igual": float(real.abs().mean()),
                "tendencia": float((X["d7"] * prev.escala * h / 7 - real).abs().mean()),
                "epoca": float((X["epoca"] * prev.escala - real).abs().mean()),
                "cobertura": float(((real >= p["baixo"]) & (real <= p["alto"])).mean()),
            }
        )
    if not linhas:
        return None
    t = pd.DataFrame(linhas)
    erros = {c: round(float(t[c].mean()), 1) for c in ("modelo", "fica_igual", "tendencia", "epoca")}
    publica = (
        len(t) >= MIN_TESTES
        and erros["modelo"] <= (1 - GANHO_MINIMO) * erros["fica_igual"]
        and erros["modelo"] <= (1 - GANHO_MINIMO) * erros["tendencia"]
        and erros["modelo"] <= erros["epoca"]
    )
    return {
        "anos": [int(t["ano"].min()), int(t["ano"].max())],
        "anos_teste": len(t),
        "dias": int(t["dias"].sum()),
        "erro_cm": erros,
        "cobertura": round(float(np.average(t["cobertura"], weights=t["dias"])) * 100, 1),
        "publica": bool(publica),
    }


def prever_hoje(d: pd.Series, h: int, acima: list[pd.Series] | None, data_ref: pd.Timestamp) -> dict | None:
    anos = anos_validos(d)
    if len(anos) < MIN_ANOS_TREINO:
        return None
    ultimo = d.last_valid_index()
    if ultimo is None or (data_ref - ultimo).days > 10:
        return None
    prev = Previsor(d, h, anos[-MAX_ANOS_TREINO:], acima)
    p = prev.prever(pd.Index([ultimo]))
    if p.empty:
        return None
    r, nivel = p.iloc[0], float(d.loc[ultimo])
    return {
        "data": (ultimo + pd.Timedelta(days=h)).date().isoformat(),
        "nivel": _m(nivel + r["previsto"]),
        "baixo": _m(nivel + r["baixo"]),
        "alto": _m(nivel + r["alto"]),
        "variacao_cm": round(float(r["previsto"])),
        "com_rios_acima": bool(r["acima"]),
    }


def _m(cm: float) -> float:
    return round(float(cm) / 100, 2)


def exportar_de(meta: pd.DataFrame, series: dict[int, pd.DataFrame]) -> dict[str, dict]:
    """meta: codigo, uf, rio, municipio, capital (uma linha por estação); series: codigo -> (data, cota)."""
    from dadofacil.coletores.cnes_ubs import titulo

    diarias = {int(c): diaria(s) for c, s in series.items() if len(s)}
    if not diarias:
        return {}
    data_ref = max(d.last_valid_index() for d in diarias.values())
    nomes = {int(m["codigo"]): m for m in meta.to_dict("records")}
    estacoes, resumo = {}, {h: [] for h in HORIZONTES}
    for m in meta.to_dict("records"):
        codigo = int(m["codigo"])
        d = diarias.get(codigo)
        if d is None or len(anos_validos(d)) < MIN_ANOS_TREINO + 1:
            continue
        acima_cod = [u for u in RIOS_ACIMA.get(codigo, ()) if u in diarias]
        acima = [diarias[u] for u in acima_cod] or None
        previsoes, validacoes = {}, {}
        for h in HORIZONTES:
            v = validar(d, h, acima)
            validacoes[str(h)] = v
            if v:
                resumo[h].append(v)
            previsoes[str(h)] = prever_hoje(d, h, acima, data_ref) if v and v["publica"] else None
        recentes = d.dropna().loc[d.last_valid_index() - pd.Timedelta(days=DIAS_RECENTES) :]
        estacoes[str(codigo)] = {
            "uf": m["uf"],
            "rio": titulo(m.get("rio") or ""),
            "municipio": titulo(m.get("municipio") or ""),
            "capital": bool(m.get("capital")),
            "ultimo": {"data": recentes.index[-1].date().isoformat(), "nivel": _m(recentes.iloc[-1])},
            "recentes": [[i.date().isoformat(), _m(c)] for i, c in recentes.items()],
            "rios_acima": [
                f"{titulo(nomes[u].get('rio') or '')} em {titulo(nomes[u].get('municipio') or '')}" for u in acima_cod
            ]
            or None,
            "previsao": previsoes,
            "validacao": validacoes,
        }
    if not estacoes:
        return {}
    geral = {}
    for h in HORIZONTES:
        vs = resumo[h]
        if not vs:
            continue
        chaves = ("modelo", "fica_igual", "tendencia", "epoca")
        # mediana entre as estações: umas poucas estações com dados estranhos não dominam o número
        tipico = {k: float(np.median([v["erro_cm"][k] for v in vs])) for k in chaves}
        geral[str(h)] = {
            "estacoes": len(vs),
            "publicadas": sum(v["publica"] for v in vs),
            "erro_tipico_cm": {k: round(x, 1) for k, x in tipico.items()},
            "cobertura": round(float(np.mean([v["cobertura"] for v in vs])), 1),
        }
    g7 = geral.get("7", {})
    if g7:
        log.info(
            "Laboratório (rios): %d de %d estações com previsão de 7 dias; erro %.0f cm (fica igual %.0f cm)",
            g7["publicadas"], g7["estacoes"], g7["erro_tipico_cm"]["modelo"], g7["erro_tipico_cm"]["fica_igual"],
        )  # fmt: skip
    return {
        "laboratorio/rios.json": {
            "data_ref": data_ref.date().isoformat(),
            "modelo": "Regressão linear com regularização (ridge, scikit-learn), uma por estação e antecedência",
            "horizontes": list(HORIZONTES),
            "criterio": {"ganho_minimo": GANHO_MINIMO, "min_anos_teste": MIN_TESTES, "percentis_faixa": PERCENTIS},
            "validacao": geral,
            "estacoes": estacoes,
        }
    }


def exportar(con) -> dict[str, dict]:
    from dadofacil import rios

    meta = con.execute("select * from staging.stg_rios_estacoes order by uf, ordem").df()
    niveis = con.execute("select codigo, data, cota, fonte from staging.stg_rios_niveis").df()
    if meta.empty or niveis.empty:
        return {}
    niveis["data"] = pd.to_datetime(niveis["data"])
    series = {}
    for codigo, grupo in niveis.groupby("codigo"):
        serie, regua_diferente = rios.juntar(grupo)
        if not regua_diferente:  # telemetria numa régua diferente do histórico: não dá para treinar
            series[int(codigo)] = serie
    return exportar_de(meta, series)
