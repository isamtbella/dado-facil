"""Comércio exterior por porto e por via: exportações e importações por alfândega, via de transporte e estado
(Comex Stat, MDIC/Secex).

Complementa a página Portos e rios enquanto o Estatístico Aquaviário da ANTAQ está fora do ar, mas mede
outra coisa, e a página diz isso:
- só comércio exterior: NÃO inclui cabotagem (costa do Brasil) nem o transporte pelos rios dentro do país;
- a alfândega (URF) é onde a mercadoria passou pela Receita, e a via é a de saída ou entrada no país. A soja
  de Rondônia que desce o Madeira de barcaça e sai por Itacoatiara (AM) ou Santarém (PA) aparece como
  exportação de Rondônia, via marítima, nas alfândegas do Porto de Manaus (que atende Itacoatiara) e de Santarém;
- o estado é o que produziu a mercadoria exportada ou o que recebeu a importada (campo SG_UF_NCM);
- valores em dólar (FOB) e em quilos líquidos, não em toneladas movimentadas como na ANTAQ.

Fonte principal: API do Comex Stat (https://api-comexstat.mdic.gov.br, aberta e sem chave), já somada por
mês, estado, via e alfândega. Se a API falhar, o coletor usa os arquivos anuais da base de dados bruta
(EXP_AAAA.csv e IMP_AAAA.csv, separados por ";") que estiverem em data/cache/comex/, baixados de
https://balanca.mdic.gov.br/balanca/bd/comexstat-bd/ncm/

    python -m dadofacil.coletores.comex_portos --teste   # um pedido pequeno: mostra o formato e o Brasil
    python -m dadofacil.coletores.comex_portos           # grava web/public/dados/comex/
    python -m dadofacil.coletores.comex_portos --novo    # baixa tudo de novo (ignora o cache)

Os anos fechados ficam no cache (data/cache/comex/, fora do Git); o ano corrente e o anterior são pedidos de
novo, porque a Secex ainda revisa esses meses.
"""

from __future__ import annotations

import argparse
import json
import logging
import re
import time
import unicodedata
import urllib.error
import urllib.request
from datetime import date

import pandas as pd

from dadofacil import config
from dadofacil.coletores.antaq_portos import ESTADOS

log = logging.getLogger(__name__)

API = "https://api-comexstat.mdic.gov.br"
BRUTA = "https://balanca.mdic.gov.br/balanca/bd/comexstat-bd/ncm"
CACHE = config.CACHE_DIR / "comex"
ANO_INICIO = 2023
PAUSA = 10  # a API recusa pedidos em sequência (429) e pede 10 s de espera
TENTATIVAS = 5
FLUXOS = {"exp": "export", "imp": "import"}
# vias pela água; as outras somam em "outras" (aérea, rodoviária, ferroviária, dutos, postal...)
VIAS_AGUA = {"01": "maritima", "02": "fluvial", "03": "lacustre"}
UFS = set(ESTADOS.values())


def _norm(texto) -> str:
    sem = unicodedata.normalize("NFKD", str(texto)).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]", "", sem)


def _pedir(caminho: str, corpo: dict | None = None) -> dict:
    """GET (sem corpo) ou POST com JSON, tentando de novo em 429, 5xx e falha de conexão."""
    dados = json.dumps(corpo).encode() if corpo is not None else None
    cab = {"User-Agent": config.USER_AGENT, "Accept": "application/json"}
    if dados:
        cab["Content-Type"] = "application/json"
    for i in range(TENTATIVAS):
        try:
            req = urllib.request.Request(f"{API}{caminho}", data=dados, headers=cab)
            with urllib.request.urlopen(req, timeout=180) as r:
                return json.loads(r.read())
        except urllib.error.HTTPError as e:
            if (e.code != 429 and e.code < 500) or i == TENTATIVAS - 1:
                raise
            motivo = f"HTTP {e.code}"
        except (urllib.error.URLError, TimeoutError, OSError) as e:
            if i == TENTATIVAS - 1:
                raise
            motivo = type(e).__name__
        espera = PAUSA * (i + 1)
        log.warning("Comex Stat: %s; nova tentativa em %ds", motivo, espera)
        time.sleep(espera)
    raise RuntimeError("inalcançável")


