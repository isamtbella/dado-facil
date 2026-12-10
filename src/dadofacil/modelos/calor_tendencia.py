"""Laboratório: sua cidade está esquentando? Tendência da temperatura máxima nas capitais desde 1981.

Dados: a série diária do ERA5 (Open-Meteo) que a página "Calor" já coleta, só com anos completos.

Para cada capital, duas medidas por ano:
- a média da temperatura máxima do ano;
- os dias muito quentes para a época (máxima acima do percentil 90 do normal daquele dia do ano).

Tendência: regressão linear simples (mínimos quadrados) da medida contra o ano, em °C (ou dias) por
década, com o intervalo de 95% da inclinação (distribuição t). Para não depender só da reta, também o teste
de Mann-Kendall (tau de Kendall entre ano e medida), que não supõe linha reta nem distribuição normal:
p < 0,05 diz que uma alta (ou queda) tão consistente dificilmente apareceria por acaso.

Comparação direta, sem modelo: a média da máxima nos últimos 10 anos contra a de 1981 a 2010.

Ressalvas: o ERA5 é uma estimativa em grade de ~25 km, não o termômetro de uma rua; anos seguidos
não são totalmente independentes (El Niño, por exemplo), o que deixa o intervalo um pouco otimista; e a
cidade que cresce em volta do ponto também esquenta (ilha de calor), o que a grade capta só em parte.
"""

from __future__ import annotations

import logging

import numpy as np
from scipy import stats

log = logging.getLogger(__name__)

MIN_ANOS = 30
ANOS_RECENTES = 10
REFERENCIA = (1981, 2010)


def tendencia(anos: list[int], valores: list[float]) -> dict:
    """Inclinação por década com intervalo de 95% e o teste de Mann-Kendall."""
    x, y = np.asarray(anos, float), np.asarray(valores, float)
    reta = stats.linregress(x, y)
    t = stats.t.ppf(0.975, len(x) - 2)
    tau, p = stats.kendalltau(x, y)
    return {
        "por_decada": round(float(reta.slope) * 10, 2),
        "intervalo": [round(float(reta.slope + s * t * reta.stderr) * 10, 2) for s in (-1, 1)],
        "intercepto": round(float(reta.intercept), 4),
        "inclinacao_ano": round(float(reta.slope), 5),
        "mann_kendall_p": round(float(p), 4),
        "tau": round(float(tau), 3),
        "significativa": bool(p < 0.05 and (reta.slope - t * reta.stderr) * (reta.slope + t * reta.stderr) > 0),
    }


def capital(c: dict) -> dict | None:
    anos = [a for a in c["anos"] if a[1] is not None]
    if len(anos) < MIN_ANOS:
        return None
    ano = [a[0] for a in anos]
    media = [a[1] for a in anos]
    saida = {
        "geocode": c["geocode"],
        "capital": c["capital"],
        "uf": c["uf"],
        "anos": [ano[0], ano[-1]],
        "serie": [[a, m] for a, m in zip(ano, media, strict=True)],
        "media_maxima": tendencia(ano, media),
    }
    quentes = [a for a in anos if a[3] is not None]
    if len(quentes) >= MIN_ANOS:
        saida["serie_quentes"] = [[a[0], a[3]] for a in quentes]
        saida["dias_quentes"] = tendencia([a[0] for a in quentes], [a[3] for a in quentes])
    referencia = [m for a, m in zip(ano, media, strict=True) if REFERENCIA[0] <= a <= REFERENCIA[1]]
    recentes = media[-ANOS_RECENTES:]
    if len(referencia) >= 25:
        saida["diferenca_recente"] = {
            "referencia": list(REFERENCIA),
            "recentes": [ano[-ANOS_RECENTES], ano[-1]],
            "graus": round(float(np.mean(recentes) - np.mean(referencia)), 2),
        }
    return saida


def exportar_de(calor: dict) -> dict[str, dict]:
    capitais = [r for c in calor.get("capitais", []) if (r := capital(c))]
    if not capitais:
        log.info("Laboratório (calor): ainda sem %d anos completos de histórico", MIN_ANOS)
        return {}
    sig = sum(c["media_maxima"]["significativa"] and c["media_maxima"]["por_decada"] > 0 for c in capitais)
    log.info("Laboratório (calor): %d de %d capitais com alta significativa da máxima", sig, len(capitais))
    return {
        "laboratorio/calor.json": {
            "data_ref": calor["data_ref"],
            "modelo": "Regressão linear (SciPy) e teste de Mann-Kendall, por capital",
            "min_anos": MIN_ANOS,
            "capitais_com_alta": sig,
            "capitais": capitais,
        }
    }


def exportar(con) -> dict[str, dict]:
    from dadofacil import calor

    return exportar_de(calor.exportar(con)["calor/capitais.json"])
