"""Cultura e lazer por município: salas de cinema (Ancine), bibliotecas (SNBP) e a MUNIC 2021 (IBGE).

Salas de cinema: conjunto "Salas de Exibição e Complexos Registrados na Ancine" (dados.gov.br, Agência
Nacional do Cinema), um .csv com uma linha por sala, separado por ";". Contamos só as salas com situação
"EM FUNCIONAMENTO" (ficam de fora as fechadas, as fechadas temporariamente e as não encontradas), por
município do complexo. O arquivo traz o nome do município e a UF, sem código do IBGE: ligamos pelo nome,
como nos arquivos do Censo já publicados.

Bibliotecas: cadastro do Sistema Nacional de Bibliotecas Públicas 2025-2026 (dados.cultura.gov.br), .xlsx com
uma linha por biblioteca: UF por extenso, nome do município em maiúsculas, vínculo (municipal, estadual,
distrital ou comunitária). O cadastro depende de cada biblioteca se inscrever: a falta de uma biblioteca na
lista não quer dizer que ela não exista.

MUNIC 2021 (IBGE, Pesquisa de Informações Básicas Municipais), aba "Cultura" da base de dados: o que a
prefeitura respondeu sobre equipamentos de cultura e esporte na cidade (biblioteca pública, museu, teatro...)
e sobre a gestão da cultura (plano, conselho e fundo municipal; distribuição da Lei Aldir Blanc). É de 2021 e
é a resposta da prefeitura; a página diz isso.

Baixe os arquivos pelo navegador e coloque em data/cache/cultura/ (o da Ancine com nome começando por "salas";
o do SNBP com "biblio" no nome; a base da MUNIC com "MUNIC_2021" no nome):

    python -m dadofacil.coletores.cultura_lazer            # grava web/public/dados/cultura/
"""

from __future__ import annotations

import json
import logging
from datetime import date

import pandas as pd

from dadofacil import config
from dadofacil.coletores.antaq_portos import ESTADOS, _norm
from dadofacil.coletores.farmacia_popular import municipios_censo, normalizar

log = logging.getLogger(__name__)

PASTA = config.CACHE_DIR / "cultura"
# nome no arquivo da Ancine -> nome no IBGE (normalizados)
APELIDOS = {
    ("RJ", "campos dos goitacazes"): "campos dos goytacazes",
    ("BA", "lafayete coutinho"): "lafaiete coutinho",
    ("BA", "lagedo do tabocal"): "lajedo do tabocal",
    ("RN", "ares"): "arez",
    ("RN", "acu"): "assu",
    ("RR", "sao luiz"): "sao luiz do anaua",
}
VAZIO = {"salas": 0, "cinemas": 0, "lugares": 0, "salas_cadeirante": 0, "bib_publicas": 0, "bib_comunitarias": 0}


def achar(cidades: dict, uf: str, nome: str) -> tuple[str, str] | None:
    """(código IBGE, nome) pelo nome do município; aceita "VALENTIM GENTIL SP" (UF repetida no fim)."""
    n = normalizar(nome)
    if n.endswith(f" {uf.lower()}"):
        n = n[: -len(uf) - 1]
    return cidades.get(uf, {}).get(APELIDOS.get((uf, n), n))


def ler_salas(caminho) -> pd.DataFrame:
    df = pd.read_csv(caminho, sep=";", dtype=str, encoding="utf-8-sig")
    faltam = {"SITUACAO_SALA", "MUNICIPIO_COMPLEXO", "UF_COMPLEXO", "REGISTRO_COMPLEXO"} - set(df.columns)
    if faltam:
        raise SystemExit(f"Arquivo da Ancine sem as colunas {sorted(faltam)}; colunas: {list(df.columns)}")
    return df


def cinemas(salas: pd.DataFrame, cidades: dict) -> tuple[dict[str, dict], list[tuple[str, str]]]:
    """{código IBGE: {"salas", "cinemas", "lugares", "acessiveis"}} das salas em funcionamento, e os municípios
    que não achei pelo nome."""
    f = salas[salas["SITUACAO_SALA"].str.strip().str.upper() == "EM FUNCIONAMENTO"].copy()
    f["lugares"] = pd.to_numeric(f.get("ASSENTOS_SALA"), errors="coerce").fillna(0)
    f["cadeirante"] = pd.to_numeric(f.get("ASSENTOS_CADEIRANTES"), errors="coerce").fillna(0) > 0
    sem_codigo = []
    codigos = {}
    for uf, mun in f[["UF_COMPLEXO", "MUNICIPIO_COMPLEXO"]].drop_duplicates().itertuples(index=False):
        achado = achar(cidades, str(uf).strip().upper(), mun)
        if achado:
            codigos[(uf, mun)] = achado[0]
        else:
            sem_codigo.append((str(uf), str(mun)))
    f["codigo"] = [codigos.get((u, m)) for u, m in zip(f["UF_COMPLEXO"], f["MUNICIPIO_COMPLEXO"], strict=True)]
    saida = {}
    # o mesmo município pode vir escrito de dois jeitos ("GOITACAZES" e "GOYTACAZES"): soma pelo código
    for cod, g in f.dropna(subset=["codigo"]).groupby("codigo"):
        saida[cod] = {
            "salas": int(len(g)),
            "cinemas": int(g["REGISTRO_COMPLEXO"].nunique()),
            "lugares": int(g["lugares"].sum()),
            "salas_cadeirante": int(g["cadeirante"].sum()),
        }
    return saida, sem_codigo


