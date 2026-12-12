"""Educação: escolas, matrículas, estrutura das escolas (Censo Escolar) e IDEB, do Inep.

Dois conjuntos do Inep, por estado e município:
- Censo Escolar (microdados do ano mais recente, um .zip de ~500 MB): escolas em funcionamento por rede e
  localização, matrículas por etapa e o que as escolas públicas têm (internet, biblioteca, quadra, água,
  esgoto, acessibilidade...);
- IDEB (anos iniciais e finais do fundamental e ensino médio): rede pública do município, e total e rede
  pública do estado e do Brasil, na edição mais recente e na anterior.
Roda no computador, uma vez por ano (o .zip fica em data/cache/inep):

    python -m dadofacil.coletores.inep_educacao
"""

from __future__ import annotations

import io
import json
import logging
import re
import shutil
import unicodedata
import urllib.error
import urllib.request
import zipfile
from pathlib import Path

import pandas as pd

from dadofacil import config
from dadofacil.http import NAVEGADOR, abrir_insistindo

log = logging.getLogger(__name__)

PAGINA_CENSO = "https://www.gov.br/inep/pt-br/acesso-a-informacao/dados-abertos/microdados/censo-escolar"
IDEB = "https://download.inep.gov.br/ideb/resultados/"
IDEB_CONHECIDO = 2025  # última edição conferida (usada quando não dá para testar os anos pela internet)
ETAPAS = {"anos_iniciais": "anos_iniciais", "anos_finais": "anos_finais", "ensino_medio": "ensino_medio"}
REDES = {"1": "federal", "2": "estadual", "3": "municipal", "4": "privada"}
# o que a escola pública tem: nome no site -> colunas (basta uma ser 1)
ESTRUTURA = {
    "internet": ["IN_INTERNET"],
    "internet_alunos": ["IN_INTERNET_ALUNOS"],
    "biblioteca": ["IN_BIBLIOTECA", "IN_BIBLIOTECA_SALA_LEITURA"],
    "quadra": ["IN_QUADRA_ESPORTES"],
    "lab_ciencias": ["IN_LABORATORIO_CIENCIAS"],
    "lab_informatica": ["IN_LABORATORIO_INFORMATICA"],
    "agua_potavel": ["IN_AGUA_POTAVEL"],
    "esgoto_rede": ["IN_ESGOTO_REDE_PUBLICA"],
    "sem_esgoto": ["IN_ESGOTO_INEXISTENTE"],
    "banheiro_pne": ["IN_BANHEIRO_PNE"],
    "acessibilidade": ["!IN_ACESSIBILIDADE_INEXISTENTE"],  # "!": tem quando a coluna é 0
    "refeitorio": ["IN_REFEITORIO"],
    "sala_aee": ["IN_SALA_ATENDIMENTO_ESPECIAL"],
}
MATRICULAS = {
    "QT_MAT_BAS": "total",
    "QT_MAT_INF": "infantil",
    "QT_MAT_FUND": "fundamental",
    "QT_MAT_MED": "medio",
    "QT_MAT_EJA": "eja",
    "QT_MAT_PROF": "profissional",
    "QT_MAT_ESP": "especial",
    "QT_MAT_BAS_INT": "integral",
}
UF_NOMES = {
    "rondonia": "RO", "acre": "AC", "amazonas": "AM", "roraima": "RR", "para": "PA", "amapa": "AP",
    "tocantins": "TO", "maranhao": "MA", "piaui": "PI", "ceara": "CE", "rgdonorte": "RN",
    "riograndedonorte": "RN", "paraiba": "PB", "pernambuco": "PE", "alagoas": "AL", "sergipe": "SE",
    "bahia": "BA", "minasgerais": "MG", "espiritosanto": "ES", "riodejaneiro": "RJ", "saopaulo": "SP",
    "parana": "PR", "santacatarina": "SC", "rgdosul": "RS", "riograndedosul": "RS", "mgdosul": "MS",
    "matogrossodosul": "MS", "matogrosso": "MT", "goias": "GO", "distritofederal": "DF", "brasil": "BR",
}  # fmt: skip


