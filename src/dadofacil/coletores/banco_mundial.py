"""Brasil no mundo: indicadores do Banco Mundial (WDI) de todos os países, comparados com o Brasil.

Fonte: API de indicadores do Banco Mundial (World Development Indicators), https://api.worldbank.org/v2,
aberta e sem chave. Cada indicador vem de todos os países (e dos agregados Mundo e América Latina e Caribe)
desde ANO_INICIO; o site mostra o valor mais recente de cada país, com o ano, e a série do Brasil, do país
escolhido e do mundo.

O site NÃO classifica países (regime, blocos, aliados), não faz resumo geopolítico e não mostra ranking:
cada país aparece em ordem alfabética, comparado com o Brasil, em números.

O Banco Mundial atualiza os dados algumas vezes por ano, então este coletor roda no computador, fora da
atualização semanal:

    python -m dadofacil.coletores.banco_mundial --teste   # baixa e mostra o formato e o Brasil em cada indicador
    python -m dadofacil.coletores.banco_mundial           # grava web/public/dados/mundo/
    python -m dadofacil.coletores.banco_mundial --novo    # baixa tudo de novo (ignora o cache)

As respostas da API ficam em data/cache/banco-mundial/ (local, fora do Git) e valem por 7 dias.
"""

from __future__ import annotations

import argparse
import json
import logging
import time
import unicodedata
from datetime import date, datetime

from dadofacil import config
from dadofacil.coletores.paises_pt import NOMES_PT
from dadofacil.http import abrir_insistindo

log = logging.getLogger(__name__)

API = "https://api.worldbank.org/v2"
PAGINA = "https://data.worldbank.org"
CACHE = config.CACHE_DIR / "banco-mundial"
VALIDADE_CACHE = 7 * 24 * 3600
# páginas pequenas e uma pausa entre os pedidos: com páginas grandes a API dá timeout e depois 502 em sequência
POR_PAGINA = 1000
PAUSA = 2  # segundos entre um download e outro
ANO_INICIO = 2000
# agregados do Banco Mundial que entram como referência (o resto dos agregados fica de fora)
AGREGADOS = {"WLD": "Mundo", "LCN": "América Latina e Caribe"}
PADRAO = "ARG"  # país que já vem escolhido na página