def linhas(resposta) -> list[dict]:
    """A API devolve {"data": {"list": [...]}} nas consultas e {"data": [...]} nas tabelas."""
    d = resposta.get("data", resposta) if isinstance(resposta, dict) else resposta
    if isinstance(d, dict):
        d = d.get("list", [])
    while isinstance(d, list) and len(d) == 1 and isinstance(d[0], list):
        d = d[0]
    return [x for x in (d or []) if isinstance(x, dict)]


def tabela_codigos(lista: list[dict], digitos: int) -> dict[str, str]:
    """{código: nome} de /tables/ways (2 dígitos) ou /tables/urf (7 dígitos), qualquer que seja o nome do campo."""
    saida = {}
    for r in lista:
        valores = [str(v).strip() for v in r.values() if v is not None]
        cod = next((v for v in valores if re.fullmatch(rf"\d{{{digitos}}}", v)), None)
        if cod is None:  # "0817600 - ALF - PORTO DE SANTOS"
            cod = next((m.group(1) for v in valores if (m := re.match(rf"(\d{{{digitos}}})\s*-", v))), None)
        nome = next((v for v in valores if not re.fullmatch(r"\d+", v)), cod)
        if cod:
            saida[cod.zfill(digitos)] = re.sub(rf"^\d{{{digitos}}}\s*-\s*", "", nome or cod).strip()
    return saida


MINUSCULAS = {"de", "do", "da", "dos", "das", "e"}


def nome_alfandega(nome: str) -> str:
    """Nome legível da alfândega: tira ALF/IRF do começo e deixa só as iniciais maiúsculas (ex.: Porto de Manaus)."""
    n = re.sub(r"^(ALF|IRF|DRF)\s*-?\s+", "", str(nome).strip(), flags=re.I).strip() or str(nome)
    palavras = n.lower().split()
    return " ".join(p if i and p in MINUSCULAS else p[:1].upper() + p[1:] for i, p in enumerate(palavras))


def _codigo(linha: dict, palavra: str, digitos: int, nomes: dict[str, str]) -> str | None:
    """Código da via ou da alfândega numa linha da consulta: pelo valor numérico ou pelo nome."""
    por_nome = {_norm(n): c for c, n in nomes.items()}
    for k, v in linha.items():
        if palavra not in k.lower() or v is None:
            continue
        v = str(v).strip()
        if re.fullmatch(r"\d+", v) and len(v) <= digitos:
            return v.zfill(digitos)
        if m := re.match(rf"(\d{{{digitos}}})\s*-", v):
            return m.group(1)
        if _norm(v) in por_nome:
            return por_nome[_norm(v)]
    return None


def _uf(linha: dict) -> str | None:
    for k, v in linha.items():
        if "state" not in k.lower() and "uf" not in k.lower() or v is None:
            continue
        v = str(v).strip()
        if v.upper() in UFS:
            return v.upper()
        if _norm(v) in ESTADOS:
            return ESTADOS[_norm(v)]
    return None


def ler_consulta(lista: list[dict], fluxo: str, vias: dict, urfs: dict) -> pd.DataFrame:
    """Linhas da API -> fluxo, mes ("2026-10"), uf, via, urf, fob, kg. Linha sem estado (ex.: "não declarado")
    entra só no Brasil (uf vazio)."""
    saida = []
    for r in lista:
        ano, mes = r.get("year"), r.get("monthNumber")
        if ano is None or mes is None:
            continue
        saida.append({
            "fluxo": fluxo,
            "mes": f"{int(ano):04d}-{int(mes):02d}",
            "uf": _uf(r) or "",
            "via": _codigo(r, "via", 2, vias) or "00",
            "urf": _codigo(r, "urf", 7, urfs) or "0000000",
            "fob": float(r.get("metricFOB") or 0),
            "kg": float(r.get("metricKG") or 0),
        })  # fmt: skip
    return pd.DataFrame(saida, columns=["fluxo", "mes", "uf", "via", "urf", "fob", "kg"])


