"""Quem usa a internet: pessoas de 10 anos ou mais que usaram a internet (PNAD Contínua TIC, IBGE).

O IBGE publica o módulo TIC da PNAD Contínua uma vez por ano (dados do 4º trimestre, divulgados entre julho
e agosto do ano seguinte). Este coletor acha no SIDRA a tabela de pessoas que utilizaram a Internet, lê o
percentual do Brasil e dos estados em todos os anos publicados e grava internet/uso.json.
Roda no computador, uma vez por ano, quando sai a pesquisa nova:

    python -m dadofacil.coletores.ibge_tic --listar          # mostra as tabelas do SIDRA sobre Internet
    python -m dadofacil.coletores.ibge_tic --novo --esperado 90.5   # escolhe a tabela que bate com o IBGE
    python -m dadofacil.coletores.ibge_tic --novo --tabela pessoas=NÚMERO   # força a tabela

Confira o Brasil que ele imprime com o informativo do IBGE (2025: 90,5%).
"""

from __future__ import annotations

import argparse
import json
import re
import sys
import urllib.parse
import urllib.request

from dadofacil import config
from dadofacil.http import NAVEGADOR

API = "https://servicodados.ibge.gov.br/api/v3/agregados"
UF_SIGLA = {
    "11": "RO", "12": "AC", "13": "AM", "14": "RR", "15": "PA", "16": "AP", "17": "TO", "21": "MA", "22": "PI",
    "23": "CE", "24": "RN", "25": "PB", "26": "PE", "27": "AL", "28": "SE", "29": "BA", "31": "MG", "32": "ES",
    "33": "RJ", "35": "SP", "41": "PR", "42": "SC", "43": "RS", "50": "MS", "51": "MT", "52": "GO", "53": "DF",
}  # fmt: skip
# Tabelas certas (vistas em dez/2026): 7334 traz o % de quem usou na população de 10+ por grupo de idade
# (fica com o Total); 7325 traz pessoas por sexo e uso (conta Utilizaram / Total). As duas têm os estados.
# O coletor tenta essas primeiro e só depois procura outras.
PREFERIDAS = ["7334", "7325"]
FORA_DO_TEMA = re.compile(
    r"motivo|finalidade|frequ|equipamento|meio de acesso|tipo de conex|televis|celular|rendimento|"
    r"estudante|ocupa|cor ou ra|sexo|grupos? de idade|nível de instrução|domicílios|gratuit|locais públicos|"
    r"ampliado",
    re.I,
)


