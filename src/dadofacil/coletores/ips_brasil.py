"""Índice de Progresso Social (IPS Brasil) por município: nota geral, 3 dimensões e 12 componentes.

Fonte: IPS Brasil (Imazon, Fundação Avina, Amazônia 2030, Centro de Empreendedorismo da Amazônia e Social
Progress Imperative), https://ipsbrasil.org.br/explore/data. A planilha completa (todos os municípios) é o
botão Download > XLSX daquela página. O IPS mede resultados (saúde, saneamento, moradia, segurança, educação,
internet, meio ambiente, direitos, inclusão), com notas de 0 a 100: quanto maior, melhor. Junta 57
indicadores públicos de anos diferentes; a edição é anual (a de 2026 saiu em maio de 2026).

O site do Dado Fácil NÃO mostra ranking nem lista de melhores e piores: cada município aparece em ordem
alfabética, comparado com a média dos municípios do estado e do Brasil.

Sai uma vez por ano, então este coletor roda no computador, fora da atualização semanal, depois do coletor
do Censo (usa os nomes e os códigos de 2022):

    python -m dadofacil.coletores.ips_brasil --teste       # baixa a planilha e mostra as abas e colunas achadas
    python -m dadofacil.coletores.ips_brasil               # grava web/public/dados/ips/
    python -m dadofacil.coletores.ips_brasil arquivo.xlsx  # se o download automático falhar (ou .csv do site)

A planilha baixada fica em data/cache/ips/ (local, fora do Git). Quando sair a edição nova, troque EDICAO.

Contas: estados e Brasil = média simples das notas dos municípios (não é a nota oficial do estado, que o
relatório do IPS calcula à parte). Indicadores das edições 2024, 2025 e 2026 não são estritamente
comparáveis, então o site mostra só a edição mais recente.
"""

from __future__ import annotations

import argparse
import io
import json
import logging
import re
import unicodedata
from collections import defaultdict
from pathlib import Path

import pandas as pd

from dadofacil import config
from dadofacil.coletores.cnes_ubs import municipios_censo
from dadofacil.http import abrir_insistindo

log = logging.getLogger(__name__)

EDICAO = 2026
URL = f"https://ips-brasil.fly.storage.tigris.dev/downloads/ips-brasil-{EDICAO}-tabela.xlsx"
PAGINA = "https://ipsbrasil.org.br/explore/data"
CACHE = config.CACHE_DIR / "ips"