def bibliotecas(tabela: pd.DataFrame, cidades: dict) -> tuple[dict[str, dict], list[tuple[str, str]]]:
    """{código IBGE: {"bib_publicas", "bib_comunitarias"}} do cadastro do SNBP."""
    col = {normalizar(c): c for c in tabela.columns}
    faltam = {"uf", "nome municipio", "vinculo"} - set(col)
    if faltam:
        raise SystemExit(f"Cadastro do SNBP sem as colunas {sorted(faltam)}; colunas: {list(tabela.columns)}")
    saida: dict[str, dict] = {}
    sem_codigo = []
    for _, r in tabela.iterrows():
        uf = ESTADOS.get(_norm(r[col["uf"]])) or str(r[col["uf"]]).strip().upper()
        achado = achar(cidades, uf, r[col["nome municipio"]])
        if not achado:
            sem_codigo.append((uf, str(r[col["nome municipio"]])))
            continue
        b = saida.setdefault(achado[0], {"bib_publicas": 0, "bib_comunitarias": 0})
        b["bib_comunitarias" if "comunit" in normalizar(r[col["vinculo"]]) else "bib_publicas"] += 1
    return saida, sorted(set(sem_codigo))


# MUNIC 2021, aba Cultura: equipamentos que existem na cidade (pergunta 39 do questionário)
EQUIPAMENTOS = {  # coluna: (chave curta no arquivo, nome)
    "Mcul3901": ("bib", "biblioteca pública"), "Mcul3902": ("museu", "museu"),
    "Mcul3903": ("teatro", "teatro ou sala de espetáculos"), "Mcul3904": ("centro", "centro cultural"),
    "Mcul3906": ("estadio", "estádio ou ginásio"), "Mcul3913": ("livraria", "livraria"),
    "Mcul3914": ("galeria", "galeria de arte"), "Mcul3916": ("clube", "clube ou associação recreativa"),
}  # fmt: skip


def _sim(v) -> bool | None:
    t = normalizar(v)
    if t.startswith("sim"):
        return True
    if t in ("nao", "nao possui estrutura"):
        return False
    return None  # "-", "Não informou", "Recusa"


def munic(tabela: pd.DataFrame) -> dict[str, dict]:
    """{código IBGE: {"equipamentos": [...], "plano", "conselho", "fundo", "aldir_blanc"}} da aba Cultura."""
    faltam = {"CodMun", "Mcul10", "Mcul19", "Mcul33", "Mcul42", *EQUIPAMENTOS} - set(tabela.columns)
    if faltam:
        raise SystemExit(f"Aba Cultura da MUNIC sem as colunas {sorted(faltam)}")
    saida = {}
    for r in tabela.to_dict("records"):
        cod = str(r["CodMun"]).split(".")[0]
        respondeu = _sim(r["Mcul3901"]) is not None
        plano = normalizar(r["Mcul10"])
        saida[cod] = {
            "equipamentos": [k for c, (k, _) in EQUIPAMENTOS.items() if _sim(r[c])] if respondeu else None,
            "plano": "em elaboração" if plano.startswith("em elaboracao") else _sim(r["Mcul10"]),
            "conselho": _sim(r["Mcul19"]),
            "fundo": _sim(r["Mcul33"]),
            "aldir_blanc": _sim(r["Mcul42"]),
        }
    return saida


SOMAS = ("municipios", "com_cinema", "salas", "lugares", "com_biblioteca_publica", "bib_publicas", "bib_comunitarias",
         "com_biblioteca_munic")  # fmt: skip


