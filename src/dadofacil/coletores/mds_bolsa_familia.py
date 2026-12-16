"""Bolsa Família por município: famílias e pessoas atendidas, valor repassado e benefício médio (MDS).

Fonte: MI Social (Matriz de Informação Social) do Ministério do Desenvolvimento e Assistência Social (MDS/SAGI),
a mesma base do VIS DATA. É uma API Solr pública que devolve, por município e mês, números agregados da folha
de pagamento do programa (nenhum dado de pessoa). Campos usados:
- qtd_familias_beneficiarias_bolsa_familia_i: famílias atendidas no mês;
- qtd_pessoas_beneficiarias_bolsa_familia_i: pessoas dessas famílias;
- valor_repassado_bolsa_familia_f: valor pago às famílias no mês (R$).

Sai uma vez por mês e o servidor do MDS às vezes fica em manutenção, então este coletor fica fora da
atualização semanal. Roda no computador, depois do coletor do Censo (usa os nomes e a população de 2022):

    python -m dadofacil.coletores.mds_bolsa_familia

Contas: mês mais recente = o último com dados publicados (a API devolve 0 para meses ainda não publicados);
benefício médio = valor repassado / famílias; pessoas por 100 moradores com a população do Censo 2022;
estados e Brasil = soma dos municípios.
"""

from __future__ import annotations

import datetime as dt
import json
import logging
import urllib.parse
import urllib.request
from collections import defaultdict

from dadofacil import config
from dadofacil.coletores.cnes_ubs import municipios_censo
from dadofacil.coletores.seguranca_publica import _pop_municipios
from dadofacil.http import NAVEGADOR

log = logging.getLogger(__name__)

URL = "https://aplicacoes.mds.gov.br/sagi/servicos/misocial"
FAMILIAS = "qtd_familias_beneficiarias_bolsa_familia_i"
PESSOAS = "qtd_pessoas_beneficiarias_bolsa_familia_i"
VALOR = "valor_repassado_bolsa_familia_f"
MESES = 25  # 24 meses de série + 1 para comparar 12 meses antes
PAGINA = 10_000


def _meses(hoje: dt.date, n: int = MESES) -> list[str]:
    """Os n meses até o atual, em AAAAMM (o atual quase nunca está publicado, mas não atrapalha)."""
    a, m = hoje.year, hoje.month
    saida = []
    for _ in range(n):
        saida.append(f"{a}{m:02d}")
        a, m = (a, m - 1) if m > 1 else (a - 1, 12)
    return sorted(saida)


