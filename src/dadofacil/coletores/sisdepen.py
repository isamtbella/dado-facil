"""Prisões: pessoas presas, vagas e presos provisórios por estado (SISDEPEN, Senappen).

O SISDEPEN é preenchido por cada unidade prisional a cada semestre e publicado como uma planilha por
"ciclo" (uma linha por estabelecimento). Como sai duas vezes por ano, este coletor fica fora da
atualização semanal: roda no computador e grava o resultado pronto para o site em
web/public/dados/prisoes/resumo.json.

    python -m dadofacil.coletores.sisdepen

Contas por estado e semestre (sistema estadual; as penitenciárias federais só entram no total do Brasil):
- presos: "4.1 População prisional | Total" das unidades com cela física;
- prisão domiciliar: o mesmo campo nas linhas de prisão domiciliar (com e sem tornozeleira), quando há;
- vagas: capacidade masculina + feminina das unidades com cela física;
- provisórios: presos sem condenação.
Presos por 100 mil habitantes usa a população do Censo 2022 (a mesma da página de saneamento).
"""

from __future__ import annotations

import io
import json
import logging
import re
import urllib.parse

import pandas as pd

from dadofacil import config
from dadofacil.http import abrir_insistindo

log = logging.getLogger(__name__)

PAGINA = "https://www.gov.br/senappen/pt-br/servicos/sisdepen/bases-de-dados"
COLUNAS = {
    "tipo": "Tipo do Estabelecimento",
    "ambito": "Âmbito",
    "uf": "UF",
    "presos": "4.1 População prisional | Total",
    "provisorios": "4.1 População prisional | Presos provisórios (sem condenação) | Total",
    "vagas_m": "1.3 Capacidade do estabelecimento | Masculino | Total",
    "vagas_f": "1.3 Capacidade do estabelecimento | Feminino | Total",
}


def links(html: str) -> dict[int, tuple[str, str]]:
    """{ciclo: (referência "2025/2", url do .csv)} a partir da página de bases de dados."""
    saida = {}
    for url in re.findall(r'href="([^"]+?\.csv/@@download/file)"', html):
        url = urllib.parse.urljoin(PAGINA, url)  # a página às vezes traz o endereço sem o domínio
        m = re.search(r"/(\d+)o-ciclo-base-de-dados-(\d{4})-(\d)-semestre", url)
        if m:
            saida.setdefault(int(m.group(1)), (f"{m.group(2)}/{m.group(3)}", url))
    return dict(sorted(saida.items()))


def ler_csv(dados: bytes) -> pd.DataFrame:
    for codificacao in ("utf-8-sig", "latin-1"):
        try:
            texto = dados.decode(codificacao)
            break
        except UnicodeDecodeError:
            continue
    df = pd.read_csv(io.StringIO(texto), sep=";", dtype=str, usecols=lambda c: c.strip() in COLUNAS.values())
    df.columns = [c.strip() for c in df.columns]
    faltam = [c for c in COLUNAS.values() if c not in df.columns]
    if faltam:
        raise ValueError(f"colunas ausentes: {faltam}")
    return df


def resumir(df: pd.DataFrame) -> dict[str, dict]:
    """{UF ou BR: {presos, domiciliar, vagas, provisorios}} de um ciclo."""
    d = df.rename(columns={v: k for k, v in COLUNAS.items()})
    for c in ("presos", "provisorios", "vagas_m", "vagas_f"):
        d[c] = pd.to_numeric(d[c].str.replace(",", ".", regex=False), errors="coerce").fillna(0)
    d["domiciliar"] = d["tipo"].fillna("").str.contains("omiciliar")
    d["vagas"] = d["vagas_m"] + d["vagas_f"]
    saida = {}

    def bloco(x: pd.DataFrame) -> dict:
        cela, casa = x[~x["domiciliar"]], x[x["domiciliar"]]
        return {
            "presos": int(cela["presos"].sum()),
            "domiciliar": int(casa["presos"].sum()),
            "vagas": int(cela["vagas"].sum()),
            "provisorios": int(cela["provisorios"].sum()),
        }

    estadual = d[d["ambito"].fillna("Estadual").str.strip().str.lower() != "federal"]
    for uf, x in estadual.groupby(estadual["uf"].str.strip()):
        if re.fullmatch(r"[A-Z]{2}", str(uf)):
            saida[uf] = bloco(x)
    saida["BR"] = bloco(d)
    return saida


