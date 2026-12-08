"""Coletor de focos de queimadas do INPE (Programa Queimadas), satélite de referência.

Fontes (dados abertos, sem cadastro), em https://dataserver-coids.inpe.br/queimadas/queimadas/focos/csv/
- anual/Brasil_sat_ref/focos_br_ref_AAAA.zip  -> anos fechados, já filtrados pelo satélite de referência
- mensal/Brasil/focos_mensal_br_AAAAMM.csv    -> todos os satélites; o do mês corrente é atualizado ao longo do mês

Só o satélite de referência é usado: é ele que o INPE adota para comparar períodos, porque
passa sempre no mesmo horário. Somar satélites contaria o mesmo fogo várias vezes.

Os meses fechados ficam em cache (data/cache/queimadas/AAAAMM.csv.gz, poucos KB cada) e não são
baixados de novo. Só o mês em andamento é refeito a cada execução.
"""

from __future__ import annotations

import csv
import logging
import shutil
import tempfile
import time
import unicodedata
import urllib.error
import urllib.request
import zipfile
from datetime import date
from pathlib import Path

import pandas as pd

from dadofacil import config

log = logging.getLogger(__name__)

BASE = "https://dataserver-coids.inpe.br/queimadas/queimadas/focos/csv"
COLUNAS = ["mes", "uf", "municipio", "focos"]
COLUNAS_DATA = ("data_pas", "data_hora_gmt", "datahora")
TENTATIVAS = 3


def normalizar(nome: str) -> str:
    sem_acento = unicodedata.normalize("NFKD", str(nome)).encode("ascii", "ignore").decode()
    return " ".join(sem_acento.upper().split())


def mapa_uf() -> dict[str, str]:
    with open(config.SEEDS_DIR / "estados.csv", encoding="utf-8") as f:
        return {normalizar(r["nome"]): r["uf"] for r in csv.DictReader(f)}


def _pasta_cache() -> Path:
    pasta = config.CACHE_DIR / "queimadas"
    pasta.mkdir(parents=True, exist_ok=True)
    return pasta


def _arquivo_cache(ano: int, mes: int) -> Path:
    return _pasta_cache() / f"{ano}{mes:02d}.csv.gz"


def _baixar(url: str) -> Path | None:
    """Baixa para um arquivo temporário. Devolve None se o arquivo não existe (404)."""
    req = urllib.request.Request(url, headers={"User-Agent": config.USER_AGENT})
    for tentativa in range(1, TENTATIVAS + 1):
        try:
            with urllib.request.urlopen(req, timeout=180) as r, tempfile.NamedTemporaryFile(delete=False) as tmp:
                shutil.copyfileobj(r, tmp, length=1024 * 1024)
                log.info("Baixado %s (%.0f MB)", url.rsplit("/", 1)[-1], Path(tmp.name).stat().st_size / 1e6)
                return Path(tmp.name)
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None
            if e.code < 500 or tentativa == TENTATIVAS:
                raise
        except urllib.error.URLError:
            if tentativa == TENTATIVAS:
                raise
        time.sleep(10 * tentativa)
    return None


def _partes_csv(fonte) -> pd.io.parsers.TextFileReader:
    return pd.read_csv(
        fonte,
        dtype=str,
        chunksize=500_000,
        usecols=lambda c: c.strip().lower() in {*COLUNAS_DATA, "estado", "municipio", "satelite"},
    )


