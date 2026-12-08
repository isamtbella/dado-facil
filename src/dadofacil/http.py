"""Requisições HTTP com identificação.

Alguns servidores do governo (o IBGE, por exemplo) respondem 403 para clientes que não parecem um
navegador. Primeiro tentamos com a identificação do projeto; se vier 403, tentamos de novo com um
cabeçalho de navegador comum.
"""

from __future__ import annotations

import urllib.error
import urllib.request

from dadofacil import config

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