def _pedir(params: dict) -> dict:
    """Consulta a API por POST (com muitos meses, a URL de um GET passa do limite do servidor)."""
    corpo = urllib.parse.urlencode({"q": "*:*", "wt": "json", **params}, doseq=True).encode()
    req = urllib.request.Request(URL, data=corpo, headers={"User-Agent": NAVEGADOR, "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=180) as r:
        final, tipo, texto = r.geturl(), r.headers.get("Content-Type", ""), r.read()
    # Em manutenção, o MDS responde 200 com uma página HTML ou redireciona para um aviso no gov.br
    if not final.startswith(URL) or "html" in tipo or texto.lstrip()[:1] == b"<":
        raise SystemExit(
            "A API MI Social do MDS está fora do ar (respondeu com uma página em vez de dados). "
            "Veja https://www.gov.br/mds/pt-br/avisos e tente de novo mais tarde."
        )
    return json.loads(texto)


def consultar(meses: list[str]) -> list[dict]:
    """Todos os municípios nos meses pedidos, página por página (cursorMark do Solr)."""
    base = {
        "fq": "anomes_s:(" + " OR ".join(meses) + ")",
        "fl": ",".join(["id", "codigo_ibge", "sigla_uf", "anomes_s", FAMILIAS, PESSOAS, VALOR]),
        "sort": "id asc",
        "rows": PAGINA,
    }
    docs: list[dict] = []
    cursor = "*"
    while True:
        res = _pedir({**base, "cursorMark": cursor})
        docs.extend(res["response"]["docs"])
        log.info("MI Social: %d de %d registros", len(docs), res["response"]["numFound"])
        proximo = res.get("nextCursorMark")
        if not proximo or proximo == cursor:
            return docs
        cursor = proximo


def _n(v) -> float:
    try:
        return float(v or 0)
    except (TypeError, ValueError):
        return 0.0


def _bloco(f: float, p: float, v: float, pop: int | None) -> dict:
    return {
        "familias": int(f),
        "pessoas": int(p),
        "valor": round(v, 2),
        "medio": round(v / f, 2) if f else None,
        "por100": round(100 * p / pop, 1) if pop and p else None,
    }


def _variacao(agora: float, antes: float) -> float | None:
    return round(100 * (agora - antes) / antes, 1) if antes else None


def montar(
    docs: list[dict], censo: dict[str, tuple[str, str, str]], pop: dict[str, int]
) -> tuple[dict, dict[str, dict], list[str]]:
    """(resumo, {UF: municípios}, códigos sem par no Censo) a partir dos registros da API."""
    # {mês: {código 7 dígitos: [famílias, pessoas, valor]}}
    por_mes: dict[str, dict[str, list[float]]] = defaultdict(dict)
    sem_par = set()
    for d in docs:
        cod6, mes = str(d.get("codigo_ibge") or "")[:6], str(d.get("anomes_s") or "")
        if len(cod6) != 6 or len(mes) != 6:
            continue
        if cod6 not in censo:
            sem_par.add(cod6)
            continue
        cod7 = censo[cod6][0]
        atual = por_mes[mes].setdefault(cod7, [0.0, 0.0, 0.0])
        for i, campo in enumerate((FAMILIAS, PESSOAS, VALOR)):
            atual[i] += _n(d.get(campo))

    # Mês publicado: famílias > 0 em pelo menos 90% dos municípios (evita um mês publicado pela metade)
    publicados = sorted(m for m, v in por_mes.items() if sum(1 for x in v.values() if x[0] > 0) >= 0.9 * len(censo))
    if not publicados:
        raise SystemExit("Nenhum mês com dados publicados na resposta da API")
    ultimo = publicados[-1]
    mes_txt = f"{ultimo[:4]}-{ultimo[4:]}"
    ano_antes = f"{int(ultimo[:4]) - 1}{ultimo[4:]}"

    pop_uf: dict[str, int] = defaultdict(int)
    for cod7, _nome, uf in censo.values():
        pop_uf[uf] += pop.get(cod7, 0)

    # séries mensais (famílias e valor) de Brasil e estados
    serie: dict[str, dict[str, list[float]]] = defaultdict(lambda: defaultdict(lambda: [0.0, 0.0]))
    uf_de = {c7: uf for c7, _n7, uf in censo.values()}
    for mes in publicados:
        for cod7, (f, _p, v) in por_mes[mes].items():
            for lugar in ("BR", uf_de[cod7]):
                serie[lugar][mes][0] += f
                serie[lugar][mes][1] += v

    def serie_de(lugar: str) -> list[list]:
        return [[f"{m[:4]}-{m[4:]}", int(s[0]), round(s[1], 2)] for m, s in sorted(serie[lugar].items())]

    def variacao_de(lugar: str) -> float | None:
        s = serie[lugar]
        return _variacao(s[ultimo][0], s[ano_antes][0]) if ano_antes in s else None

    tot: dict[str, list[float]] = defaultdict(lambda: [0.0, 0.0, 0.0])
    detalhe: dict[str, dict] = {}
    antes = por_mes.get(ano_antes, {}) if ano_antes in publicados else {}
    nomes = {c7: (nome, uf) for c7, nome, uf in censo.values()}
    for cod7, (f, p, v) in por_mes[ultimo].items():
        nome, uf = nomes[cod7]
        for lugar in ("BR", uf):
            for i, x in enumerate((f, p, v)):
                tot[lugar][i] += x
        f0 = antes.get(cod7, [0.0])[0]
        linha = {"codigo": cod7, "nome": nome} | _bloco(f, p, v, pop.get(cod7)) | {"variacao12": _variacao(f, f0)}
        detalhe.setdefault(uf, {"uf": uf, "mes": mes_txt, "municipios": []})["municipios"].append(linha)
    for d in detalhe.values():
        d["municipios"].sort(key=lambda x: x["nome"])

    resumo = {
        "fonte": "Ministério do Desenvolvimento e Assistência Social (MDS), MI Social / VIS DATA",
        "mes": mes_txt,
        "brasil": _bloco(*tot["BR"], sum(pop.values()) or None)
        | {"variacao12": variacao_de("BR"), "serie": serie_de("BR")},
        "ufs": {
            uf: _bloco(*tot[uf], pop_uf.get(uf) or None) | {"variacao12": variacao_de(uf), "serie": serie_de(uf)}
            for uf in sorted(detalhe)
        },
    }
    return resumo, detalhe, sorted(sem_par)


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    censo = municipios_censo()
    if not censo:
        raise SystemExit("Rode antes o coletor do Censo (python -m dadofacil.coletores.ibge_saneamento)")
    resumo, detalhe, sem_par = montar(consultar(_meses(dt.date.today())), censo, _pop_municipios())
    if sem_par:
        log.warning("%d códigos da API sem município no Censo: %s", len(sem_par), ", ".join(sem_par[:10]))
    pasta = config.PUBLICADO_DIR / "bolsa-familia"
    (pasta / "uf").mkdir(parents=True, exist_ok=True)
    gravar = lambda p, d: p.write_text(json.dumps(d, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")  # noqa: E731
    gravar(pasta / "resumo.json", resumo)
    for uf, d in detalhe.items():
        gravar(pasta / "uf" / f"{uf}.json", d)
    br, ro = resumo["brasil"], resumo["ufs"].get("RO", {})
    print(f"Mês {resumo['mes']}")
    print(f"Brasil: {br['familias']} famílias, R$ {br['valor']:.0f}, médio R$ {br['medio']}, {br['por100']} por 100")
    print(f"Rondônia: {ro.get('familias')} famílias, médio R$ {ro.get('medio')}, {ro.get('por100')} por 100")
    pv = next((m for m in detalhe.get("RO", {}).get("municipios", []) if m["codigo"] == "1100205"), None)
    print(f"Porto Velho: {pv}")
    print(f"Gravado em {pasta}")
