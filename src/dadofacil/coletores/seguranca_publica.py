"""Segurança pública: homicídios, feminicídios, mortes no trânsito, roubos de veículo e outros registros policiais
por estado e município (Sinesp VDE, Ministério da Justiça e Segurança Pública).

O Ministério da Justiça publica no gov.br uma planilha por ano ("BancoVDE {ano}.xlsx", 2015 em diante), com os
números que as secretarias de segurança de cada estado lançam no Sinesp VDE, mês a mês. Roda no computador:

    python -m dadofacil.coletores.seguranca_publica

Contas:
- só os registros das polícias dos estados (abrangência "Estadual"); os da Polícia Federal e da PRF ficam de fora
  para não contar duas vezes;
- eventos com vítimas usam o total de vítimas; os demais (roubo e furto de veículo, pessoas desaparecidas), o total
  de ocorrências;
- homicídio, feminicídio, latrocínio, lesão seguida de morte, tentativa de homicídio e mortes no trânsito vêm por
  município; os demais, só por estado;
- "últimos 12 meses" termina no mês mais recente da planilha; a comparação é com os 12 meses anteriores;
- taxa por 100 mil moradores com a população do Censo 2022 (página de saneamento).
As planilhas dos anos fechados ficam resumidas em data/cache/seguranca; o ano corrente e o anterior são lidos de
novo, porque os estados corrigem os números.
"""

from __future__ import annotations

import datetime as dt
import io
import json
import logging
import re
import unicodedata
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

import pandas as pd

from dadofacil import config
from dadofacil.coletores.cnes_ubs import municipios_censo
from dadofacil.http import NAVEGADOR

log = logging.getLogger(__name__)

BASE = "https://www.gov.br/mj/pt-br/assuntos/sua-seguranca/seguranca-publica/estatistica/download/dnsp-base-de-dados/"
ANO_INICIO = 2015
DOWNLOADS = Path.home() / "Downloads"

# evento na planilha (sem acento e pontuação) -> chave usada no site
EVENTOS = {
    "homicidiodoloso": "homicidio",
    "feminicidio": "feminicidio",
    "rouboseguidodemortelatrocinio": "latrocinio",
    "lesaocorporalseguidademorte": "lesao_morte",
    "tentativadehomicidio": "tentativa_homicidio",
    "mortenotransitoouemdecorrenciadeleexcetohomicidiodoloso": "transito",
    "estupro": "estupro",
    "estuprodevulneravel": "estupro_vulneravel",
    "roubodeveiculo": "roubo_veiculo",
    "furtodeveiculo": "furto_veiculo",
    "pessoadesaparecida": "desaparecidos",
    "pessoalocalizada": "localizados",
}
# nomes da planilha que não batem com o IBGE (grafias antigas): (UF, nome da planilha) -> nomes possíveis no IBGE
APELIDOS = {
    ("MG", "baraodemontealto"): ["baraodomontealto"],
    ("MT", "santoantoniodoleverger"): ["santoantoniodeleverger"],
    ("RN", "ares"): ["arez"],
    ("RN", "acu"): ["assu"],
    ("RR", "saoluiz"): ["saoluizdoanaua", "saoluis"],
    ("SE", "grachocardoso"): ["gracchocardoso"],
}
MUNICIPAIS = ["homicidio", "feminicidio", "latrocinio", "lesao_morte", "tentativa_homicidio", "transito"]
TAXAS = ["homicidio", "feminicidio", "latrocinio", "transito"]  # por 100 mil moradores
NS = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"


def _norm(texto: str) -> str:
    sem = unicodedata.normalize("NFKD", str(texto)).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]", "", sem)


def chave_evento(evento: str) -> str | None:
    n = _norm(evento)
    if n in EVENTOS:
        return EVENTOS[n]
    if n.startswith("morte") and "transito" in n and "exceto" in n:  # o nome longo muda um pouco entre anos
        return "transito"
    return None


