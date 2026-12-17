"""Farmácias credenciadas no Programa Farmácia Popular (Ministério da Saúde).

O ministério publica uma planilha com as farmácias participantes: CNPJ, razão social, endereço, bairro,
município e UF. Ela é atualizada sem data fixa, então este coletor fica fora da atualização semanal e
roda no computador (o site do ministério costuma recusar acessos de fora do Brasil):

    python -m dadofacil.coletores.farmacia_popular              # baixa a planilha do ministério
    python -m dadofacil.coletores.farmacia_popular arquivo.xlsx  # ou usa um arquivo já baixado

O resultado vai para web/public/dados/farmacia/. As colunas são achadas pelo nome, e o município é
ligado ao código do IBGE pelos arquivos do Censo já publicados (saneamento/uf), que também dizem quais
cidades não têm nenhuma farmácia credenciada.
"""

from __future__ import annotations

import io
import json
import logging
import re
import sys
import unicodedata
import urllib.request
from datetime import date
from email.utils import parsedate_to_datetime
from pathlib import Path

import pandas as pd

from dadofacil import config
from dadofacil.http import NAVEGADOR
from dadofacil.privacidade import sem_cpf
from dadofacil.texto import corrigir

log = logging.getLogger(__name__)

URL = (
    "https://www.gov.br/saude/pt-br/composicao/sectics/farmacia-popular/publicacoes/"
    "farmacias-participante-do-programa-farmacia-popular/@@download/file"
)

# coluna do arquivo (normalizada) -> nome que usamos
COLUNAS = {
    "cnpj": r"^cnpj",
    "nome": r"^(nome fantasia|fantasia)",
    "razao": r"^razao",
    "endereco": r"^(endereco|logradouro)",
    "numero": r"^(numero|nº|n)$",
    "bairro": r"^bairro",
    "cep": r"^cep",
    "telefone": r"^(telefone|fone)",
    "municipio": r"^(municipio|cidade)",
    "uf": r"^(uf|estado)$",
}
OBRIGATORIAS = ["endereco", "municipio", "uf"]

# Nomes que a planilha escreve diferente do IBGE (normalizados): planilha -> IBGE
ALIASES = {
    "barao de monte alto": "barao do monte alto",
    "dona eusebia": "dona euzebia",
    "gracho cardoso": "graccho cardoso",
    "santo antonio do leverger": "santo antonio de leverger",
    "sao luis do paraitinga": "sao luiz do paraitinga",
    "sao thome das letras": "sao tome das letras",
}


def normalizar(texto) -> str:
    t = re.sub(r"['’`´]", "", str(texto))  # D'Oeste e DOeste viram a mesma coisa
    t = unicodedata.normalize("NFKD", t).encode("ascii", "ignore").decode().lower()
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9 ]", " ", t)).strip()


def titulo(texto) -> str:
    """'DROGARIA SAO JOSE LTDA - ME' -> 'Drogaria Sao Jose Ltda - ME'"""
    if texto is None or (isinstance(texto, float) and pd.isna(texto)) or str(texto).strip().lower() == "nan":
        return ""
    palavras = []
    for i, p in enumerate(str(texto).strip().split()):
        b = p.lower()
        if b in {"me", "epp", "eireli", "s/a", "s.a."} or re.fullmatch(r"[ivx]{2,4},?", b):
            palavras.append(b.upper())
        elif b in {"de", "da", "do", "das", "dos", "e"} and i > 0:
            palavras.append(b)
        else:
            palavras.append(b[:1].upper() + b[1:])
    return corrigir(" ".join(palavras))


def achar_tabela(bruto: pd.DataFrame) -> pd.DataFrame | None:
    """Acha a linha do cabeçalho (a que tem UF, município e endereço) e devolve as colunas renomeadas."""
    for i, linha in bruto.head(30).iterrows():
        nomes = {j: normalizar(v) for j, v in linha.items() if isinstance(v, str)}
        mapa = {}
        for chave, padrao in COLUNAS.items():
            j = next((j for j, n in nomes.items() if re.search(padrao, n) and j not in mapa.values()), None)
            if j is not None:
                mapa[chave] = j
        if all(c in mapa for c in OBRIGATORIAS):
            dados = bruto.iloc[i + 1 :][list(mapa.values())]
            dados.columns = list(mapa.keys())
            return dados.dropna(subset=["municipio", "uf"]).reset_index(drop=True)
    return None