# Estrutura do IPS Brasil 2026: dimensão -> componentes -> indicadores (nomes como na tabela do site).
# chave = código usado no site do IPS (sort_by=dim_nhb, comp_ncmb...), também aceito como nome de coluna.
ESTRUTURA: list[dict] = [
    {"chave": "dim_nhb", "nome": "Necessidades Humanas Básicas", "componentes": [
        {"chave": "comp_ncmb", "nome": "Nutrição e Cuidados Médicos Básicos", "indicadores": [
            "Cobertura vacinal (poliomielite)", "Hospitalizações por condições sensíveis à atenção primária",
            "Mortalidade ajustada por condições sensíveis à atenção primária", "Mortalidade infantil até 5 anos",
            "Subnutrição"]},
        {"chave": "comp_as", "nome": "Água e Saneamento", "indicadores": [
            "Abastecimento de água via rede de distribuição", "Esgotamento sanitário adequado",
            "Índice de abastecimento de água", "Índice de perdas de água na distribuição"]},
        {"chave": "comp_mor", "nome": "Moradia", "indicadores": [
            "Domicílios com coleta de resíduos adequada", "Domicílios com iluminação elétrica adequada",
            "Domicílios com paredes adequadas", "Domicílios com pisos adequados"]},
        {"chave": "comp_sp", "nome": "Segurança Pessoal", "indicadores": [
            "Assassinatos de jovens", "Assassinatos de mulheres", "Homicídios", "Mortes por acidentes de transporte"]},
    ]},
    {"chave": "dim_fbe", "nome": "Fundamentos do Bem-estar", "componentes": [
        {"chave": "comp_acb", "nome": "Acesso ao Conhecimento Básico", "indicadores": [
            "Abandono no ensino fundamental", "Abandono no ensino médio", "Distorção idade-série no ensino médio",
            "Evasão no ensino médio", "Ideb ensino fundamental", "Reprovação escolar no ensino médio"]},
        {"chave": "comp_aic", "nome": "Acesso à Informação e Comunicação", "indicadores": [
            "Cobertura de internet móvel (4G/5G)", "Densidade de internet banda larga fixa",
            "Densidade de telefonia móvel", "Qualidade de internet móvel"]},
        {"chave": "comp_sbe", "nome": "Saúde e Bem-estar", "indicadores": [
            "Consumo de ultraprocessados", "Expectativa de vida", "Mortalidade entre 15 e 50 anos",
            "Mortalidade por doenças crônicas não transmissíveis", "Obesidade", "Suicídios"]},
        {"chave": "comp_qma", "nome": "Qualidade do Meio Ambiente", "indicadores": [
            "Áreas verdes urbanas", "Emissões de CO₂e por habitante", "Focos de calor",
            "Índice de Vulnerabilidade Climática dos Municípios (IVCM)",
            "Supressão da vegetação primária e secundária"]},
    ]},
    {"chave": "dim_oportunidades", "nome": "Oportunidades", "componentes": [
        {"chave": "comp_di", "nome": "Direitos Individuais", "indicadores": [
            "Acesso a programas de direitos humanos", "Existência de ações para direitos de minorias",
            "Índice de atendimento à demanda de justiça", "Resposta a processos previdenciários",
            "Resposta a processos familiares", "Taxa de congestionamento líquida de processos"]},
        {"chave": "comp_lie", "nome": "Liberdades Individuais e de Escolha", "indicadores": [
            "Acesso à cultura, lazer e esporte", "Gravidez na adolescência (menos de 19 anos)",
            "Índice de Vulnerabilidade das Famílias do CadÚnico (IVCAD)", "Praças e parques em áreas urbanas"]},
        {"chave": "comp_is", "nome": "Inclusão Social", "indicadores": [
            "Famílias em situação de rua", "Paridade de gênero na câmara municipal",
            "Paridade de negros na câmara municipal", "Violência contra indígenas", "Violência contra mulheres",
            "Violência contra negros"]},
        {"chave": "comp_aes", "nome": "Acesso à Educação Superior", "indicadores": [
            "Empregados com ensino superior", "Mulheres empregadas com ensino superior", "Nota mediana no Enem"]},
    ]},
]  # fmt: skip
# Nomes que a planilha do IPS escreve diferente do Censo 2022: (UF, nome no IPS) -> nome no Censo
NOMES_CENSO = {
    ("RN", "Arês"): "Arez",
    ("RN", "Açu"): "Assú",
    ("MG", "Barão de Monte Alto"): "Barão do Monte Alto",
    ("SE", "Gracho Cardoso"): "Graccho Cardoso",
    ("RR", "São Luiz"): "São Luiz do Anauá",
}
DIMENSOES = [d["chave"] for d in ESTRUTURA]
COMPONENTES = [c["chave"] for d in ESTRUTURA for c in d["componentes"]]


def normalizar(texto) -> str:
    t = re.sub(r"['’`´]", "", str(texto))  # D'Oeste e DOeste viram a mesma coisa
    t = unicodedata.normalize("NFKD", t).encode("ascii", "ignore").decode().lower()
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9_ ]", " ", t)).strip()


def _padrao(chave: str, nome: str) -> str:
    """Coluna com o código do site (dim_nhb) ou com o nome, com ou sem o ano/prefixo de edição."""
    return rf"^(?:{chave}|(?:ips (?:brasil )?(?:20\d\d )?)?{re.escape(normalizar(nome))}(?: 20\d\d)?)$"


COLUNAS: dict[str, str] = {
    "codigo": r"^(?:codigo|cod)(?: do)?(?: municipio)?(?: ibge)?(?: \d dig\w*)?$"
    r"|^(?:codigo |cod )?ibge|^municipality_id$",
    "municipio": r"^(?:nome do )?municipio(?: nome)?$|^municipality_name$",
    "uf": r"^(?:uf|sigla(?: da)? uf|estado|state_acronym)$",
    "ips": r"^(?:ips(?: brasil)?(?: 20\d\d)?(?: geral)?"
    r"|indice de progresso social(?: brasil)?(?: 20\d\d)?|ips_overall)$",
    **{d["chave"]: _padrao(d["chave"], d["nome"]) for d in ESTRUTURA},
    **{c["chave"]: _padrao(c["chave"], c["nome"]) for d in ESTRUTURA for c in d["componentes"]},
}