def consultar(fluxo: str, ano: int, ate_mes: int) -> list[dict]:
    corpo = {
        "flow": FLUXOS[fluxo],
        "monthDetail": True,
        "period": {"from": f"{ano}-01", "to": f"{ano}-{ate_mes:02d}"},
        "filters": [],
        "details": ["state", "via", "urf"],
        "metrics": ["metricFOB", "metricKG"],
    }
    return linhas(_pedir("/general?language=pt", corpo))


def ler_bruta(arquivo, fluxo: str) -> pd.DataFrame:
    """Arquivo EXP_AAAA.csv / IMP_AAAA.csv da base bruta, somado como a consulta da API."""
    import duckdb

    sql = f"""
        SELECT CO_ANO AS ano, CO_MES AS mes, SG_UF_NCM AS uf, CAST(CO_VIA AS VARCHAR) AS via,
               CAST(CO_URF AS VARCHAR) AS urf, SUM(VL_FOB) AS fob, SUM(KG_LIQUIDO) AS kg
        FROM read_csv('{arquivo}', delim=';', header=true, all_varchar=false)
        GROUP BY ALL
    """
    df = duckdb.sql(sql).df()
    df["fluxo"] = fluxo
    df["mes"] = [f"{int(a):04d}-{int(m):02d}" for a, m in zip(df["ano"], df["mes"], strict=True)]
    df["uf"] = df["uf"].astype(str).str.upper().where(lambda s: s.isin(UFS), "")
    df["via"] = df["via"].astype(str).str.zfill(2)
    df["urf"] = df["urf"].astype(str).str.zfill(7)
    return df[["fluxo", "mes", "uf", "via", "urf", "fob", "kg"]]


def baixar(hoje: date, novo: bool, vias: dict, urfs: dict) -> pd.DataFrame:
    CACHE.mkdir(parents=True, exist_ok=True)
    partes = []
    for ano in range(ANO_INICIO, hoje.year + 1):
        for fluxo in FLUXOS:
            arq = CACHE / f"{fluxo}_{ano}.json"
            bruta = CACHE / f"{fluxo.upper()}_{ano}.csv"
            recente = ano >= hoje.year - 1
            if novo or recente or not arq.exists():
                try:
                    lista = consultar(fluxo, ano, 12 if ano < hoje.year else hoje.month)
                    if not lista:
                        raise ValueError("resposta vazia")
                    arq.write_text(json.dumps(lista, ensure_ascii=False), encoding="utf-8")
                    time.sleep(PAUSA)
                except Exception as e:
                    if bruta.exists():
                        log.warning("Comex Stat %s %s: %s; usando %s", fluxo, ano, e, bruta.name)
                        partes.append(ler_bruta(bruta, fluxo))
                        continue
                    if not arq.exists():
                        raise SystemExit(
                            f"Comex Stat {fluxo} {ano}: {e}. Sem cópia guardada: baixe {BRUTA}/"
                            f"{fluxo.upper()}_{ano}.csv para {CACHE}/ e rode de novo."
                        ) from e
                    log.warning("Comex Stat %s %s: %s; usando a cópia guardada", fluxo, ano, e)
            partes.append(ler_consulta(json.loads(arq.read_text(encoding="utf-8")), fluxo, vias, urfs))
    return pd.concat(partes, ignore_index=True)


def _t(kg: float) -> int:
    return round(kg / 1000)


