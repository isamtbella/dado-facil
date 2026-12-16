"""Vacinação por município: doses aplicadas nos últimos 12 meses, por vacina e por idade (Ministério da Saúde).

Fonte: microdados do SI-PNI no OpenDataSUS ("Doses aplicadas pelo Programa Nacional de Imunizações", um
arquivo por mês, sem identificação de pessoas). Cada linha é uma dose registrada na Rede Nacional de Dados
em Saúde (RNDS). Contamos as doses pelo município ONDE A PESSOA MORA (co_municipio_paciente), não pelo
município do posto, para que "doses por 100 moradores" faça sentido.

Isto NÃO é cobertura vacinal. A cobertura oficial usa, para cada vacina, só a dose que completa o esquema,
a idade certa e o número de nascidos vivos (SINASC); ela está nos painéis do Ministério da Saúde. Aqui
mostramos quantas doses foram aplicadas, de quais vacinas e em que faixas de idade.

Cada mês é um .zip grande (vários GB descompactado), então este coletor roda no computador, fora da
atualização semanal. O resultado de cada mês fica guardado em data/cache/vacinacao/AAAA-MM.json (pequeno);
o .zip é apagado depois de lido, e da próxima vez só os meses novos são baixados.

    python -m dadofacil.coletores.pni_vacinacao --teste   # lê o começo do mês mais recente e mostra as colunas
    python -m dadofacil.coletores.pni_vacinacao           # 12 meses (precisa do coletor do Censo antes)

Contas: doses = soma dos 12 meses mais recentes publicados; por 100 moradores com a população do Censo
2022; estados e Brasil = soma dos municípios (doses sem município de residência válido ficam de fora).
"""

from __future__ import annotations

import argparse
import csv
import datetime as dt
import io
import json
import logging
import re
import sys
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
import zipfile
from collections import Counter
from pathlib import Path

from dadofacil import config
from dadofacil.http import NAVEGADOR

log = logging.getLogger(__name__)

URL_MES = "https://s3.sa-east-1.amazonaws.com/ckan.saude.gov.br/PNI/csv/vacinacao_{abrev}_{ano}_csv.zip"
PORTAIS = ["https://dadosabertos.saude.gov.br", "https://opendatasus.saude.gov.br"]
CONJUNTO = "doses-aplicadas-pelo-programa-de-nacional-de-imunizacoes-pni-{ano}"
ABREV = "jan fev mar abr mai jun jul ago set out nov dez".split()
NOMES_MES = "janeiro fevereiro marco abril maio junho julho agosto setembro outubro novembro dezembro".split()
MESES = 12
CACHE = config.CACHE_DIR / "vacinacao"
BRUTOS = config.ROOT / "data" / "raw" / "vacinacao"

