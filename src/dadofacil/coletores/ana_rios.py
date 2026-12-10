"""Nível dos rios: HidroWebService da ANA (Agência Nacional de Águas e Saneamento Básico).

Primeira parte: o cliente da API e um modo de exploração, para conhecer o formato das respostas
antes de montar a página. A API pede usuário e senha (cadastro na ANA); eles nunca ficam no código:
- no GitHub Actions, vêm dos segredos ANA_USUARIO e ANA_SENHA;
- no computador, das variáveis de ambiente de mesmo nome ou, se não existirem, são perguntados na hora
  (a senha não aparece na tela nem fica no histórico do terminal).

    python -m dadofacil.coletores.ana_rios --explorar        # mostra o formato das respostas (sem a senha)
    python -m dadofacil.coletores.ana_rios --explorar --uf AM

Documentação: https://www.ana.gov.br/hidrowebservice/swagger-ui/index.html
"""

from __future__ import annotations

import argparse
import getpass
import json
import logging
import os
import urllib.error
import urllib.parse
import urllib.request
from datetime import date, timedelta

from dadofacil.http import NAVEGADOR

log = logging.getLogger(__name__)

BASE = "https://www.ana.gov.br/hidrowebservice/EstacoesTelemetricas"
# Nomes dos parâmetros exatamente como a API espera (com acento e espaço)
P_CODIGO = "Código da Estação"
P_FILTRO = "Tipo Filtro Data"
P_DATA_BUSCA = "Data de Busca (yyyy-MM-dd)"
P_INTERVALO = "Range Intervalo de busca"
P_DATA_INICIAL = "Data Inicial (yyyy-MM-dd)"
P_DATA_FINAL = "Data Final (yyyy-MM-dd)"
P_UF = "Unidade Federativa"

# Estação do Rio Madeira em Porto Velho (a mais conhecida do estado), para o teste da exploração
EXEMPLO_RO = 15400000


class ErroANA(RuntimeError):
    pass


def credenciais() -> tuple[str, str]:
    usuario = os.environ.get("ANA_USUARIO") or input("Usuário da ANA: ").strip()
    senha = os.environ.get("ANA_SENHA") or getpass.getpass("Senha da ANA (não aparece na tela): ")
    if not usuario or not senha:
        raise ErroANA("Faltam usuário e senha da ANA (ANA_USUARIO e ANA_SENHA)")
    return usuario, senha


def _pedir(caminho: str, params: dict | None = None, cabecalhos: dict | None = None, timeout: int = 120) -> dict:
    url = f"{BASE}/{caminho}"
    if params:
        url += "?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(
        url, headers={"User-Agent": NAVEGADOR, "Accept": "application/json", **(cabecalhos or {})}
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return json.loads(r.read())
    except urllib.error.HTTPError as e:
        corpo = e.read()[:300].decode("utf-8", "replace")
        raise ErroANA(f"HTTP {e.code} em {caminho}: {corpo}") from e


def _achar_token(itens) -> str | None:
    """O token vem dentro de "items": como texto ou num campo cujo nome tem "token"."""
    if isinstance(itens, str):
        return itens
    if isinstance(itens, dict):
        for chave in sorted(itens, key=lambda k: ("autentic" not in k.lower(), k)):
            valor = itens[chave]
            if "token" in chave.lower() and isinstance(valor, str) and len(valor) > 20:
                return valor
        for valor in itens.values():
            achado = _achar_token(valor)
            if achado:
                return achado
    if isinstance(itens, list):
        for valor in itens:
            achado = _achar_token(valor)
            if achado:
                return achado
    return None


def _forma(valor, nivel: int = 0):
    """Estrutura da resposta sem os valores (para mostrar sem vazar o token)."""
    if isinstance(valor, dict) and nivel < 3:
        return {k: _forma(v, nivel + 1) for k, v in valor.items()}
    if isinstance(valor, list):
        return [_forma(valor[0], nivel + 1)] if valor else []
    if isinstance(valor, str):
        return f"texto({len(valor)})"
    return type(valor).__name__


