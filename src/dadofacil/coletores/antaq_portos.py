"""Portos e transporte pelos rios: carga movimentada por porto, estado e mês (ANTAQ, Estatístico Aquaviário).

A ANTAQ publica a base do Estatístico Aquaviário em um arquivo .zip por ano, com uma tabela de
atracações (porto, estado, datas) e uma de cargas (mercadoria, tipo de navegação, sentido, peso).
Os arquivos são grandes (centenas de MB por ano), então este coletor fica fora da atualização
semanal: roda no computador e grava o resultado pronto para o site em web/public/dados/portos/.

    python -m dadofacil.coletores.antaq_portos

Contas, como no Estatístico Aquaviário:
- movimentação = soma do peso bruto das cargas operadas (FlagMCOperacaoCarga = 1) e autorizadas
  (FlagAutorizacao = S), no porto ou terminal onde a carga foi embarcada ou desembarcada;
- o mês é o da desatracação do navio ou da balsa;
- tipo de navegação: vias interiores (rios), cabotagem (costa do Brasil), longo curso (exterior).
Os anos já fechados ficam guardados em data/cache/antaq; o ano corrente e o anterior são
baixados de novo a cada execução, porque a ANTAQ ainda corrige esses meses.
"""

from __future__ import annotations

import datetime as dt
import json
import logging
import re
import shutil
import unicodedata
import urllib.error
import urllib.request
import zipfile
from pathlib import Path

import duckdb
import pandas as pd

from dadofacil import config
from dadofacil.http import NAVEGADOR

log = logging.getLogger(__name__)

# endereço novo desde 2026 (web3.antaq.gov.br saiu do ar); o servidor só entrega os arquivos a pedidos
# que parecem vir do navegador, a partir da página de download do painel
BASE = "https://estatistica.antaq.gov.br/ea/txt/"
PAGINA_DOWNLOAD = "https://estatistica.antaq.gov.br/ea/sense/download.html"
# o painel ficou fora do ar em 2026; o endereço antigo fica como segunda tentativa
BASES = [BASE, "https://web3.antaq.gov.br/ea/txt/"]
ANO_INICIO = 2019
# .zip baixado à mão (painel Aquarela da ANTAQ, aba "Base de Dados") há menos que isto é usado sem tentar baixar
DIAS_ZIP_RECENTE = 7
TOP_PORTOS = 12
TOP_MERCADORIAS = 8
MIN_COMPLETO = 0.6  # um mês com menos de 60% do mesmo mês do ano anterior ainda está sendo declarado

# nome lógico: nomes possíveis da coluna, já sem acento, espaço e pontuação
COLUNAS = {
    "atracacao": {
        "id": ["idatracacao"],
        "sguf": ["sguf", "siglauf"],
        "uf": ["uf"],
        "porto": ["portoatracacao", "instalacaoportuaria", "nomeinstalacao"],
        "complexo": ["complexoportuario"],
        "municipio": ["municipio"],
        "desatracacao": ["datadesatracacao"],
        "ano": ["ano"],
        "mes": ["mes"],
    },
    "carga": {
        "id": ["idatracacao"],
        "mercadoria": ["cdmercadoria"],
        "navegacao": ["tiponavegacao", "tipodenavegacao"],
        "sentido": ["sentido"],
        "peso": ["vlpesocargabruta", "pesocargabruta"],
        "operacao": ["flagmcoperacaocarga"],
        "autorizacao": ["flagautorizacao"],
    },
}
OBRIGATORIAS = {"atracacao": ["id", "porto"], "carga": ["id", "peso"]}

ESTADOS = {
    "acre": "AC", "alagoas": "AL", "amapa": "AP", "amazonas": "AM", "bahia": "BA", "ceara": "CE",
    "distritofederal": "DF", "espiritosanto": "ES", "goias": "GO", "maranhao": "MA", "matogrosso": "MT",
    "matogrossodosul": "MS", "minasgerais": "MG", "para": "PA", "paraiba": "PB", "parana": "PR",
    "pernambuco": "PE", "piaui": "PI", "riodejaneiro": "RJ", "riograndedonorte": "RN",
    "riograndedosul": "RS", "rondonia": "RO", "roraima": "RR", "santacatarina": "SC", "saopaulo": "SP",
    "sergipe": "SE", "tocantins": "TO",
}  # fmt: skip

