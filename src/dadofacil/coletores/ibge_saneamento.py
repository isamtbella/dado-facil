"""Água, esgoto e lixo por cor ou raça: Censo 2022 do IBGE (resultados do universo).

O Censo é uma foto de 2022 e não muda toda semana, então este coletor fica fora da atualização semanal.
Roda uma vez, no computador (a API do IBGE às vezes recusa acessos de fora do Brasil), e grava o
resultado pronto para o site em web/public/dados/saneamento/:

    python -m dadofacil.coletores.ibge_saneamento

Tabelas do SIDRA (moradores em domicílios particulares permanentes ocupados, segundo cor ou raça):
- água: principal forma de abastecimento (rede geral de distribuição);
- esgoto: tipo de esgotamento sanitário (rede geral ou pluvial; rede + fossa séptica = "adequado");
- lixo: destino do lixo (coletado na porta ou em caçamba do serviço de limpeza).

Os números das tabelas e os códigos das categorias são descobertos pelos metadados da API, pelo nome,
para não depender de códigos escritos à mão.
"""

from __future__ import annotations

import csv
import json
import logging
import re
import time
import unicodedata
import urllib.error
import urllib.parse
from pathlib import Path

from dadofacil import config
from dadofacil.http import abrir

log = logging.getLogger(__name__)

API = "https://servicodados.ibge.gov.br/api/v3/agregados"
PERIODO = "2022"

# tema -> (padrão do nome da tabela, número conhecido, {indicador: padrão das categorias que contam})
TEMAS = {
    "agua": (
        r"^moradores .* por existencia de ligacao a rede geral .* principal forma de abastecimento de agua, "
        r"segundo grupos de idade e cor ou raca$",
        6894,
        {"agua": r"^possui ligacao a rede geral e a utiliza como forma principal"},
        r"principal forma de abastecimento",
    ),
    "esgoto": (
        r"^moradores .* por tipo de esgotamento sanitario, segundo grupos de idade e cor ou raca$",
        9397,
        {"esgoto_rede": r"^rede geral", "esgoto_adequado": r"^rede geral|^fossa septica"},
        r"tipo de esgotamento sanitario",
    ),
    "lixo": (
        r"^moradores .* por destino do lixo, segundo grupos de idade e cor ou raca$",
        None,
        {"lixo": r"^coletado|cacamba"},
        r"destino do lixo",
    ),
}
INDICADORES = ["agua", "esgoto_rede", "esgoto_adequado", "lixo"]
# De onde vem a água quando não é a rede: subcategorias (nível 2) da tabela de água, somando quem tem
# ligação com a rede mas usa outra fonte e quem não tem ligação. Só para o total de moradores.
FONTES_AGUA = {
    "poco_profundo": r" - poco profundo",
    "poco_raso": r" - poco raso",
    "nascente": r" - fonte, nascente",
    "rio": r" - rios",
    "chuva": r" - agua da chuva",
    "carro_pipa": r" - carro-pipa",
    "outra_fonte": r" - outra$",
}
CORES = ("total", "branca", "preta", "parda", "indigena", "amarela")


def normalizar(texto: str) -> str:
    sem_acento = unicodedata.normalize("NFKD", texto).encode("ascii", "ignore").decode()
    return re.sub(r"\s+", " ", sem_acento.lower()).strip()


def _get(url: str):
    for tentativa in range(1, 4):
        try:
            return json.loads(abrir(url, timeout=180))
        except urllib.error.HTTPError as e:
            if e.code < 500 or tentativa == 3:
                raise
        except urllib.error.URLError:
            if tentativa == 3:
                raise
        time.sleep(5 * tentativa)
    return None


def descobrir_tabela(catalogo: list[dict], padrao: str, conhecido: int | None) -> int:
    """Procura no catálogo do IBGE a tabela do Censo 2022 cujo nome bate com o padrão."""
    achadas = []
    for pesquisa in catalogo:
        for ag in pesquisa.get("agregados", []):
            if re.search(padrao, normalizar(ag["nome"])):
                achadas.append(int(ag["id"]))
    if conhecido in achadas or (not achadas and conhecido):
        return conhecido  # type: ignore[return-value]
    if not achadas:
        raise RuntimeError(f"Tabela do Censo não encontrada no catálogo do IBGE: {padrao}")
    return max(achadas)  # as do Censo 2022 têm os números mais altos