def bloco(df: pd.DataFrame, meses: list[str], urfs: dict[str, str]) -> dict:
    """Números de um lugar (Brasil ou estado): 12 meses mais recentes, série mensal pela água e alfândegas."""
    ultimos = set(meses[-12:])
    doze = df[df["mes"].isin(ultimos)]
    agua = doze[doze["via"].isin(VIAS_AGUA)]

    def soma(d: pd.DataFrame) -> dict:
        g = d.groupby("fluxo")[["fob", "kg"]].sum()
        return {f: {"usd": round(g.loc[f, "fob"]) if f in g.index else 0,
                    "t": _t(g.loc[f, "kg"]) if f in g.index else 0} for f in FLUXOS}  # fmt: skip

    por_via = {}
    for nome, d in [("maritima", doze[doze["via"] == "01"]), ("fluvial", doze[doze["via"].isin(["02", "03"])]),
                    ("outras", doze[~doze["via"].isin(VIAS_AGUA)])]:  # fmt: skip
        por_via[nome] = soma(d)

    s = df[df["via"].isin(VIAS_AGUA)].copy()
    s["tipo"] = s["via"].map(lambda v: "maritima" if v == "01" else "fluvial")
    g = s.groupby(["mes", "fluxo", "tipo"])["kg"].sum()
    serie = [[m, *(_t(g.get((m, f, t), 0)) for f in FLUXOS for t in ("maritima", "fluvial"))] for m in meses]

    alf = []
    for urf, d in agua.groupby("urf"):
        if urf == "0000000":
            continue
        tot = soma(d)
        kg_flu = d[d["via"] != "01"]["kg"].sum()
        kg = d["kg"].sum()
        alf.append({"urf": urf, "nome": nome_alfandega(urfs.get(urf, urf)),
                    **{f"{f}_usd": tot[f]["usd"] for f in FLUXOS}, **{f"{f}_t": tot[f]["t"] for f in FLUXOS},
                    "fluvial_pct": round(100 * kg_flu / kg, 1) if kg else None})  # fmt: skip
    alf = [a for a in alf if a["exp_t"] or a["imp_t"] or a["exp_usd"] or a["imp_usd"]]
    alf.sort(key=lambda a: _norm(a["nome"]))  # ordem alfabética, nunca pelo valor
    return {"de": meses[-12], "ate": meses[-1], "agua": soma(agua), "por_via": por_via, "serie": serie,
            "alfandegas": alf}  # fmt: skip


def meses_completos(df: pd.DataFrame) -> list[str]:
    """Meses de ANO_INICIO até o último com dado (exportação e importação)."""
    ultimo = min(df[df["fluxo"] == f]["mes"].max() for f in FLUXOS)
    todos = pd.period_range(f"{ANO_INICIO}-01", ultimo, freq="M").strftime("%Y-%m").tolist()
    return todos


def montar(df: pd.DataFrame, urfs: dict[str, str]) -> tuple[dict, dict[str, dict]]:
    meses = meses_completos(df)
    df = df[df["mes"].isin(meses)]
    if len(meses) < 12:
        raise SystemExit(f"Comex Stat: só {len(meses)} meses; preciso de pelo menos 12")
    brasil = bloco(df, meses, urfs)
    por_uf, ufs = {}, {}
    for uf in sorted(set(df["uf"]) & UFS):
        b = bloco(df[df["uf"] == uf], meses, urfs)
        por_uf[uf] = {"uf": uf, **b}
        ufs[uf] = {"agua": b["agua"], "alfandegas": len(b["alfandegas"])}
    resumo = {
        "fonte": "Comex Stat (MDIC/Secex), exportações e importações por estado, via e alfândega",
        "baixado_em": date.today().isoformat(),
        "ano_inicio": ANO_INICIO,
        "ate": meses[-1],
        "brasil": brasil,
        "ufs": ufs,
    }
    return resumo, por_uf