# nomes das mercadorias mais comuns (código NCM de 4 dígitos); as outras usam o capítulo
MERCADORIAS = {
    "1201": "Soja", "1005": "Milho", "1001": "Trigo", "1006": "Arroz", "2304": "Farelo de soja",
    "1507": "Óleo de soja", "1701": "Açúcar", "0901": "Café", "5201": "Algodão",
    "2710": "Combustíveis (derivados de petróleo)", "2709": "Petróleo", "2711": "Gás",
    "2207": "Etanol", "2601": "Minério de ferro", "2606": "Bauxita", "2603": "Minério de cobre",
    "2701": "Carvão mineral", "2713": "Coque de petróleo", "2523": "Cimento", "2517": "Pedra e brita",
    "2505": "Areia", "3102": "Adubos e fertilizantes", "3103": "Adubos e fertilizantes",
    "3104": "Adubos e fertilizantes", "3105": "Adubos e fertilizantes", "2510": "Adubos e fertilizantes",
    "4703": "Celulose", "4401": "Lenha e cavacos de madeira", "4403": "Madeira", "4407": "Madeira",
    "7207": "Aço", "7208": "Aço", "7601": "Alumínio", "2818": "Alumina", "0202": "Carne bovina",
    "0207": "Carne de frango", "8703": "Veículos",
}  # fmt: skip
CAPITULOS = {
    "01": "Animais vivos", "02": "Carnes", "03": "Peixes", "04": "Leite e ovos", "07": "Legumes",
    "08": "Frutas", "10": "Cereais", "11": "Farinhas", "12": "Grãos e sementes", "15": "Óleos",
    "17": "Açúcar", "20": "Conservas", "22": "Bebidas", "23": "Rações e farelos", "25": "Sal, pedras e cimento",
    "26": "Minérios", "27": "Combustíveis e derivados de petróleo", "28": "Produtos químicos",
    "29": "Produtos químicos", "31": "Adubos e fertilizantes", "38": "Produtos químicos",
    "39": "Plásticos", "40": "Borracha", "44": "Madeira", "47": "Celulose", "48": "Papel",
    "68": "Pedras trabalhadas", "72": "Ferro e aço", "73": "Obras de ferro e aço", "76": "Alumínio",
    "84": "Máquinas", "85": "Aparelhos elétricos", "87": "Veículos", "89": "Embarcações",
}  # fmt: skip
NAVEGACAO = {"interior": "interior", "cabotagem": "cabotagem", "longo": "longo_curso"}
MESES = {m: i for i, m in enumerate("jan fev mar abr mai jun jul ago set out nov dez".split(), 1)}


def _norm(texto: object) -> str:
    if not isinstance(texto, str):  # célula vazia vem do pandas como NaN (float)
        return ""
    sem = unicodedata.normalize("NFKD", texto).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]", "", sem)


def achar_colunas(colunas: list[str], tabela: str) -> dict[str, str]:
    """{nome lógico: nome real da coluna}; erro com a lista de colunas se faltar uma obrigatória."""
    por_norm = {_norm(c): c for c in colunas}
    achadas = {}
    for logico, opcoes in COLUNAS[tabela].items():
        for o in opcoes:
            if o in por_norm:
                achadas[logico] = por_norm[o]
                break
    faltam = [c for c in OBRIGATORIAS[tabela] if c not in achadas]
    if tabela == "atracacao" and "sguf" not in achadas and "uf" not in achadas:
        faltam.append("UF")
    if faltam:
        raise ValueError(f"Tabela {tabela}: não achei as colunas {faltam}. Colunas do arquivo: {colunas}")
    if tabela == "atracacao" and "desatracacao" not in achadas and not {"ano", "mes"} <= set(achadas):
        raise ValueError(f"Tabela {tabela}: sem data de desatracação nem ano/mês. Colunas do arquivo: {colunas}")
    return achadas