def _data(valor: str) -> str | None:
    """Mês "AAAA-MM": a planilha guarda a data como número de série do Excel (às vezes como texto)."""
    v = str(valor or "").strip()
    if re.fullmatch(r"\d+(\.0+)?", v):
        return (dt.date(1899, 12, 30) + dt.timedelta(days=int(float(v)))).isoformat()[:7]
    m = re.match(r"(\d{4})-(\d{2})", v) or re.match(r"\d{2}/(\d{2})/(\d{4})", v)
    if not m:
        return None
    return f"{m.group(1)}-{m.group(2)}" if len(m.group(1)) == 4 else f"{m.group(2)}-{m.group(1)}"


def _numero(v: str | None) -> float:
    try:
        return float(str(v).replace(",", "."))
    except (TypeError, ValueError):
        return 0.0


def ler_planilha(conteudo: bytes) -> pd.DataFrame:
    """uf, municipio, chave, mes, valor (só eventos usados no site e registros das polícias dos estados).

    Lê o XML da planilha em fluxo: o arquivo tem ~700 mil linhas e o pandas/openpyxl leva minutos e muita memória."""
    linhas: dict[tuple[str, str, str, str], float] = {}
    nao_usados: set[str] = set()
    with zipfile.ZipFile(io.BytesIO(conteudo)) as z:
        folha = next(n for n in sorted(z.namelist()) if re.fullmatch(r"xl/worksheets/sheet\d*\.xml", n))
        textos: list[str] = []
        if "xl/sharedStrings.xml" in z.namelist():
            for _, el in ET.iterparse(z.open("xl/sharedStrings.xml")):
                if el.tag == NS + "si":
                    textos.append("".join(t.text or "" for t in el.iter(NS + "t")))
                    el.clear()
        cabecalho: dict[str, str] = {}
        with z.open(folha) as f:
            for _, el in ET.iterparse(f):
                if el.tag != NS + "row":
                    continue
                celulas = {}
                for c in el.iter(NS + "c"):
                    coluna = re.sub(r"\d", "", c.get("r", ""))
                    v = c.find(NS + "v")
                    if c.get("t") == "inlineStr":
                        valor = "".join(t.text or "" for t in c.iter(NS + "t"))
                    elif v is not None and c.get("t") == "s":
                        valor = textos[int(v.text)]
                    else:
                        valor = v.text if v is not None else None
                    celulas[coluna] = valor
                el.clear()
                if not cabecalho:
                    cabecalho = {col: _norm(nome) for col, nome in celulas.items() if nome}
                    faltam = {"uf", "municipio", "evento", "datareferencia"} - set(cabecalho.values())
                    if faltam:
                        raise ValueError(f"Colunas {faltam} não encontradas. Cabeçalho: {list(cabecalho.values())}")
                    continue
                r = {cabecalho[col]: v for col, v in celulas.items() if col in cabecalho}
                if _norm(r.get("abrangencia") or "estadual") != "estadual":
                    continue
                chave = chave_evento(r.get("evento") or "")
                if not chave:
                    nao_usados.add(str(r.get("evento")))
                    continue
                mes = _data(r.get("datareferencia"))
                uf = str(r.get("uf") or "").strip().upper()
                if not mes or not re.fullmatch(r"[A-Z]{2}", uf):
                    continue
                vitimas = r.get("totalvitima")
                valor = _numero(vitimas) if vitimas not in (None, "") else _numero(r.get("total"))
                k = (uf, str(r.get("municipio") or "").strip(), chave, mes)
                linhas[k] = linhas.get(k, 0) + valor
    log.debug("Eventos que ficam de fora: %s", sorted(nao_usados))
    df = pd.DataFrame([(*k, v) for k, v in linhas.items()], columns=["uf", "municipio", "chave", "mes", "valor"])
    if df.empty or "homicidio" not in set(df["chave"]):
        raise ValueError(f"Planilha sem homicídios. Eventos encontrados: {sorted(nao_usados)[:40]}")
    return df


def _baixar(ano: int) -> bytes | None:
    """A planilha do ano: da pasta Downloads (se já baixada pelo navegador) ou do gov.br."""
    for nome in (f"BancoVDE {ano}.xlsx", f"bancovde-{ano}.xlsx", f"BancoVDE_{ano}.xlsx"):
        if (DOWNLOADS / nome).exists():
            return (DOWNLOADS / nome).read_bytes()
    url = f"{BASE}bancovde-{ano}.xlsx/@@download/file"
    try:
        pedido = urllib.request.Request(url, headers={"User-Agent": NAVEGADOR})
        with urllib.request.urlopen(pedido, timeout=600) as r:
            dados = r.read()
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return None
        raise
    log.info("%d: BancoVDE (%.0f MB)", ano, len(dados) / 1e6)
    return dados


