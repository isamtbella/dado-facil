"""Coletor do InfoDengue (Fiocruz/FGV): situação semanal de dengue e chikungunya por município.

API pública, um município por requisição:
    GET https://info.dengue.mat.br/api/alertcity
        ?geocode=<IBGE 7 dígitos>&disease=dengue|chikungunya|zika&format=json
        &ew_start=<semana>&ew_end=<semana>&ey_start=<ano>&ey_end=<ano>

Campos usados da resposta: data_iniSE, SE, casos_est, casos, p_inc100k, nivel, Rt, pop,
receptivo, transmissao. Para todos os municípios de um estado de uma vez existe a API
Mosqlimate (exige chave): ver README.
"""

from __future__ import annotations

import csv
import json
import logging
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import date

import pandas as pd

from dadofacil import config

log = logging.getLogger(__name__)

API = "https://info.dengue.mat.br/api/alertcity"
PAUSA = 1.0  # segundos entre requisições: o InfoDengue é um serviço público e gratuito
CAMPOS = [
    "data_iniSE", "SE", "casos_est", "casos", "p_inc100k", "nivel", "Rt", "pop",
    "receptivo", "transmissao",
]  # fmt: skip


def capitais() -> list[dict]:
    with open(config.SEEDS_DIR / "capitais.csv", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def _get_json(params: dict) -> list[dict]:
    url = f"{API}?{urllib.parse.urlencode(params)}"
    req = urllib.request.Request(url, headers={"User-Agent": config.USER_AGENT, "Accept": "application/json"})
    for tentativa in range(3):
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                return json.load(r)
        except OSError as e:
            erro_do_cliente = isinstance(e, urllib.error.HTTPError) and e.code < 500
            if erro_do_cliente or tentativa == 2:
                raise
            log.warning("Falha em %s (%s), tentando de novo...", url, e)
            time.sleep(3 * (tentativa + 1))
    raise RuntimeError("inalcançável")


def coletar_municipio(geocode: str, doenca: str, hoje: date | None = None) -> pd.DataFrame:
    hoje = hoje or date.today()
    params = {
        "geocode": geocode,
        "disease": doenca,
        "format": "json",
        "ew_start": 1,
        "ew_end": 53,
        "ey_start": hoje.year - config.ANOS_HISTORICO + 1,
        "ey_end": hoje.year,
    }
    df = pd.DataFrame(_get_json(params))
    if df.empty:
        return df
    df = df[[c for c in CAMPOS if c in df.columns]].copy()
    df["geocode"] = geocode
    df["doenca"] = doenca
    return df


def coletar() -> pd.DataFrame:
    """Todas as capitais x doenças configuradas. Uma falha isolada não derruba a coleta."""
    partes, falhas = [], []
    for cap in capitais():
        for doenca in config.DOENCAS:
            try:
                partes.append(coletar_municipio(cap["geocode"], doenca))
            except OSError as e:
                falhas.append(f"{cap['capital']}/{doenca}")
                log.warning("Sem dados para %s/%s: %s", cap["capital"], doenca, e)
            time.sleep(PAUSA)
    if falhas:
        log.warning("Coleta incompleta (%d falhas): %s", len(falhas), ", ".join(falhas))
    total = len(capitais()) * len(config.DOENCAS)
    if len(falhas) > total * 0.25:
        # Melhor não publicar nada do que publicar um retrato muito incompleto
        raise RuntimeError(f"Coleta falhou em {len(falhas)} de {total} consultas ao InfoDengue")
    df = pd.concat(partes, ignore_index=True)
    log.info("InfoDengue: %d linhas (%d capitais x %d doenças)", len(df), len(capitais()), len(config.DOENCAS))
    return df
