"""Comparar estados: um indicador por tema, com o valor de cada estado e a posição entre os 27.

Roda no fim da exportação e lê os arquivos já publicados de cada tema (se um tema falhou nesta semana, vale a
versão anterior dele). Para a comparação ser justa, os números são proporções: por 100 mil moradores, por
1.000 km² de território, preço médio, porcentagem. Moradores: Censo 2022 (o mesmo arquivo de saneamento).
Temas que só têm a capital (dengue, ar, temperatura, voos) comparam as capitais e dizem isso.
"""

from __future__ import annotations

import json
from pathlib import Path

ESTADOS = {
    "AC": "Acre", "AL": "Alagoas", "AP": "Amapá", "AM": "Amazonas", "BA": "Bahia", "CE": "Ceará",
    "DF": "Distrito Federal", "ES": "Espírito Santo", "GO": "Goiás", "MA": "Maranhão", "MT": "Mato Grosso",
    "MS": "Mato Grosso do Sul", "MG": "Minas Gerais", "PA": "Pará", "PB": "Paraíba", "PR": "Paraná",
    "PE": "Pernambuco", "PI": "Piauí", "RJ": "Rio de Janeiro", "RN": "Rio Grande do Norte",
    "RS": "Rio Grande do Sul", "RO": "Rondônia", "RR": "Roraima", "SC": "Santa Catarina", "SP": "São Paulo",
    "SE": "Sergipe", "TO": "Tocantins",
}  # fmt: skip
# área territorial (km², IBGE 2022, arredondada)
AREA_KM2 = {
    "AC": 164173, "AL": 27830, "AP": 142470, "AM": 1559256, "BA": 564760, "CE": 148894, "DF": 5760,
    "ES": 46074, "GO": 340242, "MA": 329651, "MT": 903208, "MS": 357142, "MG": 586514, "PA": 1245870,
    "PB": 56467, "PR": 199298, "PE": 98068, "PI": 251756, "RJ": 43750, "RN": 52810, "RS": 281707,
    "RO": 237754, "RR": 223644, "SC": 95731, "SP": 248219, "SE": 21938, "TO": 277467,
}  # fmt: skip


# Temas com dado por estado que ficam FORA do Compare de propósito. Todo tema novo com "ufs" no resumo.json
# precisa entrar no Compare (um indicador lido com _ler) ou nesta lista, com o motivo: um teste confere.
FORA = {
    "ips": "o site não faz ranking do IPS, por escolha",
    "lgbt": "denúncias medem também o quanto se denuncia",
    "mundo": "compara países, não estados",
    "fpm": "repasse por município, comparado com o INSS na página de cada cidade",
    "comex": "mostra por onde a mercadoria do estado sai do país, não um indicador do estado",
    "rios": "estações de rio, não estados",
    "custo_vida": "junta preços que já estão no Compare (gasolina, luz)",
    "laboratorio": "modelos, não temas",
}


def _ler(destino: Path, nome: str) -> dict | None:
    arquivo = destino / nome
    try:
        return json.loads(arquivo.read_text(encoding="utf-8")) if arquivo.exists() else None
    except (OSError, ValueError):
        return None


def _r(v, casas: int = 1):
    return None if v is None else round(float(v), casas)


def indicador(
    id: str, grupo: str, tema: str, rotulo: str, unidade: str, ordem: str, posicao: str, href: str,
    referencia: str, valores: dict[str, float | None], casas: int = 1, nota: str | None = None,
    regua: dict | None = None,
) -> dict | None:  # fmt: skip
    """`regua` (opcional): referência oficial {"min", "max" (None = meta mínima), "texto"} para o site dizer
    se cada estado está abaixo, dentro ou acima."""
    """`posicao` completa "Xº ... de 27" para o 1º lugar do ranking (ex.: "mais cara", "maior")."""
    valores = {uf: _r(v, casas) for uf, v in valores.items() if uf in ESTADOS and v is not None}
    if len(valores) < 10:
        return None
    ranking = sorted(valores, key=lambda uf: valores[uf], reverse=ordem == "desc")
    return {
        "id": id, "grupo": grupo, "tema": tema, "rotulo": rotulo, "unidade": unidade, "casas": casas,
        "posicao": posicao, "href": href, "referencia": referencia, "nota": nota,
        "valores": valores, "ranking": ranking, "regua": regua,
    }  # fmt: skip