def coletar() -> pd.DataFrame:
    pasta = config.CACHE_DIR / "seguranca"
    pasta.mkdir(parents=True, exist_ok=True)
    hoje = dt.date.today()
    partes = []
    for ano in range(ANO_INICIO, hoje.year + 1):
        cache = pasta / f"{ano}.csv.gz"
        if cache.exists() and ano < hoje.year - 1:
            partes.append(pd.read_csv(cache, dtype={"mes": str, "municipio": str}, keep_default_na=False))
            continue
        dados = _baixar(ano)
        if dados is None:
            log.warning("Sem planilha de %d", ano)
            continue
        df = ler_planilha(dados)
        df.to_csv(cache, index=False)
        log.info("%d: %d linhas, meses %s a %s", ano, len(df), df["mes"].min(), df["mes"].max())
        partes.append(df)
    if not partes:
        raise RuntimeError("Nenhuma planilha do Sinesp VDE foi lida")
    return pd.concat(partes, ignore_index=True)


def _janelas(ate: str) -> tuple[list[str], list[str]]:
    fim = pd.Period(ate, freq="M")
    meses = [str(fim - i) for i in range(24)][::-1]
    return meses[12:], meses[:12]


def _bloco(df: pd.DataFrame, ate: str, pop: int | None, ano_fechado: int) -> dict:
    ultimos, anteriores = _janelas(ate)
    soma = lambda meses: df[df["mes"].isin(meses)].groupby("chave")["valor"].sum()  # noqa: E731
    u, a = soma(ultimos), soma(anteriores)
    anos = df.assign(ano=df["mes"].str[:4].astype(int))
    anos = anos[anos["ano"] <= ano_fechado].groupby(["chave", "ano"])["valor"].sum()
    bloco = {
        "pop": pop,
        "ultimos12": {k: int(v) for k, v in u.items()},
        "anteriores12": {k: int(v) for k, v in a.items()},
        "anual": {k: [[int(ano), int(v)] for ano, v in g.droplevel(0).items()] for k, g in anos.groupby(level=0)},
        "taxa": {k: (round(100000 * u.get(k, 0) / pop, 1) if pop else None) for k in TAXAS},
    }
    return bloco


