"""Internet e celular: acessos de banda larga fixa por município e densidade de internet fixa e celular (Anatel).

A Anatel publica os acessos em dois zips grandes (internet fixa ~1 GB, celular ~3 GB). Este coletor lê só os
arquivos de dentro do zip que usa, por pedaços (HTTP Range), sem baixar o zip inteiro:
- Acessos_Banda_Larga_Fixa_{ano}.csv: acessos por município, empresa, tecnologia e velocidade (mês mais recente);
- Densidade_Banda_Larga_Fixa.csv e Densidade_Telefonia_Movel.csv: acessos por 100 habitantes, mês a mês, no
  Brasil e nos estados.
Roda no computador, uma vez por mês:

    python -m dadofacil.coletores.anatel_internet

Contas (mês mais recente): fibra = tecnologias FTTH e FTTB; "acima de 34 Mbps" é a faixa mais alta que a Anatel
publica; por 100 moradores com a população do Censo 2022; empresas = prestadoras com acesso no município.
"""

from __future__ import annotations

import datetime as dt
import json
import logging
import math
import re
import struct
import urllib.request
import zlib
from collections import defaultdict
from collections.abc import Iterator

from dadofacil import config
from dadofacil.coletores.seguranca_publica import _pop_municipios
from dadofacil.http import NAVEGADOR

log = logging.getLogger(__name__)

BASE = "https://www.anatel.gov.br/dadosabertos/paineis_de_dados/acessos/"
FIXA = BASE + "acessos_banda_larga_fixa.zip"
MOVEL = BASE + "acessos_telefonia_movel.zip"
FIBRA = {"FTTH", "FTTB"}
RAPIDA = "> 34Mbps"


def _pedir(url: str, inicio: int | None = None, fim: int | None = None):
    cab = {"User-Agent": NAVEGADOR}
    if inicio is not None:
        cab["Range"] = f"bytes={inicio}-{'' if fim is None else fim}"
    return urllib.request.urlopen(urllib.request.Request(url, headers=cab), timeout=300)


def indice_zip(url: str) -> dict[str, tuple[int, int, int]]:
    """{nome: (início do arquivo local, tamanho comprimido, método)} lendo só o fim do zip."""
    with _pedir(url, 0, 0) as r:
        total = int(r.headers["Content-Range"].split("/")[-1])
    with _pedir(url, max(0, total - 1_000_000)) as r:
        cauda = r.read()
    e = cauda.rfind(b"PK\x05\x06")
    if e < 0:
        raise ValueError("Fim do zip não encontrado")
    n, tam_cd, ini_cd = struct.unpack("<HII", cauda[e + 10 : e + 20])
    p = len(cauda) - (total - ini_cd)
    if p < 0:
        raise ValueError("Diretório do zip maior que o trecho lido")
    entradas = {}
    for _ in range(n):
        metodo, comp, nome_len, extra_len, coment_len = (
            struct.unpack("<H", cauda[p + 10 : p + 12])[0],
            struct.unpack("<I", cauda[p + 20 : p + 24])[0],
            *struct.unpack("<HHH", cauda[p + 28 : p + 34]),
        )
        local = struct.unpack("<I", cauda[p + 42 : p + 46])[0]
        nome = cauda[p + 46 : p + 46 + nome_len].decode("utf-8", "replace")
        entradas[nome] = (local, comp, metodo)
        p += 46 + nome_len + extra_len + coment_len
    return entradas


def linhas_remotas(url: str, entrada: tuple[int, int, int]) -> Iterator[list[str]]:
    """Linhas (já separadas por ';') de um CSV dentro do zip remoto, descomprimindo em fluxo."""
    local, comp, metodo = entrada
    with _pedir(url, local, local + 29) as r:
        cab = r.read()
    nome_len, extra_len = struct.unpack("<HH", cab[26:30])
    inicio = local + 30 + nome_len + extra_len
    d = zlib.decompressobj(-15) if metodo == 8 else None
    resto = ""
    with _pedir(url, inicio, inicio + comp - 1) as r:
        while bloco := r.read(1 << 20):
            texto = (d.decompress(bloco) if d else bloco).decode("utf-8", "replace")
            partes = (resto + texto).split("\n")
            resto = partes.pop()
            for linha in partes:
                yield linha.rstrip("\r").split(";")
        if d:
            resto += d.flush().decode("utf-8", "replace")
    if resto.strip():
        yield resto.rstrip("\r").split(";")


def _num(v: str) -> float:
    v = v.strip()
    if re.fullmatch(r"\d{1,3}(\.\d{3})+", v):  # milhar com ponto
        v = v.replace(".", "")
    try:
        return float(v.replace(".", "").replace(",", ".")) if "," in v else float(v)
    except ValueError:
        return 0.0


