"""Coletor de desmatamento do INPE (plataforma TerraBrasilis), sem cadastro.

Três séries:
- taxas (PRODES Amazônia Legal): a taxa oficial anual de desmatamento por estado, em km², desde 1988.
  É uma estimativa que corrige as áreas cobertas por nuvem; o ano PRODES vai de agosto a julho.
  O arquivo muda de nome a cada ano (rates2026.json, rates2027.json...): tentamos o ano atual e os anteriores.
- incrementos (PRODES, os 6 biomas): a área desmatada mapeada em cada ano, por estado e por município.
  Vem dos mesmos arquivos do painel do TerraBrasilis. É a área vista nas imagens, sem a correção de nuvem,
  por isso costuma ficar um pouco abaixo da taxa.
- avisos (DETER, Amazônia Legal e Cerrado): áreas com sinal de desmatamento detectadas quase em tempo real,
  somadas por mês, estado e município. Servem para ver a tendência; não são a taxa oficial. Entram as classes
  de desmatamento (corte raso, com vegetação e mineração); degradação e cicatriz de queimada ficam de fora.
"""

from __future__ import annotations

import csv
import io
import json
import logging
import unicodedata
import urllib.parse
from datetime import date

import pandas as pd

from dadofacil.http import abrir_insistindo

log = logging.getLogger(__name__)

BASE = "https://terrabrasilis.dpi.inpe.br"
ARQUIVOS = f"{BASE}/app/prodes/dashboard/deforestation/files"
BIOMAS = {
    "amazonia": "prodes_legal_amazon",
    "cerrado": "prodes_cerrado",
    "caatinga": "prodes_caatinga",
    "mata_atlantica": "prodes_mata_atlantica",
    "pampa": "prodes_pampa",
    "pantanal": "prodes_pantanal",
}
DETER = {
    "amazonia": ("deter-amz", "deter-amz:deter_amz"),
    "cerrado": ("deter-cerrado-nb", "deter-cerrado-nb:deter_cerrado"),
}
CLASSES_DESMATAMENTO = ("DESMATAMENTO_CR", "DESMATAMENTO_VEG", "MINERACAO")
ANOS_AVISOS = 3  # anos de monitoramento (agosto a julho) de avisos, para comparar com os anteriores

UFS = {
    "ACRE": "AC", "ALAGOAS": "AL", "AMAPA": "AP", "AMAZONAS": "AM", "BAHIA": "BA", "CEARA": "CE",
    "DISTRITO FEDERAL": "DF", "ESPIRITO SANTO": "ES", "GOIAS": "GO", "MARANHAO": "MA", "MATO GROSSO": "MT",
    "MATO GROSSO DO SUL": "MS", "MINAS GERAIS": "MG", "PARA": "PA", "PARAIBA": "PB", "PARANA": "PR",
    "PERNAMBUCO": "PE", "PIAUI": "PI", "RIO DE JANEIRO": "RJ", "RIO GRANDE DO NORTE": "RN",
    "RIO GRANDE DO SUL": "RS", "RONDONIA": "RO", "RORAIMA": "RR", "SANTA CATARINA": "SC", "SAO PAULO": "SP",
    "SERGIPE": "SE", "TOCANTINS": "TO",
}  # fmt: skip
COLUNAS_TAXAS = ["ano", "uf", "taxa_km2"]
COLUNAS_INCREMENTOS = ["bioma", "ano", "nivel", "codigo", "nome", "uf", "area_km2"]
COLUNAS_AVISOS = ["bioma", "mes", "uf", "municipio", "codigo", "area_km2"]


def normalizar(texto) -> str:
    return unicodedata.normalize("NFKD", str(texto or "")).encode("ascii", "ignore").decode().upper().strip()


def sigla(nome: str) -> str | None:
    n = normalizar(nome)
    return n if n in UFS.values() else UFS.get(n)


def _json(url: str) -> dict:
    return json.loads(abrir_insistindo(url, timeout=180))


def _nomes(loinames: dict) -> dict[int, dict]:
    """gid -> {nivel: uf|mun, nome, codigo, uf}. O estado do município vem do código IBGE (2 primeiros dígitos)."""
    por_codigo_uf = {
        "11": "RO", "12": "AC", "13": "AM", "14": "RR", "15": "PA", "16": "AP", "17": "TO", "21": "MA", "22": "PI",
        "23": "CE", "24": "RN", "25": "PB", "26": "PE", "27": "AL", "28": "SE", "29": "BA", "31": "MG", "32": "ES",
        "33": "RJ", "35": "SP", "41": "PR", "42": "SC", "43": "RS", "50": "MS", "51": "MT", "52": "GO", "53": "DF",
    }  # fmt: skip
    saida = {}
    for loi in loinames.get("lois", []):
        for n in loi.get("loinames", []):
            if loi["name"] == "uf" and sigla(n["loiname"]):
                uf = sigla(n["loiname"])
                saida[n["gid"]] = {"nivel": "uf", "nome": n["loiname"], "codigo": uf, "uf": uf}
            elif loi["name"] == "mun" and n.get("codibge"):
                cod = str(n["codibge"])
                saida[n["gid"]] = {
                    "nivel": "mun",
                    "nome": n["loiname"],
                    "codigo": cod,
                    "uf": por_codigo_uf.get(cod[:2]),
                }
    return saida


