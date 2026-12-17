"""Aposentadorias e INSS por município: quantos benefícios o INSS paga e quanto, por mês (dados abertos do INSS).

Fonte: "Benefícios emitidos" do Plano de Dados Abertos do INSS (dadosabertos.inss.gov.br, CC-BY), um .zip
por mês, publicado cerca de um mês depois (o de outubro sai no fim de novembro). Cada linha é um benefício
pago no mês, sem identificação de pessoas. Contamos pelo município ONDE A PESSOA MORA (quando o arquivo
traz essa coluna; senão, pelo município de pagamento, e o resumo avisa).

O arquivo é grande, então este coletor roda no computador, fora da atualização semanal. O resultado
do mês fica em data/cache/inss/AAAA-MM.json (pequeno) e o .zip é apagado depois de lido.

    python -m dadofacil.coletores.inss_beneficios --teste          # lê o começo do mês e mostra as colunas
    python -m dadofacil.coletores.inss_beneficios                  # mês mais recente (depois do coletor do Censo)
    python -m dadofacil.coletores.inss_beneficios --arquivo x.zip  # usa um arquivo já baixado pelo navegador

Conferência: o Boletim Estatístico da Previdência (BEPS) de out/2026 dá cerca de 43 milhões de benefícios e
R$ 81 bilhões no Brasil. O coletor mostra o total para comparar.
"""

from __future__ import annotations

import argparse
import csv
import datetime as dt
import io
import json
import logging
import re
import sys
import urllib.parse
import zipfile
from collections import Counter
from pathlib import Path

from dadofacil import config
from dadofacil.coletores.pni_vacinacao import _existe, _limpo, baixar, codigo6, meses_recentes

log = logging.getLogger(__name__)

URL_MES = (
    "https://armazenamento-dadosabertos.s3.sa-east-1.amazonaws.com/PDA_2025_2027/Grupos_de_dados/"
    "Benef%C3%ADcios+emitidos/D.DLK.FRM.000.DADOSABERTOS.EMITIDOS_{ano}{mes:02d}.zip"
)
PAGINA = "https://dadosabertos.inss.gov.br/dataset/beneficios-emitidos-plano-de-dados-abertos-jun-2023-a-dez-2027"
CACHE = config.CACHE_DIR / "inss"
BRUTOS = config.ROOT / "data" / "raw" / "inss"

# grupo no site -> códigos de espécie do INSS (a coluna pode trazer "42" ou "42 - Aposentadoria por ...")
GRUPOS: list[tuple[str, set[int], list[str]]] = [
    # (nome, códigos, palavras no nome da espécie, para quando não vier o código)
    ("Aposentadoria por idade", {7, 8, 41, 52, 78, 81}, ["aposentadoria por idade"]),
    ("Aposentadoria por tempo de contribuição", {42, 43, 44, 45, 49, 57, 72, 82},
     ["tempo de contribuicao", "tempo de servico"]),
    ("Aposentadoria especial", {46}, ["aposentadoria especial"]),
    ("Aposentadoria por incapacidade (invalidez)", {4, 5, 6, 11, 32, 33, 34, 51, 83, 92},
     ["invalidez", "incapacidade permanente"]),
    ("Pensão por morte", {1, 2, 3, 21, 22, 23, 27, 28, 29, 55, 84, 93}, ["pensao por morte", "pensao"]),
    ("Auxílios (doença, acidente, reclusão)", {13, 18, 25, 31, 36, 39, 91, 94, 95}, ["auxilio"]),
    ("BPC para pessoa idosa", {88}, ["amparo social ao idoso", "bpc idoso", "loas idoso"]),
    ("BPC para pessoa com deficiência", {87}, ["pessoa portadora de deficiencia", "pessoa com deficiencia"]),
]  # fmt: skip
OUTROS = "Outros benefícios"
NOMES_GRUPOS = [g for g, _, _ in GRUPOS] + [OUTROS]
APOSENTADORIAS = [i for i, (g, _, _) in enumerate(GRUPOS) if g.startswith("Aposentadoria")]
BPC = [i for i, (g, _, _) in enumerate(GRUPOS) if g.startswith("BPC")]