def agregar(partes, ufs: dict[str, str], satelite: str | None = None) -> pd.DataFrame:
    """Conta focos por mês, UF e município. Com `satelite`, mantém só esse satélite."""
    resultados, total_linhas, linhas_satelite = [], 0, 0
    for p in partes:
        p.columns = [c.strip().lower() for c in p.columns]
        total_linhas += len(p)
        if satelite is not None:
            p = p[p["satelite"].str.strip() == satelite]
            linhas_satelite += len(p)
        col_data = next(c for c in COLUNAS_DATA if c in p.columns)
        df = pd.DataFrame(
            {
                "mes": p[col_data].str.slice(0, 7),
                "uf": p["estado"].map(lambda e: ufs.get(normalizar(e))),
                "municipio": p["municipio"].map(lambda m: " ".join(str(m).upper().split())),
            }
        ).dropna(subset=["uf"])
        resultados.append(df.groupby(["mes", "uf", "municipio"]).size().rename("focos").reset_index())
    if satelite is not None and total_linhas > 2000 and linhas_satelite == 0:
        raise RuntimeError(
            f"Nenhum foco do satélite {satelite} entre {total_linhas} linhas. O INPE pode ter trocado o "
            "satélite de referência: confira em https://data.inpe.br/queimadas e ajuste QUEIMADAS_SATELITE."
        )
    if not resultados:
        return pd.DataFrame(columns=COLUNAS)
    return pd.concat(resultados).groupby(["mes", "uf", "municipio"], as_index=False)["focos"].sum()


def _gravar_cache(df: pd.DataFrame, ano: int, mes: int) -> None:
    rotulo = f"{ano}-{mes:02d}"
    df[df["mes"] == rotulo][COLUNAS].to_csv(_arquivo_cache(ano, mes), index=False, compression="gzip")


def _ano_referencia(ano: int, ufs: dict[str, str]) -> pd.DataFrame | None:
    arq = _baixar(f"{BASE}/anual/Brasil_sat_ref/focos_br_ref_{ano}.zip")
    if arq is None:
        return None
    try:
        with zipfile.ZipFile(arq) as z:
            nome = next(n for n in z.namelist() if n.lower().endswith(".csv"))
            with z.open(nome) as f:
                return agregar(_partes_csv(f), ufs)
    finally:
        arq.unlink(missing_ok=True)


def _mes_todos_satelites(ano: int, mes: int, ufs: dict[str, str]) -> pd.DataFrame | None:
    arq = _baixar(f"{BASE}/mensal/Brasil/focos_mensal_br_{ano}{mes:02d}.csv")
    if arq is None:
        return None
    try:
        return agregar(_partes_csv(arq), ufs, satelite=config.QUEIMADAS_SATELITE)
    finally:
        arq.unlink(missing_ok=True)


def coletar(hoje: date | None = None) -> pd.DataFrame:
    hoje = hoje or date.today()
    ufs = mapa_uf()
    primeiro_ano = hoje.year - config.QUEIMADAS_ANOS_HISTORICO

    # Anos e meses fechados: usa o cache; o que faltar vem do arquivo anual ou, na falta dele, do mensal
    for ano in range(primeiro_ano, hoje.year + 1):
        meses = range(1, 13) if ano < hoje.year else range(1, hoje.month)
        faltando = [m for m in meses if not _arquivo_cache(ano, m).exists()]
        if not faltando:
            continue
        anual = _ano_referencia(ano, ufs) if ano < hoje.year else None
        for m in faltando:
            df = anual if anual is not None else _mes_todos_satelites(ano, m, ufs)
            if df is None:
                log.warning("Sem arquivo do INPE para %d-%02d", ano, m)
                continue
            _gravar_cache(df, ano, m)

    partes = []
    for arq in sorted(_pasta_cache().glob("*.csv.gz")):
        if int(arq.name[:4]) >= primeiro_ano:
            partes.append(pd.read_csv(arq, dtype={"focos": int}).assign(fechado=True))

    # Mês em andamento: refeito a cada execução, nunca vai para o cache
    atual = _mes_todos_satelites(hoje.year, hoje.month, ufs)
    if atual is not None:
        partes.append(atual[atual["mes"] == f"{hoje.year}-{hoje.month:02d}"].assign(fechado=False))

    if not partes:
        raise RuntimeError("Nenhum dado de queimadas disponível")
    df = pd.concat(partes, ignore_index=True)
    log.info("Queimadas: %d linhas, %d focos de %s a %s", len(df), df["focos"].sum(), df["mes"].min(), df["mes"].max())
    return df