# nome no site, palavras no nome da vacina (sem acento, minúsculas). A ordem importa: vale a primeira que bater.
# Os arquivos de 2026 trazem só a sigla (sg_imunobiologico), por isso há siglas na lista (com espaço = palavra inteira).
GRUPOS: list[tuple[str, list[str]]] = [
    ("Covid-19", ["covid", "sars cov", "coronav", "comirnaty", "spikevax"]),
    # antes da gripe: penta e hexa têm "Haemophilus influenzae" no nome, que não é a gripe
    (
        "Difteria, tétano e coqueluche",
        ["penta", "hexa", "dtp", " dt ", "difteria", "tetano", "pertussis", "coqueluche"],
    ),
    ("Hib (Haemophilus influenzae b)", ["haemophilus", " hib "]),
    ("Gripe (influenza)", ["influenza", "gripe", " inf ", " inf3 ", " inf4 ", " flu "]),
    ("Dengue", ["dengue", "qdenga", " qdg "]),
    ("HPV", ["hpv", "papilomav"]),
    ("Febre amarela", ["amarela", " fa "]),
    (
        "Sarampo, caxumba e rubéola",
        ["triplice viral", "tetra viral", "tetraviral", "sarampo", "rubeola", "caxumba", " scr ", " scrv ", " tv "],
    ),
    ("Catapora (varicela)", ["varicela", " var ", " vz "]),
    ("Poliomielite", ["polio", " vip ", " vop ", " vopb "]),
    ("Hepatite B", ["hepatite b", " hb ", " hepb "]),
    ("Hepatite A", ["hepatite a", " ha ", " hepa "]),
    ("Pneumonia (pneumocócica)", ["pneumo", " vpc", " vpp", " pncc"]),
    ("Meningite (meningocócica)", ["meningo", " menc ", " men c ", " menacwy ", " acwy ", " menb ", " men acwy "]),
    ("Rotavírus", ["rotav", " vorh ", " rota "]),
    ("BCG (tuberculose)", ["bcg"]),
    ("Vírus sincicial respiratório", ["sincicial", " vsr ", "abrysvo"]),
    ("Raiva", ["raiva", "rabica", " vrh ", " vr "]),
    ("Herpes-zóster (cobreiro)", ["zoster", " vhzr "]),
    ("Mpox (varíola símia)", ["variola simia", "mpox", "monkeypox", " vvs "]),
]
OUTRAS = "Outras vacinas"
# soros e anticorpos (nirsevimabe é anticorpo): não contam em nenhum grupo de doença
NAO_VACINA = ["imunoglobulina", " soro ", "anticorpo", "nirsevimabe"]
NOMES_GRUPOS = [g for g, _ in GRUPOS] + [OUTRAS]
FAIXAS = ["0 a 4 anos", "5 a 19 anos", "20 a 59 anos", "60 anos ou mais"]

# coluna lógica -> nomes possíveis no CSV (o Ministério já trocou nomes entre anos)
COLUNAS = {
    "municipio": ["co_municipio_paciente", "paciente_endereco_coibgemunicipio", "codigo_municipio_paciente"],
    "vacina": ["ds_vacina", "vacina_nome", "nome_vacina", "ds_nome"],
    "sigla": ["sg_vacina", "sg_imunobiologico", "vacina_sigla"],
    "idade": ["nu_idade_paciente", "paciente_idade", "idade_paciente"],
    "status": ["st_documento", "status_documento"],
    "apagado": ["dt_deletado_rnds"],  # preenchido = registro apagado da RNDS
}


def _limpo(s: str) -> str:
    s = unicodedata.normalize("NFD", str(s or "")).encode("ascii", "ignore").decode().lower()
    return " " + re.sub(r"[^a-z0-9]+", " ", s).strip() + " "


def grupo_da_vacina(nome: str, sigla: str = "") -> int:
    """Índice em NOMES_GRUPOS (o último é 'Outras vacinas')."""
    texto = _limpo(f"{nome} {sigla}")
    if any(p in texto for p in NAO_VACINA):
        return len(GRUPOS)
    for i, (_, palavras) in enumerate(GRUPOS):
        if any(p in texto for p in palavras):
            return i
    return len(GRUPOS)


def faixa_da_idade(v: str) -> int | None:
    try:
        idade = int(float(str(v).replace(",", ".")))
    except (TypeError, ValueError):
        return None
    if not 0 <= idade <= 120:
        return None
    return 0 if idade <= 4 else 1 if idade <= 19 else 2 if idade <= 59 else 3


def codigo6(v: str) -> str | None:
    """'110020', '110020.0' ou '1100205' -> '110020'; o resto (vazio, exterior, 999999) -> None."""
    d = re.sub(r"\D", "", re.sub(r"\.0+$", "", str(v or "").strip()))
    if len(d) not in (6, 7) or not ("11" <= d[:2] <= "53"):
        return None
    return d[:6]


def meses_recentes(hoje: dt.date, n: int) -> list[tuple[int, int]]:
    """Os n meses completos antes do mês atual, do mais recente para o mais antigo."""
    a, m = hoje.year, hoje.month
    saida = []
    for _ in range(n):
        a, m = (a, m - 1) if m > 1 else (a - 1, 12)
        saida.append((a, m))
    return saida


