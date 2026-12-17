"""Cultura e lazer por município: cinemas (ANCINE) e equipamentos culturais e de lazer (IBGE, MUNIC 2021).

Os arquivos são baixados à mão (os sites não têm endereço fixo para download) e ficam em data/cache/cultura/:

- salas-de-exibicao-e-complexos.csv: ANCINE, salas de cinema registradas (dados.gov.br);
- Base_MUNIC_2021*.xlsx: IBGE, Pesquisa de Informações Básicas Municipais 2021, aba Cultura (equipamentos).

O cadastro de bibliotecas do SNBP (Ministério da Cultura) não entra: o registro é voluntário e está muito
incompleto (Rondônia tem 13 bibliotecas cadastradas). A existência de biblioteca pública vem da MUNIC.

    python -m dadofacil.coletores.cultura

Contas:
- cinema: só salas "EM FUNCIONAMENTO" e que não são itinerantes; complexo = o endereço que reúne as salas;
- equipamentos: o que a prefeitura declarou existir no município em 2021 (MUNIC), sem contar quantos;
- por 100 mil moradores e "moradores em cidade com cinema" com a população do Censo 2022.
A ANCINE traz o nome do município, não o código: o nome é comparado sem acento, espaço nem apóstrofo.
"""

from __future__ import annotations

import json
import logging
import unicodedata
from pathlib import Path

import pandas as pd

from dadofacil import config
from dadofacil.coletores.seguranca_publica import _pop_municipios

log = logging.getLogger(__name__)

PASTA = config.CACHE_DIR / "cultura"
# equipamentos da MUNIC 2021 (aba Cultura, bloco 5.7): chave -> (variável, nome no site)
EQUIPAMENTOS = {
    "biblioteca": ("Mcul3901", "Biblioteca pública"),
    "museu": ("Mcul3902", "Museu"),
    "teatro": ("Mcul3903", "Teatro ou sala de espetáculos"),
    "centro_cultural": ("Mcul3904", "Centro cultural"),
    "estadio": ("Mcul3906", "Estádio ou ginásio"),
    "artesanato": ("Mcul3907", "Centro de artesanato"),
    "livraria": ("Mcul3913", "Livraria"),
    "galeria": ("Mcul3914", "Galeria de arte"),
    "clube": ("Mcul3916", "Clube ou associação recreativa"),
}
# grafias diferentes do nome do município (ANCINE -> IBGE), sem acento e só letras e números
APELIDOS = {
    ("RJ", "CAMPOSDOSGOITACAZES"): "CAMPOSDOSGOYTACAZES",
}


def chave(nome) -> str:
    s = unicodedata.normalize("NFKD", str(nome or "")).encode("ascii", "ignore").decode().upper()
    return "".join(c for c in s if c.isalnum())


def _arquivo(padrao: str) -> Path:
    achados = sorted(PASTA.glob(padrao))
    if not achados:
        raise SystemExit(f"Falta o arquivo {padrao} em {PASTA}/ (veja as instruções no topo deste arquivo)")
    return achados[-1]


def municipios_ibge() -> dict[tuple[str, str], tuple[str, str]]:
    """(UF, nome sem acento) -> (código do IBGE, nome), da página de saneamento já publicada."""
    mapa = {}
    for arq in sorted((config.PUBLICADO_DIR / "saneamento" / "uf").glob("*.json")):
        d = json.loads(arq.read_text(encoding="utf-8"))
        for m in d["municipios"]:
            mapa[(d["uf"], chave(m["nome"]))] = (str(m["codigo"]), m["nome"])
    return mapa


def _codigo(mapa: dict, uf: str, nome: str, faltando: set) -> str | None:
    k = chave(nome)
    k = APELIDOS.get((uf, k), k)
    achado = mapa.get((uf, k))
    if not achado:
        faltando.add(f"{uf} {nome}")
        return None
    return achado[0]


def ler_cinemas(mapa: dict, faltando: set) -> pd.DataFrame:
    df = pd.read_csv(_arquivo("salas-de-exibicao*.csv"), sep=";", dtype=str, encoding="utf-8")
    df = df[(df["SITUACAO_SALA"].str.strip() == "EM FUNCIONAMENTO") & (df["COMPLEXO_ITINERANTE"].str.strip() != "SIM")]
    df = df.assign(
        codigo=[
            _codigo(mapa, u.strip(), n, faltando)
            for u, n in zip(df["UF_COMPLEXO"], df["MUNICIPIO_COMPLEXO"], strict=True)
        ],
        assentos=pd.to_numeric(df["ASSENTOS_SALA"], errors="coerce").fillna(0),
    )
    df = df[df["codigo"].notna()]
    return df.groupby("codigo").agg(
        salas=("REGISTRO_SALA", "nunique"), complexos=("REGISTRO_COMPLEXO", "nunique"), assentos=("assentos", "sum")
    )