def nome_mercadoria(codigo: str | None, nomes: dict[str, str] | None = None) -> str:
    c = (codigo or "").strip()
    if nomes and c in nomes:
        return nomes[c]
    if c[:4] in MERCADORIAS:
        return MERCADORIAS[c[:4]]
    if c and not c[0].isdigit():
        return "Contêineres e outras cargas"
    return CAPITULOS.get(c[:2].zfill(2) if c else "", "Outras mercadorias")


def sigla_uf(valor: str | None) -> str | None:
    v = (valor or "").strip()
    if re.fullmatch(r"[A-Z]{2}", v):
        return v
    return ESTADOS.get(_norm(v))


def tipo_navegacao(valor: str | None) -> str:
    v = _norm(valor or "")
    return next((t for chave, t in NAVEGACAO.items() if chave in v), "outros")


def sentido(valor: str | None) -> str | None:
    v = _norm(valor or "")
    return "desembarque" if v.startswith("desemb") else "embarque" if v.startswith("emb") else None


# ---------- leitura de um ano ----------
def _q(nome: str) -> str:
    return '"' + nome.replace('"', '""') + '"'


def _utf8(arquivo: Path) -> Path:
    """O DuckDB lê UTF-8; se o arquivo vier em latin-1, converte uma vez, aos pedaços."""
    with open(arquivo, "rb") as f:
        amostra = f.read(1 << 20)
    try:
        amostra.decode("utf-8")
        return arquivo
    except UnicodeDecodeError as e:
        if e.start > len(amostra) - 4:  # caractere cortado no fim da amostra
            return arquivo
    destino = arquivo.with_suffix(".utf8.txt")
    with open(arquivo, encoding="latin-1") as ent, open(destino, "w", encoding="utf-8") as sai:
        shutil.copyfileobj(ent, sai, 1 << 20)
    return destino


def _ler(con: duckdb.DuckDBPyConnection, arquivo: Path, nome: str) -> list[str]:
    caminho = str(_utf8(arquivo)).replace("'", "''")
    con.execute(
        f"create or replace view {nome} as select * from "
        f"read_csv('{caminho}', delim=';', header=true, all_varchar=true, quote='\"')"
    )
    return [d[0] for d in con.execute(f"select * from {nome} limit 0").description]


def ler_ano(atracacao: Path, carga: Path) -> pd.DataFrame:
    """Uma linha por porto, mês, mercadoria, navegação e sentido, com as toneladas."""
    con = duckdb.connect()
    ca = achar_colunas(_ler(con, atracacao, "atr"), "atracacao")
    cc = achar_colunas(_ler(con, carga, "car"), "carga")

    peso = f"c.{_q(cc['peso'])}"
    decimal_virgula = f"replace(replace({peso}, '.', ''), ',', '.')"
    num = f"try_cast(case when contains({peso}, ',') then {decimal_virgula} else {peso} end as double)"
    filtros = ["true"]
    if "operacao" in cc:
        filtros.append(f"trim(c.{_q(cc['operacao'])}) = '1'")
    if "autorizacao" in cc:
        filtros.append(f"upper(trim(c.{_q(cc['autorizacao'])})) = 'S'")
    datas = []
    if "desatracacao" in ca:
        formatos = "['%d/%m/%Y %H:%M:%S', '%d/%m/%Y %H:%M', '%d/%m/%Y', '%Y-%m-%d %H:%M:%S', '%Y-%m-%d']"
        datas.append(f"strftime(try_strptime(trim(a.{_q(ca['desatracacao'])}), {formatos}), '%Y-%m')")
    if "ano" in ca and "mes" in ca:
        mes = f"lower(trim(a.{_q(ca['mes'])}))"
        casos = " ".join(f"when left({mes}, 3) = '{m}' then {i}" for m, i in MESES.items())
        numero = f"coalesce(try_cast({mes} as int), case {casos} end)"
        datas.append(f"a.{_q(ca['ano'])} || '-' || lpad(cast({numero} as varchar), 2, '0')")
    uf = " , ".join(f"a.{_q(ca[k])}" for k in ("sguf", "uf") if k in ca)
    porto = f"a.{_q(ca['porto'])}"
    opcional = lambda t, k: f"c.{_q(t[k])}" if k in t else "null"  # noqa: E731
    sql = f"""
        select coalesce({uf}) as uf_bruto, {porto} as porto,
               {f"a.{_q(ca['municipio'])}" if "municipio" in ca else "null"} as municipio,
               coalesce({", ".join(datas)}) as mes,
               {opcional(cc, "mercadoria")} as mercadoria, {opcional(cc, "navegacao")} as navegacao,
               {opcional(cc, "sentido")} as sentido, sum({num}) as t
        from car c join atr a on c.{_q(cc["id"])} = a.{_q(ca["id"])}
        where {" and ".join(filtros)}
        group by all
    """
    df = con.execute(sql).df()
    con.close()
    df = df[df["t"].fillna(0) > 0].copy()
    df["uf"] = df["uf_bruto"].map(sigla_uf)
    df["navegacao"] = df["navegacao"].map(tipo_navegacao)
    df["sentido"] = df["sentido"].map(sentido)
    df["porto"] = df["porto"].fillna("").str.strip()
    return df.drop(columns="uf_bruto")[df["mes"].notna() & df["uf"].notna()]