def montar(
    cine: dict[str, dict], bib: dict[str, dict], cidades: dict, datas: dict, mun: dict[str, dict] | None = None
) -> tuple[dict, dict[str, dict]]:
    """Um arquivo por estado com TODOS os municípios (sem cinema = 0 salas), e o resumo por estado."""
    arquivos, ufs = {}, {}
    for uf, mapa in sorted(cidades.items()):
        municipios = []
        for cod, nome in sorted(mapa.values()):
            m = {"codigo": cod, "nome": nome, **VAZIO, **cine.get(cod, {}), **bib.get(cod, {})}
            if mun and cod in mun:
                m["munic"] = mun[cod]
            municipios.append(m)
        arquivos[uf] = {"uf": uf, "equipamentos": dict(EQUIPAMENTOS.values()), "municipios": municipios}
        ufs[uf] = {
            "municipios": len(municipios),
            "com_cinema": sum(1 for m in municipios if m["salas"]),
            "salas": sum(m["salas"] for m in municipios),
            "lugares": sum(m["lugares"] for m in municipios),
            "com_biblioteca_publica": sum(1 for m in municipios if m["bib_publicas"]),
            "bib_publicas": sum(m["bib_publicas"] for m in municipios),
            "bib_comunitarias": sum(m["bib_comunitarias"] for m in municipios),
            "com_biblioteca_munic": sum(
                1 for m in municipios if "bib" in ((m.get("munic") or {}).get("equipamentos") or [])
            ),
        }
    resumo = {
        "fonte": "Ancine (salas de exibição), SNBP (cadastro de bibliotecas 2025-2026) e IBGE (MUNIC 2021, cultura)",
        "arquivos_em": datas,
        "baixado_em": date.today().isoformat(),
        "brasil": {k: sum(u[k] for u in ufs.values()) for k in SOMAS},
        "equipamentos": dict(EQUIPAMENTOS.values()),
        "ufs": ufs,
    }
    return resumo, arquivos


def gravar(resumo: dict, arquivos: dict[str, dict]) -> None:
    pasta = config.PUBLICADO_DIR / "cultura"
    (pasta / "uf").mkdir(parents=True, exist_ok=True)
    escrever = lambda p, d: p.write_text(json.dumps(d, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")  # noqa: E731
    escrever(pasta / "resumo.json", resumo)
    for uf, d in arquivos.items():
        escrever(pasta / "uf" / f"{uf}.json", d)


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    arquivos_salas = sorted(PASTA.glob("salas*.csv"))
    arquivos_bib = sorted(p for p in PASTA.glob("*biblio*") if p.suffix.lower() in (".xlsx", ".csv"))
    if not arquivos_salas or not arquivos_bib:
        raise SystemExit(f"Coloque em {PASTA}/ o .csv da Ancine (nome começando por 'salas') e o cadastro do SNBP "
                         "('biblio' no nome)")  # fmt: skip
    cidades = municipios_censo()
    arq_s, arq_b = arquivos_salas[-1], arquivos_bib[-1]
    cine, sem_cine = cinemas(ler_salas(arq_s), cidades)
    tab = pd.read_excel(arq_b, dtype=str) if arq_b.suffix.lower() == ".xlsx" else pd.read_csv(arq_b, dtype=str)
    bib, sem_bib = bibliotecas(tab, cidades)
    quando = lambda p: date.fromtimestamp(p.stat().st_mtime).isoformat()  # noqa: E731
    arquivos_munic = sorted(PASTA.glob("*MUNIC_2021*.xlsx"))
    mun = munic(pd.read_excel(arquivos_munic[-1], sheet_name="Cultura", dtype=str)) if arquivos_munic else None
    if not mun:
        log.warning("Sem a base da MUNIC 2021 em %s: equipamentos e gestão da cultura ficam de fora", PASTA)
    resumo, arquivos = montar(cine, bib, cidades, {"ancine": quando(arq_s), "snbp": quando(arq_b)}, mun)
    gravar(resumo, arquivos)
    b = resumo["brasil"]
    print(f"Cinemas: {b['salas']} salas em {b['com_cinema']} de {b['municipios']} municípios")
    print(f"Bibliotecas: {b['bib_publicas']} públicas em {b['com_biblioteca_publica']} municípios; "
          f"{b['bib_comunitarias']} comunitárias")  # fmt: skip
    print(f"Prefeituras que dizem ter biblioteca pública (MUNIC 2021): {b['com_biblioteca_munic']}")
    print(f"Rondônia: {resumo['ufs'].get('RO')}")
    pvh = next((m for m in arquivos.get("RO", {}).get("municipios", []) if m["codigo"] == "1100205"), None)
    print(f"Porto Velho: {pvh}")
    for nome, sem in (("Ancine", sem_cine), ("SNBP", sem_bib)):
        if sem:
            print(f"{nome}: municípios que não achei pelo nome (acrescente em APELIDOS): {sem}")
    print(f"Gravado em {config.PUBLICADO_DIR / 'cultura'}")