def montar_consulta(
    meta: dict, tema_padrao: str, indicadores: dict[str, str], nivel: int = 1, so_total_cor: bool = False
) -> tuple[str, dict]:
    """Escolhe a variável (moradores) e as categorias: cor ou raça inteira, o tema com o total e as
    categorias que contam, e "Total" nas outras classificações (idade, banheiro...)."""
    variaveis = [v for v in meta["variaveis"] if normalizar(v["nome"]).startswith("moradores")]
    variavel = next((v for v in variaveis if normalizar(v.get("unidade", "")) == "pessoas"), variaveis[0])
    partes, info = [], {"tema": None, "cor": None, "categorias": {}}
    for c in meta["classificacoes"]:
        nome = normalizar(c["nome"])
        cats = {str(k["id"]): normalizar(k["nome"]) for k in c["categorias"]}
        # Um nível só: as subcategorias (nível 2) já estão somadas na categoria-mãe
        do_nivel = {str(k["id"]) for k in c["categorias"] if k.get("nivel") in (None, nivel)}
        total = next((i for i, n in cats.items() if n == "total"), None)
        if nome.startswith("cor ou raca"):
            info["cor"] = str(c["id"])
            partes.append(f"{c['id']}[{total}]" if so_total_cor else f"{c['id']}[all]")
        elif re.search(tema_padrao, nome):
            info["tema"] = str(c["id"])
            escolhidas = {total} if total else set()
            for ind, padrao in indicadores.items():
                ids = [i for i, n in cats.items() if i != total and i in do_nivel and re.search(padrao, n)]
                if not ids:
                    raise RuntimeError(f"Categoria de {ind} não encontrada em '{c['nome']}'")
                info["categorias"][ind] = set(ids)
                escolhidas.update(ids)
            info["total"] = total
            partes.append(f"{c['id']}[{','.join(sorted(escolhidas))}]")
        else:
            if not total:
                raise RuntimeError(f"Classificação sem Total: {c['nome']}")
            partes.append(f"{c['id']}[{total}]")
    if not info["tema"] or not info["cor"]:
        raise RuntimeError("Tabela sem a classificação do tema ou de cor ou raça")
    return str(variavel["id"]), {**info, "classificacao": "|".join(partes)}


def _numero(valor) -> int | None:
    if valor in (None, "...", "X", ".."):
        return None
    if valor == "-":
        return 0
    try:
        return int(float(valor))
    except ValueError:
        return None


def ler_valores(resposta: list[dict], info: dict) -> dict[str, dict[str, dict[str, int]]]:
    """{local: {cor: {"total": n, indicador: n}}} somando as categorias de cada indicador."""
    saida: dict[str, dict[str, dict[str, int]]] = {}
    nomes: dict[str, str] = {}
    for bloco in resposta:
        for r in bloco["resultados"]:
            cats = {str(c["id"]): next(iter(c["categoria"].items())) for c in r["classificacoes"]}
            cor_id, cor_nome = cats[info["cor"]]
            cor = normalizar(cor_nome)
            cor = cor if cor in CORES else None
            tema_id = cats[info["tema"]][0]
            if cor is None:
                continue
            for s in r["series"]:
                local = str(s["localidade"]["id"])
                nomes[local] = s["localidade"]["nome"]
                n = _numero(s["serie"].get(PERIODO))
                if n is None:
                    continue
                alvo = saida.setdefault(local, {}).setdefault(cor, {})
                if tema_id == info["total"]:
                    alvo["total"] = alvo.get("total", 0) + n
                for ind, ids in info["categorias"].items():
                    if tema_id in ids:
                        alvo[ind] = alvo.get(ind, 0) + n
    saida["_nomes"] = nomes  # type: ignore[assignment]
    return saida


def _consultar(tabela: int, variavel: str, classificacao: str, localidades: str) -> list[dict]:
    q = urllib.parse.urlencode({"localidades": localidades, "classificacao": classificacao}, safe="[]|,")
    return _get(f"{API}/{tabela}/periodos/{PERIODO}/variaveis/{variavel}?{q}") or []


def _ufs() -> dict[str, str]:
    with open(config.ROOT / "transform" / "seeds" / "estados.csv", encoding="utf-8") as f:
        return {r["codigo"]: r["uf"] for r in csv.DictReader(f)}


def _capitais() -> dict[str, str]:
    with open(config.ROOT / "transform" / "seeds" / "capitais.csv", encoding="utf-8") as f:
        return {r["uf"]: r["geocode"] for r in csv.DictReader(f)}


