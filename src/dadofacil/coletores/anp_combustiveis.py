"""Coletor de preços de combustíveis e gás de cozinha (ANP, Levantamento de Preços de Combustíveis).

A ANP publica, para cada mês, três arquivos com os preços coletados em cada posto/revenda:
gasolina e etanol, diesel e GNV, e GLP (botijão de 13 kg). Ficam na pasta
https://www.gov.br/anp/pt-br/centrais-de-conteudo/dados-abertos/arquivos/shpc/dsan/AAAA
e os nomes mudam de um mês para outro (ex.: 01-dados-abertos-precos-glp.csv,
02-cados-abertos-preco-gasolina-etanol.csv). Por isso o coletor lê a pasta e identifica cada arquivo
pelo número do mês no começo do nome e pelo produto no meio dele.

Cada mês baixado vira um resumo por UF, cidade e produto em data/cache/combustiveis/AAAAMM.csv.gz.
O mês mais recente também guarda os postos com menor preço de cada cidade e os postos com preço bem
acima do normal da cidade (veja acima_do_normal).
"""

from __future__ import annotations

import io
import logging
import re
import unicodedata
import urllib.parse
from datetime import date

import pandas as pd

from dadofacil import config
from dadofacil.coletores import anp_semanal
from dadofacil.http import abrir

log = logging.getLogger(__name__)

PASTA = "https://www.gov.br/anp/pt-br/centrais-de-conteudo/dados-abertos/arquivos/shpc/dsan/{ano}"
MESES = 13
GRUPOS = {"gasolina": "gasolina", "diesel": "diesel", "glp": "glp"}  # palavra no nome do arquivo -> grupo
# produto no arquivo (normalizado) -> produto no site
PRODUTOS = {"gasolina": "gasolina", "etanol": "etanol", "diesel_s10": "diesel", "glp": "glp"}
COLUNAS = ["mes", "uf", "municipio", "produto", "postos", "preco_medio", "preco_min"]
COLUNAS_POSTOS = ["mes", "uf", "municipio", "produto", "revenda", "bandeira", "endereco", "bairro", "data", "preco"]
COLUNAS_ACIMA = [*COLUNAS_POSTOS, "mediana"]
# "Bem acima do normal": pelo menos 3 desvios robustos acima da mediana da cidade E uma diferença que pesa no
# bolso (R$ 0,30 por litro ou R$ 10 no botijão). Só em cidades com pelo menos 5 postos pesquisados.
DESVIOS_ROBUSTOS = 3.0
DIFERENCA_MINIMA = {"glp": 10.0}
DIFERENCA_MINIMA_LITRO = 0.30
MIN_POSTOS_CIDADE = 5
MAX_ACIMA_POR_CIDADE = 5
POSTOS_POR_CIDADE = 3


def _norm(texto: str) -> str:
    t = unicodedata.normalize("NFKD", str(texto)).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "_", t).strip("_")


def _pasta_cache():
    pasta = config.CACHE_DIR / "combustiveis"
    pasta.mkdir(parents=True, exist_ok=True)
    return pasta


def listar_arquivos(html: str, ano: int) -> dict[tuple[int, str], str]:
    """{(mês, grupo): url} a partir da página da pasta do ano."""
    achados: dict[tuple[int, str], str] = {}
    for href in re.findall(r'href="([^"]+)"', html):
        if f"/dsan/{ano}/" not in href:
            continue
        url = re.sub(r"/(view|@@download/file)/?$", "", href.split("?")[0])
        nome = urllib.parse.unquote(url.rsplit("/", 1)[-1]).lower()
        m = re.match(r"(\d{2})", nome)
        grupo = next((g for chave, g in GRUPOS.items() if chave in nome), None)
        if m and grupo and 1 <= int(m.group(1)) <= 12:
            achados[(int(m.group(1)), grupo)] = url
    return achados


def descobrir(ano: int) -> dict[tuple[int, str], str]:
    achados: dict[tuple[int, str], str] = {}
    for inicio in (0, 20, 40):  # a listagem é paginada de 20 em 20
        try:
            html = abrir(f"{PASTA.format(ano=ano)}?b_start:int={inicio}").decode("utf-8", "ignore")
        except OSError as e:
            log.warning("Pasta da ANP %d indisponível: %s", ano, e)
            break
        novos = listar_arquivos(html, ano)
        if not novos.keys() - achados.keys():
            break
        achados |= novos
    return achados


