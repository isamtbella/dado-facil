"""Transporte público: quanto subiu a passagem (IPCA do IBGE) e cidades com tarifa zero.

1. Passagem: IPCA pela API do SIDRA (tabela 7060, desde janeiro de 2020), variação de cada mês (variável 63)
   de ônibus urbano, metrô, trem, integração, ônibus intermunicipal, transporte por aplicativo e táxi,
   além do índice geral para comparar. Vem para o Brasil e as 16 áreas onde o IBGE pesquisa preços
   (regiões metropolitanas e capitais). Juntando os meses, sai quanto cada um subiu desde janeiro de 2020,
   em 12 meses e no ano.

2. Tarifa zero: mapeamento colaborativo das cidades com tarifa zero universal (planilha pública no Google
   Sheets, organizada pelo pesquisador Daniel Santini). Não há lista oficial do governo; o levantamento
   da NTU (empresas de ônibus) chega a números um pouco diferentes.

Roda no computador, fora da atualização semanal:

    python -m dadofacil.coletores.transporte_publico --teste   # baixa e mostra o Brasil e a planilha
    python -m dadofacil.coletores.transporte_publico           # grava web/public/dados/transporte-publico/

Os downloads ficam em data/cache/transporte/ (local, fora do Git).
"""

from __future__ import annotations

import argparse
import csv
import io
import json
import logging
import re
import time
import unicodedata
from datetime import date
from pathlib import Path

import pandas as pd

from dadofacil import config
from dadofacil.coletores.ibge_ipca import ler_resposta
from dadofacil.http import abrir_insistindo

log = logging.getLogger(__name__)

CACHE = config.CACHE_DIR / "transporte"
SIDRA = "https://apisidra.ibge.gov.br/values/t/7060/{nivel}/all/v/63/p/all/c315/{categorias}"
NIVEIS = ["n1", "n7", "n6"]
PLANILHA_ID = "1p2CS6RMhnCF1Rdzo-RizjR-sAG5xJ5WhpcrTJItnktc"
PLANILHA_GID = "647725414"
PLANILHA = f"https://docs.google.com/spreadsheets/d/{PLANILHA_ID}/export?format=csv&gid={PLANILHA_GID}"
PLANILHA_VER = f"https://docs.google.com/spreadsheets/d/{PLANILHA_ID}/edit?gid={PLANILHA_GID}"

# código da categoria no SIDRA (classificação 315) -> (chave, código do IPCA, nome)
ITENS = {
    "7169": ("geral", "", "Inflação geral (IPCA)"),
    "7627": ("publico", "5101", "Transporte público (média)"),
    "7628": ("onibus", "5101001", "Ônibus urbano"),
    "47650": ("integracao", "5101053", "Integração (ônibus, metrô e trem)"),
    "7635": ("metro", "5101011", "Metrô"),
    "7630": ("trem", "5101004", "Trem"),
    "7631": ("intermunicipal", "5101006", "Ônibus intermunicipal"),
    "47649": ("aplicativo", "5101051", "Transporte por aplicativo"),
    "7629": ("taxi", "5101002", "Táxi"),
}
POR_NOME = {cod: chave for chave, cod, _ in ITENS.values() if cod}


def _categoria(nome: str) -> str | None:
    """'5101001.Ônibus urbano' -> 'onibus'; 'Índice geral' -> 'geral'."""
    if nome.lower().startswith("índice geral"):
        return "geral"
    return POR_NOME.get(str(nome).split(".")[0].strip())


def _uf(local_nome: str) -> str | None:
    m = re.search(r"-\s*([A-Z]{2})\s*$", str(local_nome))
    return m.group(1) if m else None


def acumulado(variacoes: list[float]) -> float | None:
    """Junta variações mensais (%) numa variação total (%); None se faltar algum mês."""
    if not variacoes or any(v is None or pd.isna(v) for v in variacoes):
        return None
    total = 1.0
    for v in variacoes:
        total *= 1 + v / 100
    return round((total - 1) * 100, 2)


