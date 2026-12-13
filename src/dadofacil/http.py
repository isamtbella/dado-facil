"""Requisições HTTP com identificação.

Alguns servidores do governo (o IBGE, por exemplo) respondem 403 para clientes que não parecem um
navegador. Primeiro tentamos com a identificação do projeto; se vier 403, tentamos de novo com um
cabeçalho de navegador comum.
"""

from __future__ import annotations

import logging
import urllib.error
import urllib.parse
import urllib.request

from dadofacil import config

log = logging.getLogger(__name__)

NAVEGADOR = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36"


def abrir(url: str, timeout: int = 120) -> bytes:
    tentativas = [
        {"User-Agent": config.USER_AGENT, "Accept": "application/json, text/csv, */*"},
        {"User-Agent": NAVEGADOR, "Accept": "application/json, text/plain, */*", "Accept-Language": "pt-BR,pt;q=0.9"},
    ]
    ultimo_erro: urllib.error.HTTPError | None = None
    for cabecalhos in tentativas:
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=cabecalhos), timeout=timeout) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code != 403:
                raise
            ultimo_erro = e
    assert ultimo_erro is not None
    raise ultimo_erro


def abrir_insistindo(url: str, timeout: int = 60, tentativas: int = 3, espera: int = 30) -> bytes:
    """Como abrir(), mas tenta de novo quando o servidor não responde a tempo ou está sobrecarregado
    (timeout, conexão recusada, 429, 5xx). Erros do pedido (4xx) não são repetidos."""
    import time

    for i in range(tentativas):
        try:
            return abrir(url, timeout=timeout)
        except urllib.error.HTTPError as e:
            if e.code != 429 and e.code < 500 or i == tentativas - 1:
                raise
            motivo = f"HTTP {e.code}"
        except (urllib.error.URLError, TimeoutError, OSError) as e:
            if i == tentativas - 1:
                raise
            motivo = type(e).__name__
        # registra a espera: mostra no log do Actions onde o tempo vai (ex.: 429 = limite da cota)
        log.warning("%s: %s; nova tentativa em %ds", urllib.parse.urlsplit(url).netloc, motivo, espera)
        time.sleep(espera)
    raise RuntimeError("inalcançável")
