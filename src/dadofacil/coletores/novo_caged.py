"""Coletor do emprego formal: microdados do Novo Caged (Ministério do Trabalho e Emprego, PDET).

Os arquivos ficam no FTP ftp://ftp.mtps.gov.br/pdet/microdados/NOVO CAGED/AAAA/AAAAMM/, um conjunto
por mês publicado:
- CAGEDMOV: movimentações declaradas no prazo (o grosso dos dados, ~55 MB compactado);
- CAGEDFOR: declaradas fora do prazo, que corrigem meses anteriores;
- CAGEDEXC: exclusões (movimentações canceladas), que entram com sinal invertido.
Somar os três aproxima o número oficial "com ajustes".

Cada mês publicado é baixado uma vez e guardado já agregado em data/cache/emprego/AAAAMM.csv.gz
(competência x UF x município x grande setor), e o perfil (UF x sexo x cor ou raça) em
data/cache/emprego/perfil/AAAAMM.csv.gz. O FTP costuma responder só a partir do Brasil: se a
Action (que roda fora do país) não conseguir acessar, o coletor usa o que já está em cache. Para
alimentar o cache a partir de um computador no Brasil:

    python -m dadofacil.coletores.novo_caged      # baixa os meses que faltam
    git add data/cache/emprego && git commit -m "cache do Caged" && git push
"""

from __future__ import annotations

import ftplib
import json
import logging
import shutil
import tempfile
import unicodedata
from pathlib import Path

import pandas as pd

from dadofacil import config
from dadofacil.http import abrir

log = logging.getLogger(__name__)

HOST = "ftp.mtps.gov.br"
PASTA = "/pdet/microdados/NOVO CAGED"
MESES = 13
URL_MUNICIPIOS = "https://servicodados.ibge.gov.br/api/v1/localidades/municipios"

COLUNAS = [
    "competencia", "uf", "municipio", "grupamento", "admissoes", "desligamentos", "saldo", "salario_soma",
    "salario_n",
]  # fmt: skip
SINAL = {"MOV": 1, "FOR": 1, "EXC": -1}

# Perfil de quem foi contratado ou desligado: competência x UF x sexo x cor ou raça, com os códigos
# do jeito que vêm no arquivo (a tradução fica no dbt, para poder corrigir sem baixar tudo de novo)
CHAVES_PERFIL = ["competencia", "uf", "sexo", "racacor"]
COLUNAS_PERFIL = CHAVES_PERFIL + ["admissoes", "desligamentos", "saldo", "salario_soma", "salario_n"]

# seção da CNAE -> grande setor (mesmo agrupamento das publicações do Novo Caged)
GRUPAMENTO = {"A": "Agropecuária", "F": "Construção", "G": "Comércio"}
GRUPAMENTO.update(dict.fromkeys("BCDE", "Indústria"))
GRUPAMENTO.update(dict.fromkeys("HIJKLMNOPQRSTU", "Serviços"))

SALARIO_MIN, SALARIO_MAX = 500, 50_000  # fora disso, provável erro de digitação ou contrato atípico


def _pasta_cache() -> Path:
    pasta = config.CACHE_DIR / "emprego"
    pasta.mkdir(parents=True, exist_ok=True)
    return pasta


def _norm(nome: str) -> str:
    return unicodedata.normalize("NFKD", nome).encode("ascii", "ignore").decode().lower().strip()


def _conectar() -> ftplib.FTP:
    ftp = ftplib.FTP(HOST, timeout=120)
    ftp.login()
    ftp.encoding = "latin-1"
    return ftp


def meses_publicados(ftp: ftplib.FTP, anos: list[int]) -> list[str]:
    meses = []
    for ano in anos:
        try:
            nomes = ftp.nlst(f"{PASTA}/{ano}")
        except ftplib.error_perm:
            continue
        meses += [n.rstrip("/").rsplit("/", 1)[-1] for n in nomes]
    return sorted(m for m in meses if len(m) == 6 and m.isdigit())