def montar_passagem(df: pd.DataFrame) -> dict:
    """df com colunas local, local_nome, periodo (AAAAMM), categoria (nome do SIDRA) e valor (% no mês)."""
    df = df.assign(chave=df["categoria"].map(_categoria)).dropna(subset=["chave"])
    periodos = sorted(df["periodo"].astype(str).unique())
    if not periodos:
        raise SystemExit("O SIDRA não devolveu dados do IPCA de transporte")
    ultimo = periodos[-1]
    ano = ultimo[:4]
    locais = []
    for (local, nome), g in df.groupby(["local", "local_nome"], sort=False):
        mes = {(c, str(p)): v for c, p, v in zip(g["chave"], g["periodo"], g["valor"], strict=True)}
        itens = {}
        for chave, _, _ in ITENS.values():
            serie = [mes.get((chave, p)) for p in periodos]
            if all(v is None or pd.isna(v) for v in serie):
                continue
            itens[chave] = {
                "desde_2020": acumulado(serie),
                "m12": acumulado(serie[-12:]),
                "ano": acumulado([mes.get((chave, p)) for p in periodos if p.startswith(ano)]),
                "mes": None if serie[-1] is None or pd.isna(serie[-1]) else round(float(serie[-1]), 2),
            }
        if "onibus" not in itens and "publico" not in itens:
            continue
        # índice (dez/2019 = 100) mês a mês do ônibus urbano e da inflação geral, para o gráfico
        indice, i_on, i_ge = [], 100.0, 100.0
        for p in periodos:
            on, ge = mes.get(("onibus", p)), mes.get(("geral", p))
            i_on = None if i_on is None or on is None or pd.isna(on) else i_on * (1 + on / 100)
            i_ge = None if i_ge is None or ge is None or pd.isna(ge) else i_ge * (1 + ge / 100)
            indice.append([p, None if i_on is None else round(i_on, 2), None if i_ge is None else round(i_ge, 2)])
        # meses em que a passagem de ônibus subiu forte (costuma ser o mês do reajuste)
        on_mes = {p: mes.get(("onibus", p)) for p in periodos}
        altas = [[p, round(float(v), 2)] for p, v in on_mes.items() if v is not None and not pd.isna(v) and v >= 3]
        brasil = str(local) == "BR"
        locais.append({
            "id": "BR" if brasil else str(local),
            "nome": "Brasil" if brasil else str(nome),
            "uf": None if brasil else _uf(nome),
            "itens": itens,
            "indice": indice,
            "altas": altas[-6:],
        })  # fmt: skip
    locais.sort(key=lambda x: (x["id"] != "BR", _sem_acento(x["nome"])))
    return {
        "fonte": "IBGE, IPCA (tabela 7060 do SIDRA)",
        "inicio": periodos[0],
        "fim": ultimo,
        "itens": [{"chave": c, "nome": n} for c, _, n in ITENS.values()],
        "locais": locais,
    }


def _sem_acento(texto: str) -> str:
    t = unicodedata.normalize("NFKD", str(texto)).encode("ascii", "ignore").decode().lower()
    return " ".join(t.split())