def _get(url: str):
    req = urllib.request.Request(url, headers={"User-Agent": NAVEGADOR, "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=180) as r:
        return json.loads(r.read().decode("utf-8"))


def tabelas_internet() -> list[dict]:
    """[{id, nome, pesquisa}] das tabelas da PNAD Contínua que falam de Internet."""
    saida = []
    for p in _get(API):
        if "contínua" not in p.get("nome", "").lower():
            continue
        for a in p.get("agregados", []):
            if "internet" in a["nome"].lower():
                saida.append({"id": str(a["id"]), "nome": a["nome"], "pesquisa": p["nome"]})
    return saida


def candidatas(tabelas: list[dict]) -> list[dict]:
    """Tabelas que podem ter o % de pessoas que usaram a internet, da mais provável para a menos.

    Sem recorte (motivo, cor, acesso gratuito...) primeiro, depois as mais curtas. O coletor testa uma a uma
    e fica com a primeira em que o Brasil dá um percentual plausível (ver coletar)."""
    boas = [
        t for t in tabelas
        if re.search(r"10 anos ou mais", t["nome"], re.I)
        and re.search(r"utilizaram (a )?internet|por utilização da internet", t["nome"], re.I)
        and not re.search(r"não utilizaram", t["nome"], re.I)
    ]  # fmt: skip
    return sorted(boas, key=lambda t: (bool(FORA_DO_TEMA.search(t["nome"])), len(t["nome"])))


def escolher(tabelas: list[dict]) -> dict | None:
    c = candidatas(tabelas)
    return c[0] if c else None


def _variavel(meta: dict) -> dict:
    pct = [
        v for v in meta["variaveis"]
        if (v.get("unidade") or "").strip() == "%" and "coeficiente" not in v["nome"].lower()
    ]  # fmt: skip
    if not pct:
        raise ValueError(f"Tabela {meta['id']} sem variável em %: {[v['nome'] for v in meta['variaveis']]}")
    return min(pct, key=lambda v: (0 if "percentual" in v["nome"].lower() else 1, len(v["nome"])))


def _classificacoes(meta: dict, var: dict) -> str:
    """c{id}[categoria] para cada classificação: 'Total' ou, na de uso da internet, quem utilizou.

    Se a própria variável já é o percentual de quem utilizou, fica 'Total' em tudo (escolher 'Utilizaram'
    daria 100%)."""
    ja_e_uso = bool(re.search(r"utiliz", var["nome"], re.I))
    partes = []
    for c in meta.get("classificacoes", []):
        cats = c.get("categorias", [])
        total = next((k for k in cats if k["nome"].strip().lower() == "total"), None)
        usou = next(
            (k for k in cats if re.search(r"utiliz", k["nome"], re.I) and not re.search(r"não", k["nome"], re.I)),
            None,
        )
        uso_internet = re.search(r"internet|utiliz", c["nome"], re.I)
        k = usou if usou and uso_internet and not (ja_e_uso and total) else (total or usou or cats[0])
        partes.append(f"{c['id']}[{k['id']}]")
    return "|".join(partes)


def _num(v) -> float | None:
    try:
        return round(float(v), 1)
    except (TypeError, ValueError):
        return None  # "...", "-", "X"


def _series(resp: list, cat_de: str | None = None) -> dict:
    """{categoria ou None: {lugar: {ano: valor}}} a partir da resposta do SIDRA."""
    saida: dict = {}
    for r in resp[0]["resultados"]:
        cat = None
        if cat_de:
            cat = next((list(c["categoria"])[0] for c in r.get("classificacoes", []) if str(c["id"]) == cat_de), None)
        for s in r["series"]:
            loc = s["localidade"]
            lugar = "BR" if loc["nivel"]["id"] == "N1" else UF_SIGLA.get(str(loc["id"]))
            if not lugar:
                continue
            for ano, v in s["serie"].items():
                try:
                    x = float(v)
                except (TypeError, ValueError):
                    continue  # "...", "-", "X"
                saida.setdefault(cat, {}).setdefault(lugar, {})[ano[:4]] = x
    return saida


def _por_contagem(tabela: str, meta: dict) -> tuple[dict, str] | None:
    """% = quem utilizou / total, com a variável em pessoas, quando a tabela tem a classificação de uso."""
    for c in meta.get("classificacoes", []):
        cats = c.get("categorias", [])
        total = next((k for k in cats if k["nome"].strip().lower() == "total"), None)
        usou = next(
            (k for k in cats if re.search(r"utiliz", k["nome"], re.I) and not re.search(r"não", k["nome"], re.I)),
            None,
        )
        if total and usou and re.search(r"utiliza", c["nome"], re.I):
            break
    else:
        return None
    var = next((v for v in meta["variaveis"] if "pessoas" in (v.get("unidade") or "").lower()), None)
    if not var:
        return None
    outras = []
    for o in meta.get("classificacoes", []):
        if o["id"] == c["id"]:
            continue
        t = next((k for k in o["categorias"] if k["nome"].strip().lower() == "total"), None)
        if not t:
            return None
        outras.append(f"{o['id']}[{t['id']}]")
    cl = "|".join([f"{c['id']}[{total['id']},{usou['id']}]", *outras])
    q = {"localidades": "N1[all]|N3[all]", "classificacao": cl}
    url = f"{API}/{tabela}/periodos/-30/variaveis/{var['id']}?" + urllib.parse.urlencode(q, safe="[]|,")
    s = _series(_get(url), str(c["id"]))
    tot, uso = s.get(str(total["id"]), {}), s.get(str(usou["id"]), {})
    pct = {
        lugar: {a: round(100 * uso[lugar][a] / tot[lugar][a], 1) for a in uso[lugar] if tot.get(lugar, {}).get(a)}
        for lugar in uso
    }
    return pct, f"{var['nome']}: {usou['nome']} / {total['nome']} ({c['nome']})"


def coletar(tabela: str) -> dict:
    """Lê a tabela. Devolve o percentual do Brasil e dos estados; erro se não fizer sentido."""
    meta = _get(f"{API}/{tabela}/metadados")
    niveis = (meta.get("nivelTerritorial") or {}).get("Administrativo", [])
    if "N3" not in niveis:
        raise ValueError(f"Tabela {tabela} não tem dado por estado (níveis: {niveis})")
    feito = _por_contagem(tabela, meta)
    if feito:
        series, como = feito
    else:
        var = _variavel(meta)
        if re.search(r"distribuição", var["nome"], re.I):
            raise ValueError(f"Tabela {tabela}: a variável é uma distribuição entre quem usou, não o % da população")
        q = {"localidades": "N1[all]|N3[all]"}
        if cl := _classificacoes(meta, var):
            q["classificacao"] = cl
        url = f"{API}/{tabela}/periodos/-30/variaveis/{var['id']}?" + urllib.parse.urlencode(q, safe="[]|")
        series = {k: {a: round(v, 1) for a, v in s.items()} for k, s in _series(_get(url)).get(None, {}).items()}
        como = f"{var['nome']} ({q.get('classificacao', 'sem classificação')})"
    if "BR" not in series or not series["BR"]:
        raise ValueError(f"Tabela {tabela}: sem valor do Brasil")
    ano = max(series["BR"])
    if not 50 <= series["BR"][ano] < 99.5:
        raise ValueError(f"Tabela {tabela}: Brasil {series['BR'][ano]}% em {ano}, fora do plausível. {como}")
    lista = lambda s: [[int(a), s[a]] for a in sorted(s)]  # noqa: E731
    return {
        "fonte": "IBGE, PNAD Contínua: Acesso à Internet e à televisão e posse de telefone móvel celular",
        "tabela": tabela,
        "variavel": como,
        "ano": int(ano),
        "brasil": {"pct": series["BR"][ano], "serie": lista(series["BR"])},
        "ufs": {uf: {"pct": s.get(ano), "serie": lista(s)} for uf, s in sorted(series.items()) if uf != "BR"},
    }


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--listar", action="store_true", help="lista as tabelas do SIDRA sobre Internet")
    ap.add_argument("--novo", action="store_true", help="coleta e grava internet/uso.json")
    ap.add_argument("--tabela", help="força a tabela: pessoas=NÚMERO")
    ap.add_argument(
        "--esperado", type=float, help="Brasil do informativo do IBGE (ex.: 90.5); só grava a tabela que bate"
    )
    a = ap.parse_args(argv)
    if not (a.listar or a.novo):
        ap.print_help()
        return 1

    forcada = None
    if a.tabela:
        m = re.fullmatch(r"(?:pessoas=)?(\d+)", a.tabela.strip())
        if not m:
            print("Use --tabela pessoas=NÚMERO")
            return 1
        forcada = m.group(1)

    lista: list[dict] = []
    if a.listar or not forcada:
        tabelas = tabelas_internet()
        lista = candidatas(tabelas)
        if a.listar:
            ordem = {t["id"]: i + 1 for i, t in enumerate(lista)}
            for t in tabelas:
                marca = f"  <- candidata {ordem[t['id']]}" if t["id"] in ordem else ""
                print(f"{t['id']:>6}  {t['nome']}{marca}")
            if not tabelas:
                print("Nenhuma tabela da PNAD Contínua sobre Internet encontrada no SIDRA.")
        lista = [{"id": i, "nome": ""} for i in PREFERIDAS] + [t for t in lista if t["id"] not in PREFERIDAS]
        if a.novo and not lista:
            print("Não achei a tabela sozinho. Rode --listar e use --tabela pessoas=NÚMERO.")
            return 1

    if a.novo:
        if forcada:
            dados = coletar(forcada)
        else:
            dados = None
            for t in lista[:20]:
                try:
                    d = coletar(t["id"])
                except (ValueError, KeyError, IndexError) as e:
                    print(f"Tabela {t['id']} descartada: {e}")
                    continue
                br = d["brasil"]["pct"]
                if a.esperado is not None and abs(br - a.esperado) > 0.15:
                    print(f"Tabela {t['id']} descartada: Brasil {br}%, não bate com {a.esperado}% ({d['variavel']})")
                    continue
                dados = d
                break
            if not dados:
                print("Nenhuma tabela bateu. Nada foi gravado. Mande esta saída numa conversa.")
                return 1
        pasta = config.PUBLICADO_DIR / "internet"
        pasta.mkdir(parents=True, exist_ok=True)
        (pasta / "uso.json").write_text(
            json.dumps(dados, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
        )
        ro = dados["ufs"].get("RO", {})
        print(f"Tabela {dados['tabela']}: {dados['variavel']}")
        print(f"Ano {dados['ano']}: Brasil {dados['brasil']['pct']}% | Rondônia {ro.get('pct')}%")
        print(f"Estados com dado: {sum(1 for u in dados['ufs'].values() if u['pct'] is not None)} de 27")
        print(f"Gravado em {pasta / 'uso.json'}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