def _norm(texto) -> str:
    sem = unicodedata.normalize("NFKD", str(texto)).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]", "", sem)


def _rotulo(texto) -> str:
    """Nome sem as notas de rodapé da planilha: "Privada (1)", "Rondônia²", "Brasil 3" -> "privada", "rondonia"."""
    sem_nota = re.sub(r"\(.*?\)|[\d¹²³⁴⁵⁶⁷⁸⁹⁰]+", "", str(texto))
    return _norm(sem_nota)


# ---------- Censo Escolar ----------
def link_censo(html: str) -> tuple[int, str]:
    achados = re.findall(r"https://download\.inep\.gov\.br/dados_abertos/microdados_censo_escolar_(\d{4})_?\.zip", html)
    if not achados:
        raise RuntimeError("Não achei o link dos microdados do Censo Escolar na página do Inep")
    ano = max(int(a) for a in achados)
    url = re.search(rf"https://download\.inep\.gov\.br/dados_abertos/microdados_censo_escolar_{ano}_?\.zip", html)
    return ano, url.group(0)


def _tabela(z: zipfile.ZipFile, prefixo: str) -> str:
    nome = next(
        (n for n in z.namelist() if Path(n).name.lower().startswith(prefixo.lower()) and n.endswith(".csv")), None
    )
    if not nome:
        raise ValueError(f"Não achei {prefixo}*.csv no zip. Arquivos: {z.namelist()}")
    return nome


def _ler(z: zipfile.ZipFile, nome: str, quer) -> pd.DataFrame:
    with z.open(nome) as f:
        return pd.read_csv(
            io.TextIOWrapper(f, encoding="latin-1"), sep=";", dtype=str, usecols=lambda c: quer(c), low_memory=False
        )


def ler_censo(z: zipfile.ZipFile) -> pd.DataFrame:
    """Uma linha por escola em funcionamento, com rede, localização, estrutura e matrículas."""
    colunas_estrutura = {c.lstrip("!") for cs in ESTRUTURA.values() for c in cs}
    base = {"CO_ENTIDADE", "SG_UF", "CO_MUNICIPIO", "NO_MUNICIPIO", "TP_DEPENDENCIA", "TP_LOCALIZACAO"}
    esc = _ler(z, _tabela(z, "Tabela_Escola"), lambda c: c in base | colunas_estrutura | {"TP_SITUACAO_FUNCIONAMENTO"})
    faltam = sorted((base | colunas_estrutura | {"TP_SITUACAO_FUNCIONAMENTO"}) - set(esc.columns))
    if faltam:
        log.warning("Colunas da escola que não vieram: %s", faltam)
    esc = esc[esc["TP_SITUACAO_FUNCIONAMENTO"].str.strip() == "1"].drop(columns="TP_SITUACAO_FUNCIONAMENTO")
    try:
        mat = _ler(z, _tabela(z, "Tabela_Matricula"), lambda c: c == "CO_ENTIDADE" or c in MATRICULAS)
        esc = esc.merge(mat, on="CO_ENTIDADE", how="left")
    except ValueError:  # anos antigos: as matrículas vinham na própria tabela da escola
        log.warning("Sem Tabela_Matricula: matrículas lidas da tabela da escola, se houver")
    for c in [*colunas_estrutura, *MATRICULAS]:
        if c in esc:
            esc[c] = pd.to_numeric(esc[c], errors="coerce")
    return esc


