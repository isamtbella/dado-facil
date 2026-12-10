"""Laboratório: a temperatura da sua cidade está mudando? Tendência nas capitais desde 1981.

Dados: a série diária do ERA5 (Open-Meteo) que a página "Calor" já coleta, só com anos completos.

Para cada capital, quatro medidas por ano:
- a média da temperatura máxima (os dias) e a da mínima (as noites);
- os dias muito quentes para a época (máxima acima do percentil 90 do normal daquele dia do ano);
- as noites muito frias para a época (mínima abaixo do percentil 10).
A conta vale nos dois sentidos: se a cidade estiver esfriando, a inclinação sai negativa.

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


def _serie(anos: list[list], indice: int) -> tuple[list[int], list[float]]:
    pares = [(a[0], a[indice]) for a in anos if len(a) > indice and a[indice] is not None]
    return [p[0] for p in pares], [p[1] for p in pares]


def capital(c: dict) -> dict | None:
    """Tendência da máxima (calor), da mínima (noites) e dos dias muito quentes e noites muito frias."""
    ano, media = _serie(c["anos"], 1)
    if len(ano) < MIN_ANOS:
        return None
    saida = {"geocode": c["geocode"], "capital": c["capital"], "uf": c["uf"], "anos": [ano[0], ano[-1]]}
    # nome -> posição em "anos": [ano, média da máxima, dias >= 35, dias muito quentes, média da mínima, noites frias]
    for nome, indice in (("media_maxima", 1), ("dias_quentes", 3), ("media_minima", 4), ("noites_frias", 5)):
        x, y = _serie(c["anos"], indice)
        if len(x) < MIN_ANOS:
            continue
        saida[nome] = {**tendencia(x, y), "serie": [[a, v] for a, v in zip(x, y, strict=True)]}
        referencia = [v for a, v in zip(x, y, strict=True) if REFERENCIA[0] <= a <= REFERENCIA[1]]
        if nome.startswith("media") and len(referencia) >= 25:
            saida[nome]["diferenca_recente"] = {
                "referencia": list(REFERENCIA),
                "recentes": [x[-ANOS_RECENTES], x[-1]],
                "graus": round(float(np.mean(y[-ANOS_RECENTES:]) - np.mean(referencia)), 2),
            }
    return saida


def exportar_de(calor: dict) -> dict[str, dict]:
    capitais = [r for c in calor.get("capitais", []) if (r := capital(c))]
    if not capitais:
        log.info("Laboratório (calor): ainda sem %d anos completos de histórico", MIN_ANOS)
        return {}
    sig = sum(c["media_maxima"]["significativa"] and c["media_maxima"]["por_decada"] > 0 for c in capitais)
    sig_min = sum(
        c.get("media_minima", {}).get("significativa", False) and c["media_minima"]["por_decada"] > 0 for c in capitais
    )
    log.info("Laboratório (temperatura): %d de %d capitais com alta clara da máxima", sig, len(capitais))
    return {
        "laboratorio/calor.json": {
            "data_ref": calor["data_ref"],
            "modelo": "Regressão linear (SciPy) e teste de Mann-Kendall, por capital",
            "min_anos": MIN_ANOS,
            "capitais_com_alta": sig,
            "capitais_com_alta_minima": sig_min,
            "capitais": capitais,
        }
    }


def exportar(con) -> dict[str, dict]:
    from dadofacil import calor

    return exportar_de(calor.exportar(con)["calor/capitais.json"])