def autenticar(usuario: str, senha: str, mostrar_forma: bool = False) -> str:
    """Troca usuário e senha por um token (vale por um tempo; renovamos a cada execução)."""
    r = _pedir("OAUth/v1", cabecalhos={"Identificador": usuario, "Senha": senha})
    if mostrar_forma:
        print("Formato da resposta do login (sem valores):", json.dumps(_forma(r), ensure_ascii=False))
    token = _achar_token(r.get("items"))
    if not token:
        raise ErroANA(f"A ANA não devolveu o token: {r.get('message') or _forma(r.get('items'))}")
    return token.strip()


class ClienteANA:
    # A documentação não diz como mandar o token: testamos os jeitos comuns e ficamos com o que funcionar
    FORMATOS = [
        lambda t: {"Authorization": f"Bearer {t}"},
        lambda t: {"Authorization": t},
        lambda t: {"token": t},
        lambda t: {"Token": f"Bearer {t}"},
    ]

    def __init__(self, token: str):
        self.token = token.removeprefix("Bearer ").strip()
        self.formato = 0

    def get(self, caminho: str, params: dict) -> dict:
        ultimo = None
        for i in [self.formato, *[j for j in range(len(self.FORMATOS)) if j != self.formato]]:
            try:
                r = _pedir(caminho, params, self.FORMATOS[i](self.token))
                if i != self.formato:
                    log.info("ANA: token aceito no formato %d", i)
                self.formato = i
                return r
            except ErroANA as e:
                if "HTTP 401" not in str(e):
                    raise
                ultimo = e
        raise ultimo

    def inventario(self, uf: str) -> list[dict]:
        return self.get("HidroInventarioEstacoes/v1", {P_UF: uf}).get("items") or []

    def telemetrica(self, codigo: int, dia: date, intervalo: str = "DIAS_30") -> list[dict]:
        params = {P_CODIGO: codigo, P_FILTRO: "DATA_LEITURA", P_DATA_BUSCA: dia.isoformat(), P_INTERVALO: intervalo}
        return self.get("HidroinfoanaSerieTelemetricaAdotada/v1", params).get("items") or []

    def cotas(self, codigo: int, inicio: date, fim: date) -> list[dict]:
        params = {P_CODIGO: codigo, P_FILTRO: "DATA_LEITURA", P_DATA_INICIAL: inicio.isoformat(),
                  P_DATA_FINAL: fim.isoformat()}  # fmt: skip
        return self.get("HidroSerieCotas/v1", params).get("items") or []


CAPITAIS = {
    "AC": "RIO BRANCO", "AL": "MACEIO", "AP": "MACAPA", "AM": "MANAUS", "BA": "SALVADOR", "CE": "FORTALEZA",
    "DF": "BRASILIA", "ES": "VITORIA", "GO": "GOIANIA", "MA": "SAO LUIS", "MT": "CUIABA", "MS": "CAMPO GRANDE",
    "MG": "BELO HORIZONTE", "PA": "BELEM", "PB": "JOAO PESSOA", "PR": "CURITIBA", "PE": "RECIFE", "PI": "TERESINA",
    "RJ": "RIO DE JANEIRO", "RN": "NATAL", "RS": "PORTO ALEGRE", "RO": "PORTO VELHO", "RR": "BOA VISTA",
    "SC": "FLORIANOPOLIS", "SP": "SAO PAULO", "SE": "ARACAJU", "TO": "PALMAS",
}  # fmt: skip


def _sem_acento(texto) -> str:
    import unicodedata

    return unicodedata.normalize("NFKD", str(texto or "")).encode("ascii", "ignore").decode().upper().strip()


def _numero(v) -> float:
    try:
        return float(str(v).replace(",", "."))
    except (TypeError, ValueError):
        return 0.0


def escolher_estacoes(inventario: list[dict], uf: str, maximo: int = 6) -> list[dict]:
    """Estações de rio com envio automático (telemétricas) em funcionamento: as da capital primeiro,
    depois as de rios maiores (maior área de drenagem), sem repetir cidade."""
    candidatas = [
        e for e in inventario
        if str(e.get("Tipo_Estacao", "")).lower().startswith("fluvio")
        and str(e.get("Tipo_Estacao_Telemetrica")) == "1" and str(e.get("Operando")) == "1"
    ]  # fmt: skip
    capital = CAPITAIS.get(uf, "")
    candidatas.sort(key=lambda e: (_sem_acento(e.get("Municipio_Nome")) != capital, -_numero(e.get("Area_Drenagem"))))
    escolhidas, cidades = [], set()
    for e in candidatas:
        cidade = _sem_acento(e.get("Municipio_Nome"))
        if cidade in cidades:
            continue
        cidades.add(cidade)
        escolhidas.append(e)
        if len(escolhidas) >= maximo:
            break
    return escolhidas