def montar(
    df: pd.DataFrame, cidades: dict[str, tuple[str, str, str]], pop_mun: dict[str, int]
) -> tuple[dict, dict, list[str]]:
    """(resumo do Brasil e dos estados, {UF: municípios}, nomes de município que não acharam código do IBGE)."""
    # último mês já lançado pelos estados: o fim da planilha pode vir zerado ou incompleto
    hom = df[df["chave"] == "homicidio"].groupby("mes")["valor"].sum()
    ate = max(m for m, n in hom.items() if n >= 0.6 * hom.tail(13).median())
    df = df[df["mes"] <= ate]
    ano_fechado = int(ate[:4]) - (0 if ate.endswith("-12") else 1)

    por_nome = {(uf, _norm(nome)): cod7 for cod7, nome, uf in cidades.values()}
    for (uf, nome), outros in APELIDOS.items():
        achado = next((por_nome[(uf, o)] for o in outros if (uf, o) in por_nome), None)
        if achado and (uf, nome) not in por_nome:
            por_nome[(uf, nome)] = achado
    df = df.assign(codigo=[por_nome.get((uf, _norm(m))) for uf, m in zip(df["uf"], df["municipio"], strict=True)])
    sem_codigo = df[df["codigo"].isna() & df["chave"].isin(MUNICIPAIS) & (df["valor"] > 0)]
    sem_codigo = sem_codigo[~sem_codigo["municipio"].map(_norm).isin({"naoinformado", "", "nan"})]
    faltando = sorted({f"{uf}: {m}" for uf, m in zip(sem_codigo["uf"], sem_codigo["municipio"], strict=True)})

    pop_uf: dict[str, int] = {}
    for cod7, _, uf in cidades.values():
        pop_uf[uf] = pop_uf.get(uf, 0) + (pop_mun.get(cod7) or 0)

    ufs, detalhe = {}, {}
    ultimos, anteriores = _janelas(ate)
    for uf, g in df.groupby("uf"):
        ufs[uf] = _bloco(g, ate, pop_uf.get(uf), ano_fechado)
        mun = g[g["codigo"].notna() & g["chave"].isin(MUNICIPAIS)]
        nomes = {c: n for c, n, u in cidades.values() if u == uf}
        lista = []
        for cod7 in sorted({c for c, _, u in cidades.values() if u == uf}, key=lambda c: _norm(nomes[c])):
            h = mun[mun["codigo"] == cod7]
            u12 = h[h["mes"].isin(ultimos)].groupby("chave")["valor"].sum()
            a12 = h[h["mes"].isin(anteriores)].groupby("chave")["valor"].sum()
            pop = pop_mun.get(cod7)
            item = {"codigo": cod7, "nome": nomes[cod7], "pop": pop}
            item |= {k: int(u12.get(k, 0)) for k in MUNICIPAIS}
            item["homicidio_ant"] = int(a12.get("homicidio", 0))
            item["taxa_homicidio"] = round(100000 * item["homicidio"] / pop, 1) if pop else None
            anual = h[(h["chave"] == "homicidio") & (h["mes"].str[:4].astype(int) <= ano_fechado)]
            item["anual"] = [[int(a), int(v)] for a, v in anual.groupby(anual["mes"].str[:4])["valor"].sum().items()]
            lista.append(item)
        detalhe[uf] = {"uf": uf, "ate": ate, "municipios": lista}

    resumo = {
        "fonte": "Ministério da Justiça e Segurança Pública, Sinesp VDE (dados lançados pelos estados)",
        "ate": ate,
        "de": ultimos[0],
        "ano_fechado": ano_fechado,
        "brasil": _bloco(df, ate, sum(pop_uf.values()) or None, ano_fechado),
        "ufs": ufs,
    }
    return resumo, detalhe, faltando


def _pop_municipios() -> dict[str, int]:
    pop = {}
    for arq in sorted((config.PUBLICADO_DIR / "saneamento" / "uf").glob("*.json")):
        for m in json.loads(arq.read_text(encoding="utf-8"))["municipios"]:
            if m.get("pop"):
                pop[m["codigo"]] = int(m["pop"])
    return pop


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    cidades = municipios_censo()
    if not cidades:
        raise SystemExit("Rode antes o coletor do Censo (python -m dadofacil.coletores.ibge_saneamento)")
    resumo, detalhe, faltando = montar(coletar(), cidades, _pop_municipios())
    pasta = config.PUBLICADO_DIR / "seguranca"
    (pasta / "uf").mkdir(parents=True, exist_ok=True)
    escrever = lambda p, d: p.write_text(json.dumps(d, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")  # noqa: E731
    escrever(pasta / "resumo.json", resumo)
    for uf, d in detalhe.items():
        escrever(pasta / "uf" / f"{uf}.json", d)
    br, ro = resumo["brasil"], resumo["ufs"].get("RO", {})
    print(f"Até {resumo['ate']} (12 meses desde {resumo['de']}); anos fechados até {resumo['ano_fechado']}")
    print(f"Brasil: {br['ultimos12'].get('homicidio')} vítimas de homicídio ({br['taxa']['homicidio']} por 100 mil)")
    print(f"Rondônia: {ro.get('ultimos12', {}).get('homicidio')} ({ro.get('taxa', {}).get('homicidio')} por 100 mil)")
    pv = next((m for m in detalhe.get("RO", {}).get("municipios", []) if m["codigo"] == "1100205"), None)
    if pv:
        print(f"Porto Velho: {pv['homicidio']} homicídios, {pv['transito']} mortes no trânsito")
    if faltando:
        print(f"Municípios sem código do IBGE ({len(faltando)}): {faltando[:30]}")
    print(f"Gravado em {pasta}")
