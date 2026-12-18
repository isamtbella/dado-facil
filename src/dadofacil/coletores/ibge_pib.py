"""Economia da cidade: PIB dos Municípios (IBGE), por município, estado e Brasil.

Fonte: IBGE, Produto Interno Bruto dos Municípios, SIDRA tabela 5938 (a preços correntes, mil reais), lida
pela API de agregados (a mesma do SIDRA):
- 37: PIB;
- 513, 517, 6575 e 525: valor adicionado bruto (VAB) da agropecuária, da indústria, dos serviços (sem a
  administração pública) e da administração, defesa, educação e saúde públicas e seguridade social.

PIB per capita = PIB ÷ moradores, como o IBGE faz:
- 2022 e 2023: população do Censo 2022 (tabela 4709, variável 93), a mesma base que o IBGE usou;
- outros anos: estimativa de população do IBGE para o ano (tabela 6579, variável 9324).

Para 2022 e 2023 o IBGE publicou só o PIB e o PIB per capita, sem os setores (mudança do ano-base das Contas
Nacionais de 2010 para 2021). Por isso cada parte tem o seu ano: "ano" = último ano com PIB; "ano_setores" =
último ano com os quatro setores. Quando o IBGE publicar setores mais novos, basta rodar de novo.

O PIB mede o que é produzido no município, não o que os moradores ganham: uma usina, uma mina ou uma
fábrica grande aumentam o PIB da cidade mesmo que o lucro vá para fora. O site mostra o número ao lado da renda
por pessoa do Censo, sem misturar as contas, e não faz ranking: listas de escolha em ordem alfabética.

Roda no computador (sai uma vez por ano, normalmente em dezembro):

    python -m dadofacil.coletores.ibge_pib            # grava web/public/dados/pib/
    python -m dadofacil.coletores.ibge_pib --novo     # baixa tudo de novo (edição nova do IBGE)

As respostas da API ficam em data/cache/pib/ (local, fora do Git).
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
CACHE = config.CACHE_DIR / "pib"
PASTA = "pib"
TABELA = 5938
ANOS = "-8"  # últimos 8 anos publicados
VARIAVEIS = {"37": "pib", "513": "agro", "517": "industria", "6575": "servicos", "525": "adm"}
SETORES = ("agro", "industria", "servicos", "adm")
ANOS_CENSO = {2022, 2023}  # o IBGE dividiu o PIB desses anos pela população do Censo 2022
POP_CENSO = (4709, "93", "2022")
POP_ESTIMATIVA = (6579, "9324")


def _numero(v) -> float | None:
    """'1234567', '1234.5' -> número; '-', '...', 'X' (sigilo), '..' -> None."""
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def ler(resposta: list[dict], nomes: dict[str, str]) -> dict[str, dict]:
    """{local: {"nome": ..., campo: {ano: valor}}}; o campo vem da variável (id do bloco)."""
    saida: dict[str, dict] = {}
    for bloco in resposta:
        campo = nomes.get(str(bloco.get("id")))
        if not campo:
            continue
        for r in bloco.get("resultados", []):
            for s in r["series"]:
                d = saida.setdefault(str(s["localidade"]["id"]), {"nome": s["localidade"]["nome"]})
                for per, v in s["serie"].items():
                    if (x := _numero(v)) is not None:
                        d.setdefault(campo, {})[int(per)] = x
    return saida


def _url(tabela: int, periodos: str, variaveis: str, loc: str) -> str:
    q = urllib.parse.urlencode({"localidades": loc}, safe="[]|,")
    return f"{API}/{tabela}/periodos/{periodos}/variaveis/{variaveis}?{q}"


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
        alvo = destino.setdefault(local, {"nome": d["nome"]})
        for k, v in d.items():
            if k != "nome":
                alvo.setdefault(k, {}).update(v)


def _locais() -> list[str]:
    return ["N1[all]", "N3[all]"] + [f"N6[N3[{c}]]" for c in _ufs()]


def ultimo_ano(brasil: dict, campos: tuple[str, ...]) -> int | None:
    """Último ano em que o Brasil tem todos os campos."""
    anos = set.intersection(*(set(brasil.get(c, {})) for c in campos)) if campos else set()
    return max(anos) if anos else None


def baixar(novo: bool = False) -> dict[str, dict]:
    """{código do local: {"nome", "pib"/setores: {ano: mil R$}, "pop": {ano: moradores}}}."""
    dados: dict[str, dict] = {}
    vars_ = "|".join(VARIAVEIS)
    for loc in _locais():
        _juntar(dados, ler(_baixar(_url(TABELA, ANOS, vars_, loc), novo), VARIAVEIS))
    log.info("PIB dos Municípios (tabela %d): %d lugares", TABELA, len(dados))
    ano = ultimo_ano(dados.get("1", {}), ("pib",))
    if ano is None:
        raise SystemExit("O PIB veio vazio: confira a tabela 5938 no SIDRA")
    if ano in ANOS_CENSO:
        tabela, var, per = POP_CENSO
    else:
        tabela, var, per = (*POP_ESTIMATIVA, str(ano))
    for loc in _locais():
        lido = ler(_baixar(_url(tabela, per, var, loc), novo), {var: "pop"})
        for d in lido.values():  # a população entra no ano do PIB, qualquer que seja a fonte
            valores = list(d.get("pop", {}).values())
            d["pop"] = {ano: valores[-1]} if valores else {}
        _juntar(dados, lido)
    log.info("População para o PIB per capita de %d: tabela %d", ano, tabela)
    return dados


# ---------------------------------------------------------------------------------------------
# Montagem dos arquivos do site


def linha(d: dict, ano: int, ano_setores: int | None) -> dict:
    """PIB (mil R$), moradores, PIB per capita (R$) e peso de cada setor no valor adicionado (%)."""
    pib = (d.get("pib") or {}).get(ano)
    pop = (d.get("pop") or {}).get(ano)
    saida: dict = {}
    if pib is not None:
        saida["pib"] = round(pib)
    if pop:
        saida["pop"] = round(pop)
        if pib is not None:
            saida["pc"] = round(1000 * pib / pop)
    if ano_setores is not None:
        vals = {s: (d.get(s) or {}).get(ano_setores) for s in SETORES}
        total = sum(v for v in vals.values() if v is not None)
        if all(v is not None for v in vals.values()) and total > 0:
            saida["setores"] = {s: round(100 * v / total, 1) for s, v in vals.items()}
    return saida


def _nome(n: str) -> str:
    return re.sub(r"\s+-\s+[A-Z]{2}$", "", n)


def montar_arquivos(dados: dict[str, dict]) -> dict[str, dict]:
    br = dados.get("1", {})
    ano = ultimo_ano(br, ("pib",))
    if ano is None:
        raise SystemExit("O PIB veio vazio: confira a tabela 5938 no SIDRA")
    ano_setores = ultimo_ano(br, SETORES)
    ufs = _ufs()
    resumo = {
        "fonte": f"IBGE, Produto Interno Bruto dos Municípios (SIDRA, tabela {TABELA})",
        "ano": ano,
        "ano_setores": ano_setores,
        "pop_fonte": "Censo 2022" if ano in ANOS_CENSO else f"estimativa de população do IBGE para {ano}",
        "brasil": linha(br, ano, ano_setores),
        "ufs": {},
    }
    arquivos: dict[str, dict] = {}
    for codigo, uf in sorted(ufs.items(), key=lambda x: x[1]):
        if codigo in dados:
            resumo["ufs"][uf] = linha(dados[codigo], ano, ano_setores)
        municipios = [
            {"codigo": local, "nome": _nome(d["nome"]), **linha(d, ano, ano_setores)}
            for local, d in dados.items()
            if len(local) == 7 and local[:2] == codigo
        ]
        # sem moradores (ex.: áreas operacionais de lagoas no RS) não há PIB per capita: fica de fora
        municipios = [m for m in municipios if "pc" in m]
        municipios.sort(key=lambda m: m["nome"])  # ordem alfabética, nunca pelo PIB
        if municipios:
            arquivos[f"{PASTA}/uf/{uf}.json"] = {
                "uf": uf, "ano": ano, "ano_setores": ano_setores, "municipios": municipios,
            }  # fmt: skip
    return {f"{PASTA}/resumo.json": resumo, **arquivos}


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--novo", action="store_true", help="baixa tudo de novo (edição nova do IBGE)")
    args = ap.parse_args()
    arquivos = montar_arquivos(baixar(novo=args.novo))
    for nome, conteudo in arquivos.items():
        caminho = config.PUBLICADO_DIR / nome
        caminho.parent.mkdir(parents=True, exist_ok=True)
        caminho.write_text(json.dumps(conteudo, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    r = arquivos[f"{PASTA}/resumo.json"]
    print(f"PIB de {r['ano']} (população: {r['pop_fonte']}); setores de {r['ano_setores']}")
    print(f"Brasil: {r['brasil']}  (IBGE 2023: PIB per capita de R$ 53,9 mil)")
    print(f"Rondônia: {r['ufs'].get('RO')}")
    ro = arquivos.get(f"{PASTA}/uf/RO.json", {}).get("municipios", [])
    pv = next((m for m in ro if m["codigo"] == "1100205"), None)
    print(f"Porto Velho: {pv}")
    n = sum(len(a["municipios"]) for k, a in arquivos.items() if "/uf/" in k)
    print(f"{n} municípios em {len(arquivos) - 1} estados; gravado em {config.PUBLICADO_DIR / PASTA}")
