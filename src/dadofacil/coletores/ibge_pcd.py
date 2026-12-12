"""Pessoas com deficiência no Censo 2022 do IBGE, por estado e município.

O Censo não muda toda semana: este coletor roda uma vez, no computador, e grava o resultado pronto para o
site em web/public/dados/pcd/:

    python -m dadofacil.coletores.ibge_pcd

Tabelas do SIDRA (pessoas de 2 anos ou mais; o Censo 2022 usa outra pergunta que o de 2010, então os dois
não se comparam):
- 10125: pessoas e pessoas com deficiência, por sexo e grupo de idade;
- 10127: pessoas com deficiência por tipo de dificuldade (uma pessoa pode ter mais de uma);
- 10135: taxa de analfabetismo (15 anos ou mais), com e sem deficiência;
- 10139: taxa de escolarização de 6 a 14 anos, com e sem deficiência;
- 10145: pessoas com diagnóstico de autismo (TEA) declarado, por sexo e idade (toda a população);
- 10150: taxa de escolarização de 6 a 14 anos, total e com diagnóstico de autismo.
"""

from __future__ import annotations

import json
import logging
import re
import time
import urllib.parse

from dadofacil import config
from dadofacil.coletores.ibge_domicilios import _ufs
from dadofacil.http import abrir_insistindo

log = logging.getLogger(__name__)

API = "https://servicodados.ibge.gov.br/api/v3/agregados"
TIPOS = {
    "73771": "enxergar",
    "73772": "ouvir",
    "73773": "andar",
    "73789": "maos",
    "73790": "comunicar",
}
IDADES = {"73770": "pct_2_14", "104578": "pct_15_59", "3302": "pct_60"}
# (tabela, variável, classificação, {categoria -> campo}); a classificação junta as categorias fixas
CONSULTAS = [
    (10125, "11852", "2[6794]|58[95253]", {"": "pop"}),
    (10125, "12785", "2[6794]|58[95253]", {"": "pcd"}),
    (10125, "13403", "2[4,5]|58[95253]", {"4": "pct_homens", "5": "pct_mulheres"}),
    (10125, "13403", "2[6794]|58[95253,73770,104578,3302]", {"95253": "pct", **IDADES}),
    (10127, "12785", f"1509[{','.join(TIPOS)}]", TIPOS),
    (10135, "10267", "58[95253]|86[95251]|2[6794]|839[58765,58766]", {"58765": "analf_pcd", "58766": "analf_sem"}),
    (10139, "12805", "2[6794]|58[31615]|839[58765,58766]", {"58765": "escol_pcd", "58766": "escol_sem"}),
]
# autismo por idade: faixas do IBGE juntas em grupos maiores (somando pessoas, depois a porcentagem)
IDADES_TEA = {
    "0_9": ["1140", "1141"],
    "10_19": ["1142", "1143"],
    "20_39": ["1144", "1145", "1146", "1147"],
    "40_59": ["1148", "1149", "1150", "1151"],
    "60": ["1152", "1153", "1154", "1155", "6802", "6803", "92963", "92964", "92965"],
}
_CATS_TEA = [c for cats in IDADES_TEA.values() for c in cats]
CONSULTAS += [
    (10145, "13267", "2[6794]|58[95253]", {"": "tea"}),
    (10145, "13408", "2[6794]|58[95253]", {"": "tea_pct"}),
    (10145, "13408", "2[4,5]|58[95253]", {"4": "tea_pct_homens", "5": "tea_pct_mulheres"}),
    (10145, "93", f"2[6794]|58[{','.join(_CATS_TEA)}]", {c: f"_pop_{c}" for c in _CATS_TEA}),
    (10145, "13267", f"2[6794]|58[{','.join(_CATS_TEA)}]", {c: f"_tea_{c}" for c in _CATS_TEA}),
    (10150, "13275", "2[6794]|58[31615]", {"": "tea_escol"}),
    (10150, "12805", "2[6794]|58[31615]", {"": "escol_total"}),
]
CAMPOS = ["pop", "pcd", "pct", "pct_homens", "pct_mulheres", *IDADES.values(), *TIPOS.values(),
          "analf_pcd", "analf_sem", "escol_pcd", "escol_sem",
          "tea", "tea_pct", "tea_pct_homens", "tea_pct_mulheres", "tea_escol", "escol_total"]  # fmt: skip