# ---------- download ----------
def _baixar(url: str, destino: Path) -> None:
    pedido = urllib.request.Request(url, headers={"User-Agent": NAVEGADOR, "Referer": PAGINA_DOWNLOAD})
    parcial = destino.with_suffix(".parcial")
    with urllib.request.urlopen(pedido, timeout=600) as r, open(parcial, "wb") as f:
        shutil.copyfileobj(r, f, 1 << 20)
    with open(parcial, "rb") as f:
        inicio = f.read(512)
    if not inicio.startswith(b"PK"):  # todo .zip começa com "PK"; senão veio uma página no lugar do arquivo
        parcial.unlink(missing_ok=True)
        titulo = re.search(rb"<title[^>]*>([^<]+)", inicio)
        aviso = titulo.group(1).decode("utf-8", "ignore").strip() if titulo else "resposta que não é zip"
        raise SystemExit(f"A ANTAQ não entregou {url.rsplit('/', 1)[-1]}: {aviso}. Tente de novo mais tarde.")
    parcial.replace(destino)


def _obter(ano: int, zipado: Path) -> None:
    """Baixa <ano>.zip do primeiro endereço que entregar. Se nenhum entregar e já houver um .zip desse ano em
    data/cache/antaq (de uma execução anterior ou baixado pelo navegador), segue com ele."""
    erros = []
    for base in BASES:
        try:
            log.info("Baixando %s%d.zip (pode demorar)", base, ano)
            _baixar(f"{base}{ano}.zip", zipado)
            return
        except urllib.error.HTTPError as e:
            if e.code == 404 and base == BASES[0]:
                raise  # o ano ainda não foi publicado
            erros.append(f"{base}: HTTP {e.code}")
        except SystemExit as e:  # veio uma página no lugar do .zip (painel fora do ar)
            erros.append(str(e))
        except (urllib.error.URLError, TimeoutError, OSError) as e:
            erros.append(f"{base}: {e}")
    if zipado.exists():
        log.warning(
            "%d: a ANTAQ não entregou o arquivo (%s); uso o %s que já estava guardado", ano, "; ".join(erros), zipado
        )
        return
    raise SystemExit(
        f"A ANTAQ não entregou {ano}.zip em nenhum endereço ({'; '.join(erros)}).\n"
        f'Baixe pelo navegador (painel Aquarela da ANTAQ, aba "Base de Dados", ou {PAGINA_DOWNLOAD}), '
        f"salve como {zipado} "
        "e rode de novo. Senão, tente outro dia."
    )


