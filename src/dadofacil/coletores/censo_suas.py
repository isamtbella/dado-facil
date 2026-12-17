"""Assistência Social (SUAS): CRAS, CREAS e Centros POP de cada município, com endereço e telefone.

Fonte: Censo SUAS do Ministério do Desenvolvimento e Assistência Social (MDS/SNAS/SAGICAD). Os arquivos de
"Dados Gerais" de cada unidade são publicados pelo próprio MDS no GitHub (repositório Sagicad-MDS/censo-suas-<ano>),
com o bloco de identificação vindo do CadSUAS (nome, endereço, CEP, telefone, e-mail, coordenadas). Uma linha por
unidade que respondeu ao Censo do ano (na prática, quase todas as que funcionam).

Roda no computador, uma vez por ano (o Censo de um ano sai no ano seguinte), depois do coletor do Censo IBGE
(usa os nomes e a população de 2022) e do CNES (usa as unidades de saúde para conferir as coordenadas):

    python -m dadofacil.coletores.censo_suas              # baixa do GitHub do MDS (cópia em data/cache/suas/)
    python -m dadofacil.coletores.censo_suas pasta/       # ou usa os 3 CSV de Dados Gerais já baixados

Saída em web/public/dados/suas/: o resumo (Brasil e estados), um arquivo por estado (contagens por cidade) e um
por cidade (a lista das unidades), como na página de Unidades de saúde.

Coordenadas: no CSV do MDS a latitude e a longitude perderam a vírgula decimal (ex.: -8.777.316.559.312.480 é
-8,777...). O número é refeito pondo a vírgula onde ele cai mais perto das unidades de saúde da mesma cidade
(CNES). Sem como conferir, fica sem coordenada e o mapa busca pelo endereço.
"""

from __future__ import annotations

import io
import json
import logging
import math
import re
import statistics
import sys
from datetime import date
from pathlib import Path

import pandas as pd

from dadofacil import config
from dadofacil.coletores.cnes_ubs import _telefone, municipios_censo, normalizar, titulo
from dadofacil.coletores.seguranca_publica import _pop_municipios
from dadofacil.http import abrir_insistindo

log = logging.getLogger(__name__)

ANO = 2024  # primeiro Censo SUAS publicado no GitHub do MDS; os mais novos são achados sozinhos
BASE = "https://raw.githubusercontent.com/Sagicad-MDS/censo-suas-{ano}/HEAD/Censo%20SUAS%20{ano}"
ARQUIVOS = {  # tipo -> caminho no repositório do MDS
    "cras": "1_CRAS/Censo_SUAS_{ano}_CRAS_Dados_Gerais.csv",
    "creas": "2_CREAS/Censo_SUAS_{ano}_CREAS_Dados_Gerais.csv",
    "centro_pop": "3_CENTRO%20POP/Censo_SUAS_{ano}_Centro_POP_Dados_Gerais.csv",
}
# equipe (uma linha por trabalhador): só CRAS e CREAS têm equipe de referência na NOB-RH/SUAS
ARQUIVOS_RH = {
    "cras_rh": "1_CRAS/Censo_SUAS_{ano}_CRAS_RH.csv",
    "creas_rh": "2_CREAS/Censo_SUAS_{ano}_CREAS_RH.csv",
}
PADRAO_LOCAL = {
    "cras": r"cras_dados_gerais",
    "creas": r"creas_dados_gerais",
    "centro_pop": r"pop_dados_gerais",
    "cras_rh": r"cras_rh",
    "creas_rh": r"creas_rh",
}
PASTA_CACHE = config.CACHE_DIR / "suas"
TIPOS = ["cras", "creas", "centro_pop"]
NOMES = {"cras": "CRAS", "creas": "CREAS", "centro_pop": "Centro POP"}

