"""Coletor de qualidade do ar (fumaça): material particulado fino (PM2.5) nas 27 capitais.

Fonte: modelo global do CAMS (Copernicus Atmosphere Monitoring Service, União Europeia), o mesmo tipo
de estimativa usada pelo SISAM do INPE, acessado pela API aberta do Open-Meteo (sem cadastro).
Os dados globais existem desde agosto de 2022. São estimativas de modelo (grade de ~45 km), não
medições de estação: servem para ver padrões, como a fumaça das queimadas, e não o ar de uma rua.

Para cada capital, guarda a média diária de PM2.5 dos últimos ~13 meses.
"""

from __future__ import annotations

import json
import logging
import time
import urllib.parse
from datetime import date, timedelta

import pandas as pd

from dadofacil.coletores.infodengue import capitais
from dadofacil.http import abrir_insistindo

log = logging.getLogger(__name__)

API = "https://air-quality-api.open-meteo.com/v1/air-quality"
DIAS = 400
COLUNAS = ["geocode", "data", "pm25"]


def medias_diarias(resposta: dict) -> pd.DataFrame:
    """Média diária a partir das horas (horário de Brasília)."""
    horas = resposta.get("hourly", {})
    df = pd.DataFrame({"hora": horas.get("time", []), "pm25": horas.get("pm2_5", [])})
    df["pm25"] = pd.to_numeric(df["pm25"], errors="coerce")
    df = df.dropna(subset=["pm25"])
    if df.empty:
        return pd.DataFrame(columns=["data", "pm25"])
    df["data"] = df["hora"].str.slice(0, 10)
    contagem = df.groupby("data")["pm25"].agg(["mean", "size"])
    contagem = contagem[contagem["size"] >= 6]  # dia com poucas horas de dado não entra
    return contagem["mean"].round(1).rename("pm25").reset_index()


def coletar(hoje: date | None = None) -> pd.DataFrame:
    hoje = hoje or date.today()
    inicio = max(hoje - timedelta(days=DIAS), date(2022, 8, 1))
    partes, falhas = [], []
    for cap in capitais():
        params = {
            "latitude": cap["lat"],
            "longitude": cap["lon"],
            "hourly": "pm2_5",
            "domains": "cams_global",
            "timezone": "America/Sao_Paulo",
            "start_date": inicio.isoformat(),
            "end_date": (hoje - timedelta(days=1)).isoformat(),
        }
        try:
            resposta = json.loads(abrir_insistindo(f"{API}?{urllib.parse.urlencode(params)}"))
            partes.append(medias_diarias(resposta).assign(geocode=cap["geocode"]))
        except (OSError, ValueError) as e:
            falhas.append(cap["capital"])
            log.warning("Sem dados de ar para %s: %s", cap["capital"], e)
        time.sleep(1)
    if len(falhas) > 5:
        raise RuntimeError(f"Qualidade do ar falhou em {len(falhas)} capitais: {', '.join(falhas)}")
    df = pd.concat(partes, ignore_index=True)
    log.info("Qualidade do ar: %d dias-capital até %s", len(df), df["data"].max())
    return df[COLUNAS]
