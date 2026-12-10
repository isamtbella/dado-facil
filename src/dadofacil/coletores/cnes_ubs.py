"""Postos de saúde e Unidades Básicas de Saúde (UBS): CNES, Cadastro Nacional de Estabelecimentos de Saúde.

O Ministério da Saúde publica no OpenDataSUS a relação dos estabelecimentos do CNES (CSV compactado).
Ficam só os da atenção primária: posto de saúde (tipo 01), centro de saúde/UBS (02) e unidade móvel
fluvial (32, os barcos que atendem comunidades ribeirinhas). Desses, saem os que não são porta aberta para
a população (ver aberta_ao_publico): clínicas particulares cadastradas como UBS, unidades de presídios e de
órgãos estaduais sem atendimento SUS. Roda no computador, uma vez por mês:

    python -m dadofacil.coletores.cnes_ubs              # baixa do OpenDataSUS
    python -m dadofacil.coletores.cnes_ubs arquivo.zip  # ou usa um arquivo já baixado (.zip ou .csv)

O resultado vai para web/public/dados/ubs/. As colunas são achadas pelo nome, e o município (código de 6
dígitos no CNES) é ligado ao código de 7 dígitos do IBGE pelos arquivos do Censo já publicados.
"""

from __future__ import annotations

import io
import json
import logging
import re
import sys
import unicodedata
import urllib.request
import zipfile
from datetime import date
from pathlib import Path

import numpy as np
import pandas as pd

from dadofacil import config
from dadofacil.http import NAVEGADOR
from dadofacil.texto import corrigir

log = logging.getLogger(__name__)

URL = "https://s3.sa-east-1.amazonaws.com/ckan.saude.gov.br/CNES/cnes_estabelecimentos_csv.zip"

TIPOS = {"01": "Posto de saúde", "02": "Unidade Básica de Saúde", "32": "Unidade fluvial"}

# nome usado aqui -> padrão do nome da coluna no arquivo (normalizado, sem acento, minúsculo)
COLUNAS = {
    "cnes": r"^co_cnes$|^cnes$",
    "municipio": r"^co_ibge$|^co_municipio(_gestor)?$|^codufmun$|^co_municipio_ibge$",
    "nome": r"^no_fantasia$|^nome_fantasia$",
    "tipo": r"^tp_unidade$|^co_tipo_unidade$|^tipo_unidade$",
    "logradouro": r"^no_logradouro$|^logradouro$",
    "numero": r"^nu_endereco$|^numero$",
    "complemento": r"^no_complemento$|^complemento$",
    "bairro": r"^no_bairro$|^bairro$",
    "cep": r"^co_cep$|^cep$",
    "telefone": r"^nu_telefone$|^telefone$",
    "turno": r"^ds_turno_atendimento$|^turno_atendimento$",
    "latitude": r"^nu_latitude$|^latitude$",
    "longitude": r"^nu_longitude$|^longitude$",
    "desativado": r"^co_motivo_desab$|^motivo_desativacao$|^dt_desativacao$",
    "natureza": r"^co_natureza_jur$|^natureza_juridica$",
    "sus": r"^co_ambulatorial_sus$",
    "esfera": r"^ds_esfera_administrativa$|^esfera_administrativa$",
}
# Unidades de saúde de acesso restrito (atendem só presos, internos, servidores ou militares)
RESTRITAS = re.compile(
    r"PRISION|PENITENC|PRESIDI|CADEIA|DETENC|SOCIOEDUC|SOCIEDUC|CENTRO EDUCACIONAL|DO SERVIDOR|QUARTEL|BATALH|"
    r"MILITAR|POLICIA|BOMBEIR"
)
# Serviços de apoio cadastrados como UBS: não recebem o público (vigilância, laboratório, equipes que circulam
# entre as UBS): saem da lista
APOIO = re.compile(r"VIGILANCIA|ZOONOSE|ENDEMIA|LABORATORIO|CONSULTORIO NA RUA|\bNASF\b|\bE ?MULTI|MULTIPROFISSION")
# Serviços especializados cadastrados como UBS: atendem o público, mas em geral com encaminhamento da UBS.
# Ficam na lista, separados e com aviso
ESPECIALIZADOS = re.compile(
    r"INTEGRATIV|ESPECIALID|ESPECIALIZ|REFERENCIA|POLICLINICA|REABILIT|FISIOTERAP|TESTAGEM|SAUDE MENTAL|HANSEN|"
    r"\bCEO\b|\bCTA\b|\bSAE\b|\bCAPS\b"
)
# ...a não ser que o nome diga que é uma UBS de verdade ("UBS Dr. Álvaro Ribeiro CEO I" tem as duas coisas)
BASICA = re.compile(
    r"\bUBS\b|\bUSF\b|\bUBSF\b|UNIDADE BASICA|SAUDE DA FAMILIA|\bPSF\b|\bESF\b|POSTO DE SAUDE|^PS |"
    r"CENTRO DE SAUDE|CENTRO MUNICIPAL DE SAUDE"
)
OBRIGATORIAS = ["cnes", "municipio", "nome", "tipo"]


