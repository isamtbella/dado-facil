"""Coletor de água e energia: nível dos reservatórios (ONS) e bandeira tarifária (ANEEL).

- ONS, "EAR Diário por Subsistema": um CSV por ano com a energia armazenada nos reservatórios das
  hidrelétricas, por subsistema (Sudeste/Centro-Oeste, Sul, Nordeste, Norte).
  https://ons-aws-prod-opendata.s3.amazonaws.com/dataset/ear_subsistema_di/EAR_DIARIO_SUBSISTEMA_AAAA.csv
- ANEEL, "Bandeira Tarifária - Acionamento": a bandeira de cada mês (competência).
- ONS, "Custo Marginal de Operação semanal" (CMO): quanto custa gerar mais 1 MWh no Sudeste/Centro-Oeste,
  por semana. É a base do preço da energia no mercado (PLD). Usado no laboratório da bandeira.
  https://ons-aws-prod-opendata.s3.amazonaws.com/dataset/cmo_se/CMO_SEMANAL_AAAA.csv

Anos fechados do ONS ficam em cache (data/cache/energia/); o ano corrente e as bandeiras são baixados
de novo a cada execução (arquivos pequenos).
"""

from __future__ import annotations

import io
import logging
import re
import time
import unicodedata
import urllib.error
import urllib.request
from datetime import date

import pandas as pd

from dadofacil import config

log = logging.getLogger(__name__)

URL_EAR = "https://ons-aws-prod-opendata.s3.amazonaws.com/dataset/ear_subsistema_di/EAR_DIARIO_SUBSISTEMA_{ano}.csv"
URL_BANDEIRA = (
    "https://dadosabertos.aneel.gov.br/dataset/7f43a020-6dc5-44b8-80b4-d97eaa94436c/resource/"
    "0591b8f6-fe54-437b-b72b-1aa2efd46e42/download/bandeira-tarifaria-acionamento.csv"
)
ANOS_HISTORICO = 10
URL_CMO = "https://ons-aws-prod-opendata.s3.amazonaws.com/dataset/cmo_se/CMO_SEMANAL_{ano}.csv"

COLUNAS_EAR = ["subsistema", "data", "ear_max", "ear_verificada"]
COLUNAS_BANDEIRA = ["competencia", "bandeira", "adicional"]
COLUNAS_CMO = ["semana", "cmo"]


def _normalizar(texto: str) -> str:
    t = unicodedata.normalize("NFKD", str(texto)).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "_", t).strip("_")


def _get(url: str) -> bytes | None:
    req = urllib.request.Request(url, headers={"User-Agent": config.USER_AGENT})
    for tentativa in range(1, 4):
        try:
            with urllib.request.urlopen(req, timeout=120) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code in (403, 404):  # o S3 responde 403 para arquivo inexistente
                return None
            if e.code < 500 or tentativa == 3:
                raise
        except urllib.error.URLError:
            if tentativa == 3:
                raise
        time.sleep(5 * tentativa)
    return None


def _ler_csv(conteudo: bytes) -> pd.DataFrame:
    for cod in ("utf-8-sig", "latin-1"):
        try:
            texto = conteudo.decode(cod)
            break
        except UnicodeDecodeError:
            continue
    sep = ";" if texto.split("\n", 1)[0].count(";") >= texto.split("\n", 1)[0].count(",") else ","
    df = pd.read_csv(io.StringIO(texto), sep=sep, dtype=str, keep_default_na=False)
    df.columns = [_normalizar(c) for c in df.columns]
    return df


def _numero(serie: pd.Series) -> pd.Series:
    """Aceita 1234.5 e 1.234,5."""
    s = serie.astype(str).str.strip()
    br = s.str.contains(",", regex=False)
    s = s.where(~br, s.str.replace(".", "", regex=False).str.replace(",", ".", regex=False))
    return pd.to_numeric(s, errors="coerce")


def ler_ear(conteudo: bytes) -> pd.DataFrame:
    df = _ler_csv(conteudo)
    precisa = {"nom_subsistema", "ear_data", "ear_max_subsistema", "ear_verif_subsistema_mwmes"}
    if precisa - set(df.columns):
        raise RuntimeError(f"Formato do EAR (ONS) mudou: faltam {sorted(precisa - set(df.columns))}")
    return pd.DataFrame(
        {
            "subsistema": df["nom_subsistema"].str.strip(),
            "data": pd.to_datetime(df["ear_data"].str.slice(0, 10), errors="coerce").dt.strftime("%Y-%m-%d"),
            "ear_max": _numero(df["ear_max_subsistema"]),
            "ear_verificada": _numero(df["ear_verif_subsistema_mwmes"]),
        }
    ).dropna()


