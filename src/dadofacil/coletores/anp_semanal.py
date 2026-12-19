"""Séries longas para o Laboratório da gasolina: preço semanal por estado (ANP) e petróleo Brent.

- Gasolina: planilha da Série Histórica do Levantamento de Preços da ANP, com o preço médio de revenda de
  cada estado, semana a semana, desde 30/12/2012. A ANP sobrescreve o mesmo arquivo toda semana (~12 MB):
  https://www.gov.br/anp/pt-br/assuntos/precos-e-defesa-da-concorrencia/precos/precos-revenda-e-de-distribuicao-combustiveis/shlp/semanal/semanal-estados-desde-2013.xlsx
  O cabeçalho da tabela fica depois de várias linhas de avisos; o coletor procura a linha "DATA INICIAL".
- Brent: preço diário do barril (US$) da EIA (agência de energia dos EUA), espelhado em CSV pelo projeto
  datasets/oil-prices no GitHub, que atualiza sozinho: https://github.com/datasets/oil-prices

Só a gasolina comum é guardada, em data/cache/combustiveis/semanal_gasolina.csv.gz (semana, uf, preço,
postos). O Brent fica em data/cache/combustiveis/brent.csv.gz. Se o download falhar, o cache anterior
continua valendo e o modelo usa o que tiver.
"""

from __future__ import annotations

import io
import logging
import unicodedata

import pandas as pd

from dadofacil import config
from dadofacil.http import abrir

log = logging.getLogger(__name__)

URL_SEMANAL = (
    "https://www.gov.br/anp/pt-br/assuntos/precos-e-defesa-da-concorrencia/precos/"
    "precos-revenda-e-de-distribuicao-combustiveis/shlp/semanal/semanal-estados-desde-2013.xlsx"
)
URL_BRENT = "https://raw.githubusercontent.com/datasets/oil-prices/main/data/brent-daily.csv"
BRENT_DESDE = "2012-01-01"
PRODUTO = "GASOLINA COMUM"
COLUNAS_SEMANAL = ["semana", "uf", "preco", "postos"]
COLUNAS_BRENT = ["data", "valor"]

UFS = {
    "ACRE": "AC", "ALAGOAS": "AL", "AMAPA": "AP", "AMAZONAS": "AM", "BAHIA": "BA", "CEARA": "CE",
    "DISTRITO FEDERAL": "DF", "ESPIRITO SANTO": "ES", "GOIAS": "GO", "MARANHAO": "MA", "MATO GROSSO": "MT",
    "MATO GROSSO DO SUL": "MS", "MINAS GERAIS": "MG", "PARA": "PA", "PARAIBA": "PB", "PARANA": "PR",
    "PERNAMBUCO": "PE", "PIAUI": "PI", "RIO DE JANEIRO": "RJ", "RIO GRANDE DO NORTE": "RN",
    "RIO GRANDE DO SUL": "RS", "RONDONIA": "RO", "RORAIMA": "RR", "SANTA CATARINA": "SC", "SAO PAULO": "SP",
    "SERGIPE": "SE", "TOCANTINS": "TO",
}  # fmt: skip


def _sem_acento(texto: str) -> str:
    return unicodedata.normalize("NFKD", str(texto)).encode("ascii", "ignore").decode().upper().strip()


def _pasta():
    pasta = config.CACHE_DIR / "combustiveis"
    pasta.mkdir(parents=True, exist_ok=True)
    return pasta


def ler_semanal(conteudo: bytes) -> pd.DataFrame:
    """Planilha da ANP -> uma linha por semana e estado com o preço médio da gasolina comum."""
    bruto = pd.read_excel(io.BytesIO(conteudo), header=None, dtype=object)
    inicio = bruto.index[bruto.iloc[:, 0].astype(str).str.strip().str.upper().eq("DATA INICIAL")]
    if not len(inicio):
        raise ValueError("Planilha da ANP sem a linha de cabeçalho 'DATA INICIAL'")
    tabela = bruto.iloc[inicio[0] + 1 :].copy()
    tabela.columns = [_sem_acento(c) for c in bruto.iloc[inicio[0]]]
    tabela = tabela[tabela["PRODUTO"].map(_sem_acento).eq(PRODUTO)]
    saida = pd.DataFrame(
        {
            "semana": pd.to_datetime(tabela["DATA INICIAL"], errors="coerce", dayfirst=True),
            "uf": tabela["ESTADO"].map(_sem_acento).map(UFS),
            "preco": pd.to_numeric(tabela["PRECO MEDIO REVENDA"], errors="coerce"),
            "postos": pd.to_numeric(tabela["NUMERO DE POSTOS PESQUISADOS"], errors="coerce"),
        }
    ).dropna(subset=["semana", "uf", "preco"])
    saida = saida[saida["preco"].between(1, 15)]
    saida["semana"] = saida["semana"].dt.strftime("%Y-%m-%d")
    saida["postos"] = saida["postos"].fillna(0).astype(int)
    return saida.drop_duplicates(["semana", "uf"], keep="last").sort_values(["semana", "uf"]).reset_index(drop=True)


def ler_brent(conteudo: bytes) -> pd.DataFrame:
    df = pd.read_csv(io.BytesIO(conteudo))
    df.columns = [c.strip().lower() for c in df.columns]
    saida = pd.DataFrame(
        {"data": pd.to_datetime(df["date"], errors="coerce"), "valor": pd.to_numeric(df["price"], errors="coerce")}
    ).dropna()
    saida = saida[(saida["data"] >= BRENT_DESDE) & (saida["valor"] > 0)]
    saida["data"] = saida["data"].dt.strftime("%Y-%m-%d")
    return saida.drop_duplicates("data").sort_values("data").reset_index(drop=True)


def atualizar() -> None:
    """Baixa as duas séries; cada uma que falhar mantém o cache anterior (só um aviso no log)."""
    pasta = _pasta()
    try:
        conteudo = abrir(URL_SEMANAL, timeout=300)
        if not conteudo.startswith(b"PK"):  # xlsx é um zip; outra coisa é página de erro
            raise ValueError("a ANP não devolveu a planilha (mudou o endereço?)")
        semanal = ler_semanal(conteudo)
        semanal.to_csv(pasta / "semanal_gasolina.csv.gz", index=False, compression="gzip")
        log.info("ANP semanal: %d linhas, até %s", len(semanal), semanal["semana"].max())
    except Exception as e:  # noqa: BLE001 - o Laboratório usa o cache anterior
        log.warning("ANP semanal não atualizada: %s", e)
    try:
        brent = ler_brent(abrir(URL_BRENT, timeout=120))
        brent.to_csv(pasta / "brent.csv.gz", index=False, compression="gzip")
        log.info("Brent: %d dias, até %s", len(brent), brent["data"].max())
    except Exception as e:  # noqa: BLE001
        log.warning("Brent não atualizado: %s", e)


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    atualizar()