# Tipo de logradouro: o CSV do CREAS traz o código (sintaxe de rótulos do MDS), os outros trazem o nome
LOGRADOUROS = (
    "Alameda Área Avenida Campo Chácara Colônia Condomínio Conjunto Distrito Esplanada Estação Estrada Favela "
    "Fazenda Feira Jardim Ladeira Lago Lagoa Largo Loteamento Morro Núcleo Parque Passarela Pátio Praça Quadra "
    "Recanto Residencial Rodovia Rua Setor Sítio Travessa Trecho Trevo Vale Vereda Via Viaduto Viela Vila Outros"
).split()
# o endereço já começa com o tipo abreviado ("Av. Amazonas"): não repete o tipo na frente
ABREVIACOES = {
    "av",
    "r",
    "rua",
    "tv",
    "trav",
    "travessa",
    "rod",
    "al",
    "pca",
    "praca",
    "est",
    "estr",
    "estrada",
    "avenida",
    "rodovia",
    "alameda",
    "br",
    "q",
    "qd",
    "quadra",
    "conj",
    "setor",
    "sqs",
    "sqn",
}
# Benefícios eventuais que o CRAS diz conceder ou entregar (q46) e, nos de vulnerabilidade, quais (q47)
BENEFICIOS = {
    "q46_1": "auxílio-funeral", "q46_2": "auxílio-natalidade", "q46_3": "ajuda em calamidade (enchente, incêndio)",
    "q47_1": "cesta básica ou leite", "q47_2": "passagem", "q47_3": "ajuda para tirar documentos",
    "q47_4": "material de construção", "q47_5": "conta de água ou luz", "q47_6": "auxílio gás",
    "q47_7": "aluguel", "q47_8": "roupas", "q47_9": "móveis e eletrodomésticos",
}  # fmt: skip

# Referências de quantidade (normas antigas, usadas ainda como parâmetro; não são obrigação):
# CRAS: Resolução CIT 4/2005 (NOB-SUAS), mínimo por porte do município;
# CREAS: Resolução CIT 9/2011, um nos municípios acima de 20 mil moradores e um a cada 200 mil nos grandes.
PORTES = [  # (até quantos moradores, nome do porte, mínimo de CRAS)
    (20_000, "pequeno porte I", 1),
    (50_000, "pequeno porte II", 1),
    (100_000, "médio porte", 2),
    (900_000, "grande porte", 4),
    (math.inf, "metrópole", 8),
]


# Equipe de referência (NOB-RH/SUAS, Resolução CNAS 269/2006), só a parte de nível superior e a coordenação:
# CRAS pela capacidade em famílias referenciadas; CREAS na menor capacidade (50 pessoas, gestão inicial e básica).
EQUIPE_CRAS = {  # famílias referenciadas: (técnicos de nível superior, assistentes sociais, psicólogos)
    2500: (2, 1, 0),  # o 2º técnico, "preferencialmente" psicólogo: não é exigido
    3500: (3, 2, 0),  # idem
    5000: (4, 2, 1),
}
EQUIPE_CREAS = {"assistentes_sociais": 1, "psicologos": 1, "advogados": 1}
SEM_SUPERIOR = ("profissional de nivel medio", "sem formacao profissional")


def ler_equipes(df: pd.DataFrame) -> dict[str, dict]:
    """{id da unidade: contagem da equipe} a partir do arquivo de RH (uma linha por trabalhador). As colunas de
    profissão e de função são achadas pelos valores, porque o número da pergunta muda de ano para ano."""
    if "id" not in df:
        raise RuntimeError(f"Arquivo de equipe sem o identificador da unidade. Colunas: {list(df)[:15]}")
    perguntas = [c for c in df.columns if re.fullmatch(r"q\d+_\d+", c)]

    def acha(regex: str) -> str:
        conta = {c: df[c].astype(str).map(normalizar).str.contains(regex).sum() for c in perguntas}
        melhor = max(conta, key=conta.get)
        if not conta[melhor]:
            raise RuntimeError(f"Coluna com '{regex}' não encontrada no arquivo de equipe")
        return melhor

    prof = df[acha(r"assistente social")].astype(str).map(normalizar)
    func = df[acha(r"coordenador")].astype(str).map(normalizar)
    coord = func.str.contains("coordenador")
    tab = pd.DataFrame(
        {
            "id": df["id"].astype(str).str.strip(),
            "pessoas": 1,
            "coordenador": coord,
            "superior": ~coord & ~prof.str.strip().isin(SEM_SUPERIOR) & (prof.str.strip() != ""),
            "assistentes_sociais": ~coord & prof.str.contains("assistente social"),
            "psicologos": ~coord & prof.str.contains("psicolog"),
            "advogados": ~coord & prof.str.contains("advogad"),
        }
    )
    soma = tab.groupby("id").sum()
    return {i: {k: int(v) for k, v in linha.items()} for i, linha in soma.iterrows()}