def normalizar(texto) -> str:
    t = unicodedata.normalize("NFKD", str(texto)).encode("ascii", "ignore").decode().lower().strip()
    return re.sub(r"\s+", " ", t)


def titulo(texto) -> str:
    if texto is None or (isinstance(texto, float) and pd.isna(texto)) or str(texto).strip().lower() in ("", "nan"):
        return ""
    palavras = []
    for i, p in enumerate(str(texto).strip().split()):
        b = p.lower()
        if b in {"ubs", "usf", "esf", "psf", "cs", "uf", "sus"} or re.fullmatch(r"[ivx]{2,4},?", b):
            palavras.append(b.upper())
        elif b in {"de", "da", "do", "das", "dos", "e"} and i > 0:
            palavras.append(b)
        else:
            palavras.append(b[:1].upper() + b[1:])
    return corrigir(" ".join(palavras))


def mapear_colunas(colunas: list[str]) -> dict[str, str]:
    mapa = {}
    for chave, padrao in COLUNAS.items():
        achada = next((c for c in colunas if re.search(padrao, normalizar(c))), None)
        if achada:
            mapa[chave] = achada
    faltam = [c for c in OBRIGATORIAS if c not in mapa]
    if faltam:
        raise RuntimeError(f"Colunas não encontradas no CNES: {faltam}. Colunas do arquivo: {colunas}")
    return mapa


def _abrir_csv(conteudo: bytes, nome: str) -> tuple[bytes, str]:
    if nome.lower().endswith(".zip") or conteudo[:2] == b"PK":
        with zipfile.ZipFile(io.BytesIO(conteudo)) as z:
            csvs = [n for n in z.namelist() if n.lower().endswith(".csv")]
            if not csvs:
                raise RuntimeError(f"Nenhum .csv dentro de {nome}: {z.namelist()}")
            maior = max(csvs, key=lambda n: z.getinfo(n).file_size)
            return z.read(maior), maior
    return conteudo, nome


def ler(conteudo: bytes, nome: str = "cnes.zip") -> pd.DataFrame:
    dados, arquivo = _abrir_csv(conteudo, nome)
    amostra = dados[:5000].decode("latin-1")
    sep = ";" if amostra.count(";") > amostra.count(",") else ","
    # O arquivo pode misturar UTF-8 com alguns bytes em latin-1: decide olhando o arquivo inteiro
    try:
        dados.decode("utf-8")
        encoding, erros = "utf-8", "strict"
    except UnicodeDecodeError:
        trocados = dados.decode("utf-8", errors="replace").count("\ufffd")
        encoding, erros = ("utf-8", "replace") if trocados < 5000 else ("latin-1", "strict")
    cabecalho = pd.read_csv(io.BytesIO(dados), sep=sep, nrows=0, encoding=encoding, encoding_errors=erros)
    cabecalho = cabecalho.columns.tolist()
    mapa = mapear_colunas(cabecalho)
    log.info("CNES %s: separador %r, %s (%s); colunas %s", arquivo, sep, encoding, erros, mapa)
    df = pd.read_csv(
        io.BytesIO(dados), sep=sep, encoding=encoding, encoding_errors=erros, dtype=str, usecols=list(mapa.values())
    )
    df = df.rename(columns={v: k for k, v in mapa.items()})
    df["tipo"] = df["tipo"].str.strip().str.zfill(2)
    aps = df[df["tipo"].isin(TIPOS)].copy()
    if "desativado" in aps:
        aps = aps[aps["desativado"].fillna("").str.strip().isin(["", "0", "00"])]
    acesso = classificar(aps)
    log.info(
        "CNES: %d unidades de atenção primária; %d de porta aberta, %d especializadas, %d saem",
        len(aps), (acesso == "direto").sum(), (acesso == "encaminhamento").sum(), (acesso == "fora").sum(),
    )  # fmt: skip
    return aps.assign(acesso=acesso)[acesso != "fora"]