def _numero(v):
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def ler(resposta: list[dict], campos: dict[str, str]) -> dict[str, dict]:
    """{local: {"nome": ..., campo: valor}}; a categoria que vale é a única que varia entre as linhas."""
    saida: dict[str, dict] = {}
    for bloco in resposta:
        for r in bloco["resultados"]:
            cats = [next(iter(c["categoria"])) for c in r["classificacoes"]]
            campo = campos.get("") or next((campos[c] for c in cats if c in campos), None)
            if not campo:
                continue
            for s in r["series"]:
                d = saida.setdefault(str(s["localidade"]["id"]), {"nome": s["localidade"]["nome"]})
                v = _numero(next(iter(s["serie"].values()), None))
                if v is not None:
                    d[campo] = v
    return saida


def baixar() -> dict[str, dict]:
    locais: dict[str, dict] = {}
    consultas = ["N1[all]", "N3[all]"] + [f"N6[N3[{c}]]" for c in _ufs()]
    for tabela, var, cls, campos in CONSULTAS:
        for loc in consultas:
            q = urllib.parse.urlencode({"localidades": loc, "classificacao": cls}, safe="[]|,")
            url = f"{API}/{tabela}/periodos/2022/variaveis/{var}?{q}"
            for local, d in ler(json.loads(abrir_insistindo(url, timeout=180)), campos).items():
                locais.setdefault(local, {"nome": d["nome"]}).update({k: v for k, v in d.items() if k != "nome"})
            time.sleep(0.3)
        log.info("Tabela %d, variável %s: ok (%d lugares)", tabela, var, len(locais))
    return locais


def _linha(d: dict) -> dict:
    saida = {}
    for c in CAMPOS:
        v = d.get(c)
        if v is not None:
            saida[c] = int(v) if c in ("pop", "pcd", "tea", *TIPOS.values()) else round(v, 1)
    idades = {}
    for grupo, cats in IDADES_TEA.items():
        pop = sum(d.get(f"_pop_{c}") or 0 for c in cats)
        tea = sum(d.get(f"_tea_{c}") or 0 for c in cats)
        if pop:
            idades[grupo] = round(100 * tea / pop, 1)
    if idades:
        saida["tea_idades"] = idades
    return saida


def montar_arquivos(locais: dict[str, dict]) -> dict[str, dict]:
    ufs = _ufs()
    fonte = {"fonte": "IBGE, Censo Demográfico 2022 (amostra)", "ano": 2022}
    resumo = {**fonte, "brasil": _linha(locais.get("1", {})), "ufs": {}}
    arquivos: dict[str, dict] = {}
    for codigo, uf in sorted(ufs.items(), key=lambda x: x[1]):
        if codigo not in locais:
            continue
        resumo["ufs"][uf] = _linha(locais[codigo])
        municipios = [
            {"codigo": local, "nome": re.sub(r"\s+-\s+[A-Z]{2}$", "", d["nome"]), **_linha(d)}
            for local, d in locais.items()
            if len(local) == 7 and local[:2] == codigo
        ]
        municipios.sort(key=lambda m: m["nome"])
        arquivos[f"pcd/uf/{uf}.json"] = {**fonte, "uf": uf, "municipios": municipios}
    return {"pcd/resumo.json": resumo, **arquivos}


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    arquivos = montar_arquivos(baixar())
    for nome, conteudo in arquivos.items():
        caminho = config.PUBLICADO_DIR / nome
        caminho.parent.mkdir(parents=True, exist_ok=True)
        caminho.write_text(json.dumps(conteudo, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    r = arquivos["pcd/resumo.json"]
    print("Brasil:", r["brasil"])
    print("Rondônia:", r["ufs"].get("RO"))
    print(f"{len(arquivos)} arquivos gravados em {config.PUBLICADO_DIR / 'pcd'}")