def equipe_unidade(tipo: str, eq: dict | None, familias: int | None) -> dict | None:
    """Equipe da unidade e se tem a equipe mínima de nível superior e a coordenação da NOB-RH/SUAS."""
    if not eq or tipo == "centro_pop":
        return None
    saida = {"pessoas": eq["pessoas"], "coordenador": eq["coordenador"] > 0, "superior": eq["superior"],
             "assistentes_sociais": eq["assistentes_sociais"], "psicologos": eq["psicologos"]}  # fmt: skip
    if tipo == "cras":
        sup, ass, psi = EQUIPE_CRAS.get(familias or 0, EQUIPE_CRAS[2500])
        saida["ref"] = {"superior": sup, "assistentes_sociais": ass, "psicologos": psi}
        saida["minima"] = saida["coordenador"] and all(eq[k] >= n for k, n in saida["ref"].items())
    else:
        saida["advogados"] = eq["advogados"]
        saida["ref"] = dict(EQUIPE_CREAS)
        saida["minima"] = saida["coordenador"] and all(eq[k] >= n for k, n in EQUIPE_CREAS.items())
    return saida


def porte(pop: int | None) -> tuple[str, int] | None:
    if not pop:
        return None
    return next((nome, minimo) for limite, nome, minimo in PORTES if pop <= limite)


def creas_referencia(pop: int | None) -> int | None:
    """0 = até 20 mil moradores (a referência é um CREAS regional ou da cidade-polo)."""
    if not pop:
        return None
    if pop <= 20_000:
        return 0
    return 1 if pop <= 100_000 else max(1, math.ceil(pop / 200_000))


# ---------------------------------------------------------------------------------------------
# Leitura


def _texto(v) -> str:
    t = "" if v is None or (isinstance(v, float) and pd.isna(v)) else str(v).strip()
    return "" if t.lower() in ("nan", "none") else t


def _sim(v) -> bool:
    return normalizar(_texto(v)) in ("sim", "1")


def _inteiro(v) -> int | None:
    m = re.search(r"\d+", _texto(v))
    return int(m.group()) if m else None


def ler_csv(conteudo: bytes, rh: bool = False) -> pd.DataFrame:
    texto = conteudo.decode("utf-8") if _utf8(conteudo) else conteudo.decode("latin-1")
    df = pd.read_csv(io.StringIO(texto), sep=";", dtype=str, keep_default_na=False, low_memory=False)
    df.columns = [c.strip() for c in df.columns]
    # latitude/Latitude, longitude/Longitude, IBGE7 (código de 7 dígitos)
    ren = {c: c.lower() for c in df.columns if c.lower() in ("latitude", "longitude", "ibge7", "ibge")}
    ren |= {c: "id" for c in df.columns if normalizar(c).replace(" ", "_") in ("nu_identificador", "n_identificador")}
    df = df.rename(columns=ren)
    if rh:
        return df
    faltam = [c for c in ("ibge7", "q0_1", "q0_3") if c not in df]
    if faltam:
        raise RuntimeError(f"Colunas não encontradas no Censo SUAS: {faltam}. Primeiras colunas: {list(df)[:20]}")
    return df


def _utf8(b: bytes) -> bool:
    try:
        b.decode("utf-8")
        return True
    except UnicodeDecodeError:
        return False


def baixar_mais_recente(hoje: date | None = None) -> tuple[int, dict[str, bytes]]:
    """O Censo mais novo publicado: tenta do ano passado para trás até ANO (o repositório do MDS é um por ano)."""
    hoje = hoje or date.today()
    for ano in range(hoje.year - 1, ANO, -1):
        try:
            return ano, baixar(ano, guardada=False)
        except Exception as e:  # noqa: BLE001
            log.info("Censo SUAS %d ainda não publicado no GitHub do MDS (%s)", ano, e)
    return ANO, baixar(ANO)