def _arquivo(nomes: list[str], fim: str) -> str | None:
    """Acha no .zip a tabela principal ("2024Carga.txt", não "2024Carga_Conteinerizada.txt")."""
    return next((n for n in nomes if re.search(r"\d{4}" + fim + "$", _norm(Path(n).name))), None)


def processar_ano(ano: int, pasta: Path, refazer: bool) -> pd.DataFrame | None:
    cache = pasta / f"{ano}.pkl"  # pickle: o pandas grava sem depender do pyarrow
    if cache.exists() and not refazer:
        return pd.read_pickle(cache)
    zipado = pasta / f"{ano}.zip"
    try:
        idade = dt.datetime.now().timestamp() - zipado.stat().st_mtime if zipado.exists() else None
        recente = idade is not None and idade < DIAS_ZIP_RECENTE * 86400
        if recente:
            log.info("%d: uso o %s baixado há menos de %d dias", ano, zipado.name, DIAS_ZIP_RECENTE)
        elif refazer or not zipado.exists():
            _obter(ano, zipado)
    except urllib.error.HTTPError as e:
        if e.code == 404:
            log.info("%d ainda não publicado", ano)
            return None
        raise
    tmp = pasta / f"tmp{ano}"
    shutil.rmtree(tmp, ignore_errors=True)
    with zipfile.ZipFile(zipado) as z:
        nomes = z.namelist()
        atr, car = _arquivo(nomes, "atracacaotxt"), _arquivo(nomes, "cargatxt")
        if not atr or not car:
            raise ValueError(f"{ano}.zip sem as tabelas de atracação e carga. Arquivos: {nomes}")
        z.extract(atr, tmp)
        z.extract(car, tmp)
    try:
        df = ler_ano(tmp / atr, tmp / car)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    df.to_pickle(cache)
    log.info("%d: %.1f milhões de toneladas em %d portos", ano, df["t"].sum() / 1e6, df["porto"].nunique())
    return df


# ---------- resumo para o site ----------
def _ate_completo(mensal: pd.Series) -> str:
    """Último mês com dados completos (o mês mais recente costuma vir pela metade)."""
    meses = mensal.sort_index()
    while len(meses) > 13:
        um_ano_antes = meses.get(_mes_menos(str(meses.index[-1]), 12))  # compara com o mesmo mês: há safra e seca
        if not um_ano_antes or meses.iloc[-1] >= MIN_COMPLETO * um_ano_antes:
            break
        meses = meses.iloc[:-1]
    return str(meses.index[-1])


def _mes_menos(mes: str, n: int) -> str:
    a, m = map(int, mes.split("-"))
    total = a * 12 + m - 1 - n
    return f"{total // 12}-{total % 12 + 1:02d}"


def _por_mercadoria(df: pd.DataFrame) -> pd.Series:
    return df.groupby("nome_mercadoria")["t"].sum()


