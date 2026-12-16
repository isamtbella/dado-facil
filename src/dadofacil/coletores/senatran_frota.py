"""Frota de veículos por estado e município: carros, motos, caminhões, ônibus e elétricos (Senatran).

A Senatran (Ministério dos Transportes) publica todo mês, no gov.br, planilhas da frota registrada no Renavam:
"Frota por Município e Tipo" e "Quantidade de Veículos por UF, Município e Combustível". Este coletor lê a
página do ano, acha as planilhas do mês mais recente e as de dezembro dos anos anteriores (para a série).
Roda no computador, uma vez por mês:

    python -m dadofacil.coletores.senatran_frota

Contas:
- motos = motocicleta + motoneta + ciclomotor; caminhonetes = caminhonete + camioneta + utilitário;
  caminhões = caminhão + caminhão trator; ônibus = ônibus + micro-ônibus;
- elétricos e híbridos = combustível com "ELETRICO" ou "HIBRIDO" no nome (inclui híbridos a gasolina e etanol);
- veículos por mil moradores com a população do Censo 2022; a frota é a registrada (pode ter veículo que não
  roda mais, e o veículo conta no município do dono).
"""

from __future__ import annotations

import io
import json
import logging
import re
import urllib.request

import pandas as pd

from dadofacil import config
from dadofacil.coletores.cnes_ubs import municipios_censo
from dadofacil.coletores.inpe_desmatamento import UFS
from dadofacil.coletores.seguranca_publica import _norm, _pop_municipios
from dadofacil.http import NAVEGADOR

log = logging.getLogger(__name__)

PAGINA = "https://www.gov.br/transportes/pt-br/assuntos/transito/conteudo-Senatran/frota-de-veiculos-{ano}"
MESES = ["janeiro", "fevereiro", "marco", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro",
         "novembro", "dezembro"]  # fmt: skip
GRUPOS = {
    "automoveis": ["AUTOMOVEL"],
    "motos": ["MOTOCICLETA", "MOTONETA", "CICLOMOTOR"],
    "caminhonetes": ["CAMINHONETE", "CAMIONETA", "UTILITARIO"],
    "caminhoes": ["CAMINHAO", "CAMINHAO TRATOR"],
    "onibus": ["ONIBUS", "MICRO-ONIBUS"],
}
# nomes da Senatran que não batem com o IBGE (grafia antiga ou município renomeado):
# (UF, nome normalizado na Senatran) -> nome normalizado no IBGE. Os demais casos (acento, "D'Oeste",
# nome cortado em 32 letras) são achados por semelhança dentro do estado.
APELIDOS = {
    ("RN", "acu"): "assu",
    ("RN", "ares"): "arez",
    ("RN", "boasaude"): "januariocicco",
    ("PB", "santarem"): "jocaclaudino",
    ("PB", "saodomingosdepombal"): "saodomingos",
    ("GO", "bomjesus"): "bomjesusdegoias",
    ("SE", "grachocardoso"): "gracchocardoso",
    ("MG", "baraodemontealto"): "baraodomontealto",
    ("MG", "queluzita"): "queluzito",
    ("MT", "santoantoniodoleverger"): "santoantoniodeleverger",
    ("RJ", "parati"): "paraty",
    ("PE", "iguaraci"): "iguaracy",
}


def _abrir(url: str) -> bytes:
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": NAVEGADOR}), timeout=300) as r:
        return r.read()


def _mes_do_nome(nome: str, ano: int) -> str | None:
    """ "AAAA-MM" a partir do nome do arquivo (os nomes mudam muito de um ano para outro)."""
    n = nome.lower()
    for i, mes in enumerate(MESES):
        if re.search(rf"{mes}|{mes[:3]}(?![a-z])|{mes[:3]}[_\-.]?\d", n):
            return f"{ano}-{i + 1:02d}"
    return None


def links_do_ano(ano: int) -> dict[str, dict[str, str]]:
    """{"tipo" | "combustivel": {"AAAA-MM": url}} achados na página do ano."""
    html = _abrir(PAGINA.format(ano=ano)).decode("utf-8", "replace")
    achados: dict[str, dict[str, str]] = {"tipo": {}, "combustivel": {}}
    for href in sorted(set(re.findall(r'href="([^"]+?\.xlsx?)(?:/@@download/file|/view)?"', html, re.I))):
        nome = href.rsplit("/", 1)[-1]
        plano = re.sub(r"[^a-z]", "", nome.lower())
        mes = _mes_do_nome(nome, ano)
        if not mes:
            continue
        url = (href if href.startswith("http") else "https://www.gov.br" + href).rstrip("/") + "/@@download/file"
        if "municipioetipo" in plano or (
            "munic" in plano and "tipo" in plano and not re.search("especie|eixo|modelo", plano)
        ):
            achados["tipo"].setdefault(mes, url)
        elif "municipio" in plano and "combustivel" in plano:
            achados["combustivel"].setdefault(mes, url)
    return achados