def ler_bandeiras(conteudo: bytes) -> pd.DataFrame:
    df = _ler_csv(conteudo)
    col_comp = next((c for c in df.columns if "competencia" in c), None)
    col_nome = next((c for c in df.columns if "bandeira" in c and c.startswith("nom")), None)
    col_valor = next((c for c in df.columns if c.startswith("vlr")), None)
    if not col_comp or not col_nome:
        raise RuntimeError(f"Formato das bandeiras (ANEEL) mudou: colunas {list(df.columns)}")
    if "datgeracaoconjuntodados" in df.columns:  # se houver mais de uma versão, fica a mais recente
        df = df.sort_values("datgeracaoconjuntodados")
    saida = pd.DataFrame(
        {
            "competencia": pd.to_datetime(df[col_comp].str.slice(0, 10), errors="coerce").dt.strftime("%Y-%m"),
            "bandeira": df[col_nome].str.strip(),
            "adicional": _numero(df[col_valor]) if col_valor else None,
        }
    ).dropna(subset=["competencia"])
    return saida.drop_duplicates("competencia", keep="last").sort_values("competencia")


def ler_cmo(conteudo: bytes) -> pd.DataFrame:
    """CSV do ONS -> uma linha por semana com o CMO médio do Sudeste/Centro-Oeste (R$/MWh).

    O Sudeste é a referência: é onde está a maior parte do consumo, e os submercados quase sempre têm o mesmo custo.
    """
    df = _ler_csv(conteudo)
    precisa = {"id_subsistema", "din_instante", "val_cmomediasemanal"}
    if precisa - set(df.columns):
        raise RuntimeError(f"Formato do CMO (ONS) mudou: faltam {sorted(precisa - set(df.columns))}")
    df = df[df["id_subsistema"].str.strip().str.upper() == "SE"]
    saida = pd.DataFrame({"semana": df["din_instante"].str[:10], "cmo": _numero(df["val_cmomediasemanal"])}).dropna()
    return saida.drop_duplicates("semana", keep="last").sort_values("semana", ignore_index=True)


def coletar_cmo(hoje: date, pasta) -> pd.DataFrame:
    partes = []
    for ano in range(hoje.year - ANOS_HISTORICO, hoje.year + 1):
        cache = pasta / f"cmo_{ano}.csv"
        if ano < hoje.year and cache.exists():
            partes.append(pd.read_csv(cache, dtype={"semana": str}))
            continue
        conteudo = _get(URL_CMO.format(ano=ano))
        if conteudo is None:
            log.warning("CMO %d não encontrado no ONS", ano)
            continue
        df = ler_cmo(conteudo)
        if ano < hoje.year:
            df.to_csv(cache, index=False)
        partes.append(df)
    if not partes:
        return pd.DataFrame(columns=COLUNAS_CMO)
    return pd.concat(partes, ignore_index=True).drop_duplicates("semana", keep="last").sort_values("semana")


def coletar(hoje: date | None = None) -> dict[str, pd.DataFrame]:
    hoje = hoje or date.today()
    pasta = config.CACHE_DIR / "energia"
    pasta.mkdir(parents=True, exist_ok=True)

    partes = []
    for ano in range(hoje.year - ANOS_HISTORICO, hoje.year + 1):
        cache = pasta / f"ear_{ano}.csv"
        if ano < hoje.year and cache.exists():
            partes.append(pd.read_csv(cache, dtype={"data": str}))
            continue
        conteudo = _get(URL_EAR.format(ano=ano))
        if conteudo is None:
            log.warning("EAR %d não encontrado no ONS", ano)
            continue
        df = ler_ear(conteudo)
        if ano < hoje.year:
            df.to_csv(cache, index=False)
        partes.append(df)
    if not partes:
        raise RuntimeError("Nenhum dado de reservatórios do ONS")
    ear = pd.concat(partes, ignore_index=True)

    conteudo = _get(URL_BANDEIRA)
    if conteudo is None:
        raise RuntimeError("Arquivo de bandeiras tarifárias da ANEEL não encontrado")
    bandeiras = ler_bandeiras(conteudo)

    # O CMO só alimenta o laboratório: se falhar, reservatórios e bandeiras seguem normais
    try:
        cmo = coletar_cmo(hoje, pasta)
    except Exception as e:  # noqa: BLE001
        log.warning("CMO (ONS) não foi atualizado: %s", e)
        print(f"::warning::CMO do ONS não foi atualizado: {e}")
        cmo = pd.DataFrame(columns=COLUNAS_CMO)

    log.info(
        "EAR: %d linhas até %s; bandeiras até %s; CMO: %d semanas até %s",
        len(ear),
        ear["data"].max(),
        bandeiras["competencia"].max(),
        len(cmo),
        cmo["semana"].max() if len(cmo) else "-",
    )
    return {"ear": ear, "bandeiras": bandeiras, "cmo": cmo}
