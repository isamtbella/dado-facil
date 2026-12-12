"""Dinheiro público: em que os governos estaduais e as prefeituras gastaram (SICONFI, Tesouro Nacional).

Cada estado e cada prefeitura entrega ao Tesouro, até abril, a Declaração de Contas Anuais (DCA) do ano
anterior. Usamos dois anexos, pela API pública do SICONFI:
- Anexo I-E: despesa por função (saúde, educação, administração...), coluna "Despesas Liquidadas";
- Anexo I-D: despesa por natureza, para pessoal, investimentos (obras e equipamentos) e dívida.

Como sai uma vez por ano, este coletor fica fora da atualização semanal. Roda no computador (são cerca de
17 mil consultas, no ritmo que a API aceita; leva cerca de 1h30 na primeira vez e guarda tudo em
data/cache/siconfi/, então dá para interromper e rodar de novo que ele continua de onde parou):

    python -m dadofacil.coletores.siconfi_gastos            # último ano com contas entregues
    python -m dadofacil.coletores.siconfi_gastos 2025       # um ano escolhido

Grava web/public/dados/gastos/resumo.json (Brasil, estados e capitais) e gastos/uf/XX.json (prefeituras).
"""

from __future__ import annotations

import json
import logging
import sys
import threading
import time
import urllib.parse
from concurrent.futures import ThreadPoolExecutor
from datetime import date

from dadofacil import config
from dadofacil.coletores.ibge_domicilios import _ufs
from dadofacil.http import abrir_insistindo

log = logging.getLogger(__name__)

API = "https://apidatalake.tesouro.gov.br/ords/siconfi/tt"
COLUNA = "Despesas Liquidadas"
# função (código da DCA) -> nome em linguagem simples
FUNCOES = {
    "01": "Câmara ou Assembleia (Legislativo)", "02": "Justiça", "03": "Ministério Público e Defensoria",
    "04": "Administração", "05": "Defesa", "06": "Segurança pública", "07": "Relações exteriores",
    "08": "Assistência social", "09": "Aposentadorias e pensões", "10": "Saúde", "11": "Trabalho",
    "12": "Educação", "13": "Cultura", "14": "Direitos da cidadania", "15": "Urbanismo (ruas, praças, iluminação)",
    "16": "Habitação", "17": "Saneamento", "18": "Meio ambiente", "19": "Ciência e tecnologia",
    "20": "Agricultura", "21": "Reforma agrária", "22": "Indústria", "23": "Comércio e serviços",
    "24": "Comunicações", "25": "Energia", "26": "Transporte", "27": "Esporte e lazer",
    "28": "Dívidas e outros encargos",
}  # fmt: skip
# natureza (Anexo I-D) -> campo
NATUREZAS = {
    "DO3.1.00.00.00.00": "pessoal",
    "DO3.2.00.00.00.00": "juros",
    "DO4.4.00.00.00.00": "investimentos",
    "DO4.6.00.00.00.00": "amortizacao",
}


# A API limita o ritmo (erro 429): no máximo uma consulta a cada INTERVALO segundos, somando todas as linhas
INTERVALO = 0.3
_trava = threading.Lock()
_ultima = [0.0]


def _no_ritmo() -> None:
    with _trava:
        espera = _ultima[0] + INTERVALO - time.monotonic()
        if espera > 0:
            time.sleep(espera)
        _ultima[0] = time.monotonic()


def _baixar(url: str) -> bytes:
    """Com pausas longas se a API pedir calma (429): até 6 tentativas, de 1 a 5 minutos."""
    for tentativa in range(6):
        _no_ritmo()
        try:
            return abrir_insistindo(url, timeout=120)
        except OSError as e:
            if "429" not in str(e) or tentativa == 5:
                raise
            pausa = 60 * min(tentativa + 1, 5)
            log.info("A API pediu uma pausa (429); esperando %d s", pausa)
            time.sleep(pausa)
    raise OSError("sem resposta")


def _consultar(exercicio: int, anexo: str, ente: int, pasta) -> list[dict]:
    cache = pasta / f"{exercicio}_{anexo.split()[-1]}_{ente}.json"
    if cache.exists():
        return json.loads(cache.read_text(encoding="utf-8"))
    q = urllib.parse.urlencode({"an_exercicio": exercicio, "no_anexo": anexo, "id_ente": ente})
    itens = json.loads(_baixar(f"{API}/dca?{q}")).get("items", [])
    cache.write_text(json.dumps(itens, ensure_ascii=False), encoding="utf-8")
    return itens


def por_funcao(itens: list[dict]) -> dict:
    """{"total": R$, "pop": n, "funcoes": {"10": R$, ...}} do Anexo I-E (só as funções, não as subfunções)."""
    saida: dict = {"total": None, "pop": None, "funcoes": {}}
    for x in itens:
        if x.get("coluna") != COLUNA:
            continue
        conta, valor = str(x.get("conta", "")), x.get("valor") or 0
        saida["pop"] = saida["pop"] or x.get("populacao")
        if conta.startswith("Despesas Exceto Intra"):
            saida["total"] = round(valor)
        elif len(conta) > 5 and conta[:2] in FUNCOES and conta[2:5] == " - " and valor:
            saida["funcoes"][conta[:2]] = saida["funcoes"].get(conta[:2], 0) + round(valor)
    if saida["total"] is None and saida["funcoes"]:
        saida["total"] = sum(saida["funcoes"].values())
    return saida


