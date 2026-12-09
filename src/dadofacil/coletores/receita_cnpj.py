"""Nome fantasia, endereço completo e situação dos CNPJs da Farmácia Popular (dados abertos da Receita).

A Receita publica todo mês os dados abertos do CNPJ, em vários arquivos Estabelecimentos*.zip (alguns
GB no total). Este coletor baixa um arquivo por vez, guarda só as linhas dos CNPJs que estão na lista
da Farmácia Popular e apaga o arquivo antes de baixar o próximo. Demora (o download é grande), mas só
precisa rodar quando a lista do ministério mudar:

    python -m dadofacil.coletores.receita_cnpj                # baixa da Receita
    python -m dadofacil.coletores.receita_cnpj ~/Downloads    # ou usa os .zip já baixados nessa pasta

Depois rode de novo `python -m dadofacil.coletores.farmacia_popular`, que usa o resultado
(data/cache/farmacia/receita.csv.gz) para mostrar o nome da fachada e o endereço com número e CEP, e
tira da lista as farmácias com CNPJ baixado.

Layout do arquivo (sem cabeçalho, separado por ";", latin-1), colunas usadas:
0 CNPJ básico, 1 ordem, 2 dígito, 4 nome fantasia, 5 situação cadastral (02 = ativa, 08 = baixada...),
13 tipo de logradouro, 14 logradouro, 15 número, 16 complemento, 17 bairro, 18 CEP, 19 UF.
"""

from __future__ import annotations

import base64
import json
import logging
import re
import shutil
import sys
import tempfile
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

import pandas as pd

from dadofacil import config
from dadofacil.http import NAVEGADOR

log = logging.getLogger(__name__)

# Compartilhamento público da Receita (WebDAV): uma pasta por mês (AAAA-MM) com os arquivos .zip.
# Usuário = token do compartilhamento, senha vazia.
WEBDAV = "https://arquivos.receitafederal.gov.br/public.php/webdav/"
TOKEN = "YggdBLfdninEJX9"

USADAS = {0: "basico", 1: "ordem", 2: "dv", 4: "fantasia", 5: "situacao", 13: "tipo", 14: "logradouro",
          15: "numero", 16: "complemento", 17: "bairro", 18: "cep", 19: "uf"}  # fmt: skip
SITUACOES = {"01": "nula", "02": "ativa", "03": "suspensa", "04": "inapta", "08": "baixada"}


def cache() -> Path:
    pasta = config.CACHE_DIR / "farmacia"
    pasta.mkdir(parents=True, exist_ok=True)
    return pasta / "receita.csv.gz"


def _pedido(url: str, metodo: str = "GET", cabecalhos: dict | None = None) -> urllib.request.Request:
    auth = base64.b64encode(f"{TOKEN}:".encode()).decode()
    return urllib.request.Request(
        url, method=metodo, headers={"User-Agent": NAVEGADOR, "Authorization": f"Basic {auth}", **(cabecalhos or {})}
    )


def listar(url: str) -> list[str]:
    """Nomes dentro de uma pasta do WebDAV (PROPFIND, um nível)."""
    with urllib.request.urlopen(_pedido(url, "PROPFIND", {"Depth": "1"}), timeout=120) as r:
        xml = r.read()
    hrefs = [e.text or "" for e in ET.fromstring(xml).iter("{DAV:}href")]
    nomes = [urllib.parse.unquote(h.rstrip("/").rsplit("/", 1)[-1]) for h in hrefs]
    return [n for n in nomes if n and n != "webdav"]


def arquivos_mais_recentes() -> tuple[str, list[str]]:
    meses = sorted(n for n in listar(WEBDAV) if re.fullmatch(r"\d{4}-\d{2}", n))
    if not meses:
        raise RuntimeError(f"Nenhuma pasta AAAA-MM em {WEBDAV}")
    for mes in reversed(meses):  # a pasta do mês pode existir antes de ter os arquivos
        nomes = [n for n in listar(f"{WEBDAV}{mes}/") if re.search(r"estabelecimento.*\.zip$", n, re.I)]
        if nomes:
            return mes, sorted(nomes)
    raise RuntimeError("Nenhum arquivo Estabelecimentos*.zip nas pastas da Receita")