def baixar(ano: int = ANO, guardada: bool = True) -> dict[str, bytes]:
    """Os 3 CSV, do GitHub do MDS; guarda uma cópia em data/cache/suas/ e usa a cópia se o download falhar."""
    PASTA_CACHE.mkdir(parents=True, exist_ok=True)
    saida = {}
    for tipo, caminho in {**ARQUIVOS, **ARQUIVOS_RH}.items():
        copia = PASTA_CACHE / f"{ano}_{tipo}.csv"
        url = f"{BASE.format(ano=ano)}/{caminho.format(ano=ano)}"
        try:
            saida[tipo] = abrir_insistindo(url, timeout=300)
            copia.write_bytes(saida[tipo])
        except Exception as e:  # noqa: BLE001
            if tipo in ARQUIVOS_RH and not copia.exists():  # sem equipe, o resto sai igual
                log.warning("%s: sem o arquivo de equipe (%s); a página fica sem a equipe mínima", tipo, e)
                continue
            if not guardada:
                raise
            if not copia.exists():
                raise SystemExit(f"Não deu para baixar {url} ({e}). Baixe à mão e passe a pasta.") from e
            log.warning("%s: usando a cópia guardada (%s)", tipo, e)
            saida[tipo] = copia.read_bytes()
    return saida


def ler_pasta(pasta: Path) -> dict[str, bytes]:
    saida = {}
    for arq in sorted(pasta.glob("*.csv")):
        n = normalizar(arq.name).replace(" ", "_")
        for tipo, padrao in PADRAO_LOCAL.items():
            if re.search(padrao, n) and not (tipo.startswith("cras") and "creas" in n):
                saida[tipo] = arq.read_bytes()
    faltam = [t for t in TIPOS if t not in saida]
    if not all(t in saida for t in ARQUIVOS_RH):
        log.warning("Sem os CSV de equipe (CRAS_RH e CREAS_RH) na pasta: a página fica sem a equipe mínima")
    if faltam:
        raise SystemExit(f"Faltam em {pasta} os CSV de Dados Gerais de: {', '.join(NOMES[t] for t in faltam)}")
    return saida


# ---------------------------------------------------------------------------------------------
# Coordenadas


def _digitos(v) -> tuple[int, str] | None:
    """Sinal e algarismos significativos de um número sem a vírgula ("-8.777.316" ou "-8.75E+15")."""
    t = _texto(v).replace(",", ".")
    if not t:
        return None
    sinal = -1 if t.startswith("-") else 1
    mantissa = re.split(r"[eE]", t.lstrip("+-"))[0]
    d = re.sub(r"\D", "", mantissa)
    return (sinal, d) if d.strip("0") else None


def _candidatos(v, inteiros: tuple[int, ...]) -> list[float]:
    x = _digitos(v)
    if not x:
        return []
    sinal, d = x
    return [sinal * float(f"{d[:n]}.{d[n:] or 0}") for n in inteiros if len(d) >= n]


def coordenada(lat, lon, ref: tuple[float, float] | None, tolerancia: float = 1.0) -> tuple[float, float] | None:
    """Refaz (lat, lon) escolhendo onde vai a vírgula. Com referência (unidades de saúde da cidade), fica a
    combinação mais perto dela, até `tolerancia` graus; sem referência, só a que for a única possível no Brasil."""
    lats = [y for y in _candidatos(lat, (1, 2)) if -34 < y < 5.5]
    lats += [-y for y in lats if ref and ref[0] * y < 0]  # norte sem sinal ou sul sem o "-": a referência decide
    lons = [x if x < 0 else -x for x in _candidatos(lon, (2,))]
    lons = [x for x in lons if -74 < x < -28.5]
    pares = [(y, x) for y in set(lats) for x in set(lons)]
    if not pares:
        return None
    if ref:
        dist = lambda p: math.hypot(p[0] - ref[0], (p[1] - ref[1]) * math.cos(math.radians(ref[0])))  # noqa: E731
        melhor = min(pares, key=dist)
        return (round(melhor[0], 6), round(melhor[1], 6)) if dist(melhor) <= tolerancia else None
    return (round(pares[0][0], 6), round(pares[0][1], 6)) if len(pares) == 1 else None


def referencias_cnes() -> dict[str, tuple[float, float]]:
    """{código IBGE de 7 dígitos: (lat, lon) mediana das unidades de saúde da cidade no CNES}."""
    saida = {}
    for arq in (config.PUBLICADO_DIR / "ubs" / "m").glob("*.json"):
        us = json.loads(arq.read_text(encoding="utf-8")).get("unidades", [])
        pts = [(u["lat"], u["lon"]) for u in us if u.get("lat") is not None and u.get("lon") is not None]
        if pts:
            saida[arq.stem] = (statistics.median(p[0] for p in pts), statistics.median(p[1] for p in pts))
    return saida


