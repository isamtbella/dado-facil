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

# alguns ciclos (2024/1 e 2025/1, retificados) trazem a coluna com outro nome
SINONIMOS = {"Tipo de Recolhimento": "Tipo do Estabelecimento"}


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
    validas = set(COLUNAS.values()) | set(SINONIMOS)
    df = pd.read_csv(io.StringIO(texto), sep=";", dtype=str, usecols=lambda c: c.strip() in validas)
    df.columns = [SINONIMOS.get(c.strip(), c.strip()) for c in df.columns]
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


# ---------- perfil do semestre mais recente: idade, cor, escolaridade, crimes, trabalho, estudo, mulheres, óbitos
SECOES_PERFIL = ("5.1 ", "5.2 ", "5.6 ", "5.9 ", "5.14 ", "6.1 ", "6.3 ", "6.4 ", "6.8 ")
INSTRUCAO = {
    "Analfabeto": "Sem estudo ou só alfabetizado",
    "Alfabetizado": "Sem estudo ou só alfabetizado",
    "Ensino Fundamental Incompleto": "Fundamental incompleto",
    "Ensino Fundamental Completo": "Fundamental completo",
    "Ensino Médio Incompleto": "Médio incompleto",
    "Ensino Médio Completo": "Médio completo",
    "Ensino Superior Incompleto": "Superior incompleto ou mais",
    "Ensino Superior Completo": "Superior incompleto ou mais",
    "Ensino acima de Superior Completo": "Superior incompleto ou mais",
}
ESTUDO = (
    "Alfabetização",
    "Ensino Fundamental",
    "Ensino Médio",
    "Ensino Superior",
    "Curso Técnico",
    "Curso de Formação",
)
OBITOS = {
    "naturais": "naturais",
    "criminais": "criminais",
    "suic": "suicidios",
    "acident": "acidentais",
    "desconhec": "sem_causa",
}


def _partes(coluna: str) -> list[str]:
    return [p.strip() for p in coluna.split("|")]


def ler_perfil(dados: bytes) -> pd.DataFrame:
    """As colunas do perfil (e as que dizem o estado e o tipo da unidade), com os números já convertidos."""
    for codificacao in ("utf-8-sig", "latin-1"):
        try:
            texto = dados.decode(codificacao)
            break
        except UnicodeDecodeError:
            continue
    base = {COLUNAS["tipo"], COLUNAS["ambito"], COLUNAS["uf"]}
    df = pd.read_csv(
        io.StringIO(texto), sep=";", dtype=str,
        usecols=lambda c: c.strip() in base or c.strip() in SINONIMOS or c.strip().startswith(SECOES_PERFIL),
    )  # fmt: skip
    df.columns = [SINONIMOS.get(c.strip(), c.strip()) for c in df.columns]
    for c in df.columns:
        if c not in base:
            df[c] = pd.to_numeric(df[c].str.replace(",", ".", regex=False), errors="coerce").fillna(0)
    return df


def _crime(nome: str) -> str:
    return re.sub(r"\s*\((Art|Lei)[^)]*\)?.*$", "", nome).strip()


def resumir_perfil(df: pd.DataFrame) -> dict:
    """Somas de um conjunto de unidades (só as com cela física)."""
    d = df[~df[COLUNAS["tipo"]].fillna("").str.contains("omiciliar")]
    soma = {c: float(d[c].sum()) for c in d.columns if c not in (COLUNAS["tipo"], COLUNAS["ambito"], COLUNAS["uf"])}
    lista = lambda pares: [[k, int(round(v))] for k, v in pares.items()]  # noqa: E731
    idade, raca, instrucao, grupos, crimes = {}, {}, {}, {}, {}
    sexo = {"homens": 0, "mulheres": 0}
    trabalho = estudo = trabalha_e_estuda = 0.0
    mulheres = {"gestantes": 0.0, "lactantes": 0.0, "filhos": 0.0}
    obitos = {v: 0.0 for v in OBITOS.values()}
    for col, v in soma.items():
        p = _partes(col)
        sec, total = p[0].split(" ")[0], p[-1] == "Total"
        if sec == "5.1" and total and len(p) == 3:
            if p[1] in ("Masculino", "Feminino"):
                sexo["homens" if p[1] == "Masculino" else "mulheres"] += v
            elif p[1] != "Não informado":
                idade[p[1]] = idade.get(p[1], 0) + v
        elif sec == "5.2" and total and len(p) == 3 and p[1] not in ("Masculino", "Feminino", "Não informado"):
            raca[p[1]] = raca.get(p[1], 0) + v
        elif sec == "5.6" and total and len(p) == 3:
            grupo = next((g for k, g in INSTRUCAO.items() if p[1].startswith(k)), None)
            if grupo:
                instrucao[grupo] = instrucao.get(grupo, 0) + v
        elif sec == "5.9":
            if "gestantes" in p[-1].lower():
                mulheres["gestantes"] += v
            elif "lactantes" in p[-1].lower():
                mulheres["lactantes"] += v
            elif total:
                mulheres["filhos"] += v
        elif sec == "5.14" and total and len(p) >= 4:
            grupo = _crime(re.sub(r"^Grupo:\s*", "", p[2], flags=re.I))
            grupos[grupo] = grupos.get(grupo, 0) + v
            crime = _crime(p[3])
            crimes[crime] = crimes.get(crime, 0) + v
        elif sec == "6.1" and total:
            trabalho += v
        elif sec == "6.3" and total and p[1].startswith(ESTUDO):
            estudo += v
        elif sec == "6.4" and p[-1] in ("Masculino", "Feminino"):
            trabalha_e_estuda += v
        elif sec == "6.8" and total:
            chave = next((o for k, o in OBITOS.items() if k in p[1].lower()), None)
            if chave:
                obitos[chave] += v
    ordem_instrucao = list(dict.fromkeys(INSTRUCAO.values()))
    return {
        "sexo": {k: int(round(v)) for k, v in sexo.items()},
        "idade": lista(idade),
        "raca": lista(raca),
        "instrucao": [[g, int(round(instrucao[g]))] for g in ordem_instrucao if g in instrucao],
        "grupos_crime": sorted(lista(grupos), key=lambda x: -x[1]),
        "crimes": sorted(lista(crimes), key=lambda x: -x[1])[:10],
        "incidencias": int(round(sum(grupos.values()))),
        "trabalho": int(round(trabalho)),
        "estudo": int(round(estudo)),
        "trabalha_e_estuda": int(round(trabalha_e_estuda)),
        "mulheres": {k: int(round(v)) for k, v in mulheres.items()},
        "obitos": {k: int(round(v)) for k, v in obitos.items()} | {"total": int(round(sum(obitos.values())))},
    }