def ler_munic() -> pd.DataFrame:
    df = pd.read_excel(_arquivo("Base_MUNIC_2021*.xlsx"), sheet_name="Cultura", dtype=str)
    df = df.assign(codigo=df["CodMun"].str.strip().str.zfill(7))
    tem = {k: df[v].str.strip().map({"Sim": True, "Não": False}) for k, (v, _) in EQUIPAMENTOS.items()}
    return pd.DataFrame(tem).set_index(df["codigo"])


def _bloco(ms: list[dict], pop: int | None) -> dict:
    respondeu = [m for m in ms if m.get("tem") is not None]
    salas = sum(m["salas"] for m in ms)
    pop_cinema = sum(m["pop"] or 0 for m in ms if m["salas"])
    return {
        "municipios": len(ms),
        "salas": salas,
        "complexos": sum(m["complexos"] for m in ms),
        "assentos": sum(m["assentos"] for m in ms),
        "salas_por_100mil": round(1e5 * salas / pop, 2) if pop else None,
        "com_cinema": sum(1 for m in ms if m["salas"]),
        "pop_com_cinema_pct": round(100 * pop_cinema / pop, 1) if pop else None,
        # % dos municípios que declararam ter cada equipamento (MUNIC 2021; só os que responderam)
        "equipamentos_pct": {
            k: round(100 * sum(1 for m in respondeu if k in m["tem"]) / len(respondeu), 1) if respondeu else None
            for k in EQUIPAMENTOS
        },
    }


def montar(mapa: dict, cinemas: pd.DataFrame, munic: pd.DataFrame, pop_mun: dict[str, int]) -> tuple[dict, dict]:
    por_uf: dict[str, list[dict]] = {}
    for (uf, _), (codigo, nome) in sorted(mapa.items(), key=lambda x: x[1][1]):
        c = cinemas.loc[codigo] if codigo in cinemas.index else None
        e = munic.loc[codigo] if codigo in munic.index else None
        tem = None
        if e is not None and e.notna().any():
            tem = [k for k in EQUIPAMENTOS if e[k] is True]
        pop = pop_mun.get(codigo)
        salas = int(c["salas"]) if c is not None else 0
        por_uf.setdefault(uf, []).append(
            {
                "codigo": codigo,
                "nome": nome,
                "pop": pop,
                "salas": salas,
                "complexos": int(c["complexos"]) if c is not None else 0,
                "assentos": int(c["assentos"]) if c is not None else 0,
                "salas_por_100mil": round(1e5 * salas / pop, 1) if pop else None,
                "tem": tem,
            }
        )
    todos = [m for ms in por_uf.values() for m in ms]
    resumo = {
        "fonte": "ANCINE (salas de exibição) e IBGE (MUNIC 2021)",
        "equipamentos": {k: nome for k, (_, nome) in EQUIPAMENTOS.items()},
        "brasil": _bloco(todos, sum(m["pop"] or 0 for m in todos) or None),
        "ufs": {},
    }
    detalhe = {}
    for uf, ms in sorted(por_uf.items()):
        resumo["ufs"][uf] = _bloco(ms, sum(m["pop"] or 0 for m in ms) or None)
        detalhe[uf] = {"uf": uf, "municipios": [{k: v for k, v in m.items() if k != "pop"} for m in ms]}
    return resumo, detalhe


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    mapa = municipios_ibge()
    if not mapa:
        raise SystemExit("Rode antes o coletor do Censo (python -m dadofacil.coletores.ibge_saneamento)")
    faltando: set[str] = set()
    cinemas, munic = ler_cinemas(mapa, faltando), ler_munic()
    if faltando:
        log.warning("%d nomes de município sem par no IBGE (ficam de fora): %s", len(faltando), sorted(faltando)[:40])
    resumo, detalhe = montar(mapa, cinemas, munic, _pop_municipios())
    pasta = config.PUBLICADO_DIR / "cultura"
    (pasta / "uf").mkdir(parents=True, exist_ok=True)
    gravar = lambda p, d: p.write_text(json.dumps(d, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")  # noqa: E731
    gravar(pasta / "resumo.json", resumo)
    for uf, d in detalhe.items():
        gravar(pasta / "uf" / f"{uf}.json", d)
    br, ro = resumo["brasil"], resumo["ufs"].get("RO", {})
    print(f"Brasil: {br['salas']} salas de cinema em {br['com_cinema']} municípios", end=" ")
    print(f"({br['pop_com_cinema_pct']}% dos moradores)")
    print(f"Rondônia: {ro.get('salas')} salas em {ro.get('com_cinema')} municípios", end="; ")
    print(f"equipamentos: {ro.get('equipamentos_pct')}")
    for cod in ("1100205", "1100122"):
        m = next((x for x in detalhe.get("RO", {}).get("municipios", []) if x["codigo"] == cod), None)
        print(m)
    print(f"Gravado em {pasta}")