# ---------------------------------------------------------------------------------------------
# Montagem


def _nome(v) -> str:
    t = titulo(_texto(v))
    t = re.sub(r"\b(Cras|Creas|Pop|Suas|Paif|Paefi|Scfv)\b", lambda m: m.group(1).upper(), t)
    return re.sub(r"\bCentro POP\b", "Centro POP", t, flags=re.I)


def _endereco(r: dict) -> str:
    tipo = _texto(r.get("q0_2"))
    if tipo.isdigit():
        n = int(tipo)
        tipo = LOGRADOUROS[n - 1] if 1 <= n <= len(LOGRADOUROS) else ""
    tipo = "" if normalizar(tipo) in ("", "outros") else titulo(tipo)
    rua = titulo(_texto(r.get("q0_3")))
    primeira = normalizar(rua).split(" ")[0].rstrip(".:") if rua else ""
    if tipo and primeira not in ABREVIACOES and not normalizar(rua).startswith(normalizar(tipo)):
        rua = f"{tipo} {rua}".strip()
    numero = _texto(r.get("q0_4"))
    if numero and normalizar(numero) not in ("0", "s/n", "sn", "sem numero"):
        rua = f"{rua}, {numero}"
    elif numero:
        rua = f"{rua}, s/n"
    rua = re.sub(r"\bBr[- ]?(\d{3})\b", r"BR-\1", rua)
    compl = titulo(_texto(r.get("q0_5")))
    return f"{rua} - {compl}" if compl else rua


def _email(v) -> str | None:
    t = _texto(v).lower().replace(" ", "")
    return t if re.fullmatch(r"[^@;,]+@[^@;,]+\.[a-z]{2,}", t) else None


def _horario(dias, horas) -> str | None:
    d, h = _inteiro(dias), _inteiro(horas)
    if not d or not h:
        return None
    return f"{d} {'dia' if d == 1 else 'dias'} por semana, {h} {'hora' if h == 1 else 'horas'} por dia"


def unidade(tipo: str, r: dict, ref: tuple[float, float] | None, equipes: dict[str, dict] | None = None) -> dict:
    cep = re.sub(r"\D", "", _texto(r.get("q0_8")))
    xy = coordenada(r.get("latitude"), r.get("longitude"), ref)
    u = {
        "nome": _nome(r.get("q0_1")) or NOMES[tipo],
        "tipo": tipo,
        "endereco": _endereco(r),
        "bairro": titulo(_texto(r.get("q0_6"))),
        "referencia": titulo(_texto(r.get("q0_7"))) or None,
        "cep": f"{cep[:5]}-{cep[5:]}" if len(cep) == 8 else None,
        "telefone": _telefone(r.get("q0_12")),
        "email": _email(r.get("q0_11")),
        "horario": _horario(r.get("q4_1"), r.get("q4_2"))
        if tipo == "creas"
        else _horario(r.get("q2_1"), r.get("q2_2")),
        "lat": xy[0] if xy else None,
        "lon": xy[1] if xy else None,
    }
    if tipo == "cras":
        u["cadunico"] = _sim(r.get("q12_11"))
        u["beneficios"] = [nome for q, nome in BENEFICIOS.items() if _sim(r.get(q))]
        u["familias"] = _inteiro(re.sub(r"\.", "", _texto(r.get("q1"))))  # capacidade: até N famílias referenciadas
    elif tipo == "creas":
        u["regional"] = _texto(r.get("q1")) in ("2", "3") or "regional" in normalizar(_texto(r.get("q1")))
        u["medidas_socioeducativas"] = _sim(r.get("q14"))
    else:
        u["refeicao"] = _sim(r.get("q10"))
        u["banho"] = (_inteiro(r.get("q6_8")) or 0) > 0
    if equipes is not None:
        u["equipe"] = equipe_unidade(tipo, equipes.get(_texto(r.get("id"))), u.get("familias"))
    return u


