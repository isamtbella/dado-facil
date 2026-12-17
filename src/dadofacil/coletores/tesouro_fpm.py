"""FPM por município: quanto cada prefeitura recebe do Fundo de Participação dos Municípios (Tesouro Nacional).

Fonte: API de Transferências Constitucionais do Tesouro Nacional
(https://apiapex.tesouro.gov.br/aria/v1/transferencias_constitucionais/custom), aberta e sem chave. Os filtros
usam códigos internos do Tesouro (estado e tipo de transferência), que o coletor busca nas tabelas da própria
API; cada linha da resposta traz o código do IBGE do município (co_ibge).

Serve para comparar, na página de cada cidade, o que o INSS paga por mês aos moradores com o que a prefeitura
recebe de FPM. Usamos a média mensal dos últimos 12 meses, porque o FPM varia muito de um mês para o outro
(três repasses por mês, que acompanham a arrecadação, e as parcelas extras de 1% em julho, setembro e
dezembro, que a API lista como outro tipo de transferência e que aqui também entram, quando existirem).

    python -m dadofacil.coletores.tesouro_fpm --teste   # tabelas de códigos e um mês de Rondônia
    python -m dadofacil.coletores.tesouro_fpm           # grava web/public/dados/fpm/
"""

from __future__ import annotations

import argparse
import json
import logging
import re
import time
import unicodedata
import urllib.parse
from collections import defaultdict
from datetime import date

from dadofacil import config
from dadofacil.coletores.antaq_portos import ESTADOS
from dadofacil.http import abrir_insistindo

log = logging.getLogger(__name__)

API = "https://apiapex.tesouro.gov.br/aria/v1/transferencias_constitucionais/custom"
CACHE = config.CACHE_DIR / "fpm"
POR_PAGINA = 1000
PAUSA = 1
MESES = 12


def _norm(texto) -> str:
    sem = unicodedata.normalize("NFKD", str(texto)).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]", "", sem)


def _get(caminho: str, params: dict | None = None):
    url = f"{API}{caminho}"
    if params:
        url += "?" + urllib.parse.urlencode({k: v for k, v in params.items() if v is not None})
    return json.loads(abrir_insistindo(url, timeout=120, tentativas=4, espera=20))


def registros(resposta) -> list[dict]:
    if isinstance(resposta, list):
        return [r for r in resposta if isinstance(r, dict)]
    if isinstance(resposta, dict):
        itens = resposta.get("registros") or resposta.get("items")
        return [r for r in (itens or []) if isinstance(r, dict)]
    return []


def _campo(r: dict, *nomes: str):
    """Primeiro campo presente (sem diferenciar maiúsculas)."""
    baixo = {k.lower(): v for k, v in r.items()}
    for n in nomes:
        if n in baixo and baixo[n] not in (None, ""):
            return baixo[n]
    return None


def codigos_estados(lista: list[dict]) -> dict[str, str]:
    """{UF: código do Tesouro} a partir de /estados (codigo + nome)."""
    saida = {}
    for r in lista:
        cod, nome = _campo(r, "codigo", "co_estado", "id"), _campo(r, "nome", "no_estado", "estado")
        uf = ESTADOS.get(_norm(nome)) if nome else None
        if uf and cod is not None:
            saida[uf] = str(cod)
    return saida


def codigos_fpm(lista: list[dict]) -> list[str]:
    """Códigos dos tipos de transferência do FPM (o FPM e as parcelas extras de 1%), sem FPE nem ajustes."""
    saida = []
    for r in lista:
        nome = _norm(_campo(r, "nome", "no_transferencia") or "")
        if nome.startswith("fpm") and "ajuste" not in nome:
            saida.append(str(_campo(r, "codigo", "co_transferencia")))
    return saida


def ler_linhas(lista: list[dict], ano: int, mes_pedido: int | None = None) -> list[tuple[str, str, str, float]]:
    """(co_ibge, nome, "AAAA-MM", valor) de cada linha; o mês vem da linha ou do pedido."""
    saida = []
    for r in lista:
        cod = _campo(r, "co_ibge", "cod_ibge", "codigo_ibge")
        valor = _campo(r, "valor", "total", "va_total")
        mes = _campo(r, "mes", "nu_mes", "me_referencia") or mes_pedido
        if cod is None or valor is None or mes is None:
            continue
        m = re.match(r"\d+", str(mes))
        if not m:
            continue
        a = _campo(r, "ano", "nu_ano") or ano
        cod = str(cod).split(".")[0]
        saida.append((cod[:7], str(_campo(r, "municipio", "no_municipio") or ""), f"{int(a)}-{int(m.group()):02d}",
                      float(str(valor).replace(",", "."))))  # fmt: skip
    return saida


def baixar_estado(cod_estado: str, ano: int, tipos: list[str], mes: int | None = None) -> list[dict]:
    itens, pagina = [], 1
    while True:
        lote = registros(_get("/por_estado_municipio", {
            "p_estado": cod_estado, "p_ano": ano, "p_mes": mes, "p_transferencia": ",".join(tipos),
            "page": pagina, "pageSize": POR_PAGINA}))  # fmt: skip
        itens += lote
        if len(lote) < POR_PAGINA:
            return itens
        pagina += 1
        time.sleep(PAUSA)


