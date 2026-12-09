"""Coletor de pontualidade de voos da ANAC: VRA (Voo Regular Ativo), um arquivo CSV por mês.

A ANAC publica cada mês com cerca de dois meses de atraso. O arquivo traz uma linha por etapa de voo,
com horários previstos e realizados e a situação (realizado ou cancelado).

Só entram voos domésticos regulares de passageiros. "No horário" = decolou até 15 minutos
depois do previsto (VOOS_TOLERANCIA_MIN). Os meses baixados ficam em cache (data/cache/voos/).

A ANAC já mudou o endereço dos arquivos mais de uma vez, então o coletor tenta mais de um caminho:
1. o servidor de arquivos SIROS (VRA_AAAA_MM.csv);
2. o portal de dados abertos, navegando pelas pastas do ano e do mês.
"""

from __future__ import annotations

import io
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

SIROS = "https://siros.anac.gov.br/siros/registros/diversos/vra/{ano}/VRA_{ano}_{mes:02d}.csv"
PORTAL = "https://sistemas.anac.gov.br/dadosabertos/Voos e operações aéreas/Voo Regular Ativo (VRA)/"

COLUNAS = ["mes", "empresa", "origem", "voos", "cancelados", "no_horario", "atrasados", "sem_info"]
# Para o modelo do Laboratório: voos realizados por aeroporto, companhia, hora prevista e dia da semana
CHAVES_MODELO = ["mes", "empresa", "origem", "hora", "dia_semana"]
COLUNAS_MODELO = [*CHAVES_MODELO, "no_horario", "atrasados"]
TIPOS_LINHA_DOMESTICOS = {"N", "R", "H"}  # nacional, regional e sub-regional (passageiros)

# nome normalizado da coluna no arquivo -> nome interno
CANDIDATAS = {
    "empresa": ["icao_empresa_aerea", "sigla_icao_empresa_aerea", "empresa_aerea"],
    "tipo_linha": ["codigo_tipo_linha", "tipo_linha"],
    "di": ["codigo_autorizacao_di", "codigo_di", "codigo_autorizacao"],
    "origem": ["icao_aerodromo_origem", "aerodromo_origem", "sigla_icao_aeroporto_origem"],
    "partida_prevista": ["partida_prevista"],
    "partida_real": ["partida_real"],
    "situacao": ["situacao_voo", "situacao_do_voo", "situacao"],
}


def _normalizar(texto: str) -> str:
    t = unicodedata.normalize("NFKD", str(texto)).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "_", t).strip("_")


def _get(url: str) -> bytes | None:
    partes = urllib.parse.urlsplit(url)
    url = urllib.parse.urlunsplit(partes._replace(path=urllib.parse.quote(partes.path)))
    req = urllib.request.Request(url, headers={"User-Agent": config.USER_AGENT})
    for tentativa in range(1, 4):
        try:
            with urllib.request.urlopen(req, timeout=120) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code in (403, 404):
                return None
            if e.code < 500 or tentativa == 3:
                raise
        except urllib.error.URLError:
            if tentativa == 3:
                raise
        time.sleep(5 * tentativa)
    return None


def _links(url_pasta: str) -> list[str]:
    html = _get(url_pasta)
    if html is None:
        return []
    hrefs = re.findall(r'href="([^"?#]+)"', html.decode("utf-8", "ignore"))
    return [urllib.parse.unquote(h).rstrip("/").rsplit("/", 1)[-1] for h in hrefs]


def baixar_mes(ano: int, mes: int) -> bytes | None:
    conteudo = _get(SIROS.format(ano=ano, mes=mes))
    if conteudo:
        return conteudo
    # Plano B: navega pelas pastas do portal (ex.: 2026/08 - Agosto/VRA_20268.csv)
    pasta_ano = f"{PORTAL}{ano}/"
    pasta_mes = next((n for n in _links(pasta_ano) if n.startswith(f"{mes:02d}")), None)
    if pasta_mes is None:
        return None
    arquivo = next((n for n in _links(f"{pasta_ano}{pasta_mes}/") if n.lower().endswith(".csv")), None)
    return _get(f"{pasta_ano}{pasta_mes}/{arquivo}") if arquivo else None


def ler_vra(conteudo: bytes) -> pd.DataFrame:
    """Lê o CSV como a ANAC publica: ';', às vezes com uma linha 'Atualizado em: ...' antes do cabeçalho."""
    for codificacao in ("utf-8-sig", "latin-1"):
        try:
            texto = conteudo.decode(codificacao)
            break
        except UnicodeDecodeError:
            continue
    linhas = texto.splitlines()
    pular = 1 if linhas and linhas[0].lower().startswith("atualizado") else 0
    df = pd.read_csv(io.StringIO(texto), sep=";", dtype=str, skiprows=pular, keep_default_na=False)
    df.columns = [_normalizar(c) for c in df.columns]
    renomear = {}
    for interno, opcoes in CANDIDATAS.items():
        achada = next((c for c in opcoes if c in df.columns), None)
        if achada:
            renomear[achada] = interno
    df = df.rename(columns=renomear)
    faltando = {"empresa", "origem", "partida_prevista", "partida_real", "situacao"} - set(df.columns)
    if faltando:
        raise RuntimeError(f"Formato do VRA mudou: colunas não encontradas {sorted(faltando)}; há {list(df.columns)}")
    return df