def _amostra(nome: str, itens) -> None:
    if not isinstance(itens, list):
        print(f"\n== {nome}: resposta não é lista: {str(itens)[:400]}")
        return
    print(f"\n== {nome}: {len(itens)} itens")
    if itens:
        print("   campos:", list(itens[0].keys()) if isinstance(itens[0], dict) else type(itens[0]).__name__)
        for item in itens[:2]:
            print("   ", json.dumps(item, ensure_ascii=False)[:700])
        if len(itens) > 2:
            print("    ... último:", json.dumps(itens[-1], ensure_ascii=False)[:400])


def explorar(uf: str) -> None:
    token = autenticar(*credenciais(), mostrar_forma=True)
    print(f"Login na ANA ok (token com {len(token)} caracteres, não é mostrado).")
    cliente = ClienteANA(token)
    hoje = date.today()

    inventario = cliente.inventario(uf)
    print(f"Token aceito no formato {cliente.formato} de {len(ClienteANA.FORMATOS)}.")
    _amostra(f"Inventário de estações de {uf}", inventario)
    if inventario and isinstance(inventario[0], dict):
        campos = list(inventario[0].keys())
        for campo in campos:
            valores = {str(i.get(campo)) for i in inventario}
            if 1 < len(valores) <= 12:
                print(f"   valores de {campo}: {sorted(valores)}")
        porto = [i for i in inventario if "PORTO VELHO" in json.dumps(i, ensure_ascii=False).upper()]
        print(f"   estações que citam Porto Velho: {len(porto)}")
        for i in porto[:12]:
            print("    ", json.dumps(i, ensure_ascii=False)[:300])

    for nome, chamada in [
        ("Telemétrica adotada (30 dias)", lambda: cliente.telemetrica(EXEMPLO_RO, hoje)),
        ("Cotas (série histórica, último ano)", lambda: cliente.cotas(EXEMPLO_RO, hoje - timedelta(days=365), hoje)),
    ]:
        try:
            _amostra(f"{nome}, estação {EXEMPLO_RO}", chamada())
        except ErroANA as e:
            print(f"\n== {nome}: erro {e}")


def explorar2() -> None:
    """Segunda rodada: histórico longo numa chamada só? quais estações cada estado teria?"""
    cliente = ClienteANA(autenticar(*credenciais()))
    hoje = date.today()
    for inicio in (date(2012, 1, 1), date(2021, 1, 1)):
        try:
            itens = cliente.cotas(EXEMPLO_RO, inicio, hoje)
            meses = sorted({(str(i.get("Data_Hora_Dado"))[:7], str(i.get("nivelconsistencia"))) for i in itens})
            print(f"\nCotas de {inicio} até hoje: {len(itens)} itens; de {meses[:2]} até {meses[-2:]}")
            dez = [i for i in itens if str(i.get("Data_Hora_Dado"))[5:7] == "12"][-2:]
            for i in dez:
                campos = ["Data_Hora_Dado", "nivelconsistencia", "Media", "Maxima", "Minima", "Cota_10"]
                print("   dez:", {c: i.get(c) for c in campos})
        except ErroANA as e:
            print(f"\nCotas de {inicio} até hoje: erro {e}")
    for uf in CAPITAIS:
        try:
            escolhidas = escolher_estacoes(cliente.inventario(uf), uf)
        except ErroANA as e:
            print(f"{uf}: erro {e}")
            continue
        print(f"{uf}: " + "; ".join(
            f"{e.get('codigoestacao')} {e.get('Rio_Nome')} em {e.get('Municipio_Nome')} (área {e.get('Area_Drenagem')})"
            for e in escolhidas))  # fmt: skip


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    args = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    args.add_argument("--explorar", action="store_true", help="mostra o formato das respostas da API")
    args.add_argument("--uf", default="RO")
    args.add_argument("--explorar2", action="store_true", help="testa o histórico longo e a escolha das estações")
    a = args.parse_args()
    if a.explorar2:
        explorar2()
    elif a.explorar:
        explorar(a.uf.upper())
    else:
        args.print_help()
