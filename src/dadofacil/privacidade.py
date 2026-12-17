"""Tira CPF de nomes de empresas antes de publicar.

Nos cadastros públicos (ANP, Receita), o nome de um MEI ou de uma empresa individual às vezes traz o CPF do
dono ("Fulano de Tal - CPF 123.456.789-00 - ME"). O dado é público na fonte, mas o site não precisa dele.
"""

from __future__ import annotations

import re

_CPF = r"\d{3}\.?\d{3}\.?\d{3}-?\d{2}"
# "- Cpf: 123.456.789-00", "Cpf-123.456.789-00", "CPF 12345678900" e o número solto no formato de CPF
_COM_ROTULO = re.compile(r"\s*[-–]?\s*\bcpf\b\s*[:\-–]?\s*" + _CPF, re.IGNORECASE)
_SOLTO = re.compile(r"\s*[-–]?\s*\b\d{3}\.\d{3}\.\d{3}-\d{2}\b")


def sem_cpf(texto):
    """Devolve o texto sem CPF (e sem o traço que sobra antes dele); outros valores passam como vieram."""
    if not isinstance(texto, str):
        return texto
    limpo = _SOLTO.sub("", _COM_ROTULO.sub("", texto))
    return re.sub(r"\s{2,}", " ", limpo).strip(" -–")