def baixar(url: str) -> bytes:
    """O endereço do arquivo às vezes devolve a página de visualização: aí pede o download direto."""
    conteudo = abrir(url, timeout=300)
    if b"<html" in conteudo[:500].lower() or b"<!doctype" in conteudo[:500].lower():
        conteudo = abrir(f"{url}/@@download/file", timeout=300)
    return conteudo


def ler(conteudo: bytes) -> pd.DataFrame:
    for cod in ("utf-8-sig", "latin-1"):
        try:
            texto = conteudo.decode(cod)
            break
        except UnicodeDecodeError:
            continue
    df = pd.read_csv(io.StringIO(texto), sep=";", dtype=str, keep_default_na=False)
    df.columns = [_norm(c) for c in df.columns]
    return df


def preparar(df: pd.DataFrame) -> pd.DataFrame:
    """Linhas de coleta padronizadas: uf, município, produto do site, preço e dados do posto."""
    produto = df["produto"].map(_norm).map(PRODUTOS)
    preco = pd.to_numeric(df["valor_de_venda"].str.replace(".", "", regex=False).str.replace(",", "."), errors="coerce")
    endereco = (
        df.get("nome_da_rua", "").astype(str).str.strip() + ", " + df.get("numero_rua", "").astype(str)
    ).str.strip(", ")
    saida = pd.DataFrame(
        {
            "uf": df["estado_sigla"].str.strip().str.upper(),
            "municipio": df["municipio"].str.strip().str.upper(),
            "produto": produto,
            "preco": preco,
            "data": pd.to_datetime(df["data_da_coleta"], dayfirst=True, errors="coerce"),
            "revenda": df.get("revenda", "").astype(str).str.strip(),
            "bandeira": df.get("bandeira", "").astype(str).str.strip(),
            "endereco": endereco,
            "bairro": df.get("bairro", "").astype(str).str.strip(),
        }
    )
    # preços fora de faixas plausíveis são erro de digitação (R$/litro ou R$ por botijão de 13 kg)
    glp = saida["produto"].eq("glp")
    ok = saida["produto"].notna() & ((glp & saida["preco"].between(40, 300)) | (~glp & saida["preco"].between(2, 15)))
    return saida[ok]


def agregar(coletas: pd.DataFrame, mes: str) -> pd.DataFrame:
    g = coletas.groupby(["uf", "municipio", "produto"])["preco"]
    return (
        pd.DataFrame({"postos": g.size(), "preco_medio": g.mean().round(3), "preco_min": g.min()})
        .reset_index()
        .assign(mes=mes)[COLUNAS]
    )


def mais_baratos(coletas: pd.DataFrame, mes: str) -> pd.DataFrame:
    """Os postos com menor preço de cada cidade e produto (última coleta de cada posto no mês)."""
    ultimas = coletas.sort_values("data").drop_duplicates(
        ["uf", "municipio", "produto", "revenda", "endereco"], keep="last"
    )
    top = ultimas.sort_values("preco").groupby(["uf", "municipio", "produto"]).head(POSTOS_POR_CIDADE)
    top = top.assign(mes=mes, data=top["data"].dt.strftime("%Y-%m-%d"))
    return top[COLUNAS_POSTOS]


