"""Coletor de temperatura (calor) nas 27 capitais, pela API aberta do Open-Meteo (sem cadastro).

Duas séries por capital, por dia:
- histórico (fonte "era5"): reanálise ERA5 do Copernicus (União Europeia), desde 1981. É uma estimativa
  numa grade de ~25 km, feita com medições de estações, satélites e balões: boa para comparar anos e
  épocas, mas suaviza um pouco os extremos de um ponto da cidade. Sai com ~5 dias de atraso.
- previsão (fonte "previsao"): os próximos 7 dias e os últimos 60, do modelo de previsão do Open-Meteo.
  Os dias passados servem para corrigir a diferença entre o modelo de previsão e o ERA5 (ver calor.py).

Variáveis: temperatura máxima e mínima do dia e sensação térmica máxima (que junta calor, umidade e vento).

O Open-Meteo conta cada 14 dias de dados como uma chamada da cota gratuita. Por isso o histórico fica em
cache (um arquivo por capital e ano, em data/cache/calor) e os anos antigos entram aos poucos:
ANOS_POR_VEZ anos por capital a cada execução, do mais recente para o mais antigo, até ANO_INICIO.
O ano corrente também fica em cache (data/cache/calor/parcial): cada execução pede só as últimas semanas.
"""

from __future__ import annotations

import json
import logging
import time
import urllib.parse
from datetime import date, timedelta
from pathlib import Path

import pandas as pd

from dadofacil import config, serie_cache
from dadofacil.coletores.infodengue import capitais
from dadofacil.http import abrir_insistindo

log = logging.getLogger(__name__)

ARQUIVO = "https://archive-api.open-meteo.com/v1/archive"
PREVISAO = "https://api.open-meteo.com/v1/forecast"
VARIAVEIS = {"temperature_2m_max": "tmax", "temperature_2m_min": "tmin", "apparent_temperature_max": "sensacao"}
ANO_INICIO = 1981
ANOS_POR_VEZ = 6
DIAS_PASSADOS = 60
DIAS_PREVISAO = 7
PAUSA = 20  # segundos entre pedidos grandes (limite por minuto da cota gratuita)
FUSO = "America/Sao_Paulo"
COLUNAS = ["geocode", "data", "tmax", "tmin", "sensacao", "fonte"]


def ler_resposta(resposta: dict) -> pd.DataFrame:
    """Bloco "daily" do Open-Meteo -> data, tmax, tmin, sensacao (só dias com máxima)."""
    diario = resposta.get("daily") or {}
    df = pd.DataFrame({"data": diario.get("time", [])})
    for original, nome in VARIAVEIS.items():
        df[nome] = pd.to_numeric(pd.Series(diario.get(original, [None] * len(df))), errors="coerce")
    return df.dropna(subset=["tmax"]).reset_index(drop=True)


def _pedir(url: str, params: dict) -> pd.DataFrame:
    return ler_resposta(json.loads(abrir_insistindo(f"{url}?{urllib.parse.urlencode(params)}", timeout=120)))


def _historico(cap: dict, inicio: date, fim: date) -> pd.DataFrame:
    params = {
        "latitude": cap["lat"],
        "longitude": cap["lon"],
        "start_date": inicio.isoformat(),
        "end_date": fim.isoformat(),
        "daily": ",".join(VARIAVEIS),
        "timezone": FUSO,
        "models": "era5",
    }
    return _pedir(ARQUIVO, params)


def anos_faltando(pasta: Path, geocode: str, hoje: date) -> list[int]:
    """Anos fechados sem cache, do mais recente para o mais antigo."""
    return [a for a in range(hoje.year - 1, ANO_INICIO - 1, -1) if not (pasta / f"{geocode}_{a}.csv").exists()]


def historico_capital(cap: dict, hoje: date, pasta: Path) -> pd.DataFrame:
    """Anos fechados do cache + até ANOS_POR_VEZ anos novos + o ano corrente (sempre baixado)."""
    geocode = str(cap["geocode"])
    faltando = anos_faltando(pasta, geocode, hoje)[:ANOS_POR_VEZ]
    if faltando:
        # um pedido só para o bloco de anos (os que faltam são sempre os mais antigos que os já guardados)
        try:
            bloco = _historico(cap, date(min(faltando), 1, 1), date(max(faltando), 12, 31))
            for ano in faltando:
                bloco[bloco["data"].str[:4] == str(ano)].to_csv(pasta / f"{geocode}_{ano}.csv", index=False)
        except (OSError, ValueError) as e:
            log.warning("Calor: histórico antigo de %s não veio (%s); fica para a próxima", cap["capital"], e)
        time.sleep(PAUSA)
    partes = [pd.read_csv(f, dtype={"data": str}) for f in sorted(pasta.glob(f"{geocode}_*.csv"))]
    ontem = hoje - timedelta(days=1)
    if ontem.year == hoje.year:
        parcial = pasta / "parcial" / f"{geocode}.csv"
        partes.append(serie_cache.atualizar(parcial, date(hoje.year, 1, 1), ontem, lambda i, f: _historico(cap, i, f)))
    partes = [p for p in partes if len(p)]
    return pd.concat(partes, ignore_index=True) if partes else pd.DataFrame(columns=["data", *VARIAVEIS.values()])


def previsao_capital(cap: dict) -> pd.DataFrame:
    params = {"latitude": cap["lat"], "longitude": cap["lon"], "daily": ",".join(VARIAVEIS), "timezone": FUSO,
              "past_days": DIAS_PASSADOS, "forecast_days": DIAS_PREVISAO}  # fmt: skip
    return _pedir(PREVISAO, params)


def coletar(hoje: date | None = None) -> pd.DataFrame:
    hoje = hoje or date.today()
    pasta = config.CACHE_DIR / "calor"
    pasta.mkdir(parents=True, exist_ok=True)
    partes, falhas = [], []
    for cap in capitais():
        try:
            hist = historico_capital(cap, hoje, pasta)
            prev = previsao_capital(cap)
        except (OSError, ValueError) as e:
            falhas.append(cap["capital"])
            log.warning("Calor: sem dados para %s: %s", cap["capital"], e)
            continue
        partes.append(hist.assign(geocode=cap["geocode"], fonte="era5"))
        partes.append(prev.assign(geocode=cap["geocode"], fonte="previsao"))
        time.sleep(1)
    if len(falhas) > 5:
        raise RuntimeError(f"Calor falhou em {len(falhas)} capitais: {', '.join(falhas)}")
    df = pd.concat(partes, ignore_index=True)[COLUNAS]
    era5 = df[df["fonte"] == "era5"]
    log.info(
        "Calor: %d capitais, histórico de %s a %s", df["geocode"].nunique(), era5["data"].min(), era5["data"].max()
    )
    return df
