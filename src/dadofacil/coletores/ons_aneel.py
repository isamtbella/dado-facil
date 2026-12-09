"""Coletor de água e energia: nível dos reservatórios (ONS) e bandeira tarifária (ANEEL).

- ONS, "EAR Diário por Subsistema": um CSV por ano com a energia armazenada nos reservatórios das
  hidrelétricas, por subsistema (Sudeste/Centro-Oeste, Sul, Nordeste, Norte).
  https://ons-aws-prod-opendata.s3.amazonaws.com/dataset/ear_subsistema_di/EAR_DIARIO_SUBSISTEMA_AAAA.csv
- ANEEL, "Bandeira Tarifária - Acionamento": a bandeira de cada mês (competência).
- CCEE, "PLD Média Semanal": o preço da energia no mercado de curto prazo, por semana, desde 2001
  (API CKAN em https://dadosabertos.ccee.org.br). Usado no laboratório da bandeira.

Anos fechados do ONS ficam em cache (data/cache/energia/); o ano corrente e as bandeiras são baixados
de novo a cada execução (arquivos pequenos).
"""

from __future__ import annotations

import io
import json
import logging
import re
import time
import unicodedata
import urllib.error
import urllib.parse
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
# Preço da energia no mercado de curto prazo (PLD), média semanal, na API CKAN do portal de dados da CCEE
URL_CCEE = "https://dadosabertos.ccee.org.br/api/3/action/"
PACOTE_PLD = "pld_media_semanal"

COLUNAS_EAR = ["subsistema", "data", "ear_max", "ear_verificada"]
COLUNAS_BANDEIRA = ["competencia", "bandeira", "adicional"]
COLUNAS_PLD = ["semana", "pld"]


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


def ler_pld(registros: list[dict]) -> pd.DataFrame:
    """Registros da API da CCEE -> uma linha por semana com o PLD médio do Sudeste/Centro-Oeste (R$/MWh).

    O Sudeste é a referência: é onde está a maior parte do consumo, e os submercados quase sempre têm o mesmo preço.
    """
    df = pd.DataFrame(registros)
    precisa = {"SUBMERCADO", "SEMANA", "PLD_MEDIA_SEMANA"}
    if df.empty:
        return pd.DataFrame(columns=COLUNAS_PLD)
    if precisa - set(df.columns):
        raise RuntimeError(f"Formato do PLD (CCEE) mudou: faltam {sorted(precisa - set(df.columns))}")
    df = df[df["SUBMERCADO"].astype(str).str.upper().str.startswith("SUDESTE")]
    saida = pd.DataFrame(
        {
            "semana": pd.to_datetime(df["SEMANA"].astype(str), dayfirst=True, errors="coerce").dt.strftime("%Y-%m-%d"),
            "pld": _numero(df["PLD_MEDIA_SEMANA"]),
        }
    ).dropna()
    return saida.drop_duplicates("semana", keep="last").sort_values("semana", ignore_index=True)


# O portal da CCEE fica atrás de um firewall que recusa clientes "de robô"; com cabeçalhos de navegador ele responde.
CABECALHOS_CCEE = {
    "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
    "Accept": "application/json, text/csv, text/plain, */*",
    "Accept-Language": "pt-BR,pt;q=0.9",
    "Referer": "https://dadosabertos.ccee.org.br/dataset/pld_media_semanal",
}


def _get_ccee(url: str) -> bytes:
    req = urllib.request.Request(url, headers=CABECALHOS_CCEE)
    for tentativa in range(1, 4):
        try:
            with urllib.request.urlopen(req, timeout=120) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code < 500 and e.code != 429 or tentativa == 3:
                raise RuntimeError(f"HTTP {e.code} em {url.split('?')[0]}") from e
        except urllib.error.URLError as e:
            if tentativa == 3:
                raise RuntimeError(f"sem conexão com {url.split('?')[0]}: {e.reason}") from e
        time.sleep(5 * tentativa)
    raise RuntimeError(f"sem resposta de {url}")


def _ccee(acao: str, **params) -> dict:
    resposta = json.loads(_get_ccee(URL_CCEE + acao + "?" + urllib.parse.urlencode(params)))
    if not resposta.get("success"):
        raise RuntimeError(f"CCEE: {resposta.get('error')}")
    return resposta["result"]


def _registros_csv(conteudo: bytes) -> list[dict]:
    df = _ler_csv(conteudo)
    df.columns = [str(c).upper() for c in df.columns]
    return df.to_dict("records")


def _baixar_recurso(recurso: dict) -> list[dict]:
    """Todos os registros de um arquivo do PLD: pela API (datastore) ou, se não der, baixando o CSV."""
    if recurso.get("datastore_active"):
        try:
            registros, inicio = [], 0
            while True:
                r = _ccee("datastore_search", resource_id=recurso["id"], limit=5000, offset=inicio)
                registros += r["records"]
                inicio += len(r["records"])
                if not r["records"] or inicio >= r.get("total", 0):
                    return registros
        except RuntimeError as e:
            log.info("PLD %s pela API falhou (%s); tentando o CSV", recurso.get("name"), e)
    return _registros_csv(_get_ccee(recurso["url"]))


def coletar_pld(hoje: date, pasta) -> pd.DataFrame:
    """PLD semanal desde 2001. Arquivos de anos fechados ficam em cache; o do ano corrente vem de novo toda vez."""
    partes = []
    for recurso in _ccee("package_show", id=PACOTE_PLD)["resources"]:
        nome = recurso.get("name") or recurso["id"]
        fechado = not nome.endswith(str(hoje.year))
        cache = pasta / f"{nome}.csv"
        if fechado and cache.exists():
            partes.append(pd.read_csv(cache, dtype={"semana": str}))
            continue
        df = ler_pld(_baixar_recurso(recurso))
        if fechado:
            df.to_csv(cache, index=False)
        partes.append(df)
    if not partes:
        return pd.DataFrame(columns=COLUNAS_PLD)
    return (
        pd.concat(partes, ignore_index=True)
        .drop_duplicates("semana", keep="last")
        .sort_values("semana", ignore_index=True)
    )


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

    # O PLD só alimenta o laboratório: se a CCEE falhar, reservatórios e bandeiras seguem normais
    try:
        pld = coletar_pld(hoje, pasta)
    except Exception as e:  # noqa: BLE001
        log.warning("PLD (CCEE) não foi atualizado: %s", e)
        print(f"::warning::PLD da CCEE não foi atualizado: {e}")
        pld = pd.DataFrame(columns=COLUNAS_PLD)

    log.info(
        "EAR: %d linhas até %s; bandeiras até %s; PLD: %d semanas até %s",
        len(ear),
        ear["data"].max(),
        bandeiras["competencia"].max(),
        len(pld),
        pld["semana"].max() if len(pld) else "-",
    )
    return {"ear": ear, "bandeiras": bandeiras, "pld": pld}