def _baixar(ftp: ftplib.FTP, mes: str, tipo: str, destino: Path) -> Path | None:
    arquivo = destino / f"CAGED{tipo}{mes}.7z"
    try:
        with open(arquivo, "wb") as f:
            ftp.retrbinary(f"RETR {PASTA}/{mes[:4]}/{mes}/CAGED{tipo}{mes}.7z", f.write, blocksize=1 << 20)
    except ftplib.error_perm:
        arquivo.unlink(missing_ok=True)
        return None  # mês sem esse tipo de arquivo
    return arquivo


def agregar_txt(fonte, sinal: int = 1) -> pd.DataFrame:
    """Agrega um arquivo de microdados (texto, ';', UTF-8, vírgula decimal)."""
    return agregar(fonte, sinal)[0]


def agregar(fonte, sinal: int = 1) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Agrega um arquivo de microdados em duas tabelas: por município e setor, e por sexo e cor ou raça."""
    partes, perfis = [], []
    leitor = pd.read_csv(fonte, sep=";", dtype=str, chunksize=1_000_000, encoding="utf-8")
    for p in leitor:
        p.columns = [_norm(c) for c in p.columns]
        saldo = pd.to_numeric(p["saldomovimentacao"], errors="coerce").fillna(0).astype(int)
        salario = pd.to_numeric(p["salario"].str.replace(".", "", regex=False).str.replace(",", "."), errors="coerce")
        admissao = saldo.eq(1)
        valido = admissao & salario.between(SALARIO_MIN, SALARIO_MAX)
        df = pd.DataFrame(
            {
                "competencia": p["competenciamov"].str.strip(),
                "uf": p["uf"].str.strip(),
                "municipio": p["municipio"].str.strip(),
                "grupamento": p["secao"].str.strip().str.upper().map(GRUPAMENTO).fillna("Não identificado"),
                "admissoes": admissao.astype(int) * sinal,
                "desligamentos": saldo.eq(-1).astype(int) * sinal,
                "saldo": saldo * sinal,
                "salario_soma": salario.where(valido, 0) * sinal,
                "salario_n": valido.astype(int) * sinal,
            }
        )
        partes.append(df.groupby(["competencia", "uf", "municipio", "grupamento"], as_index=False).sum())
        perfil = df.drop(columns=["municipio", "grupamento"]).assign(
            sexo=p["sexo"].str.strip() if "sexo" in p else "9",
            racacor=p["racacor"].str.strip() if "racacor" in p else "9",
        )
        perfis.append(perfil.groupby(CHAVES_PERFIL, as_index=False).sum())
    if not partes:
        return pd.DataFrame(columns=COLUNAS), pd.DataFrame(columns=COLUNAS_PERFIL)
    geral = pd.concat(partes).groupby(["competencia", "uf", "municipio", "grupamento"], as_index=False).sum()
    return geral, pd.concat(perfis).groupby(CHAVES_PERFIL, as_index=False).sum()[COLUNAS_PERFIL]


def _processar_mes(ftp: ftplib.FTP, mes: str) -> tuple[pd.DataFrame, pd.DataFrame]:
    import py7zr  # importado aqui para os demais módulos não dependerem dele

    partes, perfis = [], []
    with tempfile.TemporaryDirectory() as tmp:
        tmp = Path(tmp)
        for tipo, sinal in SINAL.items():
            arq = _baixar(ftp, mes, tipo, tmp)
            if arq is None:
                if tipo == "MOV":
                    raise RuntimeError(f"CAGEDMOV{mes} não encontrado")
                continue
            with py7zr.SevenZipFile(arq) as z:
                z.extractall(tmp / tipo)
            arq.unlink()
            for txt in (tmp / tipo).glob("*.txt"):
                geral, perfil = agregar(txt, sinal)
                partes.append(geral)
                perfis.append(perfil)
            shutil.rmtree(tmp / tipo)
            log.info("Caged %s %s processado", mes, tipo)
    df = pd.concat(partes).groupby(["competencia", "uf", "municipio", "grupamento"], as_index=False).sum()
    perfil = pd.concat(perfis).groupby(CHAVES_PERFIL, as_index=False).sum()
    return df[COLUNAS], perfil[COLUNAS_PERFIL]


def _cache_perfil(mes: str) -> Path:
    pasta = _pasta_cache() / "perfil"
    pasta.mkdir(exist_ok=True)
    return pasta / f"{mes}.csv.gz"


def municipios() -> pd.DataFrame:
    """Nomes dos municípios (IBGE). O Caged usa o código de 6 dígitos."""
    cache = _pasta_cache() / "municipios.csv"
    if cache.exists():
        return pd.read_csv(cache, dtype=str)
    try:
        dados = json.loads(abrir(URL_MUNICIPIOS, timeout=60))
    except (OSError, ValueError) as e:
        log.warning("Sem nomes de municípios do IBGE: %s", e)
        print(f"::warning::API de municípios do IBGE indisponível: cidades aparecem pelo código. Detalhe: {e}")
        return pd.DataFrame(columns=["codigo", "nome"])
    df = pd.DataFrame({"codigo": [str(m["id"])[:6] for m in dados], "nome": [m["nome"] for m in dados]})
    df.to_csv(cache, index=False)
    return df


def atualizar_cache(anos: list[int] | None = None) -> list[str]:
    """Baixa os meses publicados que ainda não estão no cache. Devolve os meses novos."""
    from datetime import date

    hoje = date.today()
    anos = anos or [hoje.year - 1, hoje.year]
    ftp = _conectar()
    try:
        publicados = meses_publicados(ftp, anos)[-MESES:]
        novos = []
        for mes in publicados:
            destino = _pasta_cache() / f"{mes}.csv.gz"
            # meses guardados antes do perfil (sexo e cor ou raça) existir são baixados de novo
            if destino.exists() and _cache_perfil(mes).exists():
                continue
            geral, perfil = _processar_mes(ftp, mes)
            geral.to_csv(destino, index=False, compression="gzip")
            perfil.to_csv(_cache_perfil(mes), index=False, compression="gzip")
            novos.append(mes)
        return novos
    finally:
        ftp.close()


def coletar() -> dict[str, pd.DataFrame]:
    try:
        novos = atualizar_cache()
        log.info("Caged: meses novos %s", novos or "nenhum")
    except (OSError, EOFError, ftplib.Error, RuntimeError) as e:
        # O FTP do ministério costuma bloquear acessos de fora do Brasil: segue com o cache
        log.warning("FTP do Caged indisponível (%s); usando os meses já em cache", e)
        print(f"::warning::FTP do Novo Caged indisponível: usando o cache. Detalhe: {e}")

    arquivos = sorted(_pasta_cache().glob("2*.csv.gz"))[-MESES:]
    if not arquivos:
        raise RuntimeError("Sem dados do Novo Caged: FTP inacessível e cache vazio")
    emprego = pd.concat(
        [pd.read_csv(a, dtype={"competencia": str, "uf": str, "municipio": str}) for a in arquivos],
        ignore_index=True,
    )
    meses = [a.name.split(".")[0] for a in arquivos]
    perfis = [_cache_perfil(m) for m in meses if _cache_perfil(m).exists()]
    perfil = (
        pd.concat([pd.read_csv(a, dtype=str) for a in perfis], ignore_index=True)
        if perfis
        else pd.DataFrame(columns=COLUNAS_PERFIL)
    )
    return {"emprego": emprego, "emprego_perfil": perfil, "municipios": municipios()}


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    print("Meses novos no cache:", atualizar_cache() or "nenhum")
    # Conferência: saldo do último mês por código de sexo e de cor ou raça (comparar com o boletim do MTE)
    ultimo = sorted((_pasta_cache() / "perfil").glob("*.csv.gz"))[-1]
    p = pd.read_csv(ultimo, dtype={"sexo": str, "racacor": str})
    print(f"Perfil {ultimo.name.split('.')[0]}: saldo por sexo", p.groupby("sexo")["saldo"].sum().to_dict())
    print("  saldo por cor ou raça", p.groupby("racacor")["saldo"].sum().to_dict())
    print("  admissões por sexo", p.groupby("sexo")["admissoes"].sum().to_dict())
    print("Nomes de municípios:", len(municipios()), "no cache")