def ler(conteudo: bytes) -> pd.DataFrame:
    abas = pd.read_excel(io.BytesIO(conteudo), sheet_name=None, header=None, dtype=str)
    for aba, bruto in abas.items():
        tabela = achar_tabela(bruto.reset_index(drop=True))
        if tabela is not None and len(tabela):
            log.info("Farmácias: %d linhas na aba %s", len(tabela), aba)
            return tabela
    raise RuntimeError("Planilha da Farmácia Popular sem as colunas esperadas (UF, município, endereço)")


def municipios_censo() -> dict[str, dict[str, tuple[str, str]]]:
    """{UF: {nome normalizado: (código IBGE, nome)}} a partir dos arquivos do Censo já publicados."""
    saida: dict[str, dict[str, tuple[str, str]]] = {}
    for arq in sorted((config.PUBLICADO_DIR / "saneamento" / "uf").glob("*.json")):
        dados = json.loads(arq.read_text(encoding="utf-8"))
        saida[dados["uf"]] = {normalizar(m["nome"]): (m["codigo"], m["nome"]) for m in dados["municipios"]}
    return saida


def receita() -> dict[str, dict]:
    """Dados da Receita por CNPJ (nome fantasia, endereço, situação), se o coletor receita_cnpj já rodou."""
    caminho = config.CACHE_DIR / "farmacia" / "receita.csv.gz"
    if not caminho.exists():
        return {}
    df = pd.read_csv(caminho, dtype=str).fillna("")
    return {r["cnpj"]: r for r in df.to_dict("records")}


def _endereco_receita(r: dict) -> str:
    rua = " ".join(p for p in (r.get("tipo", ""), r.get("logradouro", "")) if p).strip()
    numero = r.get("numero", "").strip()
    if numero and numero.upper() not in ("S/N", "SN", "0"):
        rua = f"{rua}, {numero}"
    elif numero:
        rua = f"{rua}, s/n"
    complemento = r.get("complemento", "").strip()
    return titulo(f"{rua} - {complemento}" if complemento else rua)


def montar(
    tabela: pd.DataFrame,
    cidades: dict,
    data_lista: str | None,
    baixada_em: str | None = None,
    cnpjs: dict[str, dict] | None = None,
) -> tuple[dict[str, dict], list[str]]:
    """Arquivos do site e a lista de municípios do arquivo que não foram achados no Censo."""
    cnpjs = receita() if cnpjs is None else cnpjs
    por_uf: dict[str, dict[str, list]] = {}
    nao_achados = set()
    fora = 0  # CNPJ baixado, inapto ou suspenso na Receita
    vistos = set()
    for r in tabela.to_dict("records"):
        uf = str(r["uf"]).strip().upper()
        nome_mun = normalizar(r["municipio"])
        cidade = cidades.get(uf, {}).get(nome_mun) or cidades.get(uf, {}).get(ALIASES.get(nome_mun, ""))
        if cidade is None:
            nao_achados.add(f"{r['municipio']} ({uf})")
            continue
        endereco = titulo(r.get("endereco"))
        numero = str(r.get("numero") or "").strip()
        if numero and numero.lower() != "nan" and numero not in endereco:
            endereco = f"{endereco}, {numero}"
        cnpj = re.sub(r"\D", "", str(r.get("cnpj") or ""))
        chave = (cnpj, normalizar(endereco)) if cnpj else (normalizar(r.get("razao")), normalizar(endereco))
        if chave in vistos:
            continue
        vistos.add(chave)
        razao = sem_cpf(titulo(r.get("razao")))
        nome = titulo(r.get("nome")) if isinstance(r.get("nome"), str) and r.get("nome").strip() else razao
        bairro = titulo(r.get("bairro"))
        cep = re.sub(r"\D", "", str(r.get("cep") or ""))
        rf = cnpjs.get(cnpj)
        if rf:
            if rf.get("situacao") not in ("ativa", ""):
                fora += 1
                continue
            nome = titulo(rf["fantasia"]) if rf.get("fantasia", "").strip() else nome
            endereco = _endereco_receita(rf) or endereco
            bairro = titulo(rf.get("bairro")) or bairro
            cep = re.sub(r"\D", "", rf.get("cep", "")) or cep
        nome = sem_cpf(nome)
        farmacia = {
            "nome": nome,
            "endereco": endereco,
            "bairro": bairro,
            "cep": f"{cep[:5]}-{cep[5:]}" if len(cep) == 8 else None,
            "cnpj": cnpj or None,
        }
        if razao and normalizar(razao) != normalizar(nome):
            farmacia["razao"] = razao
        por_uf.setdefault(uf, {}).setdefault(cidade[0], []).append(farmacia)
    # data_lista: data do arquivo no site do ministério (quando ele informa); baixada_em: quando foi baixado
    fonte = {
        "fonte": "Ministério da Saúde, Programa Farmácia Popular",
        "data_lista": data_lista,
        "baixada_em": baixada_em or date.today().isoformat(),
        "receita": next((v["origem"] for v in cnpjs.values() if v.get("origem")), None) if cnpjs else None,
    }
    resumo = {**fonte, "ufs": {}, "total": 0, "fora_receita": fora}
    arquivos: dict[str, dict] = {}
    for uf, nomes in sorted(cidades.items()):
        lista = por_uf.get(uf, {})
        municipios = []
        for codigo, nome in sorted(nomes.values(), key=lambda x: normalizar(x[1])):
            farmacias = sorted(lista.get(codigo, []), key=lambda f: (normalizar(f["bairro"]), normalizar(f["nome"])))
            municipios.append({"codigo": codigo, "nome": nome, "farmacias": farmacias})
        total = sum(len(m["farmacias"]) for m in municipios)
        com = sum(1 for m in municipios if m["farmacias"])
        resumo["ufs"][uf] = {"farmacias": total, "municipios_com": com, "municipios": len(municipios)}
        resumo["total"] += total
        arquivos[f"farmacia/uf/{uf}.json"] = {**fonte, "uf": uf, "municipios": municipios}
    return {"farmacia/resumo.json": resumo, **arquivos}, sorted(nao_achados)


