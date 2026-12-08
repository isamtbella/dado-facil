"""Configuração central do pipeline do portal, lida de variáveis de ambiente."""

import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]

DUCKDB_PATH = Path(os.getenv("DUCKDB_PATH", ROOT / "data" / "warehouse.duckdb"))
RAW_DIR = Path(os.getenv("RAW_DIR", ROOT / "data" / "raw"))
SAMPLE_DIR = ROOT / "data" / "sample"
SEEDS_DIR = ROOT / "transform" / "seeds"

# Onde o site (Next.js) lê os dados publicados
PUBLICADO_DIR = Path(os.getenv("PUBLICADO_DIR", ROOT / "web" / "public" / "dados"))

# Arboviroses acompanhadas e quantos anos de histórico baixar
DOENCAS = [d.strip() for d in os.getenv("DOENCAS", "dengue,chikungunya").split(",") if d.strip()]
ANOS_HISTORICO = int(os.getenv("ANOS_HISTORICO", "2"))

USER_AGENT = "monitora-cidadao/0.1 (portal de dados públicos; projeto de estudo)"