def _bloco_censo(e: pd.DataFrame) -> dict:
    publicas = e[e["TP_DEPENDENCIA"].isin(["1", "2", "3"])]
    estrutura = {}
    for nome, colunas in ESTRUTURA.items():
        tem = pd.Series(False, index=publicas.index)
        ok = False
        for c in colunas:
            col = c.lstrip("!")
            if col in publicas:
                ok = True
                tem |= (publicas[col] == 0) if c.startswith("!") else (publicas[col] == 1)
        if ok and len(publicas):
            estrutura[nome] = round(100 * tem.sum() / len(publicas), 1)
    return {
        "escolas": int(len(e)),
        "por_rede": {r: int((e["TP_DEPENDENCIA"] == k).sum()) for k, r in REDES.items()},
        "rurais": int((e["TP_LOCALIZACAO"] == "2").sum()),
        "publicas": int(len(publicas)),
        "matriculas": {nome: int(e[c].fillna(0).sum()) for c, nome in MATRICULAS.items() if c in e},
        "matriculas_publicas": int(publicas["QT_MAT_BAS"].fillna(0).sum()) if "QT_MAT_BAS" in publicas else None,
        "estrutura_publicas": estrutura,
    }


# ---------- IDEB ----------
def _numero(v) -> float | None:
    if v is None or (isinstance(v, float) and pd.isna(v)):
        return None
    try:
        return round(float(str(v).replace(",", ".")), 1)
    except ValueError:
        return None


def _cabecalhos(df: pd.DataFrame, linha: int, n: int = 3) -> list[str]:
    """Junta as linhas de título (células mescladas viram vazias: repete o valor da esquerda na primeira)."""
    topo = df.iloc[linha].ffill()
    partes = [topo, *(df.iloc[linha + k] for k in range(1, n))]
    return [" ".join(str(p.iloc[j]) for p in partes if pd.notna(p.iloc[j])) for j in range(df.shape[1])]


def _colunas_ideb(cab: list[str]) -> dict[int, int]:
    """{ano: coluna} das colunas do IDEB (título com "IDEB" e o ano)."""
    saida = {}
    for j, t in enumerate(cab):
        if "IDEB" in t.upper() or "VL_OBSERVADO" in t.upper():
            m = re.search(r"(20\d\d)", t)
            if m and "PROJE" not in t.upper() and "META" not in t.upper():
                saida.setdefault(int(m.group(1)), j)
    return saida


def ler_ideb_municipios(df: pd.DataFrame) -> dict[str, dict]:
    """{código do município: {"ano": .., "ideb": .., "anterior": .., "rede": ..}} (rede pública, ou a que houver)."""
    linha = next(
        (i for i in range(min(40, len(df))) if any(_norm(v) in ("sigladauf", "sguf") for v in df.iloc[i])), None
    )
    if linha is None:
        raise ValueError(f"IDEB municipal: não achei o cabeçalho. Primeiras linhas: {df.head(12).values.tolist()}")
    cab = _cabecalhos(df, linha)
    col_mun = next(j for j, t in enumerate(cab) if _norm(t).startswith(("codigodomunicipio", "comunicipio")))
    col_rede = next(j for j, t in enumerate(cab) if _norm(t).startswith("rede"))
    anos = _colunas_ideb(cab)
    if not anos:
        raise ValueError(f"IDEB municipal: não achei colunas do IDEB. Cabeçalho: {cab}")
    ult = max(anos)
    ant = max((a for a in anos if a < ult), default=None)
    prioridade = {"publica": 0, "municipal": 1, "estadual": 2, "federal": 3}
    saida: dict[str, dict] = {}
    for _, r in df.iloc[linha + 1 :].iterrows():
        cod = re.sub(r"\D", "", str(r.iloc[col_mun]))[:7]
        rede = _rotulo(r.iloc[col_rede])
        if len(cod) != 7 or rede not in prioridade:
            continue
        valor = _numero(r.iloc[anos[ult]])
        atual = saida.get(cod)
        if valor is None or (atual and prioridade[atual["rede"]] <= prioridade[rede]):
            continue
        anterior = _numero(r.iloc[anos[ant]]) if ant else None
        saida[cod] = {"ano": ult, "ideb": valor, "anterior": anterior, "ano_anterior": ant, "rede": rede}
    return saida


