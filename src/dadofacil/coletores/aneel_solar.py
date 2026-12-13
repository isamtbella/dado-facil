"""Energia solar nas casas e empresas: sistemas de micro e minigeração distribuída por estado e município (ANEEL).

A ANEEL publica todo dia a lista de empreendimentos de geração distribuída (painéis no telhado, em terrenos
ou em fazendas solares que abatem a conta de luz). Este coletor roda no computador, uma vez por mês:

    python -m dadofacil.coletores.aneel_solar

Contas:
- só fonte solar (SigTipoGeracao = UFV), que é quase toda a geração distribuída;
- um sistema = um empreendimento registrado na distribuidora; potência em kW instalados;
- "casas e empresas que recebem os créditos": unidades consumidoras que usam a energia gerada (o sistema pode
  ficar em outro endereço, como numa fazenda solar);
- ano de cada sistema pela data de registro na distribuidora (DthAtualizaCadastralEmpreend);
- por mil moradores com a população do Censo 2022 (página de saneamento).
Nada de nome, CPF ou CNPJ sai do computador: o arquivo só é somado.
"""

from __future__ import annotations

import io
import json
import logging
import tempfile
import urllib.request
import zipfile
from pathlib import Path

import pandas as pd

from dadofacil import config
from dadofacil.coletores.seguranca_publica import _pop_municipios
from dadofacil.http import NAVEGADOR

log = logging.getLogger(__name__)

URL = (
    "https://dadosabertos.aneel.gov.br/dataset/5e0fafd2-21b9-4d5b-b622-40438d40aba2/resource/"
    "b1bd71e7-d0ad-4214-9053-cbd58e9564a7/download/empreendimento-geracao-distribuida.zip"
)
COLUNAS = {
    "DatGeracaoConjuntoDados": "ref",
    "SigUF": "uf",
    "CodMunicipioIbge": "codigo",
    "NomMunicipio": "nome",
    "DscClasseConsumo": "classe",
    "SigTipoGeracao": "tipo",
    "DthAtualizaCadastralEmpreend": "data",
    "QtdUCRecebeCredito": "ucs",
    "MdaPotenciaInstaladaKW": "kw",
}
CLASSES = {
    "Residencial": "residencial",
    "Comercial": "comercial",
    "Rural": "rural",
    "Industrial": "industrial",
}  # as demais (poder público, serviço público, iluminação) entram em "outros"


def ler(conteudo: bytes | Path) -> pd.DataFrame:
    """Só os sistemas solares, com as colunas usadas (o arquivo tem ~4 milhões de linhas)."""
    origem = io.BytesIO(conteudo) if isinstance(conteudo, bytes) else conteudo
    with zipfile.ZipFile(origem) as z:
        nome = next(n for n in z.namelist() if n.lower().endswith(".csv"))
        brutos = z.read(nome)
    for codificacao in ("utf-8", "latin-1"):
        try:
            df = pd.read_csv(
                io.BytesIO(brutos), sep=";", usecols=list(COLUNAS), dtype=str, encoding=codificacao, low_memory=False
            )
            break
        except UnicodeDecodeError:
            continue
    df = df.rename(columns=COLUNAS)
    df = df[df["tipo"].str.strip().str.upper() == "UFV"].copy()
    kw = df["kw"].str.strip()
    kw = kw.where(~kw.str.contains(","), kw.str.replace(".", "", regex=False).str.replace(",", ".", regex=False))
    df["kw"] = pd.to_numeric(kw, errors="coerce").fillna(0)
    df["ucs"] = pd.to_numeric(df["ucs"], errors="coerce").fillna(1).clip(lower=1)
    df["ano"] = pd.to_numeric(df["data"].str[:4], errors="coerce")
    df["mes"] = df["data"].str[:7]
    df["codigo"] = df["codigo"].str.strip().str.zfill(7)
    df["uf"] = df["uf"].str.strip()
    df["classe"] = df["classe"].map(CLASSES).fillna("outros")
    return df.drop(columns=["tipo", "data"])


