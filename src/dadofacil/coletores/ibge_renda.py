"""Renda e desigualdade: Censo 2022 (por município) e PNAD Contínua anual (Brasil e estados, desde 2012).

Duas fontes do IBGE, lidas pela API de agregados (a mesma do SIDRA):

Censo Demográfico 2022, Trabalho e Rendimento (resultados preliminares da amostra, divulgados em out/2025),
moradores em domicílios particulares permanentes ocupados:
- 10295: rendimento domiciliar per capita médio e mediano (R$ de jul/2022), total e por cor ou raça;
- 10296: moradores por classe de rendimento domiciliar per capita em salários mínimos (R$ 1.212 em 2022);
  "até 1/4 de salário mínimo" soma a classe "até 1/4" e "sem rendimento", como no informativo do IBGE (13,3%);
- 10301: índice de Gini do rendimento domiciliar per capita. Só Brasil, regiões e estados: o IBGE não
  publicou o Gini por município nesta divulgação.

PNAD Contínua anual, Rendimento de todas as fontes (Brasil e estados, 2012 até o último ano publicado):
- 7435: índice de Gini do rendimento domiciliar per capita;
- 7533: rendimento domiciliar per capita médio, total e dos 10% com mais renda (acima do P90), a preços
  médios do último ano (série comparável, já corrigida pela inflação);
- 7534: rendimento médio dos 40% com menos renda (até o P40), mesmos preços.
  Razão 10/40 = média dos 10% com mais renda / média dos 40% com menos renda (o IBGE divulga 13,8 em 2025).

Censo e PNAD medem coisas parecidas de jeitos diferentes (o IBGE explica em nota técnica): o site não mistura
os dois números na mesma conta.

O site não faz ranking: cada lugar aparece em ordem alfabética, comparado com o estado e o Brasil.

Roda no computador (o Censo não muda; a PNAD sai uma vez por ano, em maio):

    python -m dadofacil.coletores.ibge_renda            # grava web/public/dados/desigualdade/
    python -m dadofacil.coletores.ibge_renda --novo     # baixa de novo a PNAD (o Censo fica no cache)

As respostas da API ficam em data/cache/desigualdade/ (local, fora do Git).
"""

from __future__ import annotations

import argparse
import hashlib
import json
import logging
import re
import time
import urllib.parse

from dadofacil import config
from dadofacil.coletores.ibge_domicilios import _ufs
from dadofacil.http import abrir_insistindo

log = logging.getLogger(__name__)

API = "https://servicodados.ibge.gov.br/api/v3/agregados"
CACHE = config.CACHE_DIR / "desigualdade"
PASTA = "desigualdade"
CENSO_ANO = 2022
SALARIO_MINIMO_2022 = 1212

CORES = {"2776": "branca", "2777": "preta", "2778": "amarela", "2779": "parda", "2780": "indigena"}
_TOTAL_COR = "95251"
_SEM_FILTRO = f"2[6794]|58[95253]|86[{_TOTAL_COR}]"
# (tabela, variável, classificação, {categoria -> campo}, só até estado?)
CENSO = [
    (10295, "13604", _SEM_FILTRO, {"": "pop"}, False),
    (10295, "13431", f"2[6794]|58[95253]|86[{_TOTAL_COR},{','.join(CORES)}]",
     {_TOTAL_COR: "rdpc", **{c: f"cor_{n}" for c, n in CORES.items()}}, False),
    (10295, "13534", _SEM_FILTRO, {"": "mediana"}, False),
    (10296, "13604", f"2[6794]|86[{_TOTAL_COR}]|386[9680,9681,9692]",
     {"9680": "_moradores", "9681": "_ate_quarto", "9692": "_sem_renda"}, False),
    (10301, "13418", "", {"": "gini"}, True),
]  # fmt: skip
# PNAD: (tabela, variável, classificação, {categoria -> campo})
PNAD = [
    (7435, "10681", "", {"": "gini"}),
    (7533, "10816", "1019[49243,49255]", {"49243": "rdpc", "49255": "_p90"}),
    (7534, "10816", "1042[49275]", {"49275": "_p40"}),
]


def _numero(v) -> float | None:
    """'1638', '0.542' -> número; '-', '...', 'X' (sigilo) -> None."""
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def _campo(resultado: dict, campos: dict[str, str]) -> str | None:
    if "" in campos:
        return campos[""]
    cats = [next(iter(c["categoria"])) for c in resultado.get("classificacoes", [])]
    return next((campos[c] for c in cats if c in campos), None)