def resumir_acessos(linhas: Iterator[list[str]]) -> tuple[str, dict[str, dict]]:
    """(mês "AAAA-MM", {código IBGE: {uf, nome, acessos, fibra, rapida, empresas: {nome: acessos}}})."""
    cab = next(linhas)
    i = {re.sub(r"\W", "", c.lower()): k for k, c in enumerate(cab)}
    col = lambda *nomes: next(i[n] for n in nomes if n in i)  # noqa: E731
    c_ano, c_mes, c_uf, c_mun = col("ano"), col("mês", "mes"), col("uf"), col("município", "municipio")
    c_cod = col("códigoibgemunicípio", "codigoibgemunicipio", "códigoibge")
    c_emp, c_faixa, c_tec, c_qtd = col("empresa"), col("faixadevelocidade"), col("tecnologia"), col("acessos")
    por_mes: dict[str, dict[str, dict]] = defaultdict(dict)
    for r in linhas:
        if len(r) <= c_qtd:
            continue
        mes = f"{r[c_ano]}-{int(r[c_mes]):02d}" if r[c_mes].isdigit() else None
        cod = r[c_cod].strip()
        if not mes or not re.fullmatch(r"\d{7}", cod):
            continue
        q = _num(r[c_qtd])
        m = por_mes[mes].setdefault(
            cod, {"uf": r[c_uf], "nome": r[c_mun], "acessos": 0.0, "fibra": 0.0, "rapida": 0.0, "empresas": {}}
        )
        m["acessos"] += q
        if r[c_tec].strip().upper() in FIBRA:
            m["fibra"] += q
        if r[c_faixa].strip() == RAPIDA:
            m["rapida"] += q
        emp = r[c_emp].strip().upper()
        m["empresas"][emp] = m["empresas"].get(emp, 0) + q
    if not por_mes:
        raise ValueError(f"Nenhum acesso lido. Cabeçalho: {cab}")
    ultimo = max(por_mes)
    return ultimo, por_mes[ultimo]


