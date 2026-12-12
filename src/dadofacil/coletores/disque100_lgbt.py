"""Denúncias de violência contra pessoas LGBTQIA+ ao Disque 100 (Ouvidoria Nacional de Direitos Humanos).

O Ministério dos Direitos Humanos publica os microdados do Disque 100 por semestre (CSV em UTF-8, perto de
2 GB cada). Cada linha é uma combinação de denúncia, vítima, suspeito e violação, então as contas usam o
código da denúncia (hash) para não contar a mesma denúncia mais de uma vez. O arquivo é lido aos poucos,
sem guardar no disco; fica só o resumo de cada arquivo em data/cache/disque100. Roda no computador:

    python -m dadofacil.coletores.disque100_lgbt

Entra só o grupo "violência contra população LGBTQIA+". Só por estado: com números pequenos, abrir por cidade
poderia expor pessoas.
"""

from __future__ import annotations

import codecs
import datetime as dt
import json
import logging
import re
import time
import unicodedata
import urllib.parse
import urllib.request
from collections import defaultdict

from dadofacil import config
from dadofacil.http import NAVEGADOR, abrir_insistindo

log = logging.getLogger(__name__)

PAGINA = "https://www.gov.br/mdh/pt-br/acesso-a-informacao/dados-abertos/disque100"
ANO_INICIO = 2024
COLUNAS = {
    "hash": "hash",
    "data": "datadecadastro",
    "uf": "uf",
    "grupo": "grupovulneravel",
    "orientacao": "orientacaosexualdavitima",
    "genero": "generodavitima",
    "cenario": "cenariodaviolacao",
    "relacao": "relacaovitimasuspeito",
}
OBRIGATORIAS = ["hash", "data", "uf", "grupo"]
UFS = set("AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split())
# rótulos do formulário em palavras do dia a dia (o resto vira "Outro")
ORIENTACOES = {
    "HOMOSSEXUAL.GAY": "Gay",
    "HOMOSSEXUAL.LÉSBICA": "Lésbica",
    "BISSEXUAL": "Bissexual",
    "PESSOA TRANS": "Pessoa trans",
    "TRAVESTI": "Travesti",
    "ASSEXUAL": "Assexual",
    "PANSEXUAL": "Pansexual",
    "INTERSEXO": "Intersexo",
}
SEM_INFO = {"", "NULL", "NÃO", "NÃO INFORMADO", "NÃO SE APLICA", "IGNORADO"}


def _norm(texto: str) -> str:
    sem = unicodedata.normalize("NFKD", texto).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]", "", sem)


def achar_colunas(cabecalho: list[str]) -> dict[str, int]:
    por_norm = {_norm(c): i for i, c in enumerate(cabecalho)}
    achadas = {k: por_norm[v] for k, v in COLUNAS.items() if v in por_norm}
    faltam = [c for c in OBRIGATORIAS if c not in achadas]
    if faltam:
        raise ValueError(f"Não achei as colunas {faltam}. Colunas do arquivo: {cabecalho}")
    return achadas


def orientacao(valor: str) -> str | None:
    v = valor.strip().upper()
    if v in SEM_INFO:
        return None
    return next((r for k, r in ORIENTACOES.items() if v.startswith(k)), "Outra")


def rotulo(valor: str) -> str | None:
    v = valor.strip()
    if v.upper() in SEM_INFO or v.upper().startswith("NÃO SE APLICA"):
        return None
    return v[:1].upper() + v[1:].lower()


