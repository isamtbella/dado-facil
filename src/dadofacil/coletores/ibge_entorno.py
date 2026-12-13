"""Ruas e calçadas: arborização, calçada, rampa, iluminação e pavimentação no entorno das casas (Censo 2022).

A Pesquisa Urbanística do Entorno dos Domicílios do Censo 2022 registrou, rua por rua (faces de quadra), o
que existe em volta das casas nas áreas urbanas. O Censo não muda toda semana: este coletor roda uma vez,
no computador, e grava o resultado em web/public/dados/entorno/:

    python -m dadofacil.coletores.ibge_entorno

Tabela 6591 do SIDRA: moradores em domicílios particulares permanentes ocupados nos setores da pesquisa
(áreas urbanas), por característica do entorno. Os percentuais são de moradores (não de ruas).
"""

from __future__ import annotations

import json
import logging
import re
import time
import urllib.parse

from dadofacil import config
from dadofacil.coletores.ibge_domicilios import _ufs
from dadofacil.coletores.ibge_pcd import ler
from dadofacil.http import abrir_insistindo

log = logging.getLogger(__name__)

API = "https://servicodados.ibge.gov.br/api/v3/agregados/6591/periodos/2022/variaveis"
# categoria da classificação 14 (características do entorno) -> campo
CATEGORIAS = {
    "72246": "pavimentada",
    "72250": "bueiro",
    "72254": "iluminacao",
    "72258": "onibus",
    "72262": "bicicleta",
    "72266": "calcada",
    "72271": "sem_obstaculo",
    "72274": "rampa",
    "72278": "arvores_0",
    "72279": "arvores_1_2",
    "72280": "arvores_3_4",
    "72281": "arvores_5",
}
FIXAS = "2[6794]|58[95253]"  # todos os sexos e idades


def baixar() -> dict[str, dict]:
    locais: dict[str, dict] = {}
    consultas = ["N1[all]", "N3[all]"] + [f"N6[N3[{c}]]" for c in _ufs()]
    pedidos = [
        ("9598", f"{FIXAS}|14[200]", {"": "moradores"}),
        ("1009598", f"{FIXAS}|14[{','.join(CATEGORIAS)}]", CATEGORIAS),
    ]
    for var, cls, campos in pedidos:
        for loc in consultas:
            q = urllib.parse.urlencode({"localidades": loc, "classificacao": cls}, safe="[]|,")
            for local, d in ler(json.loads(abrir_insistindo(f"{API}/{var}?{q}", timeout=180)), campos).items():
                locais.setdefault(local, {"nome": d["nome"]}).update({k: v for k, v in d.items() if k != "nome"})
            time.sleep(0.3)
        log.info("Variável %s: ok (%d lugares)", var, len(locais))
    return locais


def linha(d: dict) -> dict:
    saida: dict = {}
    if d.get("moradores"):
        saida["moradores"] = int(d["moradores"])
    for campo in CATEGORIAS.values():
        if d.get(campo) is not None:
            saida[campo] = round(d[campo], 1)
    partes = [d.get(c) for c in ("arvores_1_2", "arvores_3_4", "arvores_5")]
    if all(p is not None for p in partes):
        saida["arvores_1"] = round(sum(partes), 1)  # ao menos uma árvore na rua ("via arborizada" do IBGE)
    return saida


def montar_arquivos(locais: dict[str, dict]) -> dict[str, dict]:
    ufs = _ufs()
    fonte = {"fonte": "IBGE, Censo Demográfico 2022, Pesquisa Urbanística do Entorno dos Domicílios", "ano": 2022}
    resumo = {**fonte, "brasil": linha(locais.get("1", {})), "ufs": {}}
    arquivos: dict[str, dict] = {}
    for codigo, uf in sorted(ufs.items(), key=lambda x: x[1]):
        if codigo not in locais:
            continue
        resumo["ufs"][uf] = linha(locais[codigo])
        municipios = [
            {"codigo": local, "nome": re.sub(r"\s+-\s+[A-Z]{2}$", "", d["nome"]), **linha(d)}
            for local, d in locais.items()
            if len(local) == 7 and local[:2] == codigo
        ]
        municipios = [m for m in municipios if m.get("moradores")]
        municipios.sort(key=lambda m: m["nome"])
        arquivos[f"entorno/uf/{uf}.json"] = {**fonte, "uf": uf, "municipios": municipios}
    return {"entorno/resumo.json": resumo, **arquivos}


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    arquivos = montar_arquivos(baixar())
    for nome, conteudo in arquivos.items():
        caminho = config.PUBLICADO_DIR / nome
        caminho.parent.mkdir(parents=True, exist_ok=True)
        caminho.write_text(json.dumps(conteudo, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    r = arquivos["entorno/resumo.json"]
    print("Brasil:", r["brasil"])
    print("Rondônia:", r["ufs"].get("RO"))
    ro = arquivos.get("entorno/uf/RO.json", {}).get("municipios", [])
    pv = next((m for m in ro if m["codigo"] == "1100205"), None)
    print("Porto Velho:", pv)
    print(f"{len(arquivos)} arquivos gravados em {config.PUBLICADO_DIR / 'entorno'}")