def grupo_da_especie(v: str) -> int:
    """Índice em NOMES_GRUPOS pelo código da espécie (ou pelo nome, se não houver código)."""
    m = re.match(r"\s*0*(\d{1,3})\b", str(v or ""))
    if m:
        cod = int(m.group(1))
        for i, (_, cods, _) in enumerate(GRUPOS):
            if cod in cods:
                return i
        # código fora da lista (pensões especiais por lei, renda mensal vitalícia...) fica em "Outros"
        return len(GRUPOS)
    texto = _limpo(v)
    for i, (_, _, palavras) in enumerate(GRUPOS):
        if any(f" {p} " in texto or p in texto for p in palavras):
            return i
    return len(GRUPOS)


def valor(v: str) -> float | None:
    """'1.234,56', '1234.56', 'R$ 1.234,56' -> 1234.56."""
    s = re.sub(r"[^\d,.\-]", "", str(v or ""))
    if not s:
        return None
    if "," in s:
        s = s.replace(".", "").replace(",", ".")
    elif s.count(".") > 1:
        s = s.replace(".", "")
    try:
        return float(s)
    except ValueError:
        return None


# ---------------------------------------------------------------- colunas
def _acha(cabecalho: list[str], *exigidas: str, sem: tuple[str, ...] = ()) -> int | None:
    """Primeira coluna cujo nome (sem acento) tem todas as palavras exigidas e nenhuma das proibidas."""
    for i, c in enumerate(cabecalho):
        n = _limpo(c)
        if all(p in n for p in exigidas) and not any(p in n for p in sem):
            return i
    return None


def posicoes(cabecalho: list[str]) -> dict[str, int]:
    pos: dict[str, int | None] = {
        # município de residência primeiro; o de pagamento é o plano B
        "mun_res": _acha(cabecalho, "mun", "resid"),
        "mun_pag": _acha(cabecalho, "mun", "pag") or _acha(cabecalho, "mun", " uo ") or _acha(cabecalho, "mun", " ol "),
        "uf": _acha(cabecalho, " uf ", sem=("mun",)),
        "especie": _acha(cabecalho, "especie"),
        # o arquivo de 2026 chama o valor pago de "credito"
        "valor": _acha(cabecalho, "valor", "liq")
        or _acha(cabecalho, "vl", "liq")
        or _acha(cabecalho, "valor")
        or _acha(cabecalho, "credito"),
    }
    if pos["mun_res"] is None and pos["mun_pag"] is None:
        pos["mun_pag"] = _acha(cabecalho, "municipio")
    achadas = {k: v for k, v in pos.items() if v is not None}
    if not ({"mun_res", "mun_pag"} & achadas.keys()) or "especie" not in achadas:
        raise SystemExit(
            "Colunas de município ou de espécie não encontradas. Mande este cabeçalho para ajustar o coletor:\n"
            + ", ".join(cabecalho)
        )
    return achadas


def linhas_do_zip(caminho: Path):
    """(cabeçalho, iterador de linhas) do maior .csv do .zip.

    No arquivo do INSS o cabeçalho vem separado por vírgula e as linhas por ponto e vírgula (com vírgula
    decimal no valor), então o separador de cada parte é descoberto separadamente.
    """
    if zipfile.is_zipfile(caminho):
        zf = zipfile.ZipFile(caminho)
        membro = max((i for i in zf.infolist() if not i.is_dir()), key=lambda i: i.file_size)
        bruto = zf.open(membro)
    else:
        bruto = open(caminho, "rb")
    buf = io.BufferedReader(bruto, buffer_size=8 << 20)
    inicio = buf.peek(1 << 20)[: 1 << 20]
    try:
        inicio.decode("utf-8")
        cod = "utf-8-sig"
    except UnicodeDecodeError as e:
        cod = "utf-8-sig" if e.start > len(inicio) - 4 else "latin-1"
    texto = io.TextIOWrapper(buf, encoding=cod, errors="replace", newline="")
    primeira = texto.readline()
    sep_cab = max([";", ",", "\t", "|"], key=primeira.count)
    cabecalho = [c.strip().strip('"').lower() for c in next(csv.reader([primeira], delimiter=sep_cab))]
    amostra = inicio.decode(cod, errors="replace").splitlines()[1:6]
    # nas linhas, a vírgula pode ser decimal: só vale como separador se não houver outro
    contagem = {s: sum(x.count(s) for x in amostra) for s in [";", "\t", "|"]}
    sep = max(contagem, key=contagem.get) if any(contagem.values()) else ","
    return cabecalho, csv.reader(texto, delimiter=sep)


