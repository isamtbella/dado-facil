"""Gera dados de exemplo FICTÍCIOS no formato da API do InfoDengue, para rodar sem internet e para testes.

Curvas sazonais sintéticas (pico no 1º semestre, como é típico da dengue no Brasil), com
intensidade diferente por capital. Os números NÃO representam a realidade.
"""

from __future__ import annotations

import math
import random
from datetime import date, datetime, timedelta

import pandas as pd

from monitora.coletores.infodengue import capitais

INICIO = date(2025, 1, 5)  # domingo: início da semana epidemiológica 2025-01
SEMANAS = 96
LIMIAR_EPIDEMICO = 300.0  # casos por 100 mil hab. na semana (só para o exemplo)


def _semana_epi(d: date) -> int:
    # aproximação suficiente para o exemplo: semanas de domingo a sábado contadas a partir de INICIO
    n = (d - INICIO).days // 7
    ano = 2025 + n // 52
    return ano * 100 + (n % 52) + 1


def gerar(seed: int = 42) -> pd.DataFrame:
    rnd = random.Random(seed)
    linhas = []
    for i, cap in enumerate(capitais()):
        pop = rnd.randint(300_000, 3_000_000)
        intensidade = rnd.uniform(0.2, 2.2)
        defasagem = rnd.randint(0, 51)  # fase sazonal variada: no exemplo, cada capital num momento
        for doenca, fator in (("dengue", 1.0), ("chikungunya", 0.15)):
            for s in range(SEMANAS):
                d = INICIO + timedelta(weeks=s)
                sazonal = max(0.0, math.sin(2 * math.pi * ((s + defasagem) % 52) / 52 - 0.3))
                inc = (4 + 260 * intensidade * sazonal**3) * fator * rnd.uniform(0.85, 1.15)
                # última capital: surto recente, para exercitar alerta e tendência de alta
                if i == len(capitais()) - 1 and doenca == "dengue" and s >= SEMANAS - 5:
                    inc = max(inc, 40) * (1 + 1.4 * (s - (SEMANAS - 6)))
                casos_est = round(inc * pop / 100_000, 1)
                nivel = 4 if inc >= LIMIAR_EPIDEMICO else 3 if inc >= 100 else 2 if sazonal > 0.15 else 1
                linhas.append(
                    {
                        "data_iniSE": int(datetime(d.year, d.month, d.day).timestamp() * 1000),
                        "SE": _semana_epi(d),
                        "casos_est": casos_est,
                        "casos": int(casos_est * rnd.uniform(0.8, 1.0)),
                        "p_inc100k": round(inc, 2),
                        "nivel": nivel,
                        "Rt": round(rnd.uniform(0.7, 1.4), 2),
                        "pop": pop,
                        "receptivo": int(sazonal > 0.15),
                        "transmissao": int(nivel >= 3),
                        "geocode": cap["geocode"],
                        "doenca": doenca,
                    }
                )
    return pd.DataFrame(linhas)