def _datas(serie: pd.Series) -> pd.Series:
    """Aceita '2026-08-01 10:00:00' (ISO) e '01/08/2026 10:00' (dia/mês/ano), sem confundir dia e mês."""
    s = serie.str.strip().replace({"null": None, "": None})
    iso = s.str.match(r"^\d{4}-", na=False)
    saida = pd.to_datetime(s.where(iso), errors="coerce", format="ISO8601")
    br = pd.to_datetime(s.where(~iso), errors="coerce", dayfirst=True, format="mixed")
    return saida.fillna(br)


def agregar(df: pd.DataFrame, ano: int, mes: int, tolerancia: int | None = None) -> pd.DataFrame:
    """Conta voos por companhia e aeroporto de origem no mês."""
    return agregar_tudo(df, ano, mes, tolerancia)[0]


def agregar_tudo(
    df: pd.DataFrame, ano: int, mes: int, tolerancia: int | None = None
) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Totais do mês (para o site) e contagens por hora e dia da semana (para o modelo do Laboratório)."""
    tolerancia = config.VOOS_TOLERANCIA_MIN if tolerancia is None else tolerancia
    if "tipo_linha" in df.columns:
        df = df[df["tipo_linha"].str.strip().str.upper().isin(TIPOS_LINHA_DOMESTICOS)]
    if "di" in df.columns:
        df = df[df["di"].str.strip().isin({"0", ""})]
    prevista = _datas(df["partida_prevista"])
    real = _datas(df["partida_real"])
    situacao = df["situacao"].map(_normalizar)
    atraso = (real - prevista).dt.total_seconds() / 60

    base = pd.DataFrame(
        {
            "empresa": df["empresa"].str.strip().str.upper(),
            "origem": df["origem"].str.strip().str.upper(),
            "cancelados": situacao.eq("cancelado"),
            "no_horario": situacao.eq("realizado") & atraso.le(tolerancia),
            "atrasados": situacao.eq("realizado") & atraso.gt(tolerancia),
            "hora": prevista.dt.hour,
            "dia_semana": prevista.dt.day_of_week,  # 0 = segunda
        }
    )
    base["sem_info"] = ~(base["cancelados"] | base["no_horario"] | base["atrasados"])
    base = base[(prevista.dt.year == ano) & (prevista.dt.month == mes)]  # descarta voos de outros meses
    if base.empty:
        return pd.DataFrame(columns=COLUNAS), pd.DataFrame(columns=COLUNAS_MODELO)
    realizados = base[base["no_horario"] | base["atrasados"]]
    modelo = (
        realizados.assign(mes=f"{ano}-{mes:02d}", hora=realizados["hora"].astype(int))
        .groupby(CHAVES_MODELO)[["no_horario", "atrasados"]]
        .sum()
        .reset_index()[COLUNAS_MODELO]
    )
    saida = base.groupby(["empresa", "origem"]).agg(
        voos=("cancelados", "size"),
        cancelados=("cancelados", "sum"),
        no_horario=("no_horario", "sum"),
        atrasados=("atrasados", "sum"),
        sem_info=("sem_info", "sum"),
    )
    return saida.reset_index().assign(mes=f"{ano}-{mes:02d}")[COLUNAS], modelo


def _meses(hoje: date, n: int) -> list[tuple[int, int]]:
    """Os n meses anteriores ao mês corrente, do mais antigo ao mais recente."""
    a, m = hoje.year, hoje.month
    saida = []
    for _ in range(n):
        m -= 1
        if m == 0:
            a, m = a - 1, 12
        saida.append((a, m))
    return saida[::-1]


def coletar(hoje: date | None = None) -> pd.DataFrame:
    hoje = hoje or date.today()
    pasta = config.CACHE_DIR / "voos"
    pasta.mkdir(parents=True, exist_ok=True)

    # A ANAC publica com ~2 meses de atraso: procura alguns meses a mais para achar o mais recente
    candidatos = _meses(hoje, config.VOOS_MESES_HISTORICO + 3)
    pasta_modelo = pasta / "modelo"
    pasta_modelo.mkdir(exist_ok=True)
    for ano, mes in candidatos:
        arq = pasta / f"{ano}{mes:02d}.csv.gz"
        arq_modelo = pasta_modelo / f"{ano}{mes:02d}.csv.gz"
        # meses guardados antes do Laboratório existir são baixados de novo, para ter as contagens do modelo
        if arq.exists() and arq_modelo.exists():
            continue
        conteudo = baixar_mes(ano, mes)
        if conteudo is None:
            log.info("VRA %d-%02d ainda não publicado", ano, mes)
            continue
        df, modelo = agregar_tudo(ler_vra(conteudo), ano, mes)
        if df.empty:
            raise RuntimeError(f"VRA {ano}-{mes:02d} baixado, mas nenhum voo doméstico reconhecido")
        df.to_csv(arq, index=False, compression="gzip")
        modelo.to_csv(arq_modelo, index=False, compression="gzip")
        log.info("VRA %d-%02d: %d voos", ano, mes, df["voos"].sum())

    arquivos = sorted(pasta.glob("*.csv.gz"))[-config.VOOS_MESES_HISTORICO :]
    if not arquivos:
        raise RuntimeError("Nenhum mês do VRA disponível")
    return pd.concat([pd.read_csv(a, dtype={"empresa": str, "origem": str}) for a in arquivos], ignore_index=True)