def por_natureza(itens: list[dict]) -> dict:
    saida = {}
    for x in itens:
        campo = NATUREZAS.get(x.get("cod_conta"))
        if campo and x.get("coluna") == COLUNA:
            saida[campo] = saida.get(campo, 0) + round(x.get("valor") or 0)
    return saida


def bloco(ente: dict, atual: list[dict], natureza: list[dict], antes: list[dict]) -> dict | None:
    f = por_funcao(atual)
    if not f["total"]:
        return None  # contas do ano não entregues
    n = por_natureza(natureza)
    return {
        "nome": ente["ente"],
        "pop": f["pop"] or ente.get("populacao"),
        "total": f["total"],
        "total_antes": por_funcao(antes)["total"],
        "funcoes": dict(sorted(f["funcoes"].items(), key=lambda kv: -kv[1])),
        "pessoal": n.get("pessoal"),
        "investimentos": n.get("investimentos"),
        "divida": (n.get("juros") or 0) + (n.get("amortizacao") or 0) or None,
    }


def coletar(exercicio: int) -> dict:
    pasta = config.CACHE_DIR / "siconfi"
    pasta.mkdir(parents=True, exist_ok=True)
    entes = [e for e in json.loads(abrir_insistindo(f"{API}/entes", timeout=120))["items"] if e["esfera"] in "EDM"]
    ufs = _ufs()

    def um(ente: dict):
        try:
            atual = _consultar(exercicio, "DCA-Anexo I-E", ente["cod_ibge"], pasta)
            if not atual:
                return ente, None
            nat = _consultar(exercicio, "DCA-Anexo I-D", ente["cod_ibge"], pasta)
            antes = _consultar(exercicio - 1, "DCA-Anexo I-E", ente["cod_ibge"], pasta)
            return ente, bloco(ente, atual, nat, antes)
        except OSError as e:
            log.warning("%s (%s): %s", ente["ente"], ente["uf"], e)
            return ente, None

    resultado = {}
    with ThreadPoolExecutor(max_workers=3) as pool:
        for i, (ente, b) in enumerate(pool.map(um, entes), 1):
            if b:
                # nos governos estaduais a API traz uf "BR": o estado sai do código do IBGE (11 = RO...)
                uf = ufs.get(str(ente["cod_ibge"]), ente["uf"]) if ente["esfera"] in "ED" else ente["uf"]
                resultado[ente["cod_ibge"]] = {**b, "uf": uf, "esfera": ente["esfera"],
                                               "capital": str(ente.get("capital", "")).strip() == "1"}  # fmt: skip
            if i % 250 == 0:
                log.info("%d de %d governos consultados", i, len(entes))
    return resultado


def montar(resultado: dict, exercicio: int) -> dict[str, dict]:
    fonte = {
        "fonte": "Tesouro Nacional, SICONFI (Declaração de Contas Anuais)",
        "exercicio": exercicio,
        "funcoes": FUNCOES,
    }
    estados = {b["uf"]: b for b in resultado.values() if b["esfera"] in ("E", "D")}
    capitais = {b["uf"]: b for b in resultado.values() if b["capital"] and b["esfera"] == "M"}
    # o DF é estado e município ao mesmo tempo: aparece como governo do estado
    municipios: dict[str, list] = {}
    for cod, b in resultado.items():
        if b["esfera"] == "M":
            linha = {k: v for k, v in b.items() if k not in ("uf", "esfera")}
            municipios.setdefault(b["uf"], []).append({"codigo": cod, **linha})
    arquivos = {
        "gastos/resumo.json": {
            **fonte,
            "estados": estados,
            "capitais": capitais,
            "municipios_por_uf": {uf: len(v) for uf, v in sorted(municipios.items())},
        }
    }
    for uf, lista in municipios.items():
        lista.sort(key=lambda m: m["nome"])
        arquivos[f"gastos/uf/{uf}.json"] = {**fonte, "uf": uf, "municipios": lista}
    return arquivos


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    # as contas de um ano são entregues até abril do ano seguinte
    exercicio = int(sys.argv[1]) if len(sys.argv) > 1 else date.today().year - (1 if date.today().month > 5 else 2)
    resultado = coletar(exercicio)
    arquivos = montar(resultado, exercicio)
    for nome, conteudo in arquivos.items():
        caminho = config.PUBLICADO_DIR / nome
        caminho.parent.mkdir(parents=True, exist_ok=True)
        caminho.write_text(json.dumps(conteudo, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    resumo = arquivos["gastos/resumo.json"]
    print(f"{exercicio}: {len(resumo['estados'])} estados, {sum(resumo['municipios_por_uf'].values())} prefeituras")
    for chave, b in (
        ("Governo de Rondônia", resumo["estados"].get("RO")),
        ("Porto Velho", resumo["capitais"].get("RO")),
    ):
        if b:
            top = ", ".join(f"{FUNCOES[f]} {100 * v / b['total']:.0f}%" for f, v in list(b["funcoes"].items())[:3])
            print(f"{chave}: R$ {b['total'] / 1e9:.2f} bilhões; {top}")