def classificar(aps: pd.DataFrame) -> pd.Series:
    """ "direto" (porta aberta: qualquer pessoa chega e é atendida pelo SUS), "encaminhamento" (serviço
    especializado, em geral com encaminhamento da UBS) ou "fora" (não atende o público).

    O tipo do cadastro não basta: há clínicas particulares e órgãos cadastrados como UBS. A regra, conferida no
    CNES de dez/2026 (50.605 unidades ativas, saem ~4%), usa três campos do próprio cadastro:
    - natureza jurídica: fica a administração pública (código 1xxx); entidade sem fins lucrativos (3xxx) só se
      atende SUS; empresa (2xxx) sai, porque atende convênio ou por encaminhamento;
    - unidade estadual ou federal sem atendimento ambulatorial SUS sai (a atenção primária é das prefeituras;
      são órgãos, centros de referência e unidades internas);
    - nome de unidade de acesso restrito (presídio, socioeducativo, quartel, do servidor) sai;
    - nome de serviço de apoio (vigilância, laboratório, equipe multiprofissional) sai;
    - nome de serviço especializado (práticas integrativas, centro de especialidades, policlínica, reabilitação,
      CAPS, testagem) fica como "encaminhamento".
    Nas duas últimas, um nome que também diz que é UBS ("UBS Dr. Álvaro Ribeiro CEO I") vale como porta aberta.
    Sem essas colunas no arquivo, nada sai.
    """
    vazio = pd.Series("", index=aps.index)
    natureza = aps.get("natureza", vazio).fillna("").str.strip().str[:1]
    sus = aps.get("sus", vazio).fillna("").map(normalizar)
    esfera = aps.get("esfera", vazio).fillna("").map(normalizar)
    nome = aps["nome"].fillna("").map(normalizar).str.upper()
    publica = natureza.isin(["1", ""]) | ((natureza == "3") & (sus == "sim"))
    orgao_sem_sus = (sus == "nao") & esfera.isin(["estadual", "federal", "dupla"])
    restrita = nome.str.contains(RESTRITAS)
    basica = nome.str.contains(BASICA)
    apoio = nome.str.contains(APOIO) & ~basica
    especializado = nome.str.contains(ESPECIALIZADOS) & ~basica
    fora = ~publica | orgao_sem_sus | restrita | apoio
    return pd.Series(np.select([fora, especializado], ["fora", "encaminhamento"], "direto"), index=aps.index)


def municipios_censo() -> dict[str, tuple[str, str, str]]:
    """{código de 6 dígitos: (código de 7 dígitos, nome, UF)} a partir dos arquivos do Censo já publicados."""
    saida = {}
    for arq in sorted((config.PUBLICADO_DIR / "saneamento" / "uf").glob("*.json")):
        d = json.loads(arq.read_text(encoding="utf-8"))
        for m in d["municipios"]:
            saida[m["codigo"][:6]] = (m["codigo"], m["nome"], d["uf"])
    return saida


def _coordenada(v) -> float | None:
    try:
        x = float(str(v).replace(",", "."))
    except (TypeError, ValueError):
        return None
    return round(x, 6) if x and -75 < x < 10 else None  # o Brasil fica entre essas latitudes e longitudes


def _endereco(r: dict) -> str:
    rua = titulo(r.get("logradouro"))
    numero = str(r.get("numero") or "").strip()
    if numero and numero.lower() not in ("nan", "0", "s/n", "sn"):
        rua = f"{rua}, {numero}"
    elif numero.lower() in ("s/n", "sn"):
        rua = f"{rua}, s/n"
    complemento = titulo(r.get("complemento"))
    return f"{rua} - {complemento}" if complemento else rua


def _frase(v) -> str | None:
    t = str(v or "").strip()
    return corrigir(t[:1].upper() + t[1:].lower()) if t and t.lower() != "nan" else None


def _telefone(v) -> str | None:
    d = re.sub(r"\D", "", str(v or ""))
    if len(d) == 10:
        return f"({d[:2]}) {d[2:6]}-{d[6:]}"
    if len(d) == 11:
        return f"({d[:2]}) {d[2:7]}-{d[7:]}"
    return None