def ler_ideb_ufs(df: pd.DataFrame) -> dict[str, dict]:
    """{UF ou BR: {"total": .., "publica": .., "anterior_*": ..}} de uma aba do arquivo de regiões e estados."""
    linha = next((i for i in range(min(40, len(df))) if any(_norm(v) == "rede" for v in df.iloc[i])), None)
    if linha is None:
        raise ValueError(f"IDEB estados: não achei o cabeçalho. Primeiras linhas: {df.head(12).values.tolist()}")
    cab = _cabecalhos(df, linha)
    col_rede = next(j for j, v in enumerate(df.iloc[linha]) if _norm(v) == "rede")
    col_lugar = 0 if col_rede != 0 else None  # no arquivo do Brasil não há coluna de lugar
    anos = _colunas_ideb(cab)
    ult = max(anos)
    ant = max((a for a in anos if a < ult), default=None)
    saida: dict[str, dict] = {}
    lugar = "BR" if col_lugar is None else None
    for _, r in df.iloc[linha + 1 :].iterrows():
        if col_lugar is not None and pd.notna(r.iloc[col_lugar]) and str(r.iloc[col_lugar]).strip():
            lugar = UF_NOMES.get(_rotulo(r.iloc[col_lugar]))
        rede = _rotulo(r.iloc[col_rede])
        if not lugar or rede not in ("total", "publica", "estadual"):
            continue
        b = saida.setdefault(lugar, {"ano": ult, "ano_anterior": ant})
        b[rede] = _numero(r.iloc[anos[ult]])
        b[f"anterior_{rede}"] = _numero(r.iloc[anos[ant]]) if ant else None
    # no ensino médio a rede pública é quase toda estadual: sem a linha "Pública", usa a estadual
    for b in saida.values():
        if b.get("publica") is None and b.get("estadual") is not None:
            b["publica"], b["anterior_publica"] = b["estadual"], b.get("anterior_estadual")
        b.pop("estadual", None)
        b.pop("anterior_estadual", None)
    if not saida:
        amostra = sorted({str(v) for v in df.iloc[linha + 1 :, col_lugar or col_rede].dropna()})[:40]
        onde = f"linha {linha}, colunas lugar {col_lugar}, rede {col_rede}, anos {anos}"
        raise ValueError(f"IDEB estados: nada lido ({onde}). Nomes na coluna: {amostra}")
    return saida


def _etapa_da_aba(nome: str, i: int) -> str | None:
    """Etapa pelo nome da aba ("UF e Regiões (AI)"), ou pela ordem: iniciais, finais, médio."""
    n = _norm(nome)
    if "inicia" in n or n.endswith("ai"):
        return "anos_iniciais"
    if "fina" in n or n.endswith("af"):
        return "anos_finais"
    if "medio" in n or n.endswith("em"):
        return "ensino_medio"
    return list(ETAPAS)[i] if i < 3 else None


def _baixar(url: str, destino: Path) -> None:
    pedido = urllib.request.Request(url, headers={"User-Agent": NAVEGADOR})
    parcial = destino.with_suffix(".parcial")
    with urllib.request.urlopen(pedido, timeout=900) as r, open(parcial, "wb") as f:
        shutil.copyfileobj(r, f, 1 << 20)
    parcial.replace(destino)


DOWNLOADS = Path.home() / "Downloads"
PEDIR_NO_NAVEGADOR: list[str] = []  # arquivos que o Python não conseguiu baixar (certificado do Inep)