def filtrar(fonte, cnpjs: set[str]) -> pd.DataFrame:
    """Lê um arquivo de estabelecimentos (texto) e devolve só os CNPJs pedidos."""
    basicos = {c[:8] for c in cnpjs}
    partes = []
    leitor = pd.read_csv(
        fonte, sep=";", header=None, dtype=str, encoding="latin-1", usecols=list(USADAS), chunksize=500_000,
        quotechar='"', on_bad_lines="skip",
    )  # fmt: skip
    for p in leitor:
        p = p[p[0].isin(basicos)]
        if p.empty:
            continue
        p = p.rename(columns=USADAS)
        p["cnpj"] = p["basico"] + p["ordem"] + p["dv"]
        partes.append(p[p["cnpj"].isin(cnpjs)])
    if not partes:
        return pd.DataFrame(columns=[*USADAS.values(), "cnpj"])
    return pd.concat(partes, ignore_index=True)


def _do_zip(caminho: Path, cnpjs: set[str]) -> pd.DataFrame:
    with zipfile.ZipFile(caminho) as z:
        partes = []
        for nome in z.namelist():
            with z.open(nome) as f:
                partes.append(filtrar(f, cnpjs))
    return pd.concat(partes, ignore_index=True)


def _baixar(url: str, destino: Path) -> None:
    for tentativa in range(1, 4):
        try:
            with urllib.request.urlopen(_pedido(url), timeout=600) as r, open(destino, "wb") as f:
                shutil.copyfileobj(r, f, length=1 << 20)
            return
        except OSError as e:
            if tentativa == 3:
                raise
            log.warning("Falha ao baixar %s (%s); tentando de novo", url, e)
            time.sleep(30 * tentativa)


def cnpjs_da_lista() -> set[str]:
    cnpjs = set()
    for arq in (config.PUBLICADO_DIR / "farmacia" / "uf").glob("*.json"):
        for m in json.loads(arq.read_text(encoding="utf-8"))["municipios"]:
            cnpjs.update(f["cnpj"] for f in m["farmacias"] if f.get("cnpj") and len(f["cnpj"]) == 14)
    return cnpjs


def coletar(pasta_local: Path | None = None) -> pd.DataFrame:
    cnpjs = cnpjs_da_lista()
    if not cnpjs:
        raise SystemExit("Rode antes python -m dadofacil.coletores.farmacia_popular (a lista de CNPJs vem dela)")
    log.info("Procurando %d CNPJs", len(cnpjs))
    partes, origem = [], ""
    if pasta_local:
        zips = sorted(p for p in pasta_local.glob("*.zip") if re.search(r"estabelecimento", p.name, re.I))
        if not zips:
            raise SystemExit(f"Nenhum Estabelecimentos*.zip em {pasta_local}")
        origem = "arquivos locais"
        for z in zips:
            partes.append(_do_zip(z, cnpjs))
            log.info("%s: %d achados até agora", z.name, sum(len(p) for p in partes))
    else:
        mes, nomes = arquivos_mais_recentes()
        origem = f"Receita Federal, dados abertos do CNPJ de {mes}"
        log.info("Base de %s: %s", mes, ", ".join(nomes))
        with tempfile.TemporaryDirectory() as tmp:
            for nome in nomes:
                destino = Path(tmp) / nome
                _baixar(f"{WEBDAV}{mes}/{urllib.parse.quote(nome)}", destino)
                partes.append(_do_zip(destino, cnpjs))
                destino.unlink()
                log.info("%s: %d achados até agora", nome, sum(len(p) for p in partes))
    df = pd.concat(partes, ignore_index=True).drop_duplicates("cnpj")
    df["situacao"] = df["situacao"].str.zfill(2).map(SITUACOES).fillna("outra")
    df["origem"] = origem
    colunas = ["cnpj", "fantasia", "situacao", "tipo", "logradouro", "numero", "complemento", "bairro", "cep", "uf"]
    df = df[[*colunas, "origem"]]
    df.to_csv(cache(), index=False, compression="gzip")
    return df


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    df = coletar(Path(sys.argv[1]).expanduser() if len(sys.argv) > 1 else None)
    total = len(cnpjs_da_lista())
    print(f"{len(df)} de {total} CNPJs achados na base da Receita ({df['origem'].iloc[0] if len(df) else '-'})")
    print("Situação:", df["situacao"].value_counts().to_dict())
    print(f"Com nome fantasia: {(df['fantasia'].fillna('').str.strip() != '').sum()}")
    print(f"Gravado em {cache()}. Agora rode: python -m dadofacil.coletores.farmacia_popular")
