"""Postos de saúde e Unidades Básicas de Saúde (UBS): CNES, Cadastro Nacional de Estabelecimentos de Saúde.

O Ministério da Saúde publica no OpenDataSUS a relação dos estabelecimentos do CNES (CSV compactado).
Ficam as unidades que atendem o público pelo SUS, em categorias (ver classificar): posto de saúde/UBS,
urgência (UPA e pronto-socorro), hospital, CAPS, serviços especializados (com encaminhamento), hemocentro e
vigilância em saúde. Saem as particulares sem SUS, as de acesso restrito (presídios, quartéis) e os órgãos
que não atendem ninguém. Roda no computador, uma vez por mês:

    python -m dadofacil.coletores.cnes_ubs              # baixa do OpenDataSUS
    python -m dadofacil.coletores.cnes_ubs arquivo.zip  # ou usa um arquivo já baixado (.zip ou .csv)

O resultado vai para web/public/dados/ubs/: o resumo, um arquivo por estado (lista de cidades) e um por
cidade. As colunas são achadas pelo nome, e o município (código de 6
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

import pandas as pd

from dadofacil import config
from dadofacil.http import NAVEGADOR
from dadofacil.texto import corrigir

log = logging.getLogger(__name__)

URL = "https://s3.sa-east-1.amazonaws.com/ckan.saude.gov.br/CNES/cnes_estabelecimentos_csv.zip"

TIPOS = {
    "01": "Posto de saúde", "02": "Unidade Básica de Saúde", "32": "Unidade fluvial",
    "73": "Pronto atendimento (UPA)", "20": "Pronto-socorro", "21": "Pronto-socorro especializado",
    "15": "Unidade mista (hospital de pequeno porte)",
    "05": "Hospital geral", "07": "Hospital especializado", "62": "Hospital-dia",
    "70": "Centro de Atenção Psicossocial (CAPS)",
    "04": "Policlínica", "36": "Clínica ou centro de especialidades", "39": "Exames e diagnóstico",
    "69": "Hemocentro", "50": "Vigilância em saúde",
}  # fmt: skip
APS = {"01", "02", "32"}  # atenção primária: o tipo diz "posto", mas o nome pode dizer outra coisa
CATEGORIA_DO_TIPO = {
    "73": "urgencia", "20": "urgencia", "21": "urgencia", "15": "urgencia",
    "05": "hospital", "07": "hospital", "62": "hospital",
    "70": "caps",
    "04": "especializado", "36": "especializado", "39": "especializado",
    "69": "sangue",
    "50": "vigilancia",
}  # fmt: skip
CATEGORIAS = ["posto", "urgencia", "hospital", "caps", "especializado", "sangue", "vigilancia"]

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
    r"MILITAR|POLICIA|BOMBEIR|NAVAL|AERONAUT|EXERCITO|MARINHA"
)
# Serviços cadastrados como UBS que não recebem quem chega: vigilância vai para a categoria dela; laboratório
# conta como exame (especializado); equipes que circulam entre as UBS saem
VIGILANCIA = re.compile(r"VIGILANCIA|ZOONOSE|ENDEMIA")
EQUIPES = re.compile(r"CONSULTORIO NA RUA|\bNASF\b|\bE ?MULTI|MULTIPROFISSION")
# Serviços especializados cadastrados como UBS: atendem o público, mas em geral com encaminhamento da UBS.
# Ficam na lista, separados e com aviso
ESPECIALIZADOS = re.compile(
    r"INTEGRATIV|ESPECIALID|ESPECIALIZ|REFERENCIA|POLICLINICA|REABILIT|FISIOTERAP|TESTAGEM|SAUDE MENTAL|HANSEN|"
    r"LABORATORIO|\bCEO\b|\bCTA\b|\bSAE\b|\bCAPS\b"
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


SIGLAS = {
    "ubs", "usf", "ubsf", "esf", "psf", "cs", "uf", "sus", "ps", "upa", "caps", "ad", "samu", "ceo", "cta", "sae",
    "ama", "cer", "hgu", "hu", "jk", "aps", "uti", "ist", "hiv", "dst", "aids", "cerest", "apae",
}  # fmt: skip


def titulo(texto) -> str:
    if texto is None or (isinstance(texto, float) and pd.isna(texto)) or str(texto).strip().lower() in ("", "nan"):
        return ""
    palavras = []
    for i, p in enumerate(str(texto).strip().split()):
        b = p.lower()
        if b in SIGLAS or re.fullmatch(r"[ivx]{2,4},?", b):
            palavras.append(b.upper())
        elif b in {"de", "da", "do", "das", "dos", "e"} and i > 0:
            palavras.append(b)
        else:  # nomes com hífen: cada parte com maiúscula (Guajará-Mirim, Ji-Paraná)
            palavras.append("-".join(x[:1].upper() + x[1:] for x in b.split("-")))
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
    df = df[df["tipo"].isin(TIPOS)].copy()
    if "desativado" in df:
        df = df[df["desativado"].fillna("").str.strip().isin(["", "0", "00"])]
    categoria = classificar(df)
    contagem = categoria.value_counts().to_dict()
    log.info("CNES: %d unidades dos tipos de interesse; por categoria: %s", len(df), contagem)
    return df.assign(categoria=categoria)[categoria != "fora"]


def classificar(df: pd.DataFrame) -> pd.Series:
    """Categoria de cada unidade (CATEGORIAS) ou "fora", quando não atende o público pelo SUS.

    Regras, conferidas no CNES de dez/2026:
    - acesso restrito pelo nome (presídio, socioeducativo, quartel, hospital militar, do servidor): fora;
    - postos e UBS (tipos 01, 02, 32): ficam os públicos (natureza jurídica 1xxx) e os sem fins lucrativos
      (3xxx) que atendem SUS; empresa (2xxx) sai, porque atende convênio ou por encaminhamento; órgão
      estadual ou federal sem atendimento SUS sai (são órgãos e unidades internas). Pelo nome, um "posto" que é
      vigilância vai para vigilância; um serviço especializado (práticas integrativas, especialidades, CAPS,
      laboratório...) vai para especializado; uma equipe que circula entre as UBS (eMulti, NASF) sai. Se o
      nome também diz que é UBS, fica como posto;
    - os outros tipos vão para a categoria do tipo (CATEGORIA_DO_TIPO) quando são públicos ou atendem SUS.
    Sem as colunas de natureza, SUS e esfera no arquivo, ninguém sai por elas.
    """
    vazio = pd.Series("", index=df.index)
    natureza = df.get("natureza", vazio).fillna("").str.strip().str[:1]
    sus = df.get("sus", vazio).fillna("").map(normalizar)
    esfera = df.get("esfera", vazio).fillna("").map(normalizar)
    nome = df["nome"].fillna("").map(normalizar).str.upper()
    restrita = nome.str.contains(RESTRITAS)
    basica = nome.str.contains(BASICA)

    aps = df["tipo"].isin(APS)
    publica_aps = natureza.isin(["1", ""]) | ((natureza == "3") & (sus == "sim"))
    orgao_sem_sus = (sus == "nao") & esfera.isin(["estadual", "federal", "dupla"])
    atende_sus = natureza.isin(["1", ""]) | (sus == "sim")

    categoria = df["tipo"].map(CATEGORIA_DO_TIPO).fillna("posto")
    categoria = categoria.mask(aps & nome.str.contains(ESPECIALIZADOS) & ~basica, "especializado")
    categoria = categoria.mask(aps & nome.str.contains(VIGILANCIA) & ~basica, "vigilancia")
    fora = (
        restrita
        | (aps & (~publica_aps | orgao_sem_sus | (nome.str.contains(EQUIPES) & ~basica)))
        | (~aps & ~atende_sus)
    )
    return categoria.mask(fora, "fora")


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


def montar(df: pd.DataFrame, cidades: dict[str, tuple[str, str, str]], baixado_em: str) -> tuple[dict, int]:
    """Um arquivo por cidade (ubs/m/<código>.json) com as unidades; por estado, só a lista de cidades e as
    contagens (ubs/uf/<UF>.json); e o resumo do país. Assim o celular baixa só a cidade escolhida."""
    por_mun: dict[str, list] = {}
    sem_cidade = 0
    for r in df.to_dict("records"):
        cidade = cidades.get(re.sub(r"\D", "", str(r["municipio"]))[:6])
        if cidade is None:
            sem_cidade += 1
            continue
        cep = re.sub(r"\D", "", str(r.get("cep") or ""))
        por_mun.setdefault(cidade[0], []).append(
            {
                "nome": titulo(r["nome"]),
                "categoria": r["categoria"],
                "tipo": TIPOS[r["tipo"]],
                "endereco": _endereco(r),
                "bairro": titulo(r.get("bairro")),
                "cep": f"{cep[:5]}-{cep[5:]}" if len(cep) == 8 else None,
                "telefone": _telefone(r.get("telefone")),
                "turno": _frase(r.get("turno")),
                "lat": _coordenada(r.get("latitude")),
                "lon": _coordenada(r.get("longitude")),
            }
        )
    fonte = {"fonte": "Ministério da Saúde, CNES (OpenDataSUS)", "baixado_em": baixado_em}
    resumo: dict = {**fonte, "total": 0, "categorias": dict.fromkeys(CATEGORIAS, 0), "ufs": {}}
    arquivos: dict[str, dict] = {}
    por_uf: dict[str, list] = {}
    for codigo, nome, uf in cidades.values():
        unidades = sorted(
            por_mun.get(codigo, []),
            key=lambda u: (CATEGORIAS.index(u["categoria"]), normalizar(u["bairro"]), normalizar(u["nome"])),
        )
        contagem = {c: n for c in CATEGORIAS if (n := sum(1 for u in unidades if u["categoria"] == c))}
        por_uf.setdefault(uf, []).append({"codigo": codigo, "nome": nome, "contagem": contagem})
        if unidades:
            arquivos[f"ubs/m/{codigo}.json"] = {**fonte, "codigo": codigo, "nome": nome, "uf": uf, "unidades": unidades}
    for uf, municipios in sorted(por_uf.items()):
        municipios.sort(key=lambda m: normalizar(m["nome"]))
        por_categoria = {c: sum(m["contagem"].get(c, 0) for m in municipios) for c in CATEGORIAS}
        resumo["ufs"][uf] = {
            "unidades": por_categoria["posto"],
            "especializados": por_categoria["especializado"],
            "por_categoria": por_categoria,
            "municipios_com": sum(1 for m in municipios if m["contagem"].get("posto")),
            "municipios": len(municipios),
        }
        for c, n in por_categoria.items():
            resumo["categorias"][c] += n
        resumo["total"] += por_categoria["posto"]
        arquivos[f"ubs/uf/{uf}.json"] = {**fonte, "uf": uf, "municipios": municipios}
    return {"ubs/resumo.json": resumo, **arquivos}, sem_cidade


def gravar(arquivos: dict[str, dict], destino: Path | None = None) -> None:
    destino = destino or config.PUBLICADO_DIR
    # cidades que deixaram de ter unidade não podem ficar com o arquivo antigo
    for velho in (destino / "ubs" / "m").glob("*.json"):
        if f"ubs/m/{velho.name}" not in arquivos:
            velho.unlink()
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
    unidades = ler(conteudo, nome)
    arquivos, sem_cidade = montar(unidades, cidades, date.today().isoformat())
    gravar(arquivos)
    resumo = arquivos["ubs/resumo.json"]
    print(f"Brasil, por categoria: {resumo['categorias']}")
    if sem_cidade:
        print(f"{sem_cidade} unidades com município não achado no Censo")
    ro = resumo["ufs"].get("RO", {})
    print(
        f"Rondônia: {ro.get('por_categoria')}; postos em {ro.get('municipios_com')} de {ro.get('municipios')} cidades"
    )
    pv = arquivos["ubs/m/1100205.json"]["unidades"]
    for categoria in CATEGORIAS:
        nomes = [u["nome"] for u in pv if u["categoria"] == categoria]
        print(f"Porto Velho, {categoria}: {len(nomes)}. Ex.: {nomes[:3]}")