# ---------------------------------------------------------------- download
def _existe(url: str) -> bool:
    req = urllib.request.Request(url, method="HEAD", headers={"User-Agent": NAVEGADOR})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return r.status == 200
    except urllib.error.HTTPError as e:
        if e.code in (403, 404):
            return False
        raise


def _pelo_portal(ano: int, mes: int) -> str | None:
    """Procura o recurso CSV do mês no catálogo (CKAN) do portal de dados abertos do SUS."""
    alvo = _limpo(NOMES_MES[mes - 1])
    for portal in PORTAIS:
        url = f"{portal}/api/3/action/package_show?id={CONJUNTO.format(ano=ano)}"
        try:
            req = urllib.request.Request(url, headers={"User-Agent": NAVEGADOR, "Accept": "application/json"})
            with urllib.request.urlopen(req, timeout=60) as r:
                recursos = json.loads(r.read())["result"]["resources"]
        except (urllib.error.URLError, TimeoutError, OSError, KeyError, ValueError) as e:
            log.info("Catálogo %s indisponível: %s", portal, e)
            continue
        for rec in recursos:
            if alvo in _limpo(rec.get("name", "")) and "csv" in str(rec.get("format", "")).lower():
                return rec.get("url")
    return None


def url_do_mes(ano: int, mes: int) -> str | None:
    url = URL_MES.format(abrev=ABREV[mes - 1], ano=ano)
    if _existe(url):
        return url
    return _pelo_portal(ano, mes)


def baixar(url: str, destino: Path, tentativas: int = 3) -> Path:
    if destino.exists():
        return destino
    destino.parent.mkdir(parents=True, exist_ok=True)
    parcial = destino.with_suffix(".part")
    for i in range(tentativas):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": NAVEGADOR})
            with urllib.request.urlopen(req, timeout=180) as r, open(parcial, "wb") as f:
                total = int(r.headers.get("Content-Length") or 0)
                lido, aviso = 0, 0
                while bloco := r.read(4 << 20):
                    f.write(bloco)
                    lido += len(bloco)
                    if lido - aviso >= 500 << 20:
                        aviso = lido
                        log.info("  %s: %.1f de %.1f GB", destino.name, lido / 1e9, total / 1e9 if total else 0)
            parcial.rename(destino)
            return destino
        except (urllib.error.URLError, TimeoutError, OSError) as e:
            if i == tentativas - 1:
                raise
            log.warning("Download interrompido (%s); nova tentativa em 30 s", e)
            time.sleep(30)
    raise RuntimeError("inalcançável")


# ---------------------------------------------------------------- leitura
def linhas_do_zip(caminho: Path):
    """(cabeçalho, iterador de linhas) do maior .csv dentro do .zip (ou do próprio .csv)."""
    if zipfile.is_zipfile(caminho):
        zf = zipfile.ZipFile(caminho)
        membro = max((i for i in zf.infolist() if i.filename.lower().endswith(".csv")), key=lambda i: i.file_size)
        bruto = zf.open(membro)
    else:
        bruto = open(caminho, "rb")
    buf = io.BufferedReader(bruto, buffer_size=8 << 20)
    inicio = buf.peek(1 << 20)[: 1 << 20]
    try:
        inicio.decode("utf-8")
        cod = "utf-8-sig"
    except UnicodeDecodeError as e:
        cod = "utf-8-sig" if e.start > len(inicio) - 4 else "latin-1"  # erro só no fim = caractere cortado
    primeira = inicio.split(b"\n", 1)[0].decode(cod, errors="replace")
    sep = max([";", ",", "\t", "|"], key=primeira.count)
    texto = io.TextIOWrapper(buf, encoding=cod, errors="replace", newline="")
    leitor = csv.reader(texto, delimiter=sep)
    cabecalho = [c.strip().strip('"').lower() for c in next(leitor)]
    return cabecalho, leitor