# grafias do INSS que não batem com o Censo nem tirando acentos e sinais: (UF, nome do INSS) -> nome no Censo
# "UF:nome" quando o nome existe em vários estados e a UF do INSS é a da superintendência (vale a vizinha)
APELIDOS = {
    ("RN", "acu"): "assu",
    ("PE", "lagoadoitaenga"): "lagoadeitaenga",
    ("PE", "belemdesaofrancisco"): "belemdosaofrancisco",
    ("MT", "poxoreo"): "poxoreu",
    ("MT", "santoantoniodoleverger"): "santoantoniodeleverger",
    ("BA", "muquemdesaofrancisco"): "muquemdosaofrancisco",
    ("MG", "saothomedasletras"): "saotomedasletras",
    ("MG", "baraodemontealto"): "baraodomontealto",
    ("RR", "saoluiz"): "saoluizdoanaua",
    ("SC", "rionegro"): "PR:rionegro",
    ("DF", "saodomingos"): "GO:saodomingos",
    ("MA", "filadelfia"): "TO:filadelfia",
    ("PE", "boavista"): "PB:boavista",
    ("PE", "iguatu"): "CE:iguatu",
    ("MT", "ipora"): "GO:ipora",
}


def chave_nome(nome: str) -> str:
    """'Sant'Ana do Livramento' e 'SANTANA DO LIVRAMENTO' -> 'santanadolivramento'."""
    return re.sub(r"[^a-z0-9]", "", _limpo(nome))


def _busca(uf: str, nome: str, por_nome: dict[tuple[str, str], str]) -> str | None:
    k = chave_nome(nome)
    k = APELIDOS.get((uf, k), k)
    if ":" in k:
        uf, k = k.split(":", 1)
    # a UF do INSS às vezes é a da superintendência (Luziânia aparece como DF): vale o nome, se for único no país
    return por_nome.get((uf, k)) or por_nome.get(("*", k))


def chave_municipio(v: str, uf: str, por_nome: dict[tuple[str, str], str]) -> str | None:
    """Código de 6 dígitos a partir de um código IBGE (6 ou 7 dígitos), de "21541-SP-TATUI" ou de nome + UF."""
    texto = str(v or "").strip()
    m = re.match(r"^\d+\s*-\s*([A-Za-z]{2})\s*-\s*(.+)$", texto)  # código do INSS - UF - nome
    if m:
        if "invalid" in _limpo(m.group(2)):
            return None
        return _busca(m.group(1).upper(), m.group(2), por_nome)
    cod = codigo6(texto)
    if cod:
        return cod
    if re.search(r"[A-Za-z]", texto):
        nome = re.sub(r"\s*[-/]\s*[A-Z]{2}\s*$", "", texto)  # "PORTO VELHO - RO" -> "PORTO VELHO"
        return _busca(str(uf or "").strip().upper(), nome, por_nome)
    return None


