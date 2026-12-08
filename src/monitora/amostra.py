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


# ---------------------------------------------------------------------------------------------
# Queimadas: focos FICTÍCIOS por mês, UF e município, no formato que o coletor do INPE produz
# ---------------------------------------------------------------------------------------------

HOJE_QUEIMADAS = date(2026, 11, 20)  # "hoje" do exemplo: outubro fechado, novembro em andamento

# peso relativo de cada UF no exemplo (maior no arco do desmatamento e no Cerrado)
PESO_UF = {
    "PA": 9, "MT": 9, "AM": 6, "MA": 6, "TO": 5, "RO": 5, "AC": 3, "PI": 3, "BA": 3, "MS": 3,
    "RR": 2, "GO": 2, "MG": 2, "AP": 1, "CE": 1, "SP": 1, "PR": 1, "RS": 1, "SC": 0.5, "PE": 0.5,
    "PB": 0.3, "RN": 0.3, "AL": 0.2, "SE": 0.2, "ES": 0.2, "RJ": 0.2, "DF": 0.1,
}  # fmt: skip
# sazonalidade: quase nada no início do ano, pico em agosto/setembro
SAZONAL = [0.02, 0.02, 0.02, 0.03, 0.05, 0.08, 0.2, 0.55, 0.75, 0.4, 0.12, 0.04]


def gerar_queimadas(seed: int = 7, hoje: date = HOJE_QUEIMADAS, anos: int = 10) -> pd.DataFrame:
    rnd = random.Random(seed)
    linhas = []
    for ano in range(hoje.year - anos, hoje.year + 1):
        fator_ano = rnd.uniform(0.6, 1.5)
        ultimo_mes = 12 if ano < hoje.year else hoje.month
        for mes in range(1, ultimo_mes + 1):
            parcial = ano == hoje.year and mes == hoje.month
            for uf, peso in PESO_UF.items():
                total = peso * 900 * SAZONAL[mes - 1] * fator_ano * rnd.uniform(0.7, 1.3)
                if parcial:
                    total *= hoje.day / 30
                for k in range(1, 13):  # 12 municípios fictícios por UF, com pesos decrescentes
                    focos = int(total * (0.35 / k) * rnd.uniform(0.6, 1.4))
                    if focos > 0:
                        linhas.append(
                            {
                                "mes": f"{ano}-{mes:02d}",
                                "uf": uf,
                                "municipio": f"MUNICÍPIO EXEMPLO {k}",
                                "focos": focos,
                                "fechado": not parcial,
                            }
                        )
    return pd.DataFrame(linhas)
