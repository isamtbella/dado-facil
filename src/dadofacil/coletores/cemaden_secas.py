"""Seca agora: Índice Integrado de Seca (IIS) do Cemaden, mês a mês, em cada um dos 5.570 municípios.

O Cemaden (Ministério da Ciência, Tecnologia e Inovação) publica todo mês um boletim de secas e, junto, uma
planilha (IIS_Brasil_AAAA_MM.xlsx) com o histórico desde janeiro de 2021. O índice junta falta de chuva,
umidade do solo e situação da vegetação e dá uma classe a cada município:
1 = seca excepcional, 2 = extrema, 3 = severa, 4 = moderada, 5 = fraca, 6 = normal.
Usamos o IIS3 (últimos 3 meses), o que o Cemaden destaca nos boletins, e guardamos também o IIS6 (6 meses).

Roda no computador, uma vez por mês, depois que sai o boletim:

    python -m dadofacil.coletores.cemaden_secas                      # acha a planilha mais recente
    python -m dadofacil.coletores.cemaden_secas --planilha arquivo.xlsx

A planilha fica em data/cache/secas/ (local, fora do Git).
"""

from __future__ import annotations

import argparse
import io
import json
import logging
import re
from collections import Counter
from datetime import date
from pathlib import Path

import pandas as pd

from dadofacil import config
from dadofacil.http import abrir

log = logging.getLogger(__name__)

CACHE = config.CACHE_DIR / "secas"
PAGINA = (
    "https://www.gov.br/cemaden/pt-br/assuntos/monitoramento/impactos-seca/monitoramento-de-seca-para-o-brasil/"
    "monitoramento-de-secas-e-impactos-no-brasil-2013-{mes}-{ano}"
)
MESES = ["janeiro", "fevereiro", "marco", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro",
         "novembro", "dezembro"]  # fmt: skip
CLASSES = {1: "Seca excepcional", 2: "Seca extrema", 3: "Seca severa", 4: "Seca moderada", 5: "Seca fraca",
           6: "Normal"}  # fmt: skip
MESES_SERIE = 24  # meses no gráfico e no detalhe dos municípios


def achar_planilha(hoje: date | None = None, voltar: int = 6) -> tuple[str, bytes]:
    """Procura, do mês atual para trás, a página do boletim que tem a planilha do IIS. Devolve (url, bytes)."""
    hoje = hoje or date.today()
    a, m = hoje.year, hoje.month
    for _ in range(voltar + 1):
        for nome in {MESES[m - 1], MESES[m - 1].replace("marco", "março")}:
            url = PAGINA.format(mes=nome, ano=a)
            try:
                html = abrir(url).decode("utf-8", "ignore")
            except Exception as e:  # página do mês ainda não existe
                log.info("Sem boletim em %s (%s)", url.rsplit("-", 2)[-2:], e)
                continue
            links = [x for x in re.findall(r'href="([^"]+\.xlsx)"', html) if "IIS" in x.upper()]
            if links:
                xlsx = links[-1] if links[-1].startswith("http") else "https://www.gov.br" + links[-1]
                log.info("Planilha: %s", xlsx)
                return xlsx, abrir(xlsx)
        a, m = (a - 1, 12) if m == 1 else (a, m - 1)
    raise SystemExit("Nenhuma planilha do IIS achada nos boletins dos últimos meses")


def ler_planilha(df: pd.DataFrame) -> tuple[pd.DataFrame, list[str]]:
    """Planilha larga (CD_MUN, NM_MUNICIP, UF, IIS3_AAAA_MM, IIS6_AAAA_MM...) -> (municípios, meses AAAA-MM).

    Devolve um DataFrame com codigo, nome, uf e colunas iis3_AAAA-MM / iis6_AAAA-MM (inteiros de 1 a 6 ou vazio).
    """
    cols = {c: str(c).strip().upper() for c in df.columns}
    df = df.rename(columns=cols)
    for obrig in ("CD_MUN", "NM_MUNICIP", "UF"):
        if obrig not in df.columns:
            raise ValueError(f"planilha sem a coluna {obrig}: {list(df.columns)[:8]}")
    achados = [re.fullmatch(r"IIS3_(\d{4})_(\d{2})", c) for c in df.columns]
    meses = sorted({f"{r.group(1)}-{r.group(2)}" for r in achados if r})
    if not meses:
        raise ValueError("planilha sem colunas IIS3_AAAA_MM")
    saida = pd.DataFrame({
        "codigo": df["CD_MUN"].astype(str).str.replace(r"\D", "", regex=True).str[:7],
        "nome": df["NM_MUNICIP"].astype(str).str.strip(),
        "uf": df["UF"].astype(str).str.strip().str.upper(),
    })  # fmt: skip
    for escala in ("3", "6"):
        for mes in meses:
            col = f"IIS{escala}_{mes.replace('-', '_')}"
            v = pd.to_numeric(df[col], errors="coerce") if col in df.columns else pd.Series(pd.NA, index=df.index)
            saida[f"iis{escala}_{mes}"] = v.where(v.between(1, 6)).astype("Int64")
    return saida[saida["codigo"].str.len() == 7].reset_index(drop=True), meses