def baixar() -> dict[str, dict]:
    """Junta os três temas: {local: {"nome": ..., cor: {"total_agua": n, "agua": n, ...}}}."""
    catalogo = _get(API) or []  # catálogo de todas as tabelas, com os nomes
    ufs = _ufs()
    locais: dict[str, dict] = {}
    passadas = [(tema, *cfg, 1, False) for tema, cfg in TEMAS.items()]
    passadas.append(("fontes", *TEMAS["agua"][:2], FONTES_AGUA, TEMAS["agua"][3], 2, True))
    for tema, padrao_tabela, conhecido, indicadores, padrao_class, nivel, so_total in passadas:
        tabela = descobrir_tabela(catalogo, padrao_tabela, conhecido)
        meta = _get(f"{API}/{tabela}/metadados")
        variavel, info = montar_consulta(meta, padrao_class, indicadores, nivel, so_total)
        log.info("%s: tabela %s, variável %s, %s", tema, tabela, variavel, info["classificacao"])
        consultas = ["N1[all]", "N3[all]"] + [f"N6[N3[{c}]]" for c in ufs]
        for loc in consultas:
            valores = ler_valores(_consultar(tabela, variavel, info["classificacao"], loc), info)
            nomes = valores.pop("_nomes")
            for local, por_cor in valores.items():
                destino = locais.setdefault(local, {"nome": nomes[local]})
                for cor, conta in por_cor.items():
                    d = destino.setdefault(cor, {})
                    d[f"total_{tema}"] = conta.get("total", 0)
                    for ind in indicadores:
                        d[ind] = conta.get(ind, 0)
            time.sleep(0.5)
    return locais


# Grupos com poucos moradores dão percentuais instáveis: abaixo disso, o site não mostra o grupo
MIN_MORADORES = 100


def _pct(parte: int | None, total: int | None) -> float | None:
    if not total or parte is None:
        return None
    return round(100 * parte / total, 1)


def bloco(dados: dict) -> dict:
    """{"pop": moradores, cor: [água, esgoto em rede, esgoto adequado, lixo] em %}"""
    saida: dict = {"pop": dados.get("total", {}).get("total_agua")}
    for cor in CORES:
        d = dados.get(cor)
        if not d or (d.get("total_agua") or 0) < MIN_MORADORES:
            continue
        saida[cor] = [
            _pct(d.get("agua"), d.get("total_agua")),
            _pct(d.get("esgoto_rede"), d.get("total_esgoto")),
            _pct(d.get("esgoto_adequado"), d.get("total_esgoto")),
            _pct(d.get("lixo"), d.get("total_lixo")),
        ]
        if cor != "total":
            saida.setdefault("pop_cor", {})[cor] = d.get("total_agua")
    t = dados.get("total", {})
    if t.get("total_fontes"):
        # [rede, poço profundo, poço raso, nascente, rio, chuva, carro-pipa, outra], em %
        saida["fontes"] = [_pct(t.get("agua"), t.get("total_agua"))] + [
            _pct(t.get(f, 0), t["total_fontes"]) for f in FONTES_AGUA
        ]
    return saida


def montar_arquivos(locais: dict[str, dict]) -> dict[str, dict]:
    ufs, capitais = _ufs(), _capitais()
    fonte = {"fonte": "IBGE, Censo Demográfico 2022 (resultados do universo)", "ano": 2022}
    resumo = {
        **fonte,
        "indicadores": INDICADORES,
        "fontes_agua": ["rede", *FONTES_AGUA],
        "brasil": bloco(locais.get("1", {})),
        "ufs": {},
    }
    arquivos: dict[str, dict] = {}
    for codigo, uf in sorted(ufs.items(), key=lambda x: x[1]):
        if codigo not in locais:
            continue
        resumo["ufs"][uf] = bloco(locais[codigo])
        municipios = []
        for local, d in locais.items():
            if len(local) == 7 and local[:2] == codigo:
                nome = re.sub(r"\s+-\s+[A-Z]{2}$", "", d["nome"])
                municipios.append({"codigo": local, "nome": nome, **bloco(d)})
        municipios.sort(key=lambda m: normalizar(m["nome"]))
        arquivos[f"saneamento/uf/{uf}.json"] = {
            **fonte,
            "uf": uf,
            "capital": capitais.get(uf),
            "municipios": municipios,
        }
    return {"saneamento/resumo.json": resumo, **arquivos}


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
    br = arquivos["saneamento/resumo.json"]["brasil"]
    print("Brasil (água, esgoto em rede, esgoto adequado, lixo):")
    for cor in CORES:
        if cor in br:
            print(f"  {cor:9} {br[cor]}")
    print("Brasil, de onde vem a água (rede, poço profundo, poço raso, nascente, rio, chuva, carro-pipa, outra):")
    print(f"  {br.get('fontes')}")
    municipios_ro = arquivos.get("saneamento/uf/RO.json", {}).get("municipios", [])
    ro = next((m for m in municipios_ro if m["codigo"] == "1100205"), None)
    if ro:
        print(f"Porto Velho: {ro.get('total')}  água: {ro.get('fontes')}")
    print(f"{len(arquivos)} arquivos gravados em {config.PUBLICADO_DIR / 'saneamento'}")