def baixar() -> tuple[bytes, str | None]:
    pedido = urllib.request.Request(URL, headers={"User-Agent": NAVEGADOR})
    with urllib.request.urlopen(pedido, timeout=300) as r:
        modificado = r.headers.get("Last-Modified")
        return r.read(), parsedate_to_datetime(modificado).date().isoformat() if modificado else None


def gravar(arquivos: dict[str, dict], destino: Path | None = None) -> None:
    destino = destino or config.PUBLICADO_DIR
    for nome, conteudo in arquivos.items():
        caminho = destino / nome
        caminho.parent.mkdir(parents=True, exist_ok=True)
        caminho.write_text(json.dumps(conteudo, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    if len(sys.argv) > 1:
        caminho = Path(sys.argv[1])
        conteudo, data_lista = caminho.read_bytes(), None
    else:
        conteudo, data_lista = baixar()
    tabela = ler(conteudo)
    cidades = municipios_censo()
    if not cidades:
        raise SystemExit("Rode antes o coletor do Censo (python -m dadofacil.coletores.ibge_saneamento)")
    arquivos, nao_achados = montar(tabela, cidades, data_lista)
    gravar(arquivos)
    resumo = arquivos["farmacia/resumo.json"]
    print(f"Data da lista no site: {data_lista or 'não informada'}")
    print(f"{resumo['total']} farmácias em {len(tabela)} linhas do arquivo")
    if resumo.get("receita"):
        print(f"Com dados da Receita ({resumo['receita']}): {resumo['fora_receita']} tiradas por CNPJ não ativo")
    else:
        print(
            "Sem dados da Receita ainda: rode python -m dadofacil.coletores.receita_cnpj para nome e endereço completos"
        )
    print(f"Colunas encontradas: {list(tabela.columns)}")
    ro = resumo["ufs"].get("RO", {})
    print(f"Rondônia: {ro.get('farmacias')} farmácias, {ro.get('municipios_com')} de {ro.get('municipios')} cidades")
    pv = next(m for m in arquivos["farmacia/uf/RO.json"]["municipios"] if m["codigo"] == "1100205")
    print(f"Porto Velho: {len(pv['farmacias'])} farmácias. Exemplo: {pv['farmacias'][:1]}")
    if nao_achados:
        print(f"Municípios do arquivo não achados no Censo ({len(nao_achados)}): {nao_achados[:15]}")
