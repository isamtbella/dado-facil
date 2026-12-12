"""Leitos de hospital: leitos de internação e de UTI por estado e município (CNES, Ministério da Saúde).

O Ministério da Saúde publica no Portal de Dados Abertos do SUS ("Hospitais e Leitos") um arquivo por ano,
com uma linha por hospital e mês: leitos existentes, leitos do SUS e leitos de UTI (adulto, pediátrica,
neonatal…), existentes e do SUS. Roda no computador, uma vez por mês:

    python -m dadofacil.coletores.cnes_leitos

Contas:
- leitos de internação = "leitos existentes" (gerais), sem contar a UTI, que vem à parte (complementares);
- série mensal por estado desde 2019; municípios e hospitais só no mês mais recente;
- leitos por mil moradores e UTI por 10 mil moradores, com a população do Censo 2022 (página de saneamento).
Os anos já fechados ficam guardados em data/cache/leitos; o ano corrente e o anterior são baixados de novo.
"""

from __future__ import annotations

import datetime as dt
import io
import json
import logging
import re
import unicodedata
import urllib.error
import urllib.request
import zipfile

import pandas as pd

from dadofacil import config
from dadofacil.coletores.cnes_ubs import municipios_censo, titulo
from dadofacil.http import NAVEGADOR

log = logging.getLogger(__name__)

BASE = "https://s3.sa-east-1.amazonaws.com/ckan.saude.gov.br/Leitos_SUS/"
ANO_INICIO = 2019
TOP_HOSPITAIS = 15

# nome lógico: começo do nome da coluna, sem acento, espaço e pontuação ("LEITOS EXISTENTE", "LEITOS_EXISTENTES")
COLUNAS = {
    "comp": "comp",
    "uf": "uf",
    "ibge": "coibge",
    "cnes": "cnes",
    "nome": "nomeestabelecimento",
    "natureza": "naturezajuridica",
    "leitos": "leitosexistente",
    "leitos_sus": "leitossus",
    "uti": "utitotalexist",
    "uti_sus": "utitotalsus",
    "uti_adulto": "utiadultoexist",
    "uti_pediatrico": "utipediatricoexist",
    "uti_neonatal": "utineonatalexist",
}
OBRIGATORIAS = ["comp", "uf", "leitos", "leitos_sus", "uti", "uti_sus"]
NUMEROS = ["leitos", "leitos_sus", "uti", "uti_sus", "uti_adulto", "uti_pediatrico", "uti_neonatal"]


def _norm(texto: str) -> str:
    sem = unicodedata.normalize("NFKD", str(texto)).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]", "", sem)


def achar_colunas(colunas: list[str]) -> dict[str, str]:
    achadas = {}
    for logico, prefixo in COLUNAS.items():
        real = next((c for c in colunas if _norm(c) == prefixo), None) or next(
            (c for c in colunas if _norm(c).startswith(prefixo)), None
        )
        if real:
            achadas[logico] = real
    faltam = [c for c in OBRIGATORIAS if c not in achadas]
    if faltam:
        raise ValueError(f"Não achei as colunas {faltam}. Colunas do arquivo: {colunas}")
    return achadas


def ler_csv(dados: bytes) -> pd.DataFrame:
    """Uma linha por hospital e mês, com as colunas lógicas (separador ; ou , e acentos em latin-1 ou UTF-8)."""
    for cod in ("utf-8-sig", "latin-1"):
        try:
            texto = dados.decode(cod)
            break
        except UnicodeDecodeError:
            continue
    primeira = texto.split("\n", 1)[0]
    sep = ";" if primeira.count(";") > primeira.count(",") else ","
    bruto = pd.read_csv(io.StringIO(texto), sep=sep, dtype=str, keep_default_na=False)
    mapa = achar_colunas(list(bruto.columns))
    df = bruto[list(mapa.values())].rename(columns={v: k for k, v in mapa.items()})
    for c in NUMEROS:
        df[c] = pd.to_numeric(df[c], errors="coerce").fillna(0).astype(int) if c in df else 0
    df["comp"] = df["comp"].str.strip().str[:6]
    df["uf"] = df["uf"].str.strip().str.upper()
    return df[df["comp"].str.fullmatch(r"\d{6}") & df["uf"].str.fullmatch(r"[A-Z]{2}")]