def montar(destino: Path) -> dict | None:
    san = _ler(destino, "saneamento/resumo.json")
    pop = {uf: (b.get("pop") or None) for uf, b in (san or {}).get("ufs", {}).items()}

    def por_morador(valores: dict[str, float], escala: float) -> dict[str, float | None]:
        return {uf: (v / pop[uf] * escala if pop.get(uf) else None) for uf, v in valores.items()}

    def por_area(valores: dict[str, float]) -> dict[str, float]:
        return {uf: v / AREA_KM2[uf] * 1000 for uf, v in valores.items() if uf in AREA_KM2}

    itens = []

    # ---- Saúde
    arb = _ler(destino, "arboviroses/situacao.json")
    if arb:
        dengue = {
            c["uf"]: c["casos_4sem"] / c["populacao"] * 1e5
            for c in arb["doencas"].get("dengue", []) if c.get("populacao") and c.get("casos_4sem") is not None
        }  # fmt: skip
        itens.append(
            indicador(
                "dengue",
                "Saúde",
                "Dengue",
                "Casos de dengue por 100 mil moradores nas últimas 4 semanas (capital)",
                "por 100 mil",
                "desc",
                "com mais casos",
                "/saude/arboviroses/",
                f"4 semanas até a semana {arb['semana_referencia']['semana']}/{arb['semana_referencia']['ano']}",
                dengue,
                nota="Só a capital de cada estado.",
            )
        )
    ubs = _ler(destino, "ubs/resumo.json")
    if ubs and pop:
        postos = {uf: (u.get("por_categoria") or {}).get("posto", u.get("unidades", 0)) for uf, u in ubs["ufs"].items()}
        itens.append(
            indicador(
                "postos",
                "Saúde",
                "Unidades de saúde",
                "Postos de saúde e UBS por 100 mil moradores",
                "por 100 mil",
                "desc",
                "com mais postos",
                "/saude/postos-de-saude/",
                f"cadastro do CNES de {ubs.get('baixado_em', '')[:7]}",
                por_morador(postos, 1e5),
            )
        )
    lei = _ler(destino, "leitos/resumo.json")
    if lei:
        quando = f"cadastro do CNES de {lei['ref'][5:]}/{lei['ref'][:4]}"
        reguas = {
            "leitos": {"min": 2.5, "max": 3, "texto": "Referência do Ministério da Saúde: 2,5 a 3 por mil"},
            "uti": {"min": 1, "max": 3, "texto": "Referência: 1 a 3 por 10 mil (AMIB)"},
        }
        reguas["leitos_sus"], reguas["uti_sus"] = reguas["leitos"], reguas["uti"]
        for id_, rotulo, unidade, campo, posicao in (
            ("leitos", "Leitos de internação por mil moradores", "por mil", "por_mil", "com mais leitos"),
            ("uti", "Leitos de UTI por 10 mil moradores", "por 10 mil", "uti_por_10mil", "com mais leitos de UTI"),
            ("leitos_sus", "Leitos do SUS por mil moradores", "por mil", "sus_por_mil", "com mais leitos do SUS"),
            ("uti_sus", "Leitos de UTI do SUS por 10 mil moradores", "por 10 mil", "uti_sus_por_10mil",
             "com mais UTI do SUS"),
        ):  # fmt: skip
            itens.append(
                indicador(
                    id_,
                    "Saúde",
                    "Leitos de hospital",
                    rotulo,
                    unidade,
                    "desc",
                    posicao,
                    "/saude/leitos/",
                    quando,
                    {uf: b.get(campo) for uf, b in lei.get("ufs", {}).items()},
                    casas=2,
                    nota=(
                        "Só os leitos que atendem pelo SUS, comparados com toda a população."
                        if id_.endswith("_sus")
                        else "Leitos que existem no cadastro (públicos e particulares), não os ocupados."
                    ),
                    regua=reguas[id_],
                )
            )
    farm = _ler(destino, "farmacia/resumo.json")
    if farm and pop:
        itens.append(
            indicador(
                "farmacia",
                "Saúde",
                "Farmácia Popular",
                "Farmácias do Farmácia Popular por 100 mil moradores",
                "por 100 mil",
                "desc",
                "com mais farmácias",
                "/saude/farmacia-popular/",
                "lista do Ministério da Saúde",
                por_morador({uf: u["farmacias"] for uf, u in farm["ufs"].items()}, 1e5),
            )
        )

    # ---- Dinheiro e trabalho
    comb = _ler(destino, "combustiveis/resumo.json")
    if comb:
        gas = {uf: (c.get("gasolina") or {}).get("preco") for uf, c in comb.get("ufs", {}).items()}
        itens.append(
            indicador(
                "gasolina",
                "Dinheiro e trabalho",
                "Combustíveis",
                "Preço médio da gasolina comum",
                "R$ por litro",
                "desc",
                "mais cara",
                "/combustiveis/precos/",
                comb["mes_ref"]["rotulo"],
                gas,
                casas=2,
            )
        )
    tar = _ler(destino, "energia/tarifas.json")
    if tar:
        por_uf: dict[str, list[float]] = {}
        for d in tar.get("distribuidoras", []):
            if d.get("uf") and d.get("concessionaria") and d.get("tarifa_kwh"):
                por_uf.setdefault(d["uf"], []).append(d["tarifa_kwh"])
        itens.append(
            indicador(
                "luz",
                "Dinheiro e trabalho",
                "Conta de luz",
                "Tarifa residencial de energia (média das distribuidoras do estado)",
                "R$ por kWh",
                "desc",
                "mais cara",
                "/energia/reservatorios/",
                f"tarifas em vigor em {tar['data_ref'][:7]}",
                {uf: sum(v) / len(v) for uf, v in por_uf.items()},
                casas=3,
                nota="Sem impostos estaduais e bandeira.",
            )
        )
    emp = _ler(destino, "emprego/resumo.json")
    if emp and pop:
        saldo = {loc["local"]: loc["saldo_12m"] for loc in emp.get("locais", []) if loc.get("saldo_12m") is not None}
        itens.append(
            indicador(
                "emprego",
                "Dinheiro e trabalho",
                "Emprego",
                "Empregos com carteira criados em 12 meses, por mil moradores",
                "por mil",
                "desc",
                "que mais criou empregos",
                "/trabalho/emprego/",
                f"12 meses até {emp['mes_ref']['rotulo']}",
                por_morador(saldo, 1000),
                casas=1,
            )
        )

    mor = _ler(destino, "moradia/resumo.json")
    if mor:
        valor = {uf: (b.get("imoveis") or {}).get("valor") for uf, b in mor.get("ufs", {}).items()}
        ate = (mor.get("referencias") or {}).get("imoveis") or ""
        itens.append(
            indicador(
                "imovel",
                "Dinheiro e trabalho",
                "Moradia",
                "Valor típico de compra dos imóveis financiados em 12 meses",
                "R$",
                "desc",
                "mais caro",
                "/moradia/",
                f"12 meses até {ate[5:7]}/{ate[:4]}" if ate else "Banco Central",
                valor,
                casas=0,
                nota="Só imóveis comprados com financiamento.",
            )
        )
    dom = _ler(destino, "moradia/domicilios/resumo.json")
    if dom:
        # [particulares, ocupados, vagos, uso ocasional] de 2010 e de 2022
        vagos = {uf: (v[6] / v[4] * 100 if v[4] and v[6] is not None else None) for uf, v in dom["ufs"].items()}
        itens.append(
            indicador(
                "vagos",
                "Dinheiro e trabalho",
                "Casas vazias",
                "Domicílios vagos (sem ninguém morando, fora os de uso ocasional)",
                "%",
                "desc",
                "com mais casas vazias",
                "/moradia/",
                "Censo 2022",
                vagos,
                casas=1,
            )
        )

    # ---- Meio ambiente
    desm = _ler(destino, "desmatamento/resumo.json")
    if desm:
        area, anos = {}, set()
        for uf, u in desm.get("ufs", {}).items():
            series = [s for s in (u.get("biomas") or {}).values() if s]
            if not series:
                continue
            ano = min(s[-1][0] for s in series)  # último ano em que todos os biomas do estado saíram
            area[uf] = sum(v for s in series for a, v in s if a == ano)
            anos.add(ano)
        itens.append(
            indicador(
                "desmatamento",
                "Meio ambiente",
                "Desmatamento",
                "Área desmatada mapeada (PRODES) por 1.000 km² do estado",
                "km² por 1.000 km²",
                "desc",
                "que mais desmatou",
                "/meio-ambiente/desmatamento/",
                f"PRODES {max(anos) if anos else ''}",
                por_area(area),
                casas=2,
                nota="Soma dos biomas do estado; ano de agosto a julho.",
            )
        )
    qm = _ler(destino, "queimadas/resumo.json")
    if qm:
        focos = {loc["uf"]: loc["focos_periodo"] for loc in qm.get("locais", []) if loc.get("uf") != "BR"}
        itens.append(
            indicador(
                "queimadas",
                "Meio ambiente",
                "Queimadas",
                "Focos de queimada por 1.000 km² no ano",
                "por 1.000 km²",
                "desc",
                "com mais focos",
                "/meio-ambiente/queimadas/",
                qm["periodo"]["rotulo"],
                por_area(focos),
            )
        )
    ar = _ler(destino, "queimadas/ar.json")
    if ar:
        itens.append(
            indicador(
                "ar",
                "Meio ambiente",
                "Qualidade do ar",
                "Dias com poluição acima do limite da OMS em 12 meses (capital)",
                "dias",
                "desc",
                "com mais dias de ar ruim",
                "/meio-ambiente/queimadas/",
                f"12 meses até {ar['data_ref']}",
                {c["uf"]: c.get("dias_acima_12m") for c in ar.get("capitais", [])},
                casas=0,
                nota="Só a capital de cada estado.",
            )
        )
    calor = _ler(destino, "calor/capitais.json")
    if calor:
        ultimos = {c["uf"]: c["anos"][-1] for c in calor.get("capitais", []) if c.get("anos")}
        ano = max((a[0] for a in ultimos.values()), default=None)
        itens.append(
            indicador(
                "temperatura",
                "Meio ambiente",
                "Temperatura",
                "Média da temperatura máxima no último ano (capital)",
                "°C",
                "desc",
                "mais quente",
                "/meio-ambiente/temperatura/",
                str(ano or ""),
                {uf: a[1] for uf, a in ultimos.items() if a[0] == ano},
                nota="Só a capital de cada estado.",
            )
        )
    san_esgoto = {uf: (b.get("total") or [None] * 4)[2] for uf, b in (san or {}).get("ufs", {}).items()}
    if san:
        itens.append(
            indicador(
                "esgoto",
                "Meio ambiente",
                "Saneamento",
                "Moradores com esgoto em rede ou fossa séptica",
                "%",
                "desc",
                "com mais esgoto adequado",
                "/saneamento/",
                f"Censo {san.get('ano', '')}",
                san_esgoto,
                regua={"min": 90, "max": None, "texto": "Meta da lei para 2033: 90% com coleta e tratamento"},
            )
        )
    des = _ler(destino, "desastres/resumo.json")
    if des:
        itens.append(
            indicador(
                "desastres",
                "Meio ambiente",
                "Enchentes e secas",
                "Desastres com emergência reconhecida pelo governo federal",
                "registros",
                "desc",
                "com mais registros",
                "/meio-ambiente/desastres/",
                f"{des['ano_inicio']} a {des['ano_fim']}",
                {uf: u.get("reconhecidos") for uf, u in des.get("ufs", {}).items()},
                casas=0,
                nota="Conta registros: estados com muitos municípios tendem a ter mais.",
            )
        )
    sec = _ler(destino, "secas/resumo.json")
    if sec and sec.get("mes"):

        def pct_seca(c: dict) -> float | None:
            total = sum(c.values())
            return 100 * sum(c.get(k, 0) for k in ("1", "2", "3", "4")) / total if total else None

        itens.append(
            indicador(
                "seca",
                "Meio ambiente",
                "Seca agora",
                "Municípios com seca moderada ou pior",
                "%",
                "desc",
                "com mais municípios em seca",
                "/meio-ambiente/desastres/",
                f"{sec['mes'][5:]}/{sec['mes'][:4]}",
                {uf: pct_seca(u.get("atual", {})) for uf, u in sec.get("ufs", {}).items()},
                casas=0,
                nota="Índice Integrado de Seca (Cemaden), últimos 3 meses.",
            )
        )

    # ---- Sociedade
    net = _ler(destino, "internet/resumo.json")
    if net:
        for id_, rotulo, campo, unidade, posicao in (
            (
                "internet_fixa",
                "Acessos de internet fixa por 100 moradores",
                "por100",
                "por 100",
                "com mais acessos de internet fixa por morador",
            ),
            ("fibra", "Internet fixa por fibra óptica", "fibra", "%", "com mais internet por fibra óptica"),
        ):
            itens.append(
                indicador(
                    id_,
                    "Sociedade",
                    "Internet e celular",
                    rotulo,
                    unidade,
                    "desc",
                    posicao,
                    "/sociedade/internet/",
                    f"{net['mes'][5:]}/{net['mes'][:4]}",
                    {uf: b.get(campo) for uf, b in net.get("ufs", {}).items()},
                    nota="Assinaturas de internet fixa informadas pelas empresas à Anatel.",
                )
            )
    uso = _ler(destino, "internet/uso.json")
    if uso and uso.get("ufs"):
        itens.append(
            indicador(
                "internet_uso",
                "Sociedade",
                "Internet e celular",
                "Pessoas de 10 anos ou mais que usaram a internet",
                "%",
                "desc",
                "com mais pessoas usando a internet",
                "/sociedade/internet/",
                f"PNAD Contínua {uso.get('ano')}",
                {uf: b.get("pct") for uf, b in uso["ufs"].items()},
                nota="Uso nos últimos 3 meses, por qualquer aparelho (inclui quem só usa pelo celular).",
            )
        )
    sol = _ler(destino, "solar/resumo.json")
    if sol:
        itens.append(
            indicador(
                "solar",
                "Meio ambiente",
                "Energia solar",
                "Sistemas de energia solar por mil moradores",
                "por mil",
                "desc",
                "com mais sistemas de energia solar por morador",
                "/meio-ambiente/energia-solar/",
                f"até {sol['ref'][8:10]}/{sol['ref'][5:7]}/{sol['ref'][:4]}",
                {uf: b.get("por_mil") for uf, b in sol.get("ufs", {}).items()},
                nota="Micro e minigeração distribuída registrada nas distribuidoras.",
            )
        )
    sua = _ler(destino, "suas/resumo.json")
    if sua:
        p100 = lambda t: {uf: (b.get("por_100mil") or {}).get(t) for uf, b in sua.get("ufs", {}).items()}  # noqa: E731
        for id_, rotulo, unidade, valores, casas, posicao, nota in (
            ("cras", "CRAS por 100 mil moradores", "por 100 mil", p100("cras"), 1,
             "com mais CRAS por morador", "Centros de Referência de Assistência Social, a porta de entrada do SUAS."),
            ("creas", "CREAS por 100 mil moradores", "por 100 mil", p100("creas"), 2,
             "com mais CREAS por morador", "Atendem famílias e pessoas com direitos violados."),
            ("cras_minimo", "Cidades com o número mínimo de CRAS para o porte", "%",
             {uf: b.get("cras_no_minimo_pct") for uf, b in sua.get("ufs", {}).items()}, 0,
             "com mais cidades no mínimo de CRAS",
             "Referência da Resolução CIT 4/2005: 1 CRAS até 50 mil moradores, 2 até 100 mil, 4 até 900 mil, 8 acima."),
            ("creas_20mil", "Cidades com mais de 20 mil moradores que têm CREAS", "%",
             {uf: b.get("creas_acima_20mil_pct") for uf, b in sua.get("ufs", {}).items()}, 0,
             "com mais cidades médias e grandes com CREAS", "Referência da Resolução CIT 9/2011."),
            ("cras_equipe", "CRAS com a equipe mínima da NOB-RH/SUAS", "%",
             {uf: b.get("cras_equipe_pct") for uf, b in sua.get("ufs", {}).items()}, 0,
             "com mais CRAS com a equipe mínima",
             "Coordenação e técnicos de nível superior conforme a capacidade do CRAS."),
            ("creas_equipe", "CREAS com a equipe mínima da NOB-RH/SUAS", "%",
             {uf: b.get("creas_equipe_pct") for uf, b in sua.get("ufs", {}).items()}, 0,
             "com mais CREAS com a equipe mínima",
             "Coordenação, assistente social, psicóloga(o) e advogada(o)."),
        ):  # fmt: skip
            itens.append(
                indicador(
                    id_,
                    "Sociedade",
                    "Assistência social",
                    rotulo,
                    unidade,
                    "desc",
                    posicao,
                    "/sociedade/assistencia-social/",
                    f"Censo SUAS {sua.get('ano')}",
                    valores,
                    casas=casas,
                    nota=nota,
                )
            )
    cul = _ler(destino, "cultura/resumo.json")
    if cul:
        for id_, rotulo, unidade, campo, casas, posicao in (
            ("cinema", "Salas de cinema por 100 mil moradores", "por 100 mil", "salas_por_100mil", 1,
             "com mais salas de cinema por morador"),
            ("cinema_pop", "Moradores que vivem numa cidade com cinema", "%", "pop_com_cinema_pct", 0,
             "com mais moradores em cidade com cinema"),
        ):  # fmt: skip
            itens.append(
                indicador(
                    id_,
                    "Sociedade",
                    "Cultura e lazer",
                    rotulo,
                    unidade,
                    "desc",
                    posicao,
                    "/sociedade/cultura-e-lazer/",
                    "salas em funcionamento na ANCINE",
                    {uf: b.get(campo) for uf, b in cul.get("ufs", {}).items()},
                    casas=casas,
                )
            )
    ent = _ler(destino, "entorno/resumo.json")
    if ent:
        for id_, rotulo, campo, posicao in (
            ("arborizacao", "Moradores em ruas com árvores", "arvores_1", "com mais moradores em ruas com árvores"),
            ("calcada", "Moradores em ruas com calçada", "calcada", "com mais moradores em ruas com calçada"),
            ("rampa", "Moradores em ruas com rampa para cadeirante", "rampa", "com mais moradores em ruas com rampa"),
        ):
            itens.append(
                indicador(
                    id_,
                    "Meio ambiente",
                    "Ruas e calçadas",
                    rotulo,
                    "%",
                    "desc",
                    posicao,
                    "/meio-ambiente/ruas-e-calcadas/",
                    "Censo 2022",
                    {uf: b.get(campo) for uf, b in ent.get("ufs", {}).items()},
                    nota="Áreas urbanas; porcentagem dos moradores.",
                )
            )
    seg = _ler(destino, "seguranca/resumo.json")
    if seg:
        quando = f"12 meses até {seg['ate'][5:]}/{seg['ate'][:4]}"
        for id_, rotulo, campo, posicao in (
            ("homicidios", "Vítimas de homicídio por 100 mil moradores", "homicidio", "com mais vítimas de homicídio"),
            ("transito", "Mortes no trânsito por 100 mil moradores", "transito", "com mais mortes no trânsito"),
        ):
            itens.append(
                indicador(
                    id_,
                    "Sociedade",
                    "Segurança pública",
                    rotulo,
                    "por 100 mil",
                    "desc",
                    posicao,
                    "/sociedade/seguranca-publica/",
                    quando,
                    {uf: (b.get("taxa") or {}).get(campo) for uf, b in seg.get("ufs", {}).items()},
                    nota="Casos registrados pelas polícias dos estados; cada estado lança os próprios números.",
                )
            )
    pri = _ler(destino, "prisoes/resumo.json")
    if pri:
        ref = pri.get("referencia", "")
        quando = f"{ref[-1]}º semestre de {ref[:4]}" if ref else "SISDEPEN"
        itens.append(
            indicador(
                "presos",
                "Sociedade",
                "Pessoas privadas de liberdade",
                "Pessoas presas por 100 mil moradores (em cela)",
                "por 100 mil",
                "desc",
                "com mais presos por morador",
                "/sociedade/prisoes/",
                quando,
                {uf: b.get("por_100mil") for uf, b in pri.get("ufs", {}).items()},
                casas=0,
            )
        )
        itens.append(
            indicador(
                "lotacao",
                "Sociedade",
                "Lotação das unidades prisionais",
                "Pessoas presas por vaga",
                "por vaga",
                "desc",
                "com mais presos por vaga",
                "/sociedade/prisoes/",
                quando,
                {uf: b.get("por_vaga") for uf, b in pri.get("ufs", {}).items()},
                casas=2,
            )
        )

    pcd = _ler(destino, "pcd/resumo.json")
    if pcd:
        itens.append(
            indicador(
                "pcd",
                "Sociedade",
                "Pessoas com deficiência",
                "Pessoas com deficiência entre os moradores de 2 anos ou mais",
                "%",
                "desc",
                "com mais pessoas com deficiência",
                "/sociedade/pessoas-com-deficiencia/",
                "Censo 2022",
                {uf: b.get("pct") for uf, b in pcd.get("ufs", {}).items()},
                casas=1,
                nota="Depende muito da idade da população: a deficiência é mais comum entre idosos.",
            )
        )

    edu = _ler(destino, "educacao/resumo.json")
    if edu:
        quando = f"Censo Escolar {edu['ano_censo']}"
        itens.append(
            indicador(
                "escolas_internet",
                "Sociedade",
                "Escolas",
                "Escolas públicas com internet para os alunos",
                "%",
                "desc",
                "com mais escolas públicas com internet para os alunos",
                "/educacao/escolas/",
                quando,
                {
                    uf: (b.get("estrutura_publicas") or {}).get("internet_alunos")
                    for uf, b in edu.get("ufs", {}).items()
                },
            )
        )
        ideb = {
            uf: ((b.get("ideb") or {}).get("anos_iniciais") or {}).get("publica")
            for uf, b in edu.get("ufs", {}).items()
        }
        itens.append(
            indicador(
                "ideb_iniciais",
                "Sociedade",
                "Escolas",
                "IDEB dos anos iniciais do fundamental (rede pública)",
                "de 0 a 10",
                "desc",
                "com maior IDEB nos anos iniciais",
                "/educacao/escolas/",
                f"IDEB {edu.get('ano_ideb')}",
                ideb,
            )
        )

    # ---- Transporte
    rod = _ler(destino, "rodovias/resumo.json")
    if rod and pop:
        mortos = {uf: u["doze_meses"]["mortos"] for uf, u in rod.get("ufs", {}).items()}
        itens.append(
            indicador(
                "rodovias",
                "Transporte",
                "Rodovias",
                "Mortes em acidentes nas rodovias federais em 12 meses, por 100 mil moradores",
                "por 100 mil",
                "desc",
                "com mais mortes",
                "/transporte/rodovias/",
                f"12 meses até {rod['data_ref'][:7]}",
                por_morador(mortos, 1e5),
            )
        )
    voos = _ler(destino, "voos/resumo.json")
    if voos:
        principal: dict[str, dict] = {}
        for loc in voos.get("locais", []):
            uf = loc.get("uf")
            if uf and loc.get("voos") and (uf not in principal or loc["voos"] > principal[uf]["voos"]):
                principal[uf] = loc
        itens.append(
            indicador(
                "voos",
                "Transporte",
                "Voos",
                "Voos no horário no principal aeroporto do estado",
                "%",
                "desc",
                "mais pontual",
                "/transporte/voos/",
                voos["mes_ref"]["rotulo"],
                {uf: loc["pct_no_horario"] for uf, loc in principal.items()},
                nota="Tolerância de 15 minutos.",
            )
        )

    # ---- Temas de dez/2026 (frota, Bolsa Família, vacinação, passagem)
    # Os que ficam de fora de propósito estão em FORA, no início do arquivo (coleta seletiva: só por município).
    fro = _ler(destino, "frota/resumo.json")
    if fro and fro.get("mes"):
        itens.append(
            indicador(
                "frota",
                "Transporte",
                "Frota de veículos",
                "Veículos registrados por mil moradores",
                "por mil",
                "desc",
                "com mais veículos por morador",
                "/transporte/frota/",
                f"{fro['mes'][5:]}/{fro['mes'][:4]}",
                {uf: b.get("por_mil") for uf, b in fro.get("ufs", {}).items()},
                casas=0,
                nota="Carros, motos, caminhões, ônibus e outros registrados na Senatran.",
            )
        )
    bf = _ler(destino, "bolsa-familia/resumo.json")
    if bf and bf.get("mes"):
        itens.append(
            indicador(
                "bolsa_familia",
                "Sociedade",
                "Bolsa Família",
                "Pessoas em famílias do Bolsa Família por 100 moradores",
                "por 100",
                "desc",
                "com mais pessoas atendidas por morador",
                "/sociedade/bolsa-familia/",
                f"{bf['mes'][5:]}/{bf['mes'][:4]}",
                {uf: b.get("por100") for uf, b in bf.get("ufs", {}).items()},
            )
        )
    vac = _ler(destino, "vacinacao/resumo.json")
    if vac and vac.get("ate"):
        itens.append(
            indicador(
                "vacinacao",
                "Saúde",
                "Vacinação",
                "Doses de vacina aplicadas em 12 meses por 100 moradores",
                "por 100",
                "desc",
                "com mais doses aplicadas por morador",
                "/saude/vacinacao/",
                f"12 meses até {vac['ate'][5:7]}/{vac['ate'][:4]}",
                {uf: b.get("por100") for uf, b in vac.get("ufs", {}).items()},
                nota="Doses aplicadas, não cobertura vacinal: estados com mais crianças tendem a aplicar mais doses.",
            )
        )
    tp = _ler(destino, "transporte-publico/resumo.json")
    if tp and tp.get("passagem"):
        pas = tp["passagem"]
        itens.append(
            indicador(
                "passagem",
                "Transporte",
                "Transporte público",
                "Alta do ônibus urbano em 12 meses",
                "%",
                "desc",
                "com a maior alta da passagem",
                "/transporte/transporte-publico/",
                f"12 meses até {pas['fim'][4:]}/{pas['fim'][:4]}",
                {
                    loc["uf"]: (loc["itens"].get("onibus") or {}).get("m12")
                    for loc in pas.get("locais", [])
                    if loc.get("uf")
                },
                nota="Só as capitais e regiões metropolitanas pesquisadas pelo IPCA (IBGE).",
            )
        )

    # ---- Renda e desigualdade (IBGE): sem ranking de "piores" no texto; a posição é só a ordem do número
    ren = _ler(destino, "desigualdade/resumo.json")
    if ren and ren.get("ufs"):
        cen = {uf: b.get("censo") or {} for uf, b in ren["ufs"].items()}
        ano = ren.get("censo_ano", 2022)
        itens.append(
            indicador(
                "renda",
                "Dinheiro e trabalho",
                "Renda e desigualdade",
                "Renda por pessoa por mês (média)",
                "R$",
                "desc",
                "com a maior renda por pessoa",
                "/sociedade/renda-e-desigualdade/",
                f"Censo {ano} (julho)",
                {uf: c.get("rdpc") for uf, c in cen.items()},
                casas=0,
                nota="Renda de todas as fontes da casa dividida pelos moradores; não considera o custo de vida.",
            )
        )
        itens.append(
            indicador(
                "renda_quarto",
                "Dinheiro e trabalho",
                "Renda e desigualdade",
                "Moradores com até 1/4 de salário mínimo por pessoa",
                "%",
                "desc",
                "com a maior parte dos moradores nessa faixa",
                "/sociedade/renda-e-desigualdade/",
                f"Censo {ano} (até R$ 303 por pessoa)",
                {uf: c.get("quarto") for uf, c in cen.items()},
                nota="Inclui quem mora em casa sem renda, como no informativo do IBGE.",
            )
        )
        pn = {uf: b.get("pnad") or {} for uf, b in ren["ufs"].items()}
        itens.append(
            indicador(
                "gini",
                "Dinheiro e trabalho",
                "Renda e desigualdade",
                "Índice de Gini da renda por pessoa (0 a 1)",
                "índice",
                "desc",
                "com o maior índice de Gini",
                "/sociedade/renda-e-desigualdade/",
                f"PNAD Contínua {ren.get('pnad_ano')}",
                {uf: p.get("gini") for uf, p in pn.items()},
                casas=3,
                nota="Quanto mais perto de 1, mais a renda se concentra em poucas pessoas.",
            )
        )

    # ---- Economia (PIB dos Municípios, IBGE): sempre com o aviso de que não é renda
    pib = _ler(destino, "pib/resumo.json")
    if pib and pib.get("ufs"):
        itens.append(
            indicador(
                "pib_pc",
                "Dinheiro e trabalho",
                "Renda e desigualdade",
                "PIB per capita (por ano)",
                "R$",
                "desc",
                "com o maior PIB per capita",
                "/sociedade/renda-e-desigualdade/",
                f"PIB dos Municípios {pib.get('ano')}",
                {uf: b.get("pc") for uf, b in pib["ufs"].items()},
                casas=0,
                nota="Mede o que é produzido no estado, não o que os moradores ganham.",
            )
        )

    # ---- Dinheiro público dos estados, INSS e portos
    gas = _ler(destino, "gastos/resumo.json")
    if gas and gas.get("estados"):
        est = gas["estados"]
        ano = gas.get("exercicio")
        itens.append(
            indicador(
                "gasto_estado",
                "Dinheiro e trabalho",
                "Dinheiro público",
                "Gasto do governo estadual por morador",
                "R$",
                "desc",
                "que mais gasta por morador",
                "/sociedade/dinheiro-publico/",
                f"contas de {ano}",
                {uf: (e["total"] / e["pop"] if e.get("pop") and e.get("total") else None) for uf, e in est.items()},
                casas=0,
            )
        )
        itens.append(
            indicador(
                "gasto_cultura",
                "Sociedade",
                "Dinheiro público",
                "Gasto do governo estadual com cultura por morador",
                "R$",
                "desc",
                "que mais gasta com cultura por morador",
                "/sociedade/dinheiro-publico/",
                f"contas de {ano}",
                {
                    uf: ((e.get("funcoes") or {}).get("13", 0) / e["pop"] if e.get("pop") else None)
                    for uf, e in est.items()
                },
                casas=2,
                nota="Só o governo do estado; o gasto das prefeituras está na página de cada cidade.",
            )
        )
    inss = _ler(destino, "inss/resumo.json")
    if inss and inss.get("mes"):
        itens.append(
            indicador(
                "inss",
                "Dinheiro e trabalho",
                "Aposentadorias e INSS",
                "Benefícios do INSS pagos no mês por 100 moradores",
                "por 100",
                "desc",
                "com mais benefícios por morador",
                "/sociedade/aposentadorias/",
                f"{inss['mes'][5:]}/{inss['mes'][:4]}",
                {uf: b.get("por100") for uf, b in inss.get("ufs", {}).items()},
                nota="Aposentadorias, pensões, auxílios e BPC; uma pessoa pode receber mais de um.",
            )
        )
    por = _ler(destino, "portos/resumo.json")
    if por and por.get("ufs"):
        itens.append(
            indicador(
                "portos",
                "Transporte",
                "Portos e rios",
                "Carga movimentada nos portos em 12 meses",
                "milhões de t",
                "desc",
                "que mais movimenta carga",
                "/transporte/portos-e-rios/",
                f"12 meses até {por['ate'][5:7]}/{por['ate'][:4]}" if por.get("ate") else "",
                {uf: (u["total"] / 1e6 if u.get("total") else None) for uf, u in por["ufs"].items()},
                nota="Só os estados com porto ou terminal registrado na ANTAQ.",
            )
        )

    itens = [i for i in itens if i]
    if not itens:
        return None
    return {"estados": ESTADOS, "indicadores": itens}


def gravar(destino: Path) -> None:
    dados = montar(destino)
    if dados:
        (destino / "comparar").mkdir(parents=True, exist_ok=True)
        (destino / "comparar" / "estados.json").write_text(
            json.dumps(dados, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
        )
        print(f"comparar/estados.json: {len(dados['indicadores'])} indicadores")


if __name__ == "__main__":
    # python -m dadofacil.comparar: refaz comparar/estados.json com os arquivos publicados agora
    # (o workflow comparar.yml roda isto a cada push de dados, para o Compare acompanhar os coletores manuais)
    from dadofacil import config

    gravar(config.PUBLICADO_DIR)