def _bloco(g: pd.DataFrame, pop: int | None, ano_fechado: int, ultimos: list[str]) -> dict:
    classes = g.groupby("classe").agg(n=("kw", "size"), kw=("kw", "sum"))
    anos = g[g["ano"].between(2012, ano_fechado)].groupby("ano").agg(n=("kw", "size"), kw=("kw", "sum"))
    recentes = g[g["mes"].isin(ultimos)]
    return {
        "sistemas": int(len(g)),
        "mw": round(float(g["kw"].sum()) / 1000, 1),
        "ucs": int(g["ucs"].sum()),
        "por_mil": round(1000 * len(g) / pop, 1) if pop else None,
        "kw_medio": round(float(g["kw"].mean()), 1) if len(g) else None,
        "classes": {c: [int(r.n), round(float(r.kw) / 1000, 1)] for c, r in classes.iterrows()},
        "por_ano": [[int(a), int(r.n), round(float(r.kw) / 1000, 1)] for a, r in anos.iterrows()],
        "ultimos12": int(len(recentes)),
    }


def montar(df: pd.DataFrame, pop_mun: dict[str, int]) -> tuple[dict, dict]:
    ref = str(df["ref"].dropna().max())[:10]
    fim = pd.Period(ref[:7], freq="M") - 1  # o mês corrente ainda está em andamento
    ultimos = [str(fim - i) for i in range(12)]
    ano_fechado = int(ref[:4]) - 1
    pop_uf: dict[str, int] = {}
    sigla = df.assign(c2=df["codigo"].str[:2]).groupby("c2")["uf"].first().to_dict()  # código do IBGE -> UF
    for cod, p in pop_mun.items():
        uf = sigla.get(cod[:2])
        if uf:
            pop_uf[uf] = pop_uf.get(uf, 0) + p
    resumo = {
        "fonte": "ANEEL, Relação de empreendimentos de micro e minigeração distribuída",
        "ref": ref,
        "ultimos12_de": ultimos[-1],
        "ultimos12_ate": ultimos[0],
        "ano_fechado": ano_fechado,
        "brasil": _bloco(df, sum(pop_mun.values()) or None, ano_fechado, ultimos),
        "ufs": {},
    }
    detalhe = {}
    for uf, g in df.groupby("uf"):
        resumo["ufs"][uf] = _bloco(g, pop_uf.get(uf), ano_fechado, ultimos)
        municipios = []
        for cod, m in g.groupby("codigo"):
            pop = pop_mun.get(cod)
            por_classe = m["classe"].value_counts()
            anos = m[m["ano"].between(2012, ano_fechado)].groupby("ano").size()
            municipios.append(
                {
                    "codigo": cod,
                    "nome": str(m["nome"].iloc[0]).strip(),
                    "sistemas": int(len(m)),
                    "kw": round(float(m["kw"].sum()), 1),
                    "ucs": int(m["ucs"].sum()),
                    "por_mil": round(1000 * len(m) / pop, 1) if pop else None,
                    "residencial": int(por_classe.get("residencial", 0)),
                    "ultimos12": int(m["mes"].isin(ultimos).sum()),
                    "por_ano": [[int(a), int(n)] for a, n in anos.items()],
                }
            )
        municipios.sort(key=lambda x: x["nome"])
        detalhe[uf] = {"uf": uf, "ref": ref, "municipios": municipios}
    return resumo, detalhe


def baixar() -> Path:
    destino = Path(tempfile.gettempdir()) / "aneel_gd.zip"
    pedido = urllib.request.Request(URL, headers={"User-Agent": NAVEGADOR})
    with urllib.request.urlopen(pedido, timeout=900) as r, destino.open("wb") as f:
        while bloco := r.read(1 << 20):
            f.write(bloco)
    log.info("Baixado (%.0f MB)", destino.stat().st_size / 1e6)
    return destino


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    arquivo = baixar()
    df = ler(arquivo)
    log.info("%d sistemas solares", len(df))
    resumo, detalhe = montar(df, _pop_municipios())
    pasta = config.PUBLICADO_DIR / "solar"
    (pasta / "uf").mkdir(parents=True, exist_ok=True)
    gravar = lambda p, d: p.write_text(json.dumps(d, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")  # noqa: E731
    gravar(pasta / "resumo.json", resumo)
    for uf, d in detalhe.items():
        gravar(pasta / "uf" / f"{uf}.json", d)
    br, ro = resumo["brasil"], resumo["ufs"].get("RO", {})
    print(f"Dados de {resumo['ref']}")
    print(f"Brasil: {br['sistemas']} sistemas, {br['mw']} MW, {br['por_mil']} por mil moradores")
    print(f"Rondônia: {ro.get('sistemas')} sistemas, {ro.get('mw')} MW, {ro.get('por_mil')} por mil")
    pv = next((m for m in detalhe.get("RO", {}).get("municipios", []) if m["codigo"] == "1100205"), None)
    print(f"Porto Velho: {pv}")
    print(f"Gravado em {pasta}")
    arquivo.unlink(missing_ok=True)
