"""Acentos que os cadastros oficiais perdem (Receita, CNES, Ministério da Saúde).

Muitos nomes chegam sem acento ("SAUDE", "SAO") ou com a letra acentuada apagada ("FARMCIA").
Só entram aqui palavras em que a correção não tem como dar errado em nomes de lugares e empresas.
"""

from __future__ import annotations

import re

CORRECOES = {
    # letra acentuada apagada pelo cadastro
    "farmcia": "farmácia", "farmcias": "farmácias", "sade": "saúde", "famlia": "família", "bsica": "básica",
    "drogaria": "drogaria",
    # palavra sem acento
    "farmacia": "farmácia", "farmacias": "farmácias", "saude": "saúde", "familia": "família", "basica": "básica",
    "basicas": "básicas", "sao": "são", "joao": "joão", "jose": "josé", "conceicao": "conceição",
    "assuncao": "assunção", "esperanca": "esperança", "alianca": "aliança", "uniao": "união",
    "medico": "médico", "medica": "médica", "clinica": "clínica", "hospitalar": "hospitalar", "pharma": "pharma",
    "remedio": "remédio", "remedios": "remédios", "economica": "econômica", "popular": "popular",
    "rondonia": "rondônia", "amazonia": "amazônia", "parana": "paraná", "goias": "goiás", "para": "para",
    "avenida": "avenida", "travessa": "travessa", "estrada": "estrada", "rodovia": "rodovia",
    "agua": "água", "aguas": "águas", "jardim": "jardim", "vitoria": "vitória", "gloria": "glória",
    "antonio": "antônio", "sebastiao": "sebastião", "marcio": "márcio", "lucio": "lúcio",
    "distrito": "distrito", "zona": "zona", "rural": "rural", "ribeirao": "ribeirão", "lagoa": "lagoa",
    "nucleo": "núcleo", "nossa": "nossa", "senhora": "senhora", "fatima": "fátima", "aparecida": "aparecida",
    "terezinha": "terezinha", "cristovao": "cristóvão", "tome": "tomé", "luis": "luís",
    "atencao": "atenção", "primaria": "primária", "estrategia": "estratégia", "unidade": "unidade",
    "posto": "posto", "fluvial": "fluvial", "movel": "móvel", "itinerante": "itinerante",
    # horários de atendimento (CNES)
    "manha": "manhã", "manhas": "manhãs", "horario": "horário", "horarios": "horários", "sabado": "sábado",
    "sabados": "sábados", "domingos": "domingos", "intermitentes": "intermitentes", "continuo": "contínuo",
}  # fmt: skip


def corrigir(texto: str) -> str:
    """Corrige palavra por palavra, mantendo maiúscula inicial e pontuação."""

    def troca(m: re.Match) -> str:
        palavra = m.group(0)
        certa = CORRECOES.get(palavra.lower())
        if certa is None or certa == palavra.lower():
            return palavra
        if palavra.isupper() and len(palavra) > 1:
            return certa.upper()
        return certa[0].upper() + certa[1:] if palavra[0].isupper() else certa

    return re.sub(r"[A-Za-zÀ-ÿ]+", troca, texto)
