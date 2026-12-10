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


def autenticar(usuario: str, senha: str) -> str:
    """Troca usuário e senha por um token (vale por um tempo; renovamos a cada execução)."""
    r = _pedir("OAUth/v1", cabecalhos={"Identificador": usuario, "Senha": senha})
    itens = r.get("items")
    token = None
    if isinstance(itens, dict):
        token = next((v for k, v in itens.items() if "token" in k.lower()), None)
    elif isinstance(itens, str):
        token = itens
    if not token:
        raise ErroANA(f"A ANA não devolveu o token: {r.get('message') or list((itens or {}).keys())}")
    return token


class ClienteANA:
    def __init__(self, token: str):
        self.token = token

    def get(self, caminho: str, params: dict) -> dict:
        return _pedir(caminho, params, {"Authorization": f"Bearer {self.token}"})

    def inventario(self, uf: str) -> list[dict]:
        return self.get("HidroInventarioEstacoes/v1", {P_UF: uf}).get("items") or []

    def telemetrica(self, codigo: int, dia: date, intervalo: str = "DIAS_30") -> list[dict]:
        params = {P_CODIGO: codigo, P_FILTRO: "DATA_LEITURA", P_DATA_BUSCA: dia.isoformat(), P_INTERVALO: intervalo}
        return self.get("HidroinfoanaSerieTelemetricaAdotada/v1", params).get("items") or []

    def cotas(self, codigo: int, inicio: date, fim: date) -> list[dict]:
        params = {P_CODIGO: codigo, P_FILTRO: "DATA_LEITURA", P_DATA_INICIAL: inicio.isoformat(),
                  P_DATA_FINAL: fim.isoformat()}  # fmt: skip
        return self.get("HidroSerieCotas/v1", params).get("items") or []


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
    cliente = ClienteANA(autenticar(*credenciais()))
    print("Login na ANA ok (o token não é mostrado).")
    hoje = date.today()

    inventario = cliente.inventario(uf)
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


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    args = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    args.add_argument("--explorar", action="store_true", help="mostra o formato das respostas da API")
    args.add_argument("--uf", default="RO")
    a = args.parse_args()
    if a.explorar:
        explorar(a.uf.upper())
    else:
        args.print_help()