def ler(resposta: list[dict], campos: dict[str, str]) -> dict[str, dict]:
    """{local: {"nome": ..., campo: {período: valor}}}."""
    saida: dict[str, dict] = {}
    for bloco in resposta:
        for r in bloco.get("resultados", []):
            campo = _campo(r, campos)
            if not campo:
                continue
            for s in r["series"]:
                d = saida.setdefault(str(s["localidade"]["id"]), {"nome": s["localidade"]["nome"]})
                for per, v in s["serie"].items():
                    if (x := _numero(v)) is not None:
                        d.setdefault(campo, {})[int(per)] = x
    return saida


def _url(tabela: int, periodos: str, var: str, loc: str, cls: str) -> str:
    q = {"localidades": loc, **({"classificacao": cls} if cls else {})}
    return f"{API}/{tabela}/periodos/{periodos}/variaveis/{var}?{urllib.parse.urlencode(q, safe='[]|,')}"


def _baixar(url: str, novo: bool) -> list[dict]:
    """Resposta da API, com cópia no cache; se a API falhar, vale a cópia guardada."""
    CACHE.mkdir(parents=True, exist_ok=True)
    arq = CACHE / f"{hashlib.sha1(url.encode()).hexdigest()[:16]}.json"
    if arq.exists() and not novo:
        return json.loads(arq.read_text(encoding="utf-8"))
    try:
        conteudo = abrir_insistindo(url, timeout=180)
        dados = json.loads(conteudo)
    except Exception as e:
        if arq.exists():
            log.warning("API do IBGE falhou (%s); usando a cópia guardada", e)
            return json.loads(arq.read_text(encoding="utf-8"))
        raise
    arq.write_bytes(conteudo)
    time.sleep(0.3)
    return dados


def _juntar(destino: dict[str, dict], lido: dict[str, dict]) -> None:
    for local, d in lido.items():
        destino.setdefault(local, {"nome": d["nome"]}).update({k: v for k, v in d.items() if k != "nome"})


def baixar(novo_pnad: bool = False) -> tuple[dict[str, dict], dict[str, dict]]:
    """(censo, pnad), cada um {código do local: {"nome", campo: {período: valor}}}."""
    ufs = _ufs()
    censo: dict[str, dict] = {}
    for tabela, var, cls, campos, so_uf in CENSO:
        locais = ["N1[all]", "N3[all]"] + ([] if so_uf else [f"N6[N3[{c}]]" for c in ufs])
        for loc in locais:
            _juntar(censo, ler(_baixar(_url(tabela, str(CENSO_ANO), var, loc, cls), False), campos))
        log.info("Censo, tabela %d, variável %s: ok (%d lugares)", tabela, var, len(censo))
    pnad: dict[str, dict] = {}
    for tabela, var, cls, campos in PNAD:
        _juntar(pnad, ler(_baixar(_url(tabela, "-40", var, "N1[all]|N3[all]", cls), novo_pnad), campos))
        log.info("PNAD, tabela %d: ok", tabela)
    return censo, pnad


# ---------------------------------------------------------------------------------------------
# Montagem dos arquivos do site


def _v(d: dict, campo: str, ano: int = CENSO_ANO):
    return (d.get(campo) or {}).get(ano)


def _r(v, casas: int):
    return None if v is None else (round(v) if casas == 0 else round(v, casas))


def linha_censo(d: dict) -> dict:
    """Números do Censo de um lugar (só os que existem)."""
    tot, q, sem = _v(d, "_moradores"), _v(d, "_ate_quarto"), _v(d, "_sem_renda")
    saida = {
        "pop": _r(_v(d, "pop"), 0),
        "rdpc": _r(_v(d, "rdpc"), 0),
        "mediana": _r(_v(d, "mediana"), 0),
        "quarto": _r(100 * ((q or 0) + (sem or 0)) / tot, 1) if tot and q is not None else None,
        "gini": _r(_v(d, "gini"), 3),
        "cor": {n: _r(_v(d, f"cor_{n}"), 0) for n in CORES.values() if _v(d, f"cor_{n}") is not None},
    }
    return {k: v for k, v in saida.items() if v not in (None, {})}