# tipo "razao": compara dividindo pelo Brasil ("3 vezes o Brasil"); "diferenca": subtrai ("2 pontos a mais")
INDICADORES: list[dict] = [
    {"chave": "populacao", "id": "SP.POP.TOTL", "nome": "População", "unidade": "pessoas", "rotulo": "pessoas",
     "casas": 0, "grupo": "Pessoas", "tipo": "razao",
     "explica": "Todas as pessoas que moram no país, pela estimativa do meio do ano."},
    {"chave": "urbana", "id": "SP.URB.TOTL.IN.ZS", "nome": "Moram em cidades", "unidade": "pct",
     "rotulo": "% da população", "casas": 1, "grupo": "Pessoas", "tipo": "diferenca",
     "explica": "Parte da população que mora em área urbana, pela definição de cada país."},
    {"chave": "expectativa", "id": "SP.DYN.LE00.IN", "nome": "Expectativa de vida ao nascer", "unidade": "anos",
     "rotulo": "anos", "casas": 1, "grupo": "Pessoas", "tipo": "diferenca",
     "explica": "Quantos anos, em média, viveria um bebê nascido naquele ano se as taxas de morte não mudassem."},
    {"chave": "mortalidade5", "id": "SH.DYN.MORT", "nome": "Mortes de crianças até 5 anos", "unidade": "por_mil",
     "rotulo": "por mil nascidos vivos", "casas": 1, "grupo": "Pessoas", "tipo": "diferenca",
     "explica": "De cada mil bebês nascidos vivos, quantos morrem antes de fazer 5 anos."},
    {"chave": "fecundidade", "id": "SP.DYN.TFRT.IN", "nome": "Filhos por mulher", "unidade": "filhos",
     "rotulo": "filhos por mulher", "casas": 2, "grupo": "Pessoas", "tipo": "diferenca",
     "explica": "Quantos filhos uma mulher teria na vida, em média, com as taxas de nascimento daquele ano."},
    {"chave": "pib", "id": "NY.GDP.MKTP.CD", "nome": "PIB (tamanho da economia)", "unidade": "usd",
     "rotulo": "dólares (US$) do ano", "casas": 0, "grupo": "Economia", "tipo": "razao",
     "explica": "Valor de tudo o que o país produziu no ano, convertido em dólar pelo câmbio médio do ano."},
    {"chave": "pib_pessoa", "id": "NY.GDP.PCAP.PP.CD", "nome": "PIB por pessoa (ajustado pelo custo de vida)",
     "unidade": "usd_ppc", "rotulo": "dólares internacionais (PPC) do ano", "casas": 0, "grupo": "Economia",
     "tipo": "razao",
     "explica": "PIB dividido pela população, em paridade do poder de compra (PPC): corrige a diferença de "
     "preços entre os países. É uma média: não diz quanto cada pessoa ganha."},
    {"chave": "crescimento", "id": "NY.GDP.MKTP.KD.ZG", "nome": "Crescimento do PIB", "unidade": "pct",
     "rotulo": "% no ano", "casas": 1, "grupo": "Economia", "tipo": "diferenca",
     "explica": "Quanto a economia cresceu (ou encolheu) no ano, descontada a inflação."},
    {"chave": "inflacao", "id": "FP.CPI.TOTL.ZG", "nome": "Inflação", "unidade": "pct", "rotulo": "% no ano",
     "casas": 1, "grupo": "Economia", "tipo": "diferenca",
     "explica": "Quanto subiram os preços ao consumidor no ano (no Brasil, é o IPCA)."},
    {"chave": "desemprego", "id": "SL.UEM.TOTL.ZS", "nome": "Desemprego", "unidade": "pct",
     "rotulo": "% de quem trabalha ou procura trabalho", "casas": 1, "grupo": "Economia", "tipo": "diferenca",
     "explica": "Estimativa da Organização Internacional do Trabalho (OIT), com o mesmo método para todos os "
     "países. Pode ser diferente da taxa oficial de cada país (no Brasil, a PNAD do IBGE)."},
    {"chave": "internet", "id": "IT.NET.USER.ZS", "nome": "Usam internet", "unidade": "pct",
     "rotulo": "% da população", "casas": 1, "grupo": "Ambiente e conexão", "tipo": "diferenca",
     "explica": "Pessoas que usaram a internet nos últimos 3 meses, por qualquer aparelho."},
    {"chave": "renovavel", "id": "EG.FEC.RNEW.ZS", "nome": "Energia renovável", "unidade": "pct",
     "rotulo": "% da energia consumida", "casas": 1, "grupo": "Ambiente e conexão", "tipo": "diferenca",
     "explica": "Parte da energia consumida (eletricidade, combustíveis, lenha...) que vem de fontes renováveis."},
    {"chave": "florestas", "id": "AG.LND.FRST.ZS", "nome": "Área de florestas", "unidade": "pct",
     "rotulo": "% do território", "casas": 1, "grupo": "Ambiente e conexão", "tipo": "diferenca",
     "explica": "Parte do território coberta por florestas, naturais ou plantadas."},
    {"chave": "co2", "id": "EN.GHG.CO2.PC.CE.AR5", "nome": "Emissões de CO₂ por pessoa", "unidade": "t",
     "rotulo": "toneladas por pessoa", "casas": 2, "grupo": "Ambiente e conexão", "tipo": "razao",
     "explica": "Gás carbônico emitido por pessoa no ano, sem contar desmatamento e mudança no uso da terra."},
    {"chave": "area", "id": "AG.SRF.TOTL.K2", "nome": "Área do país", "unidade": "km2", "rotulo": "km²",
     "casas": 0, "grupo": "Ambiente e conexão", "tipo": "razao",
     "explica": "Área total, com rios e lagos."},
]  # fmt: skip
CHAVES = [i["chave"] for i in INDICADORES]


def normalizar(texto: str) -> str:
    t = unicodedata.normalize("NFKD", str(texto)).encode("ascii", "ignore").decode().lower()
    return " ".join(t.split())


def nome_pt(iso2: str, nome_en: str) -> str:
    return NOMES_PT.get((iso2 or "").upper(), nome_en)


def registros(resposta) -> tuple[dict, list[dict]]:
    """A API devolve [metadados, registros]; em erro, [{"message": [...]}]."""
    if not isinstance(resposta, list) or not resposta:
        raise ValueError(f"resposta inesperada: {str(resposta)[:200]}")
    meta = resposta[0] if isinstance(resposta[0], dict) else {}
    if "message" in meta:
        raise ValueError(f"erro da API: {meta['message']}")
    return meta, (resposta[1] if len(resposta) > 1 and isinstance(resposta[1], list) else [])


def ler_paises(lista: list[dict]) -> dict[str, dict]:
    """{ISO3: {iso2, nome}} só dos países (agregados como "Mundo" ou "Renda alta" ficam de fora)."""
    paises = {}
    for p in lista:
        regiao = p.get("region") or {}
        if regiao.get("value") == "Aggregates" or regiao.get("id") in ("NA", "") or not p.get("id"):
            continue
        iso3, iso2 = str(p["id"]).upper(), str(p.get("iso2Code") or "").upper()
        paises[iso3] = {"iso2": iso2, "nome": nome_pt(iso2, p.get("name") or iso3)}
    return paises