def ler_tarifa_zero(texto: str) -> list[dict]:
    """Lê a planilha (CSV) achando as colunas pelo nome; fica só a linha com código IBGE de 7 dígitos."""
    linhas = list(csv.reader(io.StringIO(texto)))
    cab_i = next((i for i, lin in enumerate(linhas) if any("codigo ibge" in _sem_acento(c) for c in lin)), None)
    if cab_i is None:
        raise ValueError(f"planilha sem a coluna 'Código IBGE': {linhas[:2]}")
    cab = [_sem_acento(c) for c in linhas[cab_i]]

    def col(*nomes: str) -> int | None:
        return next((i for i, c in enumerate(cab) if any(n in c for n in nomes)), None)

    i_nome, i_uf, i_pop = col("cidade", "municipio"), col("estado", "uf"), col("populacao")
    i_ini, i_cod, i_tipo = col("inicio", "desde", "ano"), col("codigo ibge"), col("tipo", "modo")
    cidades = []
    for lin in linhas[cab_i + 1 :]:

        def pega(i: int | None, lin: list[str] = lin) -> str:
            return lin[i].strip() if i is not None and i < len(lin) else ""

        cod = re.sub(r"\D", "", pega(i_cod))
        if len(cod) != 7:
            continue
        pop = re.sub(r"\D", "", pega(i_pop))
        ini = re.search(r"(19|20)\d{2}", pega(i_ini))
        cidades.append({
            "codigo": cod,
            "nome": " ".join(pega(i_nome).split()),
            "uf": pega(i_uf).upper()[:2],
            "populacao": int(pop) if pop else None,
            "inicio": int(ini.group(0)) if ini else None,
            "tipo": " ".join(pega(i_tipo).replace(" ,", ",").split()) or None,
        })  # fmt: skip
    vistos, unicas = set(), []
    for c in cidades:
        if c["codigo"] not in vistos:
            vistos.add(c["codigo"])
            unicas.append(c)
    unicas.sort(key=lambda c: (c["uf"], _sem_acento(c["nome"])))
    return unicas


def _baixar(nome: str, url: str, novo: bool) -> bytes:
    CACHE.mkdir(parents=True, exist_ok=True)
    arq = CACHE / nome
    if novo or not arq.exists() or time.time() - arq.stat().st_mtime > 24 * 3600:
        log.info("Baixando %s", url)
        arq.write_bytes(abrir_insistindo(url, timeout=180))
        time.sleep(1)
    return arq.read_bytes()


def baixar_ipca(novo: bool) -> pd.DataFrame:
    partes = []
    for nivel in NIVEIS:
        bruto = _baixar(f"ipca_transporte_{nivel}.json", SIDRA.format(nivel=nivel, categorias=",".join(ITENS)), novo)
        df = ler_resposta(json.loads(bruto), "63")
        if nivel == "n1":
            df["local"] = "BR"
        partes.append(df)
    return pd.concat(partes, ignore_index=True)


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--teste", action="store_true", help="só baixa e mostra o Brasil e a planilha")
    ap.add_argument("--novo", action="store_true", help="baixa de novo, mesmo com cache de menos de 1 dia")
    ap.add_argument("--planilha", type=Path, help="CSV da tarifa zero já baixado (em vez do Google Sheets)")
    args = ap.parse_args()

    passagem = montar_passagem(baixar_ipca(args.novo))
    if args.planilha:
        texto = args.planilha.read_text(encoding="utf-8")
    else:
        texto = _baixar("tarifa_zero.csv", PLANILHA, args.novo).decode("utf-8")
    cidades = ler_tarifa_zero(texto)
    br = passagem["locais"][0]
    print(f"IPCA de {passagem['inicio']} a {passagem['fim']}; {len(passagem['locais'])} locais")
    for chave, d in br["itens"].items():
        print(f"  Brasil, {chave}: desde 2020 {d['desde_2020']}%; 12 meses {d['m12']}%; no ano {d['ano']}%")
    print(f"Tarifa zero: {len(cidades)} cidades; sem ano de início: {sum(c['inicio'] is None for c in cidades)}; "
          f"exemplo: {cidades[:2]}")  # fmt: skip
    if args.teste:
        raise SystemExit(0)
    resumo = {
        "baixado_em": date.today().isoformat(),
        "passagem": passagem,
        "tarifa_zero": {
            "fonte": "Mapeamento colaborativo das cidades com tarifa zero universal (planilha pública)",
            "link": PLANILHA_VER,
            "cidades": cidades,
        },
    }
    pasta = config.PUBLICADO_DIR / "transporte-publico"
    pasta.mkdir(parents=True, exist_ok=True)
    (pasta / "resumo.json").write_text(json.dumps(resumo, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Gravado em {pasta / 'resumo.json'}")