def obter(url: str, pasta: Path) -> Path | None:
    """Caminho do arquivo: já baixado (cache ou pasta Downloads) ou baixado agora.

    O servidor do Inep às vezes não manda o certificado intermediário, e o Python recusa a conexão (o navegador
    aceita). Nesse caso o arquivo entra na lista para baixar pelo navegador, sem desligar a verificação."""
    nome = url.rsplit("/", 1)[-1]
    for lugar in (pasta / nome, DOWNLOADS / nome):
        if lugar.exists() and lugar.stat().st_size > 0:
            return lugar
    try:
        _baixar(url, pasta / nome)
        return pasta / nome
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return None
        raise
    except urllib.error.URLError as e:
        if "CERTIFICATE" in str(e).upper() or "SSL" in str(e).upper():
            PEDIR_NO_NAVEGADOR.append(url)
            return None
        raise


def _xlsx_do_zip(dados: bytes) -> bytes:
    with zipfile.ZipFile(io.BytesIO(dados)) as z:
        return z.read(next(n for n in z.namelist() if n.endswith(".xlsx")))


def coletar_ideb(pasta: Path) -> tuple[dict[str, dict[str, dict]], dict[str, dict[str, dict]]]:
    """({etapa: por município}, {etapa: por UF}) da edição mais recente publicada."""
    for ano in range(2031, 2020, -2):  # o IDEB sai a cada 2 anos (anos ímpares)
        antes = len(PEDIR_NO_NAVEGADOR)
        caminho = obter(f"{IDEB}divulgacao_regioes_ufs_ideb_{ano}.zip", pasta)
        if caminho:
            ufs_zip = caminho.read_bytes()
            break
        if len(PEDIR_NO_NAVEGADOR) > antes:  # sem conexão segura não dá para testar os anos: pede a última edição
            del PEDIR_NO_NAVEGADOR[antes:]
            if ano <= IDEB_CONHECIDO:
                PEDIR_NO_NAVEGADOR.append(f"{IDEB}divulgacao_regioes_ufs_ideb_{ano}.zip")
                for etapa in ETAPAS:
                    PEDIR_NO_NAVEGADOR.append(f"{IDEB}divulgacao_{etapa}_municipios_{ano}.zip")
                return {}, {}
    else:
        raise RuntimeError("Nenhuma edição do IDEB encontrada")
    log.info("IDEB %d", ano)
    abas = pd.read_excel(io.BytesIO(_xlsx_do_zip(ufs_zip)), sheet_name=None, header=None)
    ufs: dict[str, dict] = {}
    for i, (nome, aba) in enumerate(abas.items()):
        etapa = _etapa_da_aba(nome, i)
        if etapa:
            ufs[etapa] = ler_ideb_ufs(aba)
    # o Brasil vem em outro arquivo, com as mesmas três abas
    br = obter(f"{IDEB}divulgacao_brasil_ideb_{ano}.zip", pasta)
    if br:
        abas_br = list(pd.read_excel(io.BytesIO(_xlsx_do_zip(br.read_bytes())), sheet_name=None, header=None).items())
        for i, (nome, aba) in enumerate(abas_br):
            etapa = _etapa_da_aba(nome, i)
            if etapa:
                try:
                    ufs.setdefault(etapa, {}).update({k: v for k, v in ler_ideb_ufs(aba).items() if k == "BR"})
                except ValueError as e:
                    log.warning("IDEB do Brasil (%s) ficou de fora: %s", nome, e)
    municipios: dict[str, dict] = {}
    for etapa in ETAPAS:
        caminho = obter(f"{IDEB}divulgacao_{etapa}_municipios_{ano}.zip", pasta)
        if not caminho:
            continue
        df = pd.read_excel(io.BytesIO(_xlsx_do_zip(caminho.read_bytes())), header=None)
        municipios[etapa] = ler_ideb_municipios(df)
        log.info("IDEB %s: %d municípios", etapa, len(municipios[etapa]))
    return municipios, ufs