def ler_serie(lista: list[dict], casas: int, ano_inicio: int = ANO_INICIO) -> dict[str, list[list]]:
    """{ISO3: [[ano, valor], ...]} em ordem de ano, de ano_inicio em diante, sem anos vazios."""
    series: dict[str, list[list]] = {}
    for r in lista:
        iso3 = str(r.get("countryiso3code") or (r.get("country") or {}).get("id") or "").upper()
        v, ano = r.get("value"), str(r.get("date") or "")
        if not iso3 or v is None or not ano[:4].isdigit() or int(ano[:4]) < ano_inicio:
            continue
        valor = round(float(v)) if casas == 0 else round(float(v), casas + 1)
        series.setdefault(iso3, []).append([int(ano[:4]), valor])
    for s in series.values():
        s.sort()
    return series


def _baixar_json(nome: str, url: str, novo: bool) -> list:
    """Uma página da API, guardada no cache só se vier no formato certo (resposta de erro não fica guardada)."""
    CACHE.mkdir(parents=True, exist_ok=True)
    arq = CACHE / f"{nome}.json"
    if novo or not arq.exists() or time.time() - arq.stat().st_mtime > VALIDADE_CACHE:
        log.info("Baixando %s", url)
        bruto = abrir_insistindo(url, timeout=90, tentativas=4, espera=60)
        registros(json.loads(bruto))  # se for erro, para aqui e nada é gravado
        arq.write_bytes(bruto)
        time.sleep(PAUSA)
    return json.loads(arq.read_text(encoding="utf-8"))


def baixar_tudo(url: str, nome: str, novo: bool) -> tuple[dict, list[dict]]:
    """Junta todas as páginas da resposta. O tamanho da página entra no nome do cache para não misturar
    páginas de tamanhos diferentes."""
    url, nome = f"{url}&per_page={POR_PAGINA}", f"{nome}_{POR_PAGINA}"
    meta, itens = registros(_baixar_json(f"{nome}_p1", f"{url}&page=1", novo))
    for pg in range(2, int(meta.get("pages") or 1) + 1):
        itens += registros(_baixar_json(f"{nome}_p{pg}", f"{url}&page={pg}", novo))[1]
    return meta, itens


GRUPO = 60  # países por pedido quando a lista "all" vem cortada


def baixar_por_grupos(id_ind: str, codigos: list[str], novo: bool) -> tuple[dict, list[dict]]:
    """Mesmo indicador pedido em grupos de países (country/BRA;ARG;.../indicator/...). Serve quando a resposta
    de country/all vem cortada: a API às vezes informa menos páginas do que tem (ex.: SP.DYN.LE00.IN em dez/2026,
    4 páginas em vez de ~17), e aí o Brasil e boa parte dos países não vêm."""
    metas, itens = [], []
    for n, i in enumerate(range(0, len(codigos), GRUPO), start=1):
        grupo = ";".join(codigos[i : i + GRUPO])
        meta, parte = baixar_tudo(f"{API}/country/{grupo}/indicator/{id_ind}?format=json", f"{id_ind}_g{n}", novo)
        metas.append(meta)
        itens += parte
    return (metas[0] if metas else {}), itens


def tem_brasil(itens: list[dict]) -> bool:
    return any(str(r.get("countryiso3code") or "").upper() == "BRA" for r in itens)


def montar(paises: dict[str, dict], series: dict[str, dict[str, list]], atualizado: str | None):
    """(resumo, {ISO3: série}) a partir dos países e de {chave do indicador: {ISO3: [[ano, valor]]}}."""
    indicadores = [i for i in INDICADORES if series.get(i["chave"])]

    def ultimos(iso3: str) -> dict[str, list]:
        return {i["chave"]: series[i["chave"]][iso3][-1] for i in indicadores if series[i["chave"]].get(iso3)}

    if not ultimos("BRA"):
        raise SystemExit("Sem dados do Brasil nas respostas do Banco Mundial")
    lista = [
        {"iso3": iso3, "nome": p["nome"], "v": ultimos(iso3)}
        for iso3, p in paises.items()
        if iso3 != "BRA" and ultimos(iso3)
    ]
    lista.sort(key=lambda x: normalizar(x["nome"]))  # ordem alfabética, nunca pelo valor
    resumo = {
        "fonte": "Banco Mundial, World Development Indicators",
        "atualizado": atualizado,
        "baixado_em": date.today().isoformat(),
        "ano_inicio": ANO_INICIO,
        "padrao": PADRAO,
        "indicadores": [{k: v for k, v in i.items() if k != "id"} | {"codigo": i["id"]} for i in indicadores],
        "brasil": ultimos("BRA"),
        "mundo": ultimos("WLD"),
        "america_latina": ultimos("LCN"),
        "paises": lista,
    }
    nomes = {iso3: p["nome"] for iso3, p in paises.items()} | AGREGADOS
    por_pais = {}
    for iso3 in [*(x["iso3"] for x in lista), "BRA", *AGREGADOS]:
        s = {i["chave"]: series[i["chave"]][iso3] for i in indicadores if series[i["chave"]].get(iso3)}
        if s:
            por_pais[iso3] = {"iso3": iso3, "nome": nomes.get(iso3, iso3), "s": s}
    return resumo, por_pais