def montar(aps: pd.DataFrame, cidades: dict[str, tuple[str, str, str]], baixado_em: str) -> tuple[dict, int]:
    por_mun: dict[str, list] = {}
    sem_cidade = 0
    for r in aps.to_dict("records"):
        cidade = cidades.get(re.sub(r"\D", "", str(r["municipio"]))[:6])
        if cidade is None:
            sem_cidade += 1
            continue
        cep = re.sub(r"\D", "", str(r.get("cep") or ""))
        por_mun.setdefault(cidade[0], []).append(
            {
                "nome": titulo(r["nome"]),
                "tipo": TIPOS[r["tipo"]],
                "endereco": _endereco(r),
                "bairro": titulo(r.get("bairro")),
                "cep": f"{cep[:5]}-{cep[5:]}" if len(cep) == 8 else None,
                "telefone": _telefone(r.get("telefone")),
                "turno": _frase(r.get("turno")),
                "lat": _coordenada(r.get("latitude")),
                "lon": _coordenada(r.get("longitude")),
                **({"especializado": True} if r.get("acesso") == "encaminhamento" else {}),
            }
        )
    fonte = {"fonte": "Ministério da Saúde, CNES (OpenDataSUS)", "baixado_em": baixado_em}
    resumo: dict = {**fonte, "total": 0, "ufs": {}}
    arquivos: dict[str, dict] = {}
    por_uf: dict[str, list] = {}
    for codigo, nome, uf in cidades.values():
        unidades = sorted(
            por_mun.get(codigo, []),
            key=lambda u: (u.get("especializado", False), normalizar(u["bairro"]), normalizar(u["nome"])),
        )
        por_uf.setdefault(uf, []).append({"codigo": codigo, "nome": nome, "unidades": unidades})
    for uf, municipios in sorted(por_uf.items()):
        municipios.sort(key=lambda m: normalizar(m["nome"]))
        abertas = [[u for u in m["unidades"] if not u.get("especializado")] for m in municipios]
        total = sum(len(a) for a in abertas)
        resumo["ufs"][uf] = {
            "unidades": total,
            "especializados": sum(len(m["unidades"]) for m in municipios) - total,
            "municipios_com": sum(1 for a in abertas if a),
            "municipios": len(municipios),
        }
        resumo["total"] += total
        arquivos[f"ubs/uf/{uf}.json"] = {**fonte, "uf": uf, "municipios": municipios}
    return {"ubs/resumo.json": resumo, **arquivos}, sem_cidade


def gravar(arquivos: dict[str, dict], destino: Path | None = None) -> None:
    destino = destino or config.PUBLICADO_DIR
    for nome, conteudo in arquivos.items():
        caminho = destino / nome
        caminho.parent.mkdir(parents=True, exist_ok=True)
        caminho.write_text(json.dumps(conteudo, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    if len(sys.argv) > 1:
        caminho = Path(sys.argv[1]).expanduser()
        conteudo, nome = caminho.read_bytes(), caminho.name
    else:
        with urllib.request.urlopen(urllib.request.Request(URL, headers={"User-Agent": NAVEGADOR}), timeout=600) as r:
            conteudo, nome = r.read(), "cnes_estabelecimentos_csv.zip"
    cidades = municipios_censo()
    if not cidades:
        raise SystemExit("Rode antes o coletor do Censo (python -m dadofacil.coletores.ibge_saneamento)")
    aps = ler(conteudo, nome)
    arquivos, sem_cidade = montar(aps, cidades, date.today().isoformat())
    gravar(arquivos)
    resumo = arquivos["ubs/resumo.json"]
    print(f"{resumo['total']} unidades de porta aberta ({aps['tipo'].map(TIPOS).value_counts().to_dict()})")
    print(f"{(aps['acesso'] == 'encaminhamento').sum()} serviços especializados (ficam separados, com aviso)")
    if sem_cidade:
        print(f"{sem_cidade} unidades com município não achado no Censo")
    ro = resumo["ufs"].get("RO", {})
    print(f"Rondônia: {ro.get('unidades')} unidades, {ro.get('municipios_com')} de {ro.get('municipios')} cidades")
    pv = next(m for m in arquivos["ubs/uf/RO.json"]["municipios"] if m["codigo"] == "1100205")
    print(f"Porto Velho: {len(pv['unidades'])} unidades. Exemplo: {pv['unidades'][:1]}")
    com_turno = sum(1 for m in pv["unidades"] if m["turno"])
    com_mapa = sum(1 for m in pv["unidades"] if m["lat"])
    print(f"  com turno de atendimento: {com_turno}; com coordenadas: {com_mapa}")