def coletar(hoje: date, estados: dict[str, str], tipos: list[str]) -> dict[str, list[tuple]]:
    """{UF: linhas} dos anos que cobrem os últimos 13 meses. Se a resposta do ano não trouxer o mês, pede mês
    a mês."""
    CACHE.mkdir(parents=True, exist_ok=True)
    anos = sorted({hoje.year, hoje.year - 1})
    por_uf: dict[str, list[tuple]] = {}
    for uf, cod in sorted(estados.items()):
        linhas = []
        for ano in anos:
            arq = CACHE / f"{uf}_{ano}.json"
            if ano < hoje.year - 1 and arq.exists():
                linhas += [tuple(x) for x in json.loads(arq.read_text(encoding="utf-8"))]
                continue
            bruto = baixar_estado(cod, ano, tipos)
            do_ano = ler_linhas(bruto, ano)
            if bruto and not do_ano:  # sem o campo mês: pede um mês por vez
                do_ano = []
                for m in range(1, (hoje.month if ano == hoje.year else 12) + 1):
                    do_ano += ler_linhas(baixar_estado(cod, ano, tipos, m), ano, m)
                    time.sleep(PAUSA)
            arq.write_text(json.dumps(do_ano, ensure_ascii=False), encoding="utf-8")
            linhas += do_ano
            time.sleep(PAUSA)
        por_uf[uf] = linhas
        log.info("%s: %s linhas", uf, len(linhas))
    return por_uf


def montar(por_uf: dict[str, list[tuple]]) -> tuple[dict, dict[str, dict]]:
    """Média mensal dos últimos 12 meses com repasse, por município."""
    todos_meses = sorted({m for linhas in por_uf.values() for _, _, m, _ in linhas})
    # um mês só conta quando quase todos os estados já têm repasse nele (o mês corrente sai pela metade)
    cheios = [m for m in todos_meses if sum(any(x[2] == m for x in ls) for ls in por_uf.values()) >= 0.9 * len(por_uf)]
    meses = cheios[-MESES:]
    if len(meses) < MESES:
        raise SystemExit(f"FPM: só {len(meses)} meses completos ({meses}); preciso de {MESES}")
    arquivos, ufs = {}, {}
    for uf, linhas in por_uf.items():
        soma, nomes = defaultdict(float), {}
        for cod, nome, m, v in linhas:
            if m in meses:
                soma[cod] += v
                nomes[cod] = nome
        municipios = [{"codigo": c, "nome": nomes[c], "fpm_12m": round(v), "fpm_mes": round(v / MESES)}
                      for c, v in sorted(soma.items()) if v > 0]  # fmt: skip
        if municipios:
            arquivos[uf] = {"uf": uf, "de": meses[0], "ate": meses[-1], "municipios": municipios}
            ufs[uf] = {"municipios": len(municipios), "fpm_mes": round(sum(x["fpm_mes"] for x in municipios))}
    resumo = {"fonte": "Tesouro Nacional, Transferências Constitucionais (FPM)", "baixado_em": date.today().isoformat(),
              "de": meses[0], "ate": meses[-1], "ufs": ufs}  # fmt: skip
    return resumo, arquivos


def gravar(resumo: dict, arquivos: dict[str, dict]) -> None:
    pasta = config.PUBLICADO_DIR / "fpm"
    (pasta / "uf").mkdir(parents=True, exist_ok=True)
    escrever = lambda p, d: p.write_text(json.dumps(d, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")  # noqa: E731
    escrever(pasta / "resumo.json", resumo)
    for uf, d in arquivos.items():
        escrever(pasta / "uf" / f"{uf}.json", d)


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--teste", action="store_true", help="tabelas de códigos e um mês de Rondônia")
    args = ap.parse_args()

    lista_estados, lista_tipos = registros(_get("/estados")), registros(_get("/transferencias"))
    estados, tipos = codigos_estados(lista_estados), codigos_fpm(lista_tipos)
    print(f"Estados: {len(estados)} de 27; exemplo: {lista_estados[:2]}")
    print(f"Tipos de transferência do FPM: {tipos}; nomes: {[_campo(r, 'nome') for r in lista_tipos][:40]}")
    if not tipos or len(estados) < 27:
        raise SystemExit("Não reconheci os códigos; me mande a saída acima")
    if args.teste:
        hoje = date.today()
        mes = hoje.month - 2 if hoje.month > 2 else 1
        bruto = baixar_estado(estados["RO"], hoje.year, tipos, mes)
        print(f"Rondônia, {hoje.year}-{mes:02d}: {len(bruto)} linhas; formato: {bruto[:2]}")
        linhas = ler_linhas(bruto, hoje.year, mes)
        soma = defaultdict(float)
        for cod, nome, _, v in linhas:
            soma[(cod, nome)] += v
        for (cod, nome), v in sorted(soma.items(), key=lambda x: -x[1])[:5]:
            print(f"  {cod} {nome}: R$ {v:,.2f}")
        if not linhas:
            print("ATENÇÃO: não reconheci co_ibge, mês ou valor nas linhas; me mande a saída acima")
        raise SystemExit(0)
    resumo, arquivos = montar(coletar(date.today(), estados, tipos))
    gravar(resumo, arquivos)
    print(f"FPM de {resumo['de']} a {resumo['ate']}: {sum(u['municipios'] for u in resumo['ufs'].values())} municípios")
    for m in arquivos.get("RO", {}).get("municipios", [])[:8]:
        print(f"  {m['codigo']} {m['nome']}: R$ {m['fpm_mes']:,} por mês (média)")