def _data_atualizacao(metas: list[dict]) -> str | None:
    datas = []
    for m in metas:
        try:
            datas.append(datetime.strptime(str(m.get("lastupdated"))[:10], "%Y-%m-%d").date())
        except ValueError:
            pass
    return max(datas).isoformat() if datas else None


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--teste", action="store_true", help="só baixa e mostra o formato e o Brasil")
    ap.add_argument("--novo", action="store_true", help="ignora o cache e baixa tudo de novo")
    args = ap.parse_args()

    _, lista_paises = baixar_tudo(f"{API}/country?format=json", "paises", args.novo)
    paises = ler_paises(lista_paises)
    if args.teste:
        print(f"Países (sem agregados): {len(paises)}; exemplo: {lista_paises[:1]}")
    series: dict[str, dict] = {}
    metas = []
    for ind in INDICADORES:
        # sem o parâmetro date: com ele a API responde 502 (dez/2026); os anos antes de ANO_INICIO saem em ler_serie
        url = f"{API}/country/all/indicator/{ind['id']}?format=json"
        try:
            meta, itens = baixar_tudo(url, ind["id"], args.novo)
        except Exception as e:  # um indicador fora do ar não derruba os outros
            log.warning("%s (%s): %s; fica de fora", ind["nome"], ind["id"], e)
            continue
        # resposta incompleta (a API às vezes informa menos páginas do que tem): pede de novo em grupos de países;
        # se nem assim vier o Brasil, o cache desse indicador é apagado e ele fica de fora até a próxima execução
        if not tem_brasil(itens):
            log.info("%s (%s): resposta de 'all' sem o Brasil (%s registros); pedindo em grupos de %s países",
                     ind["nome"], ind["id"], len(itens), GRUPO)  # fmt: skip
            try:
                meta, itens = baixar_por_grupos(ind["id"], sorted(paises) + list(AGREGADOS), args.novo)
            except Exception as e:
                log.warning("%s (%s) em grupos: %s", ind["nome"], ind["id"], e)
                itens = []
        if not tem_brasil(itens):
            for velho in CACHE.glob(f"{ind['id']}_*.json"):
                velho.unlink()
            log.warning(
                "%s (%s): resposta sem o Brasil (%s registros, %s páginas); fica de fora, rode de novo",
                ind["nome"], ind["id"], len(itens), meta.get("pages"),
            )  # fmt: skip
            continue
        metas.append(meta)
        series[ind["chave"]] = ler_serie(itens, ind["casas"])
        if args.teste:
            br = series[ind["chave"]].get("BRA", [])
            if len(metas) == 1:
                print(f"Formato ({ind['id']}): {meta}; exemplo: {itens[:1]}")
            print(f"{ind['nome']}: {len(series[ind['chave']])} países/agregados; Brasil: {br[-3:]}")
    if args.teste:
        raise SystemExit(0)
    faltam = [i["nome"] for i in INDICADORES if i["chave"] not in series]
    resumo, por_pais = montar(paises, series, _data_atualizacao(metas))
    pasta = config.PUBLICADO_DIR / "mundo"
    (pasta / "serie").mkdir(parents=True, exist_ok=True)
    gravar = lambda p, d: p.write_text(json.dumps(d, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")  # noqa: E731
    gravar(pasta / "resumo.json", resumo)
    for antigo in (pasta / "serie").glob("*.json"):
        if antigo.stem not in por_pais:
            antigo.unlink()
    for iso3, d in por_pais.items():
        gravar(pasta / "serie" / f"{iso3}.json", d)
    sem_nome = sorted(iso3 for iso3, p in paises.items() if (p["iso2"] or "") not in NOMES_PT)
    print(f"Banco Mundial (atualizado em {resumo['atualizado']}): {len(resumo['paises'])} países + Brasil")
    for i in resumo["indicadores"]:
        print(f"  {i['nome']}: Brasil {resumo['brasil'].get(i['chave'])}; mundo {resumo['mundo'].get(i['chave'])}")
    if faltam:
        print(f"Indicadores que ficaram de fora: {faltam}")
        print("Rode de novo mais tarde para completar: o que já baixou fica no cache e não é pedido outra vez.")
    if sem_nome:
        print(f"Países sem nome em português (ficam em inglês): {sem_nome}")
    print(f"Gravado em {pasta}")