def posicoes(cabecalho: list[str]) -> dict[str, int]:
    pos = {}
    for chave, nomes in COLUNAS.items():
        for n in nomes:
            if n in cabecalho:
                pos[chave] = cabecalho.index(n)
                break
    if "municipio" not in pos or not ({"vacina", "sigla"} & pos.keys()):
        raise SystemExit(
            "Colunas de município de residência ou de vacina não encontradas. Cabeçalho do arquivo:\n"
            + ", ".join(cabecalho)
        )
    return pos


def agregar(cabecalho: list[str], leitor, limite: int | None = None) -> dict:
    """{'municipios': {cód6: [doses, 4 faixas..., grupos...]}, ...} de um mês."""
    pos = posicoes(cabecalho)
    iv, isg, iid, ist, imu = (pos.get(k) for k in ("vacina", "sigla", "idade", "status", "municipio"))
    iap = pos.get("apagado")
    largura = 1 + len(FAIXAS) + len(NOMES_GRUPOS)
    por_mun: dict[str, list[int]] = {}
    grupo_cache: dict[tuple[str, str], int] = {}
    nomes = Counter()
    status_fora = Counter()
    sem_mun = apagados = lidas = 0
    for lidas, lin in enumerate(leitor, 1):
        if limite and lidas > limite:
            lidas -= 1
            break
        if len(lin) <= imu:
            continue
        if iap is not None and iap < len(lin) and lin[iap].strip():
            apagados += 1
            continue
        if ist is not None and ist < len(lin):
            s = lin[ist].strip().lower()
            if s and s != "final":
                status_fora[s] += 1
                continue
        cod = codigo6(lin[imu])
        if cod is None:
            sem_mun += 1
            continue
        nome = lin[iv] if iv is not None and iv < len(lin) else ""
        sigla = lin[isg] if isg is not None and isg < len(lin) else ""
        chave = (nome, sigla)
        g = grupo_cache.get(chave)
        if g is None:
            g = grupo_cache[chave] = grupo_da_vacina(nome, sigla)
        nomes[chave] += 1
        conta = por_mun.get(cod)
        if conta is None:
            conta = por_mun[cod] = [0] * largura
        conta[0] += 1
        if iid is not None and iid < len(lin):
            f = faixa_da_idade(lin[iid])
            if f is not None:
                conta[1 + f] += 1
        conta[1 + len(FAIXAS) + g] += 1
        if lidas % 5_000_000 == 0:
            log.info("  %d milhões de linhas", lidas // 1_000_000)
    outras = [[f"{n} {s}".strip(), q] for (n, s), q in nomes.most_common() if grupo_cache[(n, s)] == len(GRUPOS)]
    return {
        "grupos": NOMES_GRUPOS,
        "faixas": FAIXAS,
        "linhas": lidas,
        "sem_municipio": sem_mun,
        "apagados": apagados,
        "status_fora": dict(status_fora),
        "outras_vacinas": outras[:40],
        "vacinas": [[f"{n} {s}".strip(), NOMES_GRUPOS[grupo_cache[(n, s)]], q] for (n, s), q in nomes.most_common(80)],
        "municipios": por_mun,
    }


def mes_agregado(ano: int, mes: int, manter_zip: bool = False) -> dict | None:
    """Agregado do mês, do cache ou baixando o arquivo. None se o mês ainda não foi publicado."""
    rotulo = f"{ano}-{mes:02d}"
    arq = CACHE / f"{rotulo}.json"
    if arq.exists():
        d = json.loads(arq.read_text(encoding="utf-8"))
        if d.get("grupos") == NOMES_GRUPOS:
            return d
        log.info("%s: grupos de vacina mudaram desde o cache; lendo o arquivo de novo", rotulo)
    url = url_do_mes(ano, mes)
    if not url:
        return None
    log.info("%s: baixando %s", rotulo, url)
    zp = baixar(url, BRUTOS / f"{rotulo}{Path(urllib.parse.urlsplit(url).path).suffix or '.zip'}")
    log.info("%s: lendo %s", rotulo, zp.name)
    cab, leitor = linhas_do_zip(zp)
    d = {"mes": rotulo, "url": url} | agregar(cab, leitor)
    CACHE.mkdir(parents=True, exist_ok=True)
    arq.write_text(json.dumps(d, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    if not manter_zip:
        zp.unlink(missing_ok=True)
    log.info("%s: %d doses, %d sem município de residência", rotulo, d["linhas"], d["sem_municipio"])
    return d


# ---------------------------------------------------------------- montagem
def _bloco(conta: list[int], pop: int | None, top: int | None = None) -> dict:
    nf = len(FAIXAS)
    vac = sorted(
        ([NOMES_GRUPOS[i], q] for i, q in enumerate(conta[1 + nf :]) if q), key=lambda x: (x[0] == OUTRAS, -x[1])
    )
    return {
        "doses": conta[0],
        "por100": round(100 * conta[0] / pop, 1) if pop and conta[0] else None,
        "idades": conta[1 : 1 + nf],
        "vacinas": vac[:top] if top else vac,
    }


def montar(
    meses: list[dict], censo: dict[str, tuple[str, str, str]], pop: dict[str, int]
) -> tuple[dict, dict[str, dict], list[str]]:
    """(resumo, {UF: municípios}, códigos sem par no Censo) a partir dos agregados mensais."""
    meses = sorted(meses, key=lambda d: d["mes"])
    largura = 1 + len(FAIXAS) + len(NOMES_GRUPOS)
    soma: dict[str, list[int]] = {}
    serie: dict[str, dict[str, int]] = {}
    sem_par = set()
    for d in meses:
        for cod6, conta in d["municipios"].items():
            if cod6 not in censo:
                sem_par.add(cod6)
                continue
            uf = censo[cod6][2]
            for lugar in (cod6, uf, "BR"):
                alvo = soma.setdefault(lugar, [0] * largura)
                for i, v in enumerate(conta):
                    alvo[i] += v
            for lugar in (uf, "BR"):
                s = serie.setdefault(lugar, {})
                s[d["mes"]] = s.get(d["mes"], 0) + conta[0]

    pop_uf: dict[str, int] = {}
    for cod7, _nome, uf in censo.values():
        pop_uf[uf] = pop_uf.get(uf, 0) + pop.get(cod7, 0)

    def com_serie(lugar: str, p: int | None) -> dict:
        return _bloco(soma[lugar], p) | {"serie": [[m, serie[lugar].get(m, 0)] for m in (d["mes"] for d in meses)]}

    detalhe: dict[str, dict] = {}
    de, ate = meses[0]["mes"], meses[-1]["mes"]
    for cod6, (cod7, nome, uf) in censo.items():
        if cod6 not in soma:
            continue
        linha = {"codigo": cod7, "nome": nome} | _bloco(soma[cod6], pop.get(cod7), top=10)
        detalhe.setdefault(uf, {"uf": uf, "de": de, "ate": ate, "municipios": []})["municipios"].append(linha)
    for d in detalhe.values():
        d["municipios"].sort(key=lambda x: x["nome"])

    resumo = {
        "fonte": "Ministério da Saúde, SI-PNI (doses aplicadas registradas na RNDS), OpenDataSUS",
        "de": de,
        "ate": ate,
        "meses": len(meses),
        "faixas": FAIXAS,
        "brasil": com_serie("BR", sum(pop.values()) or None),
        "ufs": {uf: com_serie(uf, pop_uf.get(uf) or None) for uf in sorted(detalhe)},
    }
    return resumo, detalhe, sorted(sem_par)


def teste(n: int = 300_000) -> None:
    """Lê o começo do mês publicado mais recente e mostra colunas, nomes de vacina e grupos (não grava nada)."""
    for ano, mes in meses_recentes(dt.date.today(), 6):
        url = url_do_mes(ano, mes)
        if not url:
            print(f"{ano}-{mes:02d}: não publicado")
            continue
        print(f"{ano}-{mes:02d}: {url}")
        zp = baixar(url, BRUTOS / f"{ano}-{mes:02d}.zip")
        cab, leitor = linhas_do_zip(zp)
        print("Colunas:", ", ".join(cab))
        print("Usadas:", {k: cab[v] for k, v in posicoes(cab).items()})
        d = agregar(cab, leitor, limite=n)
        print(f"{d['linhas']} linhas lidas; sem município de residência: {d['sem_municipio']}")
        print(f"Apagados da RNDS: {d['apagados']}; fora do status final: {d['status_fora']}")
        print("Vacinas mais aplicadas (nome no arquivo -> grupo no site):")
        for nome, grupo, q in d["vacinas"][:40]:
            print(f"  {q:>8}  {nome}  ->  {grupo}")
        print("O .zip ficou em", zp, "(o coletor completo reaproveita e apaga depois)")
        return
    raise SystemExit("Nenhum mês dos últimos 6 encontrado (portal fora do ar?)")


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--teste", action="store_true", help="só lê o começo de um mês e mostra as colunas")
    ap.add_argument("--manter-zip", action="store_true", help="não apaga os .zip depois de ler")
    args = ap.parse_args()
    if args.teste:
        teste()
        sys.exit()

    from dadofacil.coletores.cnes_ubs import municipios_censo
    from dadofacil.coletores.seguranca_publica import _pop_municipios

    censo = municipios_censo()
    if not censo:
        raise SystemExit("Rode antes o coletor do Censo (python -m dadofacil.coletores.ibge_saneamento)")

    # do mês mais recente para trás: pula os ainda não publicados e para nos 12 seguidos
    meses: list[dict] = []
    for ano, mes in meses_recentes(dt.date.today(), MESES + 6):
        d = mes_agregado(ano, mes, args.manter_zip)
        if d is None:
            if meses:
                raise SystemExit(f"{ano}-{mes:02d} não encontrado no meio da série; tente de novo mais tarde")
            log.info("%d-%02d ainda não publicado", ano, mes)
            continue
        meses.append(d)
        if len(meses) == MESES:
            break
    if len(meses) < MESES:
        raise SystemExit(f"Só {len(meses)} meses encontrados")

    resumo, detalhe, sem_par = montar(meses, censo, _pop_municipios())
    if sem_par:
        log.warning("%d códigos sem município no Censo: %s", len(sem_par), ", ".join(sem_par[:10]))
    outras = Counter()
    for d in meses:
        outras.update({n: q for n, q in d["outras_vacinas"]})
    if outras:
        log.info("Mais frequentes em 'Outras vacinas': %s", "; ".join(f"{n} ({q})" for n, q in outras.most_common(12)))
    pasta = config.PUBLICADO_DIR / "vacinacao"
    (pasta / "uf").mkdir(parents=True, exist_ok=True)
    gravar = lambda p, d: p.write_text(json.dumps(d, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")  # noqa: E731
    gravar(pasta / "resumo.json", resumo)
    for uf, d in detalhe.items():
        gravar(pasta / "uf" / f"{uf}.json", d)
    br, ro = resumo["brasil"], resumo["ufs"].get("RO", {})
    print(f"De {resumo['de']} a {resumo['ate']}")
    print(f"Brasil: {br['doses']} doses, {br['por100']} por 100 moradores; vacinas: {br['vacinas'][:5]}")
    print(f"Rondônia: {ro.get('doses')} doses, {ro.get('por100')} por 100")
    pv = next((m for m in detalhe.get("RO", {}).get("municipios", []) if m["codigo"] == "1100205"), None)
    print(f"Porto Velho: {pv}")
    print(f"Gravado em {pasta}")
