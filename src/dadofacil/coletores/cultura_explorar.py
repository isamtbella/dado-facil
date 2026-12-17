"""Cultura e lazer: mostra o formato dos arquivos baixados à mão, para escrever o coletor do tema.

Coloque em data/cache/cultura/ os arquivos baixados pelo navegador (qualquer nome):
- Ancine: "Salas de exibição" (dados.gov.br, organização Agência Nacional do Cinema), .csv
- SNBP: cadastro de bibliotecas públicas e comunitárias 2025-2026 (dados.cultura.gov.br), .csv ou .xlsx
- IBGE: base de dados da MUNIC 2021 (Base_MUNIC_2021.xlsx, ou o .zip que a contém)

    python -m dadofacil.coletores.cultura_explorar

Mostra, de cada arquivo, as abas (planilhas), as colunas e as primeiras linhas; na MUNIC, só a aba de cultura.
"""

from __future__ import annotations

import io
import zipfile

import pandas as pd

from dadofacil import config

PASTA = config.CACHE_DIR / "cultura"


def mostrar(nome: str, df: pd.DataFrame) -> None:
    print(f"\n----- {nome}: {len(df)} linhas, {len(df.columns)} colunas")
    print("Colunas:", list(df.columns)[:80])
    with pd.option_context("display.max_columns", 30, "display.width", 250, "display.max_colwidth", 40):
        print(df.head(3).to_string())


def ler_csv(nome: str, dados: bytes) -> None:
    for sep in (";", ",", "\t", "|"):
        for enc in ("utf-8-sig", "latin-1"):
            try:
                df = pd.read_csv(io.BytesIO(dados), sep=sep, encoding=enc, dtype=str, nrows=2000)
            except Exception:
                continue
            if len(df.columns) > 2:
                mostrar(f"{nome} (sep={sep!r}, {enc})", df)
                return
    print(f"\n----- {nome}: não consegui ler como CSV; começo do arquivo: {dados[:300]!r}")


def ler_xlsx(nome: str, dados: bytes) -> None:
    abas = pd.ExcelFile(io.BytesIO(dados)).sheet_names
    print(f"\n===== {nome}: abas {abas}")
    escolhidas = [a for a in abas if "cult" in a.lower()] or abas[:3]
    for aba in escolhidas:
        df = pd.read_excel(io.BytesIO(dados), sheet_name=aba, dtype=str, nrows=2000)
        mostrar(f"{nome} / aba {aba}", df)


def ler(nome: str, dados: bytes) -> None:
    n = nome.lower()
    if n.endswith(".zip"):
        with zipfile.ZipFile(io.BytesIO(dados)) as z:
            for interno in z.namelist():
                if interno.lower().endswith((".csv", ".xlsx", ".xls")):
                    ler(f"{nome}/{interno}", z.read(interno))
    elif n.endswith((".xlsx", ".xls")):
        ler_xlsx(nome, dados)
    elif n.endswith((".csv", ".txt")):
        ler_csv(nome, dados)


if __name__ == "__main__":
    PASTA.mkdir(parents=True, exist_ok=True)
    arquivos = sorted(p for p in PASTA.iterdir() if p.is_file())
    if not arquivos:
        raise SystemExit(f"Nenhum arquivo em {PASTA}. Baixe os arquivos pelo navegador e coloque lá.")
    for arq in arquivos:
        ler(arq.name, arq.read_bytes())