def serie_pnad(d: dict) -> list[list]:
    """[[ano, gini, renda por pessoa, razão 10/40], ...] em ordem de ano."""
    anos = sorted(set(d.get("gini", {})) | set(d.get("rdpc", {})))
    serie = []
    for a in anos:
        p90, p40 = _v(d, "_p90", a), _v(d, "_p40", a)
        serie.append([a, _r(_v(d, "gini", a), 3), _r(_v(d, "rdpc", a), 0), _r(p90 / p40, 1) if p90 and p40 else None])
    return serie


def bloco(censo: dict, pnad: dict) -> dict:
    serie = serie_pnad(pnad) if pnad else []
    ultimo = next((s for s in reversed(serie) if s[1] is not None), None)
    b = {"censo": linha_censo(censo) if censo else {}}
    if ultimo:
        b["pnad"] = {"ano": ultimo[0], "gini": ultimo[1], "rdpc": ultimo[2], "razao": ultimo[3]}
        b["serie"] = serie
    return b


def _nome(n: str) -> str:
    return re.sub(r"\s+-\s+[A-Z]{2}$", "", n)


def montar_arquivos(censo: dict[str, dict], pnad: dict[str, dict]) -> dict[str, dict]:
    ufs = _ufs()
    anos = [a for d in pnad.values() for a in d.get("gini", {})]
    if not anos:
        raise SystemExit("A PNAD veio vazia: confira a tabela 7435 no SIDRA")
    fim = max(anos)
    resumo = {
        "fonte_censo": "IBGE, Censo Demográfico 2022, Trabalho e Rendimento (resultados preliminares da amostra)",
        "fonte_pnad": "IBGE, PNAD Contínua anual, Rendimento de todas as fontes",
        "censo_ano": CENSO_ANO,
        "salario_minimo": SALARIO_MINIMO_2022,
        "pnad_inicio": min(anos),
        "pnad_ano": fim,
        "brasil": bloco(censo.get("1", {}), pnad.get("1", {})),
        "ufs": {},
    }
    arquivos: dict[str, dict] = {}
    for codigo, uf in sorted(ufs.items(), key=lambda x: x[1]):
        if codigo not in censo and codigo not in pnad:
            continue
        resumo["ufs"][uf] = bloco(censo.get(codigo, {}), pnad.get(codigo, {}))
        municipios = [
            {"codigo": local, "nome": _nome(d["nome"]), **linha_censo(d)}
            for local, d in censo.items()
            if len(local) == 7 and local[:2] == codigo
        ]
        municipios = [m for m in municipios if "rdpc" in m]
        municipios.sort(key=lambda m: m["nome"])  # ordem alfabética, nunca pela renda
        if municipios:
            arquivos[f"{PASTA}/uf/{uf}.json"] = {"uf": uf, "ano": CENSO_ANO, "municipios": municipios}
    return {f"{PASTA}/resumo.json": resumo, **arquivos}


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--novo", action="store_true", help="baixa de novo a PNAD (ano novo publicado)")
    args = ap.parse_args()
    arquivos = montar_arquivos(*baixar(novo_pnad=args.novo))
    for nome, conteudo in arquivos.items():
        caminho = config.PUBLICADO_DIR / nome
        caminho.parent.mkdir(parents=True, exist_ok=True)
        caminho.write_text(json.dumps(conteudo, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    r = arquivos[f"{PASTA}/resumo.json"]
    br, ro = r["brasil"], r["ufs"].get("RO", {})
    print(f"Censo 2022, Brasil: {br['censo']}  (IBGE: R$ 1.638, Gini 0,542, 13,3% até 1/4 SM)")
    print(f"PNAD {r['pnad_ano']}, Brasil: {br.get('pnad')}  (IBGE 2025: R$ 2.264, Gini 0,511, razão 13,8)")
    print(f"Rondônia: censo {ro.get('censo')}; PNAD {ro.get('pnad')}")
    n = sum(len(a["municipios"]) for k, a in arquivos.items() if "/uf/" in k)
    pv = next(
        (m for m in arquivos.get(f"{PASTA}/uf/RO.json", {}).get("municipios", []) if m["codigo"] == "1100205"), None
    )
    print(f"Porto Velho: {pv}")
    print(f"{n} municípios em {len(arquivos) - 1} estados; gravado em {config.PUBLICADO_DIR / PASTA}")