def agregar(cabecalho: list[str], leitor, por_nome: dict[tuple[str, str], str], limite: int | None = None) -> dict:
    """{'municipios': {cód6: [benefícios, valor, (qtd, valor) por grupo...]}, ...} de um mês."""
    pos = posicoes(cabecalho)
    base = "residencia" if "mun_res" in pos else "pagamento"
    imu = pos.get("mun_res", pos.get("mun_pag"))
    # residência inválida ou desconhecida: usa o município de pagamento (contado à parte)
    ipg = pos.get("mun_pag") if "mun_res" in pos else None
    pelo_pagamento = 0
    iuf, iva = pos.get("uf"), pos.get("valor")
    # o arquivo pode trazer duas colunas "especie" (código e nome): junta as duas
    ies_todas = [i for i, c in enumerate(cabecalho) if "especie" in _limpo(c)] or [pos["especie"]]
    ies = max(ies_todas)
    ng = len(NOMES_GRUPOS)
    por_mun: dict[str, list[float]] = {}
    especies = Counter()
    sem_mun = lidas = sem_valor = curtas = 0
    exemplos: list[list[str]] = []
    nao_achados = Counter()
    soma_valor = 0.0
    cache_g: dict[str, int] = {}
    for lidas, lin in enumerate(leitor, 1):
        if limite and lidas > limite:
            lidas -= 1
            break
        if len(exemplos) < 3:
            exemplos.append(lin)
        if len(lin) <= max(imu, ies):
            curtas += 1
            continue
        uf = lin[iuf] if iuf is not None and iuf < len(lin) else ""
        cod = chave_municipio(lin[imu], uf, por_nome)
        if cod is None and ipg is not None and ipg < len(lin):
            cod = chave_municipio(lin[ipg], uf, por_nome)
            if cod is not None:
                pelo_pagamento += 1
        if cod is None:
            sem_mun += 1
            nao_achados[lin[imu].strip()] += 1
            continue
        esp = " - ".join(dict.fromkeys(lin[i].strip() for i in ies_todas if lin[i].strip()))
        g = cache_g.get(esp)
        if g is None:
            g = cache_g[esp] = grupo_da_especie(esp)
        especies[esp] += 1
        v = valor(lin[iva]) if iva is not None and iva < len(lin) else None
        if v is None:
            sem_valor += 1
            v = 0.0
        soma_valor += v
        conta = por_mun.get(cod)
        if conta is None:
            conta = por_mun[cod] = [0.0] * (2 + 2 * ng)
        conta[0] += 1
        conta[1] += v
        conta[2 + 2 * g] += 1
        conta[3 + 2 * g] += v
        if lidas % 5_000_000 == 0:
            log.info("  %d milhões de linhas", lidas // 1_000_000)
    return {
        "grupos": NOMES_GRUPOS,
        "base": base,
        "linhas": lidas,
        "sem_municipio": sem_mun,
        "sem_valor": sem_valor,
        "linhas_curtas": curtas,  # linhas com menos colunas que o cabeçalho (ignoradas)
        "pelo_pagamento": pelo_pagamento,  # residência inválida: contado pelo município de pagamento
        "exemplos": exemplos,
        "municipios_nao_achados": nao_achados.most_common(30),
        "valor_total": round(soma_valor, 2),
        "especies": [[e, NOMES_GRUPOS[cache_g[e]], q] for e, q in especies.most_common(60)],
        "municipios": {k: [round(x, 2) for x in v] for k, v in por_mun.items()},
    }


# ---------------------------------------------------------------- download
def url_do_mes(ano: int, mes: int) -> str | None:
    url = URL_MES.format(ano=ano, mes=mes)
    return url if _existe(url) else None


def mes_mais_recente(arquivo: Path | None, por_nome, manter_zip: bool = False) -> dict:
    """Agregado do mês mais recente publicado (do cache, de um arquivo dado ou baixando)."""
    if arquivo:
        m = re.search(r"(20\d{2})(\d{2})", arquivo.name)
        rotulo = f"{m.group(1)}-{m.group(2)}" if m else dt.date.today().strftime("%Y-%m")
        cab, leitor = linhas_do_zip(arquivo)
        return {"mes": rotulo, "url": str(arquivo.name)} | agregar(cab, leitor, por_nome)
    for ano, mes in meses_recentes(dt.date.today(), 4):
        rotulo = f"{ano}-{mes:02d}"
        arq = CACHE / f"{rotulo}.json"
        if arq.exists():
            d = json.loads(arq.read_text(encoding="utf-8"))
            if d.get("grupos") == NOMES_GRUPOS:
                return d
        url = url_do_mes(ano, mes)
        if not url:
            log.info("%s ainda não publicado", rotulo)
            continue
        log.info("%s: baixando %s", rotulo, url)
        zp = baixar(url, BRUTOS / f"{rotulo}{Path(urllib.parse.urlsplit(url).path).suffix or '.zip'}")
        cab, leitor = linhas_do_zip(zp)
        d = {"mes": rotulo, "url": url} | agregar(cab, leitor, por_nome)
        CACHE.mkdir(parents=True, exist_ok=True)
        arq.write_text(json.dumps(d, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        if not manter_zip:
            zp.unlink(missing_ok=True)
        return d
    raise SystemExit(f"Nenhum dos últimos 4 meses encontrado. Baixe o .zip em {PAGINA} e use --arquivo")


# ---------------------------------------------------------------- montagem
def _bloco(conta: list[float], pop: int | None) -> dict:
    ng = len(NOMES_GRUPOS)
    grupos = [[NOMES_GRUPOS[i], int(conta[2 + 2 * i]), round(conta[3 + 2 * i])] for i in range(ng)]
    q = int(conta[0])
    return {
        "beneficios": q,
        "valor": round(conta[1]),
        "por100": round(100 * q / pop, 1) if pop and q else None,
        "valor_por_morador": round(conta[1] / pop, 2) if pop else None,
        "medio": round(conta[1] / q, 2) if q else None,
        "aposentadorias": sum(int(conta[2 + 2 * i]) for i in APOSENTADORIAS),
        "bpc": sum(int(conta[2 + 2 * i]) for i in BPC),
        "grupos": [g for g in grupos if g[1]],
    }


def montar(
    d: dict, censo: dict[str, tuple[str, str, str]], pop: dict[str, int]
) -> tuple[dict, dict[str, dict], list[str]]:
    """(resumo, {UF: municípios}, códigos sem par no Censo) a partir do agregado do mês."""
    largura = 2 + 2 * len(NOMES_GRUPOS)
    soma: dict[str, list[float]] = {}
    sem_par = []
    for cod6, conta in d["municipios"].items():
        if cod6 not in censo:
            sem_par.append(cod6)
            continue
        uf = censo[cod6][2]
        for lugar in (cod6, uf, "BR"):
            alvo = soma.setdefault(lugar, [0.0] * largura)
            for i, v in enumerate(conta):
                alvo[i] += v
    pop_uf: dict[str, int] = {}
    for cod7, _nome, uf in censo.values():
        pop_uf[uf] = pop_uf.get(uf, 0) + pop.get(cod7, 0)
    detalhe: dict[str, dict] = {}
    for cod6, (cod7, nome, uf) in censo.items():
        if cod6 in soma:
            linha = {"codigo": cod7, "nome": nome} | _bloco(soma[cod6], pop.get(cod7))
            detalhe.setdefault(uf, {"uf": uf, "mes": d["mes"], "municipios": []})["municipios"].append(linha)
    for x in detalhe.values():
        x["municipios"].sort(key=lambda m: m["nome"])
    resumo = {
        "fonte": "INSS, Plano de Dados Abertos: benefícios emitidos (dadosabertos.inss.gov.br)",
        "mes": d["mes"],
        "base": d["base"],  # "residencia" ou "pagamento": de qual município é a contagem
        "grupos": NOMES_GRUPOS,
        "brasil": _bloco(soma["BR"], sum(pop.values()) or None) if "BR" in soma else None,
        "ufs": {uf: _bloco(soma[uf], pop_uf.get(uf) or None) for uf in sorted(detalhe)},
    }
    return resumo, detalhe, sorted(sem_par)


def _por_nome(censo: dict[str, tuple[str, str, str]]) -> dict[tuple[str, str], str]:
    """(UF, nome compacto) -> código; e ("*", nome) para os nomes que só existem num estado."""
    saida = {(uf, chave_nome(nome)): cod6 for cod6, (_c7, nome, uf) in censo.items()}
    vezes = Counter(chave_nome(nome) for _c7, nome, _uf in censo.values())
    for cod6, (_c7, nome, _uf) in censo.items():
        if vezes[chave_nome(nome)] == 1:
            saida[("*", chave_nome(nome))] = cod6
    return saida


def teste(arquivo: Path | None, censo, n: int = 300_000) -> None:
    """Lê o começo do mês mais recente e mostra colunas e espécies (não grava nada)."""
    if not arquivo:
        for ano, mes in meses_recentes(dt.date.today(), 4):
            url = url_do_mes(ano, mes)
            print(f"{ano}-{mes:02d}: {url or 'não publicado'}")
            if url:
                arquivo = baixar(url, BRUTOS / f"{ano}-{mes:02d}.zip")
                break
    if not arquivo:
        raise SystemExit(f"Nenhum mês encontrado. Baixe o .zip em {PAGINA} e use --arquivo")
    cab, leitor = linhas_do_zip(arquivo)
    print("Colunas:", ", ".join(cab))
    pos = posicoes(cab)
    print("Usadas:", {k: cab[v] for k, v in pos.items()})
    d = agregar(cab, leitor, _por_nome(censo), limite=n)
    print(f"{d['linhas']} linhas lidas; contagem por município de {d['base']}")
    print(f"Sem município reconhecido: {d['sem_municipio']}; sem valor: {d['sem_valor']}")
    print(f"Linhas com menos colunas que o cabeçalho (ignoradas): {d['linhas_curtas']}")
    print(f"Residência inválida, contados pelo município de pagamento: {d['pelo_pagamento']}")
    if d["municipios_nao_achados"]:
        print("Municípios não achados no Censo (mais comuns):")
        for nome, q in d["municipios_nao_achados"][:20]:
            print(f"  {q:>8}  {nome}")
    print("Primeiras linhas como o coletor leu:")
    for x in d["exemplos"]:
        print(f"  ({len(x)} colunas) {x}")
    print(f"Valor somado: {d['valor_total']:,.2f}")
    print("Espécies mais comuns (no arquivo -> grupo no site):")
    for e, g, q in d["especies"][:40]:
        print(f"  {q:>8}  {e}  ->  {g}")
    print("O .zip ficou em", arquivo, "(o coletor completo reaproveita e apaga depois)")


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--teste", action="store_true", help="só lê o começo do arquivo e mostra as colunas")
    ap.add_argument("--arquivo", type=Path, help=".zip ou .csv já baixado")
    ap.add_argument("--manter-zip", action="store_true", help="não apaga o .zip depois de ler")
    args = ap.parse_args()

    from dadofacil.coletores.cnes_ubs import municipios_censo
    from dadofacil.coletores.seguranca_publica import _pop_municipios

    censo = municipios_censo()
    if not censo:
        raise SystemExit("Rode antes o coletor do Censo (python -m dadofacil.coletores.ibge_saneamento)")
    if args.teste:
        teste(args.arquivo, censo)
        sys.exit()

    d = mes_mais_recente(args.arquivo, _por_nome(censo), args.manter_zip)
    resumo, detalhe, sem_par = montar(d, censo, _pop_municipios())
    if sem_par:
        log.warning("%d códigos sem município no Censo: %s", len(sem_par), ", ".join(sem_par[:10]))
    outros = [(e, q) for e, g, q in d["especies"] if g == OUTROS]
    if outros:
        log.info("Mais frequentes em 'Outros benefícios': %s", "; ".join(f"{e} ({q})" for e, q in outros[:12]))
    pasta = config.PUBLICADO_DIR / "inss"
    (pasta / "uf").mkdir(parents=True, exist_ok=True)
    gravar = lambda p, x: p.write_text(json.dumps(x, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")  # noqa: E731
    gravar(pasta / "resumo.json", resumo)
    for uf, x in detalhe.items():
        gravar(pasta / "uf" / f"{uf}.json", x)
    br, ro = resumo["brasil"] or {}, resumo["ufs"].get("RO", {})
    print(f"Mês {resumo['mes']}, contagem por município de {resumo['base']}")
    print(f"Brasil: {br.get('beneficios'):,} benefícios, R$ {br.get('valor'):,} no mês")
    print("Para conferir: o BEPS de out/2026 dá cerca de 43 milhões de benefícios e R$ 81 bilhões")
    print(f"Rondônia: {ro.get('beneficios')} benefícios, R$ {ro.get('valor')}")
    pv = next((m for m in detalhe.get("RO", {}).get("municipios", []) if m["codigo"] == "1100205"), None)
    print(f"Porto Velho: {pv}")
    print(f"Gravado em {pasta}; depois: git add -A web/public/dados/inss")