def gravar(resumo: dict, por_uf: dict[str, dict]) -> None:
    pasta = config.PUBLICADO_DIR / "comex"
    (pasta / "uf").mkdir(parents=True, exist_ok=True)
    escrever = lambda p, d: p.write_text(json.dumps(d, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")  # noqa: E731
    escrever(pasta / "resumo.json", resumo)
    for velho in (pasta / "uf").glob("*.json"):
        if velho.stem not in por_uf:
            velho.unlink()
    for uf, d in por_uf.items():
        escrever(pasta / "uf" / f"{uf}.json", d)


def tabelas() -> tuple[dict, dict]:
    """Nomes das vias e das alfândegas (guardados no cache por 30 dias)."""
    CACHE.mkdir(parents=True, exist_ok=True)
    saida = []
    for nome, caminho, dig in [("vias", "/tables/ways?language=pt", 2), ("urf", "/tables/urf?language=pt", 7)]:
        arq = CACHE / f"tabela_{nome}.json"
        if not arq.exists() or time.time() - arq.stat().st_mtime > 30 * 24 * 3600:
            try:
                arq.write_text(json.dumps(tabela_codigos(linhas(_pedir(caminho)), dig), ensure_ascii=False))
                time.sleep(PAUSA)
            except Exception as e:
                if not arq.exists():
                    log.warning("Tabela %s: %s; os nomes ficam como código", nome, e)
                    saida.append({})
                    continue
        saida.append(json.loads(arq.read_text(encoding="utf-8")))
    return saida[0], saida[1]


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--teste", action="store_true", help="um pedido pequeno: mostra o formato e o Brasil")
    ap.add_argument("--novo", action="store_true", help="ignora o cache e baixa tudo de novo")
    args = ap.parse_args()

    vias, urfs = tabelas()
    print(f"Vias: {vias}")
    print(f"Alfândegas: {len(urfs)}; exemplo: {list(urfs.items())[:3]}")
    if args.teste:
        hoje = date.today()
        mes = hoje.month - 2 if hoje.month > 2 else 1
        corpo = {"flow": "export", "monthDetail": True, "period": {"from": f"{hoje.year}-{mes:02d}",
                 "to": f"{hoje.year}-{mes:02d}"}, "filters": [],
                 "details": ["state", "via", "urf"], "metrics": ["metricFOB", "metricKG"]}  # fmt: skip
        lista = linhas(_pedir("/general?language=pt", corpo))
        print(f"Exportações em {hoje.year}-{mes:02d}: {len(lista)} linhas; formato: {lista[:2]}")
        df = ler_consulta(lista, "exp", vias, urfs)
        print("Rondônia, maiores linhas (só para conferir o formato):")
        ro = df[df["uf"] == "RO"].groupby(["via", "urf"])[["fob", "kg"]].sum()
        print(ro.sort_values("kg", ascending=False).head(10))
        if df.empty or (df["uf"] == "").all() or (df["urf"] == "0000000").all():
            print("ATENÇÃO: não reconheci estado ou alfândega nas linhas; me mande a saída acima")
        raise SystemExit(0)

    df = baixar(date.today(), args.novo, vias, urfs)
    resumo, por_uf = montar(df, urfs)
    gravar(resumo, por_uf)
    b = resumo["brasil"]
    print(f"Comex Stat até {resumo['ate']} ({b['de']} a {b['ate']}): {len(por_uf)} estados")
    for nome, v in b["por_via"].items():
        print(f"  Brasil, {nome}: exportou {v['exp']['t']:,} t (US$ {v['exp']['usd']:,}); importou {v['imp']['t']:,} t")
    if "RO" in por_uf:
        ro = por_uf["RO"]
        print(f"  Rondônia pela água: exportou {ro['agua']['exp']['t']:,} t; alfândegas de saída:")
        for a in [a for a in ro["alfandegas"] if a["exp_t"]]:
            print(f"    {a['nome']}: {a['exp_t']:,} t exportadas, {a['fluvial_pct']}% via fluvial")
    print(f"Gravado em {config.PUBLICADO_DIR / 'comex'}")
