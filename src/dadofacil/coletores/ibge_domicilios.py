"""Casas vazias: domicílios vagos e de uso ocasional nos Censos 2010 e 2022 do IBGE.

O Censo não muda toda semana, então este coletor fica fora da atualização semanal. Roda uma vez, no
computador (a API do IBGE às vezes recusa acessos de fora do Brasil), e grava o resultado pronto para o
site em web/public/dados/moradia/domicilios/:

    python -m dadofacil.coletores.ibge_domicilios

Tabelas do SIDRA (domicílios particulares, contados pelo recenseador):
- 2022: tabela 4711 (domicílios recenseados por espécie);
- 2010: tabela 1310 (domicílios recenseados por espécie e situação, Sinopse), situação "Total".

Em cada ano: particulares (todos), ocupados (com morador), vagos (sem morador, à venda, para alugar ou
fechados sem uso) e de uso ocasional (casa de praia, de fim de semana...). Em 2022, "ocupados" soma os
permanentes ocupados e os improvisados, para ficar comparável com 2010.
"""

from __future__ import annotations

import csv
import json
import logging
import re
import time
import urllib.parse
from pathlib import Path

from dadofacil import config
from dadofacil.http import abrir_insistindo

log = logging.getLogger(__name__)

API = "https://servicodados.ibge.gov.br/api/v3/agregados"
# ano -> (tabela, classificações fixas, {campo: [categorias da classificação 3 que somam]})
CONSULTAS = {
    "2022": (
        4711, "", {"particular": ["9697"], "ocupado": ["59998", "2505"], "vago": ["60002"], "ocasional": ["60003"]}
    ),
    "2010": (
        1310, "|1[0]", {"particular": ["9697"], "ocupado": ["90763"], "vago": ["90766"], "ocasional": ["90765"]}
    ),
}  # fmt: skip
CAMPOS = ["particular", "ocupado", "vago", "ocasional"]


def _ufs() -> dict[str, str]:
    with open(config.ROOT / "transform" / "seeds" / "estados.csv", encoding="utf-8") as f:
        return {r["codigo"]: r["uf"] for r in csv.DictReader(f)}


def _numero(valor) -> int | None:
    if valor in (None, "...", "X", ".."):
        return None
    if valor == "-":
        return 0
    try:
        return int(float(valor))
    except ValueError:
        return None


def ler(resposta: list[dict], ano: str, campos: dict[str, list[str]]) -> dict[str, dict]:
    """{local: {"nome": ..., campo: n}} somando as categorias de cada campo."""
    por_categoria = {c: campo for campo, cats in campos.items() for c in cats}
    saida: dict[str, dict] = {}
    for bloco in resposta:
        for r in bloco["resultados"]:
            especie = next(c for c in r["classificacoes"] if str(c["id"]) == "3")
            categoria = next(iter(especie["categoria"]))
            campo = por_categoria.get(str(categoria))
            if not campo:
                continue
            for s in r["series"]:
                local = str(s["localidade"]["id"])
                d = saida.setdefault(local, {"nome": s["localidade"]["nome"]})
                n = _numero(s["serie"].get(ano))
                if n is not None:
                    d[campo] = d.get(campo, 0) + n
    return saida


def baixar() -> dict[str, dict]:
    """{local: {"nome": ..., "2010": {campo: n}, "2022": {campo: n}}}"""
    locais: dict[str, dict] = {}
    consultas = ["N1[all]", "N3[all]"] + [f"N6[N3[{c}]]" for c in _ufs()]
    for ano, (tabela, fixas, campos) in CONSULTAS.items():
        cats = ",".join(c for lista in campos.values() for c in lista)
        for loc in consultas:
            q = urllib.parse.urlencode({"localidades": loc, "classificacao": f"3[{cats}]{fixas}"}, safe="[]|,")
            url = f"{API}/{tabela}/periodos/{ano}/variaveis/617?{q}"
            for local, d in ler(json.loads(abrir_insistindo(url, timeout=180)), ano, campos).items():
                destino = locais.setdefault(local, {"nome": d.pop("nome")})
                destino[ano] = d
            time.sleep(0.5)
        log.info("Censo %s: %d locais", ano, len(locais))
    return locais


def linha(d: dict) -> list[int | None]:
    """[particulares, ocupados, vagos, uso ocasional] de 2010 e depois de 2022."""
    return [d.get(ano, {}).get(c) for ano in ("2010", "2022") for c in CAMPOS]


def montar_arquivos(locais: dict[str, dict]) -> dict[str, dict]:
    ufs = _ufs()
    fonte = {
        "fonte": "IBGE, Censos Demográficos 2010 e 2022",
        "colunas": [f"{c}_{ano}" for ano in ("2010", "2022") for c in CAMPOS],
    }
    resumo = {**fonte, "brasil": linha(locais.get("1", {})), "ufs": {}}
    arquivos: dict[str, dict] = {}
    for codigo, uf in sorted(ufs.items(), key=lambda x: x[1]):
        if codigo not in locais:
            continue
        resumo["ufs"][uf] = linha(locais[codigo])
        municipios = []
        for local, d in locais.items():
            if len(local) == 7 and local[:2] == codigo:
                nome = re.sub(r"\s+-\s+[A-Z]{2}$", "", d["nome"])
                municipios.append([local, nome, *linha(d)])
        municipios.sort(key=lambda m: m[1])
        arquivos[f"moradia/domicilios/uf/{uf}.json"] = {**fonte, "uf": uf, "municipios": municipios}
    return {"moradia/domicilios/resumo.json": resumo, **arquivos}


def gravar(arquivos: dict[str, dict], destino: Path | None = None) -> None:
    destino = destino or config.PUBLICADO_DIR
    for nome, conteudo in arquivos.items():
        caminho = destino / nome
        caminho.parent.mkdir(parents=True, exist_ok=True)
        caminho.write_text(json.dumps(conteudo, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    arquivos = montar_arquivos(baixar())
    gravar(arquivos)
    resumo = arquivos["moradia/domicilios/resumo.json"]
    print("Brasil (2010 e 2022: particulares, ocupados, vagos, uso ocasional):", resumo["brasil"])
    print("Rondônia:", resumo["ufs"].get("RO"))
    pvh = next(
        (m for m in arquivos.get("moradia/domicilios/uf/RO.json", {}).get("municipios", []) if m[0] == "1100205"), None
    )
    print("Porto Velho:", pvh)
    print(f"{len(arquivos)} arquivos gravados em {config.PUBLICADO_DIR / 'moradia' / 'domicilios'}")