def _sem_pontos_fora(serie: dict[str, float], limite: float = 1.25, janela: int = 6) -> dict[str, float]:
    """Tira valores fora da curva: compara cada mês com a mediana dos meses com dado até 6 meses antes e depois;
    tira o mais distante (mais de 25% acima ou abaixo, em proporção) e repete até não sobrar nenhum.

    A Anatel publicou valores errados de dez/2025 a mar/2026 (ex.: Brasil com 94 acessos por 100 habitantes,
    Rondônia com 0,07) entre meses normais. Só olha meses próximos no calendário, para não apagar uma mudança
    real de nível depois de um período sem dado (Rondônia: 19,7 em dez/2022 e 29 em abr/2026)."""
    serie = {m: v for m, v in serie.items() if v > 0}
    idx = {m: int(m[:4]) * 12 + int(m[5:7]) for m in serie}
    while True:
        pior, maior = None, math.log(limite)
        for m, v in serie.items():
            viz = sorted(serie[x] for x in serie if x != m and abs(idx[x] - idx[m]) <= janela)
            if len(viz) < 2:
                continue
            med = (viz[(len(viz) - 1) // 2] + viz[len(viz) // 2]) / 2
            if (d := abs(math.log(v / med))) > maior:
                pior, maior = m, d
        if pior is None:
            return serie
        del serie[pior]


def _todos_os_meses(serie: dict[str, float]) -> list[list]:
    """[[mês, valor ou None], ...] do primeiro ao último mês, com None onde não há dado (o gráfico mostra o buraco)."""
    if not serie:
        return []
    a, m = map(int, min(serie).split("-"))
    fim = max(serie)
    saida = []
    while (atual := f"{a}-{m:02d}") <= fim:
        saida.append([atual, serie.get(atual)])
        a, m = (a + 1, 1) if m == 12 else (a, m + 1)
    return saida


def resumir_densidade(linhas: Iterator[list[str]]) -> dict[str, list[list]]:
    """{"BR" ou UF: [[mês, acessos por 100 habitantes ou None], ...]} desde 2015.

    Densidade vazia no arquivo fica sem dado (a Anatel deixou o Brasil vazio de jan/2023 a nov/2025 e quase
    todos os estados também), e valores fora da curva saem (ver _sem_pontos_fora)."""
    cab = next(linhas)
    i = {re.sub(r"\W", "", c.lower()): k for k, c in enumerate(cab)}
    serie: dict[str, dict[str, float]] = defaultdict(dict)
    for r in linhas:
        if len(r) <= i["densidade"]:
            continue
        nivel = r[i["nívelgeográficodensidade"]].strip().lower() if "nívelgeográficodensidade" in i else ""
        if nivel not in ("brasil", "uf"):
            continue
        if not (r[i["ano"]].isdigit() and r[i["mês"]].isdigit()) or int(r[i["ano"]]) < 2015:
            continue
        if not r[i["densidade"]].strip():
            continue
        lugar = "BR" if nivel == "brasil" else r[i["uf"]].strip()
        serie[lugar][f"{r[i['ano']]}-{int(r[i['mês']]):02d}"] = round(_num(r[i["densidade"]]), 1)
    return {k: _todos_os_meses(_sem_pontos_fora(v)) for k, v in serie.items()}


def _linha(m: dict, pop: int | None) -> dict:
    total = m["acessos"]
    empresas = sorted(m["empresas"].items(), key=lambda x: -x[1])
    return {
        "acessos": int(total),
        "por100": round(100 * total / pop, 1) if pop else None,
        "fibra": round(100 * m["fibra"] / total, 1) if total else None,
        "rapida": round(100 * m["rapida"] / total, 1) if total else None,
        "empresas": len(empresas),
        "principais": [[e.title(), round(100 * q / total, 1)] for e, q in empresas[:3]] if total else [],
    }


def montar(mes: str, municipios: dict[str, dict], fixa: dict, movel: dict, pop: dict[str, int]) -> tuple[dict, dict]:
    ufs: dict[str, dict] = {}
    for m in municipios.values():
        u = ufs.setdefault(m["uf"], {"acessos": 0.0, "fibra": 0.0, "rapida": 0.0, "empresas": {}})
        for k in ("acessos", "fibra", "rapida"):
            u[k] += m[k]
        for e, q in m["empresas"].items():
            u["empresas"][e] = u["empresas"].get(e, 0) + q
    br = {"acessos": 0.0, "fibra": 0.0, "rapida": 0.0, "empresas": {}}
    for u in ufs.values():
        for k in ("acessos", "fibra", "rapida"):
            br[k] += u[k]
        for e, q in u["empresas"].items():
            br["empresas"][e] = br["empresas"].get(e, 0) + q
    pop_uf: dict[str, int] = defaultdict(int)
    sigla = {cod[:2]: m["uf"] for cod, m in municipios.items()}
    for cod, p in pop.items():
        if cod[:2] in sigla:
            pop_uf[sigla[cod[:2]]] += p
    ultimo = lambda s: s[-1][1] if s else None  # noqa: E731
    resumo = {
        "fonte": "Anatel, dados abertos de acessos (banda larga fixa e telefonia móvel)",
        "mes": mes,
        "brasil": _linha(br, sum(pop.values()) or None)
        | {"densidade_fixa": fixa.get("BR", []), "densidade_movel": movel.get("BR", [])},
        "ufs": {},
    }
    resumo["brasil"]["celular_por100"] = ultimo(movel.get("BR", []))
    detalhe = {}
    for uf, u in sorted(ufs.items()):
        resumo["ufs"][uf] = _linha(u, pop_uf.get(uf)) | {
            "densidade_fixa": fixa.get(uf, []),
            "densidade_movel": movel.get(uf, []),
            "celular_por100": ultimo(movel.get(uf, [])),
        }
        lista = [
            {"codigo": cod, "nome": m["nome"].strip()} | _linha(m, pop.get(cod))
            for cod, m in municipios.items()
            if m["uf"] == uf
        ]
        lista.sort(key=lambda x: x["nome"])
        detalhe[uf] = {"uf": uf, "mes": mes, "municipios": lista}
    return resumo, detalhe


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    idx_fixa, idx_movel = indice_zip(FIXA), indice_zip(MOVEL)
    ano = dt.date.today().year
    nome = next(n for a in (ano, ano - 1) for n in idx_fixa if re.fullmatch(rf"Acessos_Banda_Larga_Fixa_{a}\.csv", n))
    log.info("Lendo %s (grande, pode levar alguns minutos)", nome)
    mes, municipios = resumir_acessos(linhas_remotas(FIXA, idx_fixa[nome]))
    log.info("Internet fixa: %s, %d municípios", mes, len(municipios))
    fixa = resumir_densidade(linhas_remotas(FIXA, idx_fixa["Densidade_Banda_Larga_Fixa.csv"]))
    movel = resumir_densidade(linhas_remotas(MOVEL, idx_movel["Densidade_Telefonia_Movel.csv"]))
    resumo, detalhe = montar(mes, municipios, fixa, movel, _pop_municipios())
    pasta = config.PUBLICADO_DIR / "internet"
    (pasta / "uf").mkdir(parents=True, exist_ok=True)
    gravar = lambda p, d: p.write_text(json.dumps(d, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")  # noqa: E731
    gravar(pasta / "resumo.json", resumo)
    for uf, d in detalhe.items():
        gravar(pasta / "uf" / f"{uf}.json", d)
    br, ro = resumo["brasil"], resumo["ufs"].get("RO", {})
    print(f"Mês {mes}")
    print(f"Brasil: {br['acessos']} acessos fixos, {br['por100']} por 100 moradores, fibra {br['fibra']}%, "
          f"celular {br['celular_por100']} por 100")  # fmt: skip
    print(f"Rondônia: {ro.get('acessos')} acessos, {ro.get('por100')} por 100, fibra {ro.get('fibra')}%")
    pv = next((m for m in detalhe.get("RO", {}).get("municipios", []) if m["codigo"] == "1100205"), None)
    print(f"Porto Velho: {pv}")
    print(f"Gravado em {pasta}")