def _bloco(df: pd.DataFrame, ate: str, com_portos: bool) -> dict:
    de, de_ant = _mes_menos(ate, 11), _mes_menos(ate, 23)
    u12 = df[(df["mes"] >= de) & (df["mes"] <= ate)]
    a12 = df[(df["mes"] >= de_ant) & (df["mes"] < de)]
    t = lambda x: int(round(x["t"].sum()))  # noqa: E731
    inicio = f"{ANO_INICIO}-01"
    mensal = df[(df["mes"] >= inicio) & (df["mes"] <= ate)].groupby("mes")
    serie = [
        [m, int(round(g["t"].sum())), int(round(g.loc[g["navegacao"] == "interior", "t"].sum()))] for m, g in mensal
    ]
    merc = u12.groupby("nome_mercadoria")["t"].sum().sort_values(ascending=False)
    top = merc[merc.index != "Outras mercadorias"].head(TOP_MERCADORIAS)
    bloco = {
        "de": de,
        "ate": ate,
        "total": t(u12),
        "anterior": t(a12) if a12["mes"].nunique() == 12 else None,
        "navegacao": {k: t(u12[u12["navegacao"] == k]) for k in ("interior", "cabotagem", "longo_curso", "outros")},
        "embarque": t(u12[u12["sentido"] == "embarque"]),
        "desembarque": t(u12[u12["sentido"] == "desembarque"]),
        "mercadorias": [[n, int(round(v))] for n, v in top.items()],
        "serie": serie,
    }
    if com_portos:
        portos = []
        for nome, g in sorted(u12.groupby("porto"), key=lambda x: -x[1]["t"].sum())[:TOP_PORTOS]:
            todo = df[(df["porto"] == nome) & (df["mes"] >= inicio) & (df["mes"] <= ate)]
            ant = a12[a12["porto"] == nome]
            portos.append({
                "nome": nome,
                "municipio": (g["municipio"].dropna().mode().iloc[0] if g["municipio"].notna().any() else None),
                "total": t(g),
                "anterior": t(ant) if len(ant) else None,
                "interior": t(g[g["navegacao"] == "interior"]),
                "mercadorias": [[n, int(round(v))] for n, v in _por_mercadoria(g).nlargest(3).items()],
                "serie": [[m, int(round(x))] for m, x in todo.groupby("mes")["t"].sum().items()],
            })  # fmt: skip
        bloco["portos"] = portos
    return bloco


def montar(df: pd.DataFrame, nomes: dict[str, str] | None = None) -> tuple[dict, dict[str, dict]]:
    """(resumo do Brasil e dos estados, {UF: detalhe com portos})."""
    df = df.copy()
    df["nome_mercadoria"] = df["mercadoria"].map(lambda c: nome_mercadoria(c, nomes))
    ate = _ate_completo(df.groupby("mes")["t"].sum())
    ufs = {}
    for uf, g in df.groupby("uf"):
        ufs[uf] = {"uf": uf, **_bloco(g, ate, com_portos=True)}
    resumo = {
        "fonte": "ANTAQ, Estatístico Aquaviário",
        "ano_inicio": ANO_INICIO,
        "ate": ate,
        "brasil": _bloco(df, ate, com_portos=True),
        "ufs": {
            uf: {k: b[k] for k in ("total", "anterior", "navegacao")} | {"portos": len(b["portos"])}
            for uf, b in ufs.items()
        },
    }
    return resumo, ufs


def coletar(anos: list[int] | None = None) -> pd.DataFrame:
    pasta = config.CACHE_DIR / "antaq"
    pasta.mkdir(parents=True, exist_ok=True)
    hoje = dt.date.today()
    partes = []
    for ano in anos or range(ANO_INICIO - 1, hoje.year + 1):  # o ano anterior ao início dá a comparação
        df = processar_ano(ano, pasta, refazer=ano >= hoje.year - 1)
        if df is not None and len(df):
            partes.append(df)
    if not partes:
        raise RuntimeError("Nenhum ano da ANTAQ foi lido")
    return pd.concat(partes, ignore_index=True)


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    resumo, ufs = montar(coletar())
    pasta = config.PUBLICADO_DIR / "portos"
    (pasta / "uf").mkdir(parents=True, exist_ok=True)
    escrever = lambda p, d: p.write_text(json.dumps(d, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")  # noqa: E731
    escrever(pasta / "resumo.json", resumo)
    for uf, b in ufs.items():
        escrever(pasta / "uf" / f"{uf}.json", b)
    br, ro = resumo["brasil"], ufs.get("RO")
    print(f"Até {resumo['ate']}: Brasil {br['total'] / 1e6:.1f} milhões de t em 12 meses "
          f"({br['navegacao']['interior'] / 1e6:.1f} milhões pelos rios); {len(ufs)} estados")  # fmt: skip
    if ro:
        print(f"Rondônia: {ro['total'] / 1e6:.2f} milhões de t; portos: {[p['nome'] for p in ro['portos'][:3]]}; "
              f"mercadorias: {[m[0] for m in ro['mercadorias'][:3]]}")  # fmt: skip
    print(f"Gravado em {pasta}")