def acima_do_normal(coletas: pd.DataFrame, mes: str) -> pd.DataFrame:
    """Postos com preço bem acima do normal da cidade (detecção de valores fora do padrão).

    Usa a mediana e o desvio absoluto mediano (MAD), que não se deixam levar pelos próprios postos caros,
    ao contrário da média e do desvio padrão. Desvio robusto = 1,4826 × MAD (equivale ao desvio padrão
    quando os preços seguem uma curva normal). Se mais da metade dos postos tem o mesmo preço, o MAD é zero
    e vale só a diferença mínima em reais.
    """
    ultimas = coletas.sort_values("data").drop_duplicates(
        ["uf", "municipio", "produto", "revenda", "endereco"], keep="last"
    )
    grupos = ultimas.groupby(["uf", "municipio", "produto"])["preco"]
    ultimas = ultimas.assign(
        n=grupos.transform("size"),
        mediana=grupos.transform("median"),
        mad=grupos.transform(lambda p: (p - p.median()).abs().median()),
    )
    minimo = ultimas["produto"].map(DIFERENCA_MINIMA).fillna(DIFERENCA_MINIMA_LITRO)
    limite = ultimas["mediana"] + (DESVIOS_ROBUSTOS * 1.4826 * ultimas["mad"]).clip(lower=minimo)
    fora = ultimas[(ultimas["n"] >= MIN_POSTOS_CIDADE) & (ultimas["preco"] >= limite)]
    fora = fora.sort_values("preco", ascending=False).groupby(["uf", "municipio", "produto"]).head(MAX_ACIMA_POR_CIDADE)
    fora = fora.assign(mes=mes, data=fora["data"].dt.strftime("%Y-%m-%d"), mediana=fora["mediana"].round(3))
    return fora[COLUNAS_ACIMA]


def _mes_do_arquivo(caminho) -> str | None:
    """Mês (AAAA-MM) guardado num arquivo de postos; o mês vem como AAAAMM no nome dos arquivos de preço."""
    try:
        mes = pd.read_csv(caminho, dtype=str, nrows=1)["mes"]
    except (ValueError, KeyError, pd.errors.EmptyDataError):
        return None
    return mes.iat[0].replace("-", "") if len(mes) else None


def coletar(hoje: date | None = None) -> dict[str, pd.DataFrame]:
    hoje = hoje or date.today()
    pasta = _pasta_cache()
    disponiveis: dict[str, dict[str, str]] = {}
    for ano in (hoje.year - 1, hoje.year):
        for (mes, grupo), url in descobrir(ano).items():
            disponiveis.setdefault(f"{ano}{mes:02d}", {})[grupo] = url
    completos = sorted(m for m, g in disponiveis.items() if len(g) == len(GRUPOS))[-MESES:]
    if not completos and not list(pasta.glob("2*.csv.gz")):
        raise RuntimeError("Nenhum arquivo de preços encontrado na pasta da ANP")

    ultimo = completos[-1] if completos else None
    for mes in completos:
        destino = pasta / f"{mes}.csv.gz"
        destino_postos = pasta / "postos.csv.gz"
        destino_acima = pasta / "postos_acima.csv.gz"
        precisa_postos = mes == ultimo and not all(
            d.exists() and _mes_do_arquivo(d) == mes for d in (destino_postos, destino_acima)
        )
        if destino.exists() and not precisa_postos:
            continue
        partes = [preparar(ler(baixar(url))) for url in disponiveis[mes].values()]
        coletas = pd.concat(partes, ignore_index=True)
        rotulo = f"{mes[:4]}-{mes[4:]}"
        agregar(coletas, rotulo).to_csv(destino, index=False, compression="gzip")
        if mes == ultimo:
            mais_baratos(coletas, rotulo).to_csv(destino_postos, index=False, compression="gzip")
            acima_do_normal(coletas, rotulo).to_csv(destino_acima, index=False, compression="gzip")
        log.info("ANP %s: %d coletas", mes, len(coletas))

    # séries longas do Laboratório da gasolina (falha aqui não derruba o tema)
    anp_semanal.atualizar()

    arquivos = sorted(pasta.glob("2*.csv.gz"))[-MESES:]
    precos = pd.concat([pd.read_csv(a, dtype={"mes": str}) for a in arquivos], ignore_index=True)
    caminho_postos = pasta / "postos.csv.gz"
    postos = pd.read_csv(caminho_postos, dtype=str) if caminho_postos.exists() else pd.DataFrame(columns=COLUNAS_POSTOS)
    caminho_acima = pasta / "postos_acima.csv.gz"
    acima = pd.read_csv(caminho_acima, dtype=str) if caminho_acima.exists() else pd.DataFrame(columns=COLUNAS_ACIMA)
    return {"combustiveis": precos, "postos": postos, "postos_acima": acima}


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    dados = coletar()
    print("Meses:", sorted(dados["combustiveis"]["mes"].unique()))