def achar_tabela(bruto: pd.DataFrame) -> pd.DataFrame | None:
    """Acha a linha do cabeçalho (código IBGE ou município + UF, IPS e as 3 dimensões) e devolve as colunas
    renomeadas. A planilha de 2026 não tem código IBGE: o município é achado pelo nome dentro da UF."""
    for i in range(min(len(bruto), 30)):
        nomes = {j: normalizar(v) for j, v in bruto.iloc[i].items() if isinstance(v, str) and v.strip()}
        mapa: dict[str, object] = {}
        for chave, padrao in COLUNAS.items():
            j = next((j for j, n in nomes.items() if re.search(padrao, n) and j not in mapa.values()), None)
            if j is not None:
                mapa[chave] = j
        tem_lugar = "codigo" in mapa or ("municipio" in mapa and "uf" in mapa)
        if tem_lugar and all(c in mapa for c in ("ips", *DIMENSOES)):
            dados = bruto.iloc[i + 1 :][list(mapa.values())].copy()
            dados.columns = list(mapa.keys())
            return dados.reset_index(drop=True)
    return None


def ler(conteudo: bytes, nome: str = "x.xlsx") -> pd.DataFrame:
    """Tabela com codigo, ips, dimensões e componentes (os que existirem) a partir do .xlsx ou .csv do site."""
    if nome.lower().endswith(".csv"):
        texto = conteudo.decode("utf-8-sig", errors="replace")
        sep = ";" if texto.split("\n", 1)[0].count(";") > texto.split("\n", 1)[0].count(",") else ","
        abas = {"csv": pd.read_csv(io.StringIO(texto), sep=sep, header=None, dtype=str)}
    else:
        abas = pd.read_excel(io.BytesIO(conteudo), sheet_name=None, header=None, dtype=object)
    for aba, bruto in abas.items():
        tabela = achar_tabela(bruto.reset_index(drop=True))
        if tabela is not None and len(tabela):
            faltam = [c for c in COMPONENTES if c not in tabela.columns]
            log.info("IPS: %d linhas na aba %s%s", len(tabela), aba, f"; sem colunas {faltam}" if faltam else "")
            return tabela
    raise SystemExit(
        "Planilha do IPS sem as colunas esperadas (código IBGE ou município e UF, Índice de Progresso Social e "
        "as 3 dimensões). "
        "Rode com --teste e confira as colunas."
    )


def nota(v) -> float | None:
    """60.24, '60,24', '1.011,65' ou '-' -> número (ou None). Notas do IPS vão de 0 a 100."""
    if v is None or (isinstance(v, float) and pd.isna(v)):
        return None
    if isinstance(v, int | float):
        x = float(v)
    else:
        t = str(v).strip()
        if not t or t in ("-", "–", "nan", "NaN"):
            return None
        if "," in t:
            t = t.replace(".", "").replace(",", ".")
        try:
            x = float(t)
        except ValueError:
            return None
    return round(x, 2) if 0 <= x <= 100 else None


def codigo6(v) -> str | None:
    t = re.sub(r"\D", "", str(v).split(".")[0]) if v is not None else ""
    return t[:6] if len(t) in (6, 7) else None


def cabecalhos(conteudo: bytes, nome: str = "x.xlsx", linhas: int = 4) -> str:
    """Começo de cada aba, para conferir as colunas quando o leitor não acha a tabela (--teste)."""
    if nome.lower().endswith(".csv"):
        return "\n".join(conteudo.decode("utf-8-sig", errors="replace").splitlines()[:linhas])
    abas = pd.read_excel(io.BytesIO(conteudo), sheet_name=None, header=None, nrows=linhas)
    return "\n".join(
        f"=== aba {aba} ({df.shape[1]} colunas)\n" + "\n".join(str([str(v)[:40] for v in r]) for r in df.values)
        for aba, df in abas.items()
    )


def _media(valores: list[float | None]) -> float | None:
    v = [x for x in valores if x is not None]
    return round(sum(v) / len(v), 2) if v else None