def _contagem(valores) -> dict[str, int]:
    c = Counter(int(v) for v in valores if not pd.isna(v))
    return {str(k): c.get(k, 0) for k in CLASSES}


def montar(mun: pd.DataFrame, meses: list[str], nomes: dict[str, str] | None = None) -> tuple[dict, dict]:
    """(resumo do Brasil e dos estados, {UF: municípios com a série dos últimos 24 meses})."""
    nomes = nomes or {}
    ultimo = meses[-1]
    serie = meses[-MESES_SERIE:]

    def bloco(g: pd.DataFrame) -> dict:
        return {
            "atual": _contagem(g[f"iis3_{ultimo}"]),
            "serie": [[m, _contagem(g[f"iis3_{m}"])] for m in serie],
        }

    resumo = {
        "fonte": "Cemaden, Índice Integrado de Seca (IIS)",
        "mes": ultimo,
        "baixado_em": date.today().isoformat(),
        "classes": {str(k): v for k, v in CLASSES.items()},
        "brasil": bloco(mun),
        "ufs": {uf: bloco(g) for uf, g in mun.groupby("uf")},
    }
    detalhe = {}
    for uf, g in mun.groupby("uf"):
        lista = []
        for _, r in g.iterrows():
            iis3 = [None if pd.isna(r[f"iis3_{m}"]) else int(r[f"iis3_{m}"]) for m in serie]
            iis6 = r[f"iis6_{ultimo}"]
            lista.append({
                "codigo": r["codigo"],
                "nome": nomes.get(r["codigo"]) or str(r["nome"]).title(),
                "iis3": iis3,
                "iis6": None if pd.isna(iis6) else int(iis6),
                # meses seguidos, até o último, com seca moderada ou pior (classe 4 ou menos)
                "meses_seca": next((i for i, v in enumerate(reversed(iis3)) if v is None or v > 4), len(iis3)),
            })  # fmt: skip
        lista.sort(key=lambda x: x["nome"])
        detalhe[uf] = {"uf": uf, "mes": ultimo, "meses": serie, "municipios": lista}
    return resumo, detalhe


def _nomes_municipios() -> dict[str, str]:
    """Nome com acento, do arquivo de saneamento (Censo 2022); a planilha do Cemaden vem em maiúsculas."""
    nomes = {}
    for arq in sorted((config.PUBLICADO_DIR / "saneamento" / "uf").glob("*.json")):
        for m in json.loads(arq.read_text(encoding="utf-8"))["municipios"]:
            nomes[str(m["codigo"])] = m["nome"]
    return nomes


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--planilha", type=Path, help="planilha do IIS já baixada")
    args = ap.parse_args()
    CACHE.mkdir(parents=True, exist_ok=True)
    if args.planilha:
        bruto = args.planilha.read_bytes()
    else:
        url, bruto = achar_planilha()
        (CACHE / url.rsplit("/", 1)[-1].replace("copy_of_", "")).write_bytes(bruto)
    mun, meses = ler_planilha(pd.read_excel(io.BytesIO(bruto), sheet_name=0))
    resumo, detalhe = montar(mun, meses, _nomes_municipios())
    pasta = config.PUBLICADO_DIR / "secas"
    (pasta / "uf").mkdir(parents=True, exist_ok=True)
    gravar = lambda p, d: p.write_text(json.dumps(d, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")  # noqa: E731
    gravar(pasta / "resumo.json", resumo)
    for uf, d in detalhe.items():
        gravar(pasta / "uf" / f"{uf}.json", d)
    br, ro = resumo["brasil"]["atual"], resumo["ufs"].get("RO", {}).get("atual", {})
    print(f"IIS3 de {resumo['mes']} ({len(mun)} municípios, histórico desde {meses[0]})")
    print("Brasil:", {CLASSES[int(k)]: v for k, v in br.items()})
    print("Rondônia:", {CLASSES[int(k)]: v for k, v in ro.items()})
    pv = next((m for m in detalhe.get("RO", {}).get("municipios", []) if m["codigo"] == "1100205"), None)
    print("Porto Velho:", pv)
    print(f"Gravado em {pasta}")