def _tabela(conteudo: bytes) -> pd.DataFrame:
    """A planilha a partir da linha de cabeçalho (a que tem "MUNICIPIO")."""
    bruto = pd.read_excel(io.BytesIO(conteudo), header=None, dtype=str)
    linha = next(i for i, r in bruto.iterrows() if any(_norm(v) == "municipio" for v in r.values if isinstance(v, str)))
    df = bruto.iloc[linha + 1 :].copy()
    df.columns = [_norm(c) if isinstance(c, str) else f"c{i}" for i, c in enumerate(bruto.iloc[linha])]
    return df[df["municipio"].notna() & (df["municipio"].map(_norm) != "municipio")]


SIGLAS = {_norm(nome): sigla for nome, sigla in UFS.items()}


def _sigla(uf: str) -> str | None:
    u = str(uf).strip().upper()
    return u if re.fullmatch(r"[A-Z]{2}", u) else SIGLAS.get(_norm(u))


def ler_tipo(conteudo: bytes) -> pd.DataFrame:
    """uf, municipio, total e os grupos de veículos por município."""
    df = _tabela(conteudo)
    num = lambda c: pd.to_numeric(df[c], errors="coerce").fillna(0) if c in df else 0  # noqa: E731
    saida = pd.DataFrame({"uf": df["uf"].map(_sigla), "municipio": df["municipio"].str.strip(), "total": num("total")})
    for grupo, tipos in GRUPOS.items():
        saida[grupo] = sum(num(_norm(t)) for t in tipos)
    return saida[saida["uf"].notna()]


def ler_combustivel(conteudo: bytes) -> pd.DataFrame:
    """uf, municipio, eletricos (elétricos e híbridos)."""
    df = _tabela(conteudo)
    col_comb = next(c for c in df.columns if c.startswith("combustivel"))
    col_qtd = next(c for c in df.columns if c.startswith("qtd"))
    eletrico = df[col_comb].fillna("").str.upper().str.contains("ELETRIC|HIBRID", regex=True)
    df = df.assign(
        uf=df["uf"].map(_sigla),
        municipio=df["municipio"].str.strip(),
        eletricos=pd.to_numeric(df[col_qtd], errors="coerce").fillna(0).where(eletrico, 0),
    )
    return df[df["uf"].notna()].groupby(["uf", "municipio"], as_index=False)["eletricos"].sum()


def _codigos(df: pd.DataFrame, cidades: dict) -> pd.Series:
    import difflib

    por_nome = {(uf, _norm(nome)): cod7 for cod7, nome, uf in cidades.values()}
    for (uf, velho), novo in APELIDOS.items():
        if (uf, novo) in por_nome:
            por_nome.setdefault((uf, velho), por_nome[(uf, novo)])
    nomes_uf: dict[str, list[str]] = {}
    for uf, nome in por_nome:
        nomes_uf.setdefault(uf, []).append(nome)

    def achar(uf: str, municipio: str) -> str | None:
        n = _norm(municipio).replace("d0", "do")
        if (uf, n) in por_nome:
            return por_nome[(uf, n)]
        candidatos = nomes_uf.get(uf, [])
        cortado = [c for c in candidatos if len(n) >= 25 and c.startswith(n)]  # nome cortado pela Senatran
        if len(cortado) == 1:
            return por_nome[(uf, cortado[0])]
        parecido = difflib.get_close_matches(n, candidatos, n=1, cutoff=0.88)
        return por_nome[(uf, parecido[0])] if parecido else None

    return pd.Series([achar(u, m) for u, m in zip(df["uf"], df["municipio"], strict=True)], df.index)


def _linha(t: dict, pop: int | None) -> dict:
    total = t["total"]
    saida = {k: int(t[k]) for k in ("total", *GRUPOS, "eletricos") if k in t}
    saida["por_mil"] = round(1000 * total / pop) if pop else None
    saida["carros_por_mil"] = round(1000 * t["automoveis"] / pop) if pop else None
    return saida