def montar(tabela: pd.DataFrame, censo: dict[str, tuple[str, str, str]]) -> tuple[dict, dict[str, dict], list[str]]:
    """(resumo, {UF: municípios}, códigos sem par no Censo)."""
    detalhe: dict[str, dict] = {}
    sem_par: list[str] = []
    chave = lambda nome: normalizar(nome).replace(" ", "")  # noqa: E731  ("D Oeste", "D'Oeste" e "DOeste" batem)
    por_nome = {(uf, chave(nome)): c6 for c6, (_c7, nome, uf) in censo.items()}
    for r in tabela.to_dict("records"):
        ips = nota(r.get("ips"))
        if ips is None:
            continue
        if "codigo" in tabela.columns:
            cod6 = codigo6(r.get("codigo"))
            onde = cod6 or str(r.get("codigo"))
        else:
            uf_r = str(r.get("uf") or "").strip().upper()
            nome_r = re.sub(r"\s*\([A-Z]{2}\)\s*$", "", str(r.get("municipio") or "")).strip()
            cod6 = por_nome.get((uf_r, chave(NOMES_CENSO.get((uf_r, nome_r), nome_r))))
            onde = f"{nome_r} ({uf_r})"
        if not cod6 or cod6 not in censo:
            sem_par.append(onde)
            continue
        cod7, nome, uf = censo[cod6]
        linha = {
            "codigo": cod7,
            "nome": nome,
            "ips": ips,
            "d": [nota(r.get(c)) for c in DIMENSOES],
            "c": [nota(r.get(c)) for c in COMPONENTES],
        }
        detalhe.setdefault(uf, {"uf": uf, "edicao": EDICAO, "municipios": []})["municipios"].append(linha)
    if not detalhe:
        raise SystemExit("Nenhum município da planilha bateu com o Censo")
    for d in detalhe.values():
        d["municipios"].sort(key=lambda x: normalizar(x["nome"]))  # ordem alfabética, nunca pela nota

    def bloco(ms: list[dict]) -> dict:
        return {
            "municipios": len(ms),
            "ips": _media([m["ips"] for m in ms]),
            "d": [_media([m["d"][i] for m in ms]) for i in range(len(DIMENSOES))],
            "c": [_media([m["c"][i] for m in ms]) for i in range(len(COMPONENTES))],
        }

    todos = [m for d in detalhe.values() for m in d["municipios"]]
    resumo = {
        "fonte": f"IPS Brasil {EDICAO} (Imazon e parceiros)",
        "edicao": EDICAO,
        "estrutura": ESTRUTURA,
        "brasil": bloco(todos),
        "ufs": {uf: bloco(detalhe[uf]["municipios"]) for uf in sorted(detalhe)},
    }
    return resumo, detalhe, sorted(set(sem_par))


def baixar() -> tuple[bytes, str]:
    CACHE.mkdir(parents=True, exist_ok=True)
    arq = CACHE / Path(URL).name
    if not arq.exists():
        log.info("Baixando %s", URL)
        try:
            arq.write_bytes(abrir_insistindo(URL, timeout=180))
        except Exception as e:
            raise SystemExit(
                f"Não deu para baixar a planilha ({e}). Abra {PAGINA}, clique em Download > XLSX e rode "
                f"python -m dadofacil.coletores.ips_brasil <arquivo baixado>"
            ) from e
    return arq.read_bytes(), arq.name


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("arquivo", nargs="?", help=".xlsx ou .csv baixado do site do IPS (opcional)")
    ap.add_argument("--teste", action="store_true", help="só lê a planilha e mostra as colunas achadas")
    args = ap.parse_args()
    if args.arquivo:
        conteudo, nome = Path(args.arquivo).read_bytes(), Path(args.arquivo).name
    else:
        conteudo, nome = baixar()
    try:
        tabela = ler(conteudo, nome)
    except SystemExit:
        if args.teste:
            print(cabecalhos(conteudo, nome))
        raise
    if args.teste:
        print(f"Colunas achadas ({len(tabela.columns)}): {list(tabela.columns)}")
        print(tabela.head(3).to_string())
        raise SystemExit(0)
    censo = municipios_censo()
    if not censo:
        raise SystemExit("Rode antes o coletor do Censo (python -m dadofacil.coletores.ibge_saneamento)")
    resumo, detalhe, sem_par = montar(tabela, censo)
    if sem_par:
        log.warning("%d municípios da planilha sem par no Censo: %s", len(sem_par), "; ".join(sem_par[:30]))
    pasta = config.PUBLICADO_DIR / "ips"
    (pasta / "uf").mkdir(parents=True, exist_ok=True)
    gravar = lambda p, d: p.write_text(json.dumps(d, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")  # noqa: E731
    gravar(pasta / "resumo.json", resumo)
    for uf, d in detalhe.items():
        gravar(pasta / "uf" / f"{uf}.json", d)
    n = sum(len(d["municipios"]) for d in detalhe.values())
    vazios = defaultdict(int)
    for d in detalhe.values():
        for m in d["municipios"]:
            for i, x in enumerate(m["c"]):
                vazios[COMPONENTES[i]] += x is None
    print(f"IPS Brasil {EDICAO}: {n} municípios em {len(detalhe)} estados")
    ro = resumo["ufs"].get("RO", {})
    print(f"Brasil (média dos municípios): {resumo['brasil']['ips']}; Rondônia: {ro.get('ips')}")
    pv = next((m for m in detalhe.get("RO", {}).get("municipios", []) if m["codigo"] == "1100205"), None)
    print(f"Porto Velho: {pv}")
    if any(vazios.values()):
        print(f"Componentes sem nota em algum município: { {k: v for k, v in vazios.items() if v} }")
    print(f"Gravado em {pasta}")