def _baixar(ano: int) -> bytes:
    """O arquivo do ano: .zip nos anos recentes, .csv nos anteriores."""
    ultimo_erro: Exception | None = None
    for nome in (f"Leitos_csv_{ano}.zip", f"Leitos_{ano}.csv", f"Leitos_{ano}.zip"):
        try:
            pedido = urllib.request.Request(BASE + nome, headers={"User-Agent": NAVEGADOR})
            with urllib.request.urlopen(pedido, timeout=600) as r:
                dados = r.read()
        except urllib.error.HTTPError as e:
            if e.code not in (403, 404):  # o S3 responde 403 para arquivo que não existe
                raise
            ultimo_erro = e
            continue
        if nome.endswith(".zip"):
            with zipfile.ZipFile(io.BytesIO(dados)) as z:
                csv = next(n for n in z.namelist() if n.lower().endswith(".csv"))
                dados = z.read(csv)
        log.info("%d: %s (%.0f MB)", ano, nome, len(dados) / 1e6)
        return dados
    raise FileNotFoundError(f"Arquivo de leitos de {ano} não encontrado") from ultimo_erro


def resumir_ano(df: pd.DataFrame) -> dict:
    """{"serie": {UF: [[mês, leitos, leitos_sus, uti, uti_sus], ...]}, "ultimo": linhas do mês mais recente}."""
    por_mes = df.groupby(["uf", "comp"])[["leitos", "leitos_sus", "uti", "uti_sus"]].sum().reset_index()
    serie: dict[str, list] = {}
    for r in por_mes.itertuples(index=False):
        mes = f"{r.comp[:4]}-{r.comp[4:]}"
        serie.setdefault(r.uf, []).append([mes, int(r.leitos), int(r.leitos_sus), int(r.uti), int(r.uti_sus)])
    ultimo = df[df["comp"] == df["comp"].max()]
    campos = [c for c in ["uf", "ibge", "cnes", "nome", "natureza", *NUMEROS] if c in ultimo]
    return {"comp": df["comp"].max(), "serie": serie, "ultimo": ultimo[campos].to_dict("records")}


def tipo_hospital(natureza: str | None) -> str | None:
    """Pela natureza jurídica: 1xxx administração pública, 2xxx empresa, 3xxx sem fins lucrativos."""
    c = re.sub(r"\D", "", str(natureza or ""))[:1]
    return {"1": "Público", "2": "Privado", "3": "Filantrópico ou sem fins lucrativos"}.get(c)


def _taxas(b: dict, pop: int | None) -> dict:
    return {
        **b,
        "pop": pop,
        "por_mil": round(1000 * b["leitos"] / pop, 2) if pop else None,
        "sus_por_mil": round(1000 * b["leitos_sus"] / pop, 2) if pop else None,
        "uti_por_10mil": round(10000 * b["uti"] / pop, 2) if pop else None,
        "uti_sus_por_10mil": round(10000 * b["uti_sus"] / pop, 2) if pop else None,
    }


def _soma(linhas: pd.DataFrame) -> dict:
    """Totais, mais a divisão por quem administra o hospital (público, privado, filantrópico)."""
    saida = {c: int(linhas[c].sum()) for c in NUMEROS}
    if "natureza" in linhas:
        tipos = linhas["natureza"].map(tipo_hospital).fillna("Outro")
        saida["por_tipo"] = {
            t: {
                "leitos": int(g["leitos"].sum()),
                "uti": int(g["uti"].sum()),
                "hospitais": int((g["leitos"] + g["uti"] > 0).sum()),
            }
            for t, g in linhas.groupby(tipos)
        }
    saida["hospitais"] = int((linhas["leitos"] + linhas["uti"] > 0).sum())
    return saida