def montar(
    mes: str,
    atual: pd.DataFrame,
    combustivel: pd.DataFrame | None,
    anterior: pd.DataFrame | None,
    dezembros: dict[int, pd.DataFrame],
    cidades: dict,
    pop: dict[str, int],
) -> tuple[dict, dict, list[str]]:
    atual = atual.assign(codigo=_codigos(atual, cidades))
    if combustivel is not None:
        atual = atual.merge(combustivel, on=["uf", "municipio"], how="left")
        atual["eletricos"] = atual["eletricos"].fillna(0)
    faltando = sorted(f"{u}: {m}" for u, m in atual.loc[atual["codigo"].isna(), ["uf", "municipio"]].values)
    soma_ant = {}
    if anterior is not None:
        anterior = anterior.assign(codigo=_codigos(anterior, cidades))
        soma_ant = anterior.groupby("codigo")["total"].sum().to_dict()
        soma_ant |= {f"uf:{u}": v for u, v in anterior.groupby("uf")["total"].sum().items()}
        soma_ant["br"] = anterior["total"].sum()
    series: dict[str, list] = {}
    for ano, d in sorted(dezembros.items()):
        d = d.assign(codigo=_codigos(d, cidades))
        for chave, v in [("br", d["total"].sum()), *((f"uf:{u}", x) for u, x in d.groupby("uf")["total"].sum().items()),
                         *d.groupby("codigo")["total"].sum().items()]:  # fmt: skip
            series.setdefault(chave, []).append([ano, int(v)])
    cols = ["total", *GRUPOS, *(["eletricos"] if "eletricos" in atual else [])]
    pop_uf: dict[str, int] = {}
    for cod7, _, uf in cidades.values():
        pop_uf[uf] = pop_uf.get(uf, 0) + (pop.get(cod7) or 0)

    def bloco(df: pd.DataFrame, chave: str, populacao: int | None) -> dict:
        b = _linha(df[cols].sum().to_dict(), populacao)
        if chave in soma_ant and soma_ant[chave]:
            b["ha_um_ano"] = int(soma_ant[chave])
        b["anual"] = series.get(chave, [])
        return b

    resumo = {
        "fonte": "Ministério dos Transportes, Senatran: frota de veículos registrada (Renavam)",
        "mes": mes,
        "brasil": bloco(atual, "br", sum(pop_uf.values()) or None),
        "ufs": {},
    }
    detalhe = {}
    for uf, g in atual.groupby("uf"):
        resumo["ufs"][uf] = bloco(g, f"uf:{uf}", pop_uf.get(uf))
        lista = []
        for cod, m in g[g["codigo"].notna()].groupby("codigo"):
            item = {"codigo": cod, "nome": next(n for c, n, _ in cidades.values() if c == cod)}
            item |= _linha(m[cols].sum().to_dict(), pop.get(cod))
            if soma_ant.get(cod):
                item["ha_um_ano"] = int(soma_ant[cod])
            item["anual"] = series.get(cod, [])
            lista.append(item)
        lista.sort(key=lambda x: _norm(x["nome"]))
        detalhe[uf] = {"uf": uf, "mes": mes, "municipios": lista}
    return resumo, detalhe, faltando


if __name__ == "__main__":
    import datetime as dt

    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    cidades = municipios_censo()
    if not cidades:
        raise SystemExit("Rode antes o coletor do Censo (python -m dadofacil.coletores.ibge_saneamento)")
    hoje = dt.date.today()
    links = links_do_ano(hoje.year)
    if not links["tipo"]:
        links = links_do_ano(hoje.year - 1)
    mes = max(links["tipo"])
    log.info("Mês mais recente: %s", mes)
    atual = ler_tipo(_abrir(links["tipo"][mes]))
    comb = ler_combustivel(_abrir(links["combustivel"][mes])) if mes in links["combustivel"] else None
    ano_ant = int(mes[:4]) - 1
    anterior, dezembros = None, {}
    for ano in range(2016, int(mes[:4])):
        try:
            lk = links_do_ano(ano)
        except OSError as e:
            log.warning("Sem página de %d: %s", ano, e)
            continue
        dez = f"{ano}-12"
        if dez in lk["tipo"]:
            try:
                dezembros[ano] = ler_tipo(_abrir(lk["tipo"][dez]))
                log.info("Dezembro de %d: %d municípios", ano, len(dezembros[ano]))
            except (OSError, ValueError, StopIteration, KeyError, ImportError) as e:
                log.warning("Dezembro de %d não lido: %s", ano, e)
        if ano == ano_ant and f"{ano}-{mes[5:]}" in lk["tipo"]:
            anterior = ler_tipo(_abrir(lk["tipo"][f"{ano}-{mes[5:]}"]))
    resumo, detalhe, faltando = montar(mes, atual, comb, anterior, dezembros, cidades, _pop_municipios())
    pasta = config.PUBLICADO_DIR / "frota"
    (pasta / "uf").mkdir(parents=True, exist_ok=True)
    gravar = lambda p, d: p.write_text(json.dumps(d, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")  # noqa: E731
    gravar(pasta / "resumo.json", resumo)
    for uf, d in detalhe.items():
        gravar(pasta / "uf" / f"{uf}.json", d)
    br, ro = resumo["brasil"], resumo["ufs"].get("RO", {})
    print(f"Mês {mes}; anos com dezembro: {sorted(dezembros)}")
    print(f"Brasil: {br['total']} veículos, {br['por_mil']} por mil moradores, elétricos {br.get('eletricos')}")
    print(f"Rondônia: {ro.get('total')} veículos, motos {ro.get('motos')}, {ro.get('por_mil')} por mil")
    pv = next((m for m in detalhe.get("RO", {}).get("municipios", []) if m["codigo"] == "1100205"), None)
    print(f"Porto Velho: {pv}")
    if faltando:
        print(f"Municípios sem código do IBGE ({len(faltando)}): {faltando[:30]}")
    print(f"Gravado em {pasta}")