def resumir_linhas(linhas) -> dict:
    """{"meses": {UF: {mês: denúncias}}, "<campo>": {UF: {valor: denúncias}}} só do grupo LGBTQIA+."""
    linhas = iter(linhas)
    col = achar_colunas(next(linhas).rstrip("\r\n").split(";"))
    vistos: dict[str, set] = defaultdict(set)  # campo -> {(hash, valor)}
    meses: dict[str, dict[str, set]] = defaultdict(lambda: defaultdict(set))
    campos: dict[str, dict[str, dict[str, set]]] = {
        c: defaultdict(lambda: defaultdict(set)) for c in ("orientacao", "cenario", "relacao") if c in col
    }
    n = max(col.values())
    for linha in linhas:
        c = linha.rstrip("\r\n").split(";")
        if len(c) <= n or "LGBT" not in c[col["grupo"]].upper():
            continue
        uf = c[col["uf"]].strip().upper()
        if uf not in UFS:
            continue
        h = c[col["hash"]]
        mes = c[col["data"]][:7]
        if re.fullmatch(r"\d{4}-\d{2}", mes):
            meses[uf][mes].add(h)
        for campo, por_uf in campos.items():
            valor = orientacao(c[col[campo]]) if campo == "orientacao" else rotulo(c[col[campo]])
            if valor and (h, valor) not in vistos[campo]:
                vistos[campo].add((h, valor))
                por_uf[uf][valor].add(h)
    # meses guardam os códigos para juntar arquivos que se sobrepõem (trimestre dentro do semestre)
    return {
        "meses": {uf: {m: sorted(hs) for m, hs in ms.items()} for uf, ms in meses.items()},
        **{
            campo: {uf: {v: sorted(hs) for v, hs in vs.items()} for uf, vs in por_uf.items()}
            for campo, por_uf in campos.items()
        },
    }


def links(html: str) -> list[str]:
    """Endereços dos arquivos (cada um redireciona para o CSV em dadosabertos.mdh.gov.br)."""
    achados = re.findall(r'href="([^"]*/dados-abertos/disque100/[^"#?]+)"', html)
    return sorted({urllib.parse.urljoin(PAGINA, u) for u in achados})


def _ano_do_link(url: str) -> int | None:
    m = re.search(r"(20\d\d)", url.rsplit("/", 1)[-1])
    return int(m.group(1)) if m else None


def _ler_url(url: str):
    pedido = urllib.request.Request(url, headers={"User-Agent": NAVEGADOR})
    resposta = urllib.request.urlopen(pedido, timeout=600)
    leitor = codecs.getreader("utf-8")(resposta, errors="replace")
    return resposta, leitor


def _mes_antes(mes: str) -> str:
    a, m = map(int, mes.split("-"))
    return f"{a - 1}-12" if m == 1 else f"{a}-{m - 1:02d}"


def montar(resumos: list[dict], populacao: dict[str, int]) -> dict:
    """Junta os arquivos: denúncias por mês e estado, e os últimos 12 meses completos."""
    meses: dict[str, dict[str, set]] = defaultdict(lambda: defaultdict(set))
    campos: dict[str, dict[str, dict[str, set]]] = defaultdict(lambda: defaultdict(lambda: defaultdict(set)))
    for r in resumos:
        for uf, ms in r["meses"].items():
            for m, hs in ms.items():
                meses[uf][m].update(hs)
        for campo in ("orientacao", "cenario", "relacao"):
            for uf, vs in r.get(campo, {}).items():
                for v, hs in vs.items():
                    campos[campo][uf][v].update(hs)
    todos = sorted({m for ms in meses.values() for m in ms})
    if not todos:
        raise RuntimeError("Nenhuma denúncia do grupo LGBTQIA+ foi lida")
    hoje = dt.date.today().strftime("%Y-%m")
    ate = max(m for m in todos if m < hoje)  # o mês corrente ainda está aberto
    # período: até 12 meses seguidos com dados; se um arquivo ficou de fora, para no buraco
    presentes = set(todos)
    de = ate
    for _ in range(11):
        anterior = _mes_antes(de)
        if anterior not in presentes:
            break
        de = anterior
    serie_meses = [m for m in todos if m <= ate]

    def bloco(ufs: list[str], pop: int | None) -> dict:
        por_mes = {m: set().union(*(meses[u].get(m, set()) for u in ufs)) for m in serie_meses}
        doze = set().union(*(hs for m, hs in por_mes.items() if de <= m <= ate))

        def dist(campo: str) -> list:
            soma: dict[str, int] = defaultdict(int)
            for u in ufs:
                for v, hs in campos[campo].get(u, {}).items():
                    soma[v] += len(hs & doze)
            return sorted(([v, n] for v, n in soma.items() if n), key=lambda x: -x[1])

        return {
            "denuncias_12m": len(doze),  # no período de/ate (até 12 meses)
            "por_100mil": round(100_000 * len(doze) / pop, 2) if pop else None,
            "serie": [[m, len(hs)] for m, hs in por_mes.items()],
            "orientacao": dist("orientacao"),
            "cenario": dist("cenario")[:6],
            "relacao": dist("relacao")[:6],
        }

    ufs = sorted(meses)
    n_meses = len([m for m in serie_meses if de <= m <= ate])
    return {
        "fonte": "Ministério dos Direitos Humanos e da Cidadania, Disque 100 (Ouvidoria Nacional de Direitos Humanos)",
        "meses": n_meses,
        "de": de,
        "ate": ate,
        "brasil": bloco(ufs, sum(populacao.values()) or None),
        "ufs": {u: bloco([u], populacao.get(u)) for u in ufs},
    }