def montar(ciclos: dict[str, dict[str, dict]], populacao: dict[str, int]) -> dict:
    """ciclos: {"2025/2": resumir(...)}; populacao: {UF: moradores no Censo 2022}."""
    refs = sorted(ciclos)
    if not refs:
        raise RuntimeError("Nenhum ciclo do SISDEPEN foi lido (veja os avisos acima)")
    ultima = refs[-1]
    pop_br = sum(populacao.values()) or None

    def local(chave: str, pop: int | None) -> dict | None:
        atual = ciclos[ultima].get(chave)
        if not atual:
            return None
        p, v = atual["presos"], atual["vagas"]
        um_ano = ciclos.get(refs[-3]) if len(refs) >= 3 else None  # mesmo semestre do ano anterior
        antes = (um_ano or {}).get(chave)
        return {
            **atual,
            "por_vaga": round(p / v, 2) if v else None,
            "deficit": p - v,
            "pct_provisorios": round(100 * atual["provisorios"] / p, 1) if p else None,
            "por_100mil": round(100_000 * p / pop, 1) if pop else None,
            "presos_ano_antes": antes["presos"] if antes else None,
            "serie": [
                [r, ciclos[r][chave]["presos"], ciclos[r][chave]["vagas"], ciclos[r][chave]["provisorios"]]
                for r in refs
                if chave in ciclos[r]
            ],
        }

    ufs = {uf: b for uf in sorted(k for k in ciclos[ultima] if k != "BR") if (b := local(uf, populacao.get(uf)))}
    return {
        "fonte": "Senappen, SISDEPEN (Levantamento Nacional de Informações Penitenciárias)",
        "referencia": ultima,
        "ciclos": refs,
        "brasil": local("BR", pop_br),
        "ufs": ufs,
    }


def _populacao() -> dict[str, int]:
    try:
        san = json.loads((config.PUBLICADO_DIR / "saneamento" / "resumo.json").read_text(encoding="utf-8"))
        return {uf: int(v["pop"]) for uf, v in san.get("ufs", {}).items() if v.get("pop")}
    except (OSError, ValueError, KeyError):
        log.warning("Sem a população do Censo (saneamento/resumo.json): presos por 100 mil fica de fora")
        return {}


def baixar() -> dict[str, dict[str, dict]]:
    pasta = config.CACHE_DIR / "sisdepen"
    pasta.mkdir(parents=True, exist_ok=True)
    ciclos = {}
    for ciclo, (ref, url) in links(abrir_insistindo(PAGINA, timeout=120).decode("utf-8", "replace")).items():
        # o nome do arquivo entra no cache: um ciclo retificado depois ganha outro nome e é baixado de novo
        nome = re.sub(r"[^\w.-]", "_", url.split("/bases-de-dados/")[-1].split("/@@")[0])
        cache = pasta / f"{nome}.json"
        if cache.exists():
            ciclos[ref] = json.loads(cache.read_text(encoding="utf-8"))
            continue
        try:
            resumo = resumir(ler_csv(abrir_insistindo(url, timeout=600)))
        except (OSError, ValueError) as e:
            log.warning("Ciclo %d (%s) ficou de fora: %s", ciclo, ref, e)
            continue
        ciclos[ref] = resumo
        cache.write_text(json.dumps(resumo), encoding="utf-8")
        log.info("Ciclo %d (%s): %d presos em cela no Brasil", ciclo, ref, resumo["BR"]["presos"])
    return ciclos


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    dados = montar(baixar(), _populacao())
    destino = config.PUBLICADO_DIR / "prisoes" / "resumo.json"
    destino.parent.mkdir(parents=True, exist_ok=True)
    destino.write_text(json.dumps(dados, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    br, ro = dados["brasil"], dados["ufs"].get("RO", {})
    print(f"Referência: {dados['referencia']} ({len(dados['ciclos'])} semestres)")
    print(f"Brasil: {br['presos']} presos em cela, {br['vagas']} vagas, {br['por_vaga']} por vaga, "
          f"{br['pct_provisorios']}% provisórios, {br['domiciliar']} em prisão domiciliar")  # fmt: skip
    print(f"Rondônia: {ro.get('presos')} presos, {ro.get('vagas')} vagas, {ro.get('por_100mil')} por 100 mil")
    print(f"Gravado em {destino}")