# ---------- resumo ----------
def montar(
    escolas: pd.DataFrame, ano_censo: int, ideb_mun: dict, ideb_uf: dict, pop: dict[str, int]
) -> tuple[dict, dict]:
    ufs, detalhe = {}, {}
    for uf, g in escolas.groupby("SG_UF"):
        ufs[uf] = _bloco_censo(g) | {"ideb": {e: ideb_uf.get(e, {}).get(uf) for e in ETAPAS}}
        municipios = []
        for cod, h in g.groupby("CO_MUNICIPIO"):
            cod = str(cod)[:7]
            b = _bloco_censo(h)
            municipios.append(
                {"codigo": cod, "nome": str(h["NO_MUNICIPIO"].iloc[0]).strip(), "pop": pop.get(cod)}
                | b
                | {"ideb": {e: ideb_mun.get(e, {}).get(cod) for e in ETAPAS}}
            )
        municipios.sort(key=lambda m: _norm(m["nome"]))
        detalhe[uf] = {"uf": uf, "ano_censo": ano_censo, "municipios": municipios}
    ideb_ano = next((b.get("ano") for e in ETAPAS for b in ideb_uf.get(e, {}).values() if b), None)
    resumo = {
        "fonte": "Inep: Censo Escolar e IDEB",
        "ano_censo": ano_censo,
        "ano_ideb": ideb_ano,
        "brasil": _bloco_censo(escolas) | {"ideb": {e: ideb_uf.get(e, {}).get("BR") for e in ETAPAS}},
        "ufs": ufs,
    }
    return resumo, detalhe


def _pop() -> dict[str, int]:
    pop = {}
    for arq in sorted((config.PUBLICADO_DIR / "saneamento" / "uf").glob("*.json")):
        for m in json.loads(arq.read_text(encoding="utf-8"))["municipios"]:
            if m.get("pop"):
                pop[m["codigo"]] = int(m["pop"])
    return pop


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    pasta = config.CACHE_DIR / "inep"
    pasta.mkdir(parents=True, exist_ok=True)
    ano, url = link_censo(abrir_insistindo(PAGINA_CENSO, timeout=120).decode("utf-8", "replace"))
    log.info("Censo Escolar %d (~500 MB na primeira vez, pode demorar)", ano)
    zip_censo = obter(url, pasta)
    ideb_mun, ideb_uf = coletar_ideb(pasta)
    if PEDIR_NO_NAVEGADOR or not zip_censo:
        print("\nO Python não conseguiu baixar estes arquivos do Inep (certificado do site incompleto).")
        print("Baixe cada um pelo navegador (vão para a pasta Downloads) e rode este comando de novo:\n")
        for u in dict.fromkeys(PEDIR_NO_NAVEGADOR):
            print(f"  {u}")
        raise SystemExit(1)
    with zipfile.ZipFile(zip_censo) as z:
        escolas = ler_censo(z)
    log.info("Censo Escolar %d: %d escolas em funcionamento", ano, len(escolas))
    resumo, detalhe = montar(escolas, ano, ideb_mun, ideb_uf, _pop())
    destino = config.PUBLICADO_DIR / "educacao"
    (destino / "uf").mkdir(parents=True, exist_ok=True)
    escrever = lambda p, d: p.write_text(json.dumps(d, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")  # noqa: E731
    escrever(destino / "resumo.json", resumo)
    for uf, d in detalhe.items():
        escrever(destino / "uf" / f"{uf}.json", d)
    br, ro = resumo["brasil"], resumo["ufs"].get("RO", {})
    print(f"Censo {ano}: Brasil {br['escolas']} escolas, {br['matriculas'].get('total')} matrículas")
    print(f"Rondônia: {ro.get('escolas')} escolas; estrutura das públicas: {ro.get('estrutura_publicas')}")
    print(f"IDEB {resumo['ano_ideb']} RO: {ro.get('ideb')}; Brasil: {br['ideb']}")
    pv = next((m for m in detalhe.get("RO", {}).get("municipios", []) if m["codigo"] == "1100205"), None)
    if pv:
        print(f"Porto Velho: {pv['escolas']} escolas, IDEB {pv['ideb']}")
    print(f"Gravado em {destino}")