def montar(
    tabelas: dict[str, pd.DataFrame],
    cidades: dict[str, tuple[str, str, str]],
    pop: dict[str, int],
    refs: dict[str, tuple[float, float]],
    ano: int,
    baixado_em: str,
    equipes: dict[str, dict[str, dict]] | None = None,
) -> tuple[dict[str, dict], dict]:
    """Arquivos a gravar ({caminho relativo: conteúdo}) e números para o log."""
    por7 = {c7: (c7, nome, uf) for c7, nome, uf in cidades.values()}
    # CREAS regional mantido pelo estado: vem só com o código do estado; a cidade sai pelo nome (q0_9)
    por_nome = {(c7[:2], normalizar(nome)): c7 for c7, nome, _ in cidades.values()}
    por_mun: dict[str, list[dict]] = {}
    log_ = {"sem_cidade": 0, "sem_coordenada": 0, "unidades": 0}
    for tipo in TIPOS:
        for r in tabelas[tipo].to_dict("records"):
            c7 = re.sub(r"\D", "", _texto(r.get("ibge7")))[:7]
            estadual = c7 not in por7
            if estadual:
                uf_ibge = re.sub(r"\D", "", _texto(r.get("ibge")))[:2]
                c7 = por_nome.get((uf_ibge, normalizar(_texto(r.get("q0_9")))), "")
            if c7 not in por7:
                log_["sem_cidade"] += 1
                continue
            u = unidade(tipo, r, refs.get(c7), (equipes or {}).get(tipo))
            if estadual and tipo == "creas":
                u["regional"] = True
            log_["unidades"] += 1
            log_["sem_coordenada"] += u["lat"] is None
            por_mun.setdefault(c7, []).append(u)

    fonte = {"fonte": f"MDS, Censo SUAS {ano} (cadastro do CadSUAS)", "ano": ano, "baixado_em": baixado_em}
    arquivos: dict[str, dict] = {}
    por_uf: dict[str, list[dict]] = {}
    for c7, nome, uf in sorted(por7.values(), key=lambda c: (c[2], normalizar(c[1]))):
        unidades = sorted(
            por_mun.get(c7, []),
            key=lambda u: (TIPOS.index(u["tipo"]), normalizar(u["bairro"]), normalizar(u["nome"])),
        )
        contagem = {t: n for t in TIPOS if (n := sum(1 for u in unidades if u["tipo"] == t))}
        p = pop.get(c7)
        pt = porte(p)
        m = {"codigo": c7, "nome": nome, "pop": p, "contagem": contagem}
        capacidade = sum(u.get("familias") or 0 for u in unidades if u["tipo"] == "cras")
        if capacidade:
            m["capacidade_cras"] = capacidade  # famílias que os CRAS dizem poder referenciar
        com_equipe = {
            t: [u["equipe"]["minima"] for u in unidades if u["tipo"] == t and u.get("equipe")]
            for t in ("cras", "creas")
        }
        if any(com_equipe.values()):
            # [unidades com a equipe mínima, unidades com equipe informada]
            m["equipe_minima"] = {t: [sum(v), len(v)] for t, v in com_equipe.items() if v}
        if p:
            m["por_100mil"] = {t: round(1e5 * n / p, 1) for t, n in contagem.items()}
            m["porte"] = pt[0]
            m["ref"] = {"cras": pt[1], "creas": creas_referencia(p)}
        por_uf.setdefault(uf, []).append(m)
        if unidades:
            arquivos[f"suas/m/{c7}.json"] = {
                **fonte,
                "codigo": c7,
                "nome": nome,
                "uf": uf,
                **_ref_cidade(m),
                "unidades": unidades,
            }

    def bloco(ms: list[dict]) -> dict:
        total = {t: sum(m["contagem"].get(t, 0) for m in ms) for t in TIPOS}
        p = sum(m["pop"] or 0 for m in ms) or None
        grandes = [m for m in ms if (m["pop"] or 0) > 20_000]
        com_ref = [m for m in ms if m.get("ref")]
        return {
            **total,
            "pop": p,
            "por_100mil": {t: round(1e5 * n / p, 2) for t, n in total.items()} if p else None,
            "municipios": len(ms),
            "municipios_com": {t: sum(1 for m in ms if m["contagem"].get(t)) for t in TIPOS},
            # cidades com pelo menos o mínimo de CRAS para o porte (Resolução CIT 4/2005)
            "cras_no_minimo_pct": _pct(sum(1 for m in com_ref if _no_minimo(m)), len(com_ref)),
            # cidades com mais de 20 mil moradores que têm CREAS próprio
            "creas_acima_20mil_pct": _pct(sum(1 for m in grandes if m["contagem"].get("creas")), len(grandes)),
            # unidades com a equipe mínima de nível superior e coordenação (NOB-RH/SUAS), entre as que informaram
            "cras_equipe_pct": _pct(*_somar_equipe(ms, "cras")),
            "creas_equipe_pct": _pct(*_somar_equipe(ms, "creas")),
        }  # fmt: skip

    todas = [m for ms in por_uf.values() for m in ms]
    resumo = {**fonte, "brasil": bloco(todas), "ufs": {}}
    for uf, ms in sorted(por_uf.items()):
        resumo["ufs"][uf] = bloco(ms)
        arquivos[f"suas/uf/{uf}.json"] = {
            **fonte,
            "uf": uf,
            "por_100mil": resumo["ufs"][uf]["por_100mil"],
            "municipios": ms,
        }
    arquivos["suas/resumo.json"] = resumo
    return arquivos, log_