def montar(
    anos: dict[int, dict], cidades: dict[str, tuple[str, str, str]], pop_mun: dict[str, int]
) -> tuple[dict, dict]:
    """(resumo do Brasil e dos estados, {UF: municípios com os hospitais}) a partir de resumir_ano de cada ano."""
    if not anos:
        raise RuntimeError("Nenhum ano de leitos foi lido")
    recente = anos[max(anos)]
    ref = f"{recente['comp'][:4]}-{recente['comp'][4:]}"
    serie: dict[str, dict[str, list]] = {}
    for ano in sorted(anos):
        for uf, linhas in anos[ano]["serie"].items():
            for linha in linhas:
                serie.setdefault(uf, {})[linha[0]] = linha
    meses = sorted({m for s in serie.values() for m in s})
    serie_br = [[m, *(sum(s[m][i] for s in serie.values() if m in s) for i in range(1, 5))] for m in meses]

    ultimo = pd.DataFrame(recente["ultimo"])
    for c in NUMEROS:
        if c not in ultimo:
            ultimo[c] = 0
    pop_uf: dict[str, int] = {}
    for cod7, _, uf in cidades.values():
        pop_uf[uf] = pop_uf.get(uf, 0) + (pop_mun.get(cod7) or 0)

    ufs, detalhe = {}, {}
    for uf, g in ultimo.groupby("uf"):
        ufs[uf] = _taxas(_soma(g), pop_uf.get(uf)) | {"serie": sorted(serie.get(uf, {}).values())}
        municipios = []
        if "ibge" in g:
            for ibge, h in g.groupby(g["ibge"].astype(str).str[:6]):
                cod7, nome, _ = cidades.get(ibge, (None, None, None))
                if not cod7:
                    continue
                hosp = h[h["leitos"] + h["uti"] > 0].sort_values(["leitos", "uti"], ascending=False).head(TOP_HOSPITAIS)
                municipios.append(
                    {"codigo": cod7, "nome": nome}
                    | _taxas(_soma(h), pop_mun.get(cod7))
                    | {
                        "hospitais": [
                            [
                                titulo(r["nome"]),
                                int(r["leitos"]),
                                int(r["leitos_sus"]),
                                int(r["uti"]),
                                int(r["uti_sus"]),
                                tipo_hospital(r.get("natureza")),
                            ]
                            for r in hosp.to_dict("records")
                        ]  # fmt: skip
                    }
                )
        municipios.sort(key=lambda m: _norm(m["nome"]))
        detalhe[uf] = {"uf": uf, "ref": ref, "municipios": municipios}
        ufs[uf]["municipios"] = {
            "total": sum(1 for _, _, u in cidades.values() if u == uf),
            "com_leito": sum(1 for m in municipios if m["leitos"] > 0),
            "com_uti": sum(1 for m in municipios if m["uti"] > 0),
        }

    pop_br = sum(pop_uf.values()) or None
    mun_br = {
        k: sum(u.get("municipios", {}).get(k, 0) for u in ufs.values()) for k in ("total", "com_leito", "com_uti")
    }
    resumo = {
        "fonte": "Ministério da Saúde, CNES (Hospitais e Leitos, Portal de Dados Abertos do SUS)",
        "ref": ref,
        "brasil": _taxas(_soma(ultimo), pop_br) | {"serie": serie_br, "municipios": mun_br},
        "ufs": ufs,
    }
    return resumo, detalhe


def _pop_municipios() -> dict[str, int]:
    pop = {}
    for arq in sorted((config.PUBLICADO_DIR / "saneamento" / "uf").glob("*.json")):
        for m in json.loads(arq.read_text(encoding="utf-8"))["municipios"]:
            if m.get("pop"):
                pop[m["codigo"]] = int(m["pop"])
    return pop


def coletar() -> dict[int, dict]:
    pasta = config.CACHE_DIR / "leitos"
    pasta.mkdir(parents=True, exist_ok=True)
    hoje = dt.date.today()
    anos = {}
    for ano in range(ANO_INICIO, hoje.year + 1):
        cache = pasta / f"{ano}.json"
        if cache.exists() and ano < hoje.year - 1:
            anos[ano] = json.loads(cache.read_text(encoding="utf-8"))
            continue
        try:
            resumo = resumir_ano(ler_csv(_baixar(ano)))
        except FileNotFoundError as e:
            log.warning("%s", e)
            continue
        cache.write_text(json.dumps(resumo, ensure_ascii=False), encoding="utf-8")
        anos[ano] = resumo
    return anos


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    cidades = municipios_censo()
    if not cidades:
        raise SystemExit("Rode antes o coletor do Censo (python -m dadofacil.coletores.ibge_saneamento)")
    resumo, detalhe = montar(coletar(), cidades, _pop_municipios())
    pasta = config.PUBLICADO_DIR / "leitos"
    (pasta / "uf").mkdir(parents=True, exist_ok=True)
    escrever = lambda p, d: p.write_text(json.dumps(d, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")  # noqa: E731
    escrever(pasta / "resumo.json", resumo)
    for uf, d in detalhe.items():
        escrever(pasta / "uf" / f"{uf}.json", d)
    br, ro = resumo["brasil"], resumo["ufs"].get("RO", {})
    print(f"Referência: {resumo['ref']}; série de {br['serie'][0][0]} a {br['serie'][-1][0]}")
    uti = f"{br['uti']} de UTI ({br['uti_por_10mil']} por 10 mil)"
    print(f"Brasil: {br['leitos']} leitos ({br['por_mil']} por mil), {uti}")
    print(f"Rondônia: {ro.get('leitos')} leitos, {ro.get('leitos_sus')} do SUS, {ro.get('uti')} de UTI")
    pv = next((m for m in detalhe.get("RO", {}).get("municipios", []) if m["codigo"] == "1100205"), None)
    if pv:
        print(
            f"Porto Velho: {pv['leitos']} leitos, {pv['uti']} de UTI; hospitais: {[h[0] for h in pv['hospitais'][:3]]}"
        )
    print(f"Gravado em {pasta}")