def resumir_perfis(df: pd.DataFrame) -> dict[str, dict]:
    """{UF ou BR: perfil}; os estados só com o sistema estadual, o Brasil com tudo (como em resumir)."""
    saida = {}
    estadual = df[df[COLUNAS["ambito"]].fillna("Estadual").str.strip().str.lower() != "federal"]
    for uf, x in estadual.groupby(estadual[COLUNAS["uf"]].str.strip()):
        if re.fullmatch(r"[A-Z]{2}", str(uf)):
            saida[uf] = resumir_perfil(x)
    saida["BR"] = resumir_perfil(df)
    return saida


def montar(
    ciclos: dict[str, dict[str, dict]], populacao: dict[str, int], perfis: dict[str, dict] | None = None
) -> dict:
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
        perfil = (perfis or {}).get(chave)
        if perfil:
            perfil = perfil | {"obitos_por_mil": round(1000 * perfil["obitos"]["total"] / p, 2) if p else None}
        return {
            **atual,
            "perfil": perfil,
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


def baixar() -> tuple[dict[str, dict[str, dict]], dict[str, dict]]:
    """(resumo de cada ciclo, perfis do ciclo mais recente)."""
    pasta = config.CACHE_DIR / "sisdepen"
    pasta.mkdir(parents=True, exist_ok=True)
    ciclos = {}
    todos = links(abrir_insistindo(PAGINA, timeout=120).decode("utf-8", "replace"))
    for ciclo, (ref, url) in todos.items():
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
    perfis: dict[str, dict] = {}
    if todos:
        ciclo, (ref, url) = max(todos.items())
        nome = re.sub(r"[^\w.-]", "_", url.split("/bases-de-dados/")[-1].split("/@@")[0])
        cache = pasta / f"perfil-{nome}.json"
        if cache.exists():
            perfis = json.loads(cache.read_text(encoding="utf-8"))
        else:
            try:
                perfis = resumir_perfis(ler_perfil(abrir_insistindo(url, timeout=600)))
                cache.write_text(json.dumps(perfis, ensure_ascii=False), encoding="utf-8")
            except (OSError, ValueError) as e:
                log.warning("Perfil do ciclo %d (%s) ficou de fora: %s", ciclo, ref, e)
    return ciclos, perfis


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    ciclos, perfis = baixar()
    dados = montar(ciclos, _populacao(), perfis)
    destino = config.PUBLICADO_DIR / "prisoes" / "resumo.json"
    destino.parent.mkdir(parents=True, exist_ok=True)
    destino.write_text(json.dumps(dados, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    br, ro = dados["brasil"], dados["ufs"].get("RO", {})
    print(f"Referência: {dados['referencia']} ({len(dados['ciclos'])} semestres)")
    print(f"Brasil: {br['presos']} presos em cela, {br['vagas']} vagas, {br['por_vaga']} por vaga, "
          f"{br['pct_provisorios']}% provisórios, {br['domiciliar']} em prisão domiciliar")  # fmt: skip
    print(f"Rondônia: {ro.get('presos')} presos, {ro.get('vagas')} vagas, {ro.get('por_100mil')} por 100 mil")
    pf = ro.get("perfil") or {}
    print(f"Perfil RO: idade {pf.get('idade')}; crimes {pf.get('crimes', [])[:3]}; "
          f"trabalham {pf.get('trabalho')}, estudam {pf.get('estudo')}, óbitos {pf.get('obitos')}")  # fmt: skip
    print(f"Gravado em {destino}")