def _populacao() -> dict[str, int]:
    try:
        san = json.loads((config.PUBLICADO_DIR / "saneamento" / "resumo.json").read_text(encoding="utf-8"))
        return {uf: int(v["pop"]) for uf, v in san.get("ufs", {}).items() if v.get("pop")}
    except (OSError, ValueError, KeyError):
        log.warning("Sem a população do Censo: denúncias por 100 mil ficam de fora")
        return {}


def coletar() -> list[dict]:
    pasta = config.CACHE_DIR / "disque100"
    pasta.mkdir(parents=True, exist_ok=True)
    resumos = []
    html = abrir_insistindo(PAGINA, timeout=120).decode("utf-8", "replace")
    for url in links(html):
        ano = _ano_do_link(url)
        if ano is None or ano < ANO_INICIO:
            continue
        nome = url.rsplit("/", 1)[-1]
        cache = pasta / f"{nome}.json"
        # o arquivo do ano corrente pode ser substituído: lê de novo se o resumo tem mais de 30 dias
        recente = ano >= dt.date.today().year
        idade = (dt.datetime.now().timestamp() - cache.stat().st_mtime) / 86400 if cache.exists() else None
        if idade is not None and (not recente or idade < 30):
            resumos.append(json.loads(cache.read_text(encoding="utf-8")))
            continue
        log.info("Lendo %s (arquivo grande, pode levar vários minutos)", nome)
        r = None
        for tentativa in range(3):
            try:
                resposta, leitor = _ler_url(url)
                with resposta:
                    r = resumir_linhas(leitor)
                break
            except (OSError, ValueError) as e:  # URLError e queda no meio do arquivo
                log.warning("%s: falhou (%s), tentativa %d de 3", nome, e, tentativa + 1)
                time.sleep(60 * (tentativa + 1))
        if r is None:
            log.warning("%s ficou de fora desta vez; rode de novo mais tarde para incluir", nome)
            continue
        cache.write_text(json.dumps(r), encoding="utf-8")
        log.info(
            "%s: %d denúncias do grupo LGBTQIA+",
            nome,
            len({h for ms in r["meses"].values() for hs in ms.values() for h in hs}),
        )
        resumos.append(r)
    return resumos


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    dados = montar(coletar(), _populacao())
    destino = config.PUBLICADO_DIR / "lgbt" / "resumo.json"
    destino.parent.mkdir(parents=True, exist_ok=True)
    destino.write_text(json.dumps(dados, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    br, ro = dados["brasil"], dados["ufs"].get("RO", {})
    print(f"De {dados['de']} a {dados['ate']}: Brasil {br['denuncias_12m']} denúncias; RO {ro.get('denuncias_12m')}")
    print(f"Vítimas (Brasil): {br['orientacao'][:5]}")
    print(f"Gravado em {destino}")