def _somar_equipe(ms: list[dict], tipo: str) -> tuple[int, int]:
    pares = [m["equipe_minima"][tipo] for m in ms if tipo in m.get("equipe_minima", {})]
    return sum(a for a, _ in pares), sum(b for _, b in pares)


def _no_minimo(m: dict) -> bool:
    return m["contagem"].get("cras", 0) >= m["ref"]["cras"]


def _ref_cidade(m: dict) -> dict:
    return {k: m[k] for k in ("pop", "porte", "ref", "capacidade_cras") if k in m}


def _pct(a: int, b: int) -> float | None:
    return round(100 * a / b, 1) if b else None


def gravar(arquivos: dict[str, dict], destino: Path | None = None) -> None:
    destino = destino or config.PUBLICADO_DIR
    for velho in (destino / "suas" / "m").glob("*.json"):  # cidade que deixou de ter unidade
        if f"suas/m/{velho.name}" not in arquivos:
            velho.unlink()
    for nome, conteudo in arquivos.items():
        caminho = destino / nome
        caminho.parent.mkdir(parents=True, exist_ok=True)
        caminho.write_text(json.dumps(conteudo, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    cidades = municipios_censo()
    if not cidades:
        raise SystemExit("Rode antes o coletor do Censo (python -m dadofacil.coletores.ibge_saneamento)")
    if len(sys.argv) > 1:  # pasta com os CSV e, opcionalmente, o ano: python -m ... pasta/ 2025
        ano, brutos = int(sys.argv[2]) if len(sys.argv) > 2 else ANO, ler_pasta(Path(sys.argv[1]).expanduser())
    else:
        ano, brutos = baixar_mais_recente()
    tabelas = {t: ler_csv(b) for t, b in brutos.items() if t in ARQUIVOS}
    equipes = {t.removesuffix("_rh"): ler_equipes(ler_csv(b, rh=True)) for t, b in brutos.items() if t in ARQUIVOS_RH}
    refs = referencias_cnes()
    if not refs:
        log.warning("Sem as unidades de saúde do CNES publicadas: as coordenadas só entram quando não há dúvida")
    arquivos, numeros = montar(tabelas, cidades, _pop_municipios(), refs, ano, date.today().isoformat(), equipes)
    gravar(arquivos)
    br, ro = arquivos["suas/resumo.json"]["brasil"], arquivos["suas/resumo.json"]["ufs"].get("RO", {})
    print(f"Brasil: {br['cras']} CRAS, {br['creas']} CREAS e {br['centro_pop']} Centros POP")
    print(f"Rondônia: {ro.get('cras')} CRAS, {ro.get('creas')} CREAS; por 100 mil: {ro.get('por_100mil')}")
    print("Unidades: {unidades}; sem cidade: {sem_cidade}; sem mapa: {sem_coordenada}".format(**numeros))
    print(f"Com equipe mínima (NOB-RH): CRAS {br['cras_equipe_pct']}%, CREAS {br['creas_equipe_pct']}%")
    for u in arquivos.get("suas/m/1100205.json", {}).get("unidades", [])[:4]:
        print(u)