def ler_incrementos(bioma: str, dados: dict, loinames: dict) -> pd.DataFrame:
    """Só os períodos de um ano (os primeiros anos do PRODES juntam vários anos num período só)."""
    nomes = _nomes(loinames)
    linhas = []
    for p in dados.get("periods", []):
        if p["endDate"]["year"] - p["startDate"]["year"] != 1:
            continue
        for f in p.get("features", []):
            info = nomes.get(f.get("loiname"))
            if not info:
                continue
            area = sum(a.get("area") or 0 for a in f.get("areas", []))
            linhas.append({"bioma": bioma, "ano": p["endDate"]["year"], **info, "area_km2": round(float(area), 4)})
    return pd.DataFrame(linhas, columns=COLUNAS_INCREMENTOS)


def ler_taxas(dados: dict, loinames: dict) -> pd.DataFrame:
    nomes = _nomes(loinames)
    linhas = []
    for p in dados.get("periods", []):
        for f in p.get("features", []):
            info = nomes.get(f.get("loiname"))
            if info and info["nivel"] == "uf":
                area = sum(a.get("area") or 0 for a in f.get("areas", []))
                linhas.append({"ano": p["endDate"]["year"], "uf": info["uf"], "taxa_km2": float(area)})
    return pd.DataFrame(linhas, columns=COLUNAS_TAXAS)


def ler_avisos(bioma: str, texto_csv: str) -> pd.DataFrame:
    """CSV do WFS do DETER -> área por mês, estado e município (só classes de desmatamento)."""
    linhas = []
    for r in csv.DictReader(io.StringIO(texto_csv)):
        if r.get("classname") not in CLASSES_DESMATAMENTO or not r.get("view_date"):
            continue
        try:
            area = float(r.get("areamunkm") or 0)
        except ValueError:
            continue
        uf = sigla(r.get("uf") or "")
        if not uf:
            continue
        linhas.append(
            {
                "bioma": bioma,
                "mes": r["view_date"][:7],
                "uf": uf,
                "municipio": normalizar(r.get("municipality")),
                "codigo": (r.get("mun_geocod") or "").strip(),
                "area_km2": area,
            }
        )
    if not linhas:
        return pd.DataFrame(columns=COLUNAS_AVISOS)
    df = pd.DataFrame(linhas)
    df = df.groupby(["bioma", "mes", "uf", "municipio", "codigo"], as_index=False)["area_km2"].sum()
    df["area_km2"] = df["area_km2"].round(4)
    return df[COLUNAS_AVISOS]


def inicio_avisos(hoje: date) -> date:
    """1º de agosto, ANOS_AVISOS anos de monitoramento antes do atual."""
    ano_atual = hoje.year if hoje.month >= 8 else hoje.year - 1
    return date(ano_atual - ANOS_AVISOS, 8, 1)


def _avisos(bioma: str, hoje: date) -> pd.DataFrame:
    espaco, camada = DETER[bioma]
    campos = "classname,view_date,areamunkm,municipality,uf" + (",mun_geocod" if bioma == "amazonia" else "")
    classes = ",".join(f"'{c}'" for c in CLASSES_DESMATAMENTO)
    params = {
        "service": "WFS",
        "version": "2.0.0",
        "request": "GetFeature",
        "typeName": camada,
        "outputFormat": "csv",
        "propertyName": campos,
        "CQL_FILTER": f"view_date >= '{inicio_avisos(hoje).isoformat()}' AND classname IN ({classes})",
    }
    texto = abrir_insistindo(f"{BASE}/geoserver/{espaco}/ows?{urllib.parse.urlencode(params)}", timeout=300)
    return ler_avisos(bioma, texto.decode("utf-8", "replace"))


def _taxas(hoje: date) -> pd.DataFrame:
    loinames = _json(f"{ARQUIVOS}/config/loinames/prodes_legal_amazon.json")
    for ano in range(hoje.year + 1, hoje.year - 3, -1):
        try:
            return ler_taxas(_json(f"{ARQUIVOS}/rates{ano}.json"), loinames)
        except OSError:
            continue
    raise RuntimeError("Arquivo de taxas do PRODES não encontrado")


def coletar(hoje: date | None = None) -> dict[str, pd.DataFrame]:
    hoje = hoje or date.today()
    incrementos = []
    for bioma, nome in BIOMAS.items():
        try:
            dados = _json(f"{ARQUIVOS}/data/{nome}.json")
            loinames = _json(f"{ARQUIVOS}/config/loinames/{nome}.json")
            incrementos.append(ler_incrementos(bioma, dados, loinames))
        except (OSError, ValueError) as e:
            log.warning("Desmatamento: PRODES %s não veio: %s", bioma, e)
    if not incrementos:
        raise RuntimeError("PRODES: nenhum bioma veio")
    avisos = []
    for bioma in DETER:
        try:
            avisos.append(_avisos(bioma, hoje))
        except (OSError, ValueError) as e:
            log.warning("Desmatamento: DETER %s não veio: %s", bioma, e)
    inc = pd.concat(incrementos, ignore_index=True)
    taxas = _taxas(hoje)
    av = pd.concat(avisos, ignore_index=True) if avisos else pd.DataFrame(columns=COLUNAS_AVISOS)
    log.info(
        "Desmatamento: taxas até %s, incrementos de %d biomas até %s, avisos até %s",
        taxas["ano"].max(), inc["bioma"].nunique(), inc["ano"].max(), av["mes"].max() if len(av) else "-",
    )  # fmt: skip
    return {"desmatamento_taxas": taxas, "desmatamento_incrementos": inc, "desmatamento_avisos": av}
