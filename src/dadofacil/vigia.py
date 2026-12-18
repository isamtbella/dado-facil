"""Vigia dos dados: confere se cada tema do site está com o dado mais recente que já deveria ter saído.

Lê só os arquivos publicados em web/public/dados (nada de internet) e compara a data de referência
de cada tema com o atraso normal da fonte. Uso:

    python -m dadofacil.vigia                      # mostra o relatório
    python -m dadofacil.vigia --saida vigia.md     # grava o relatório (para a issue do GitHub)

Sai com código 1 quando algum tema está atrasado (o workflow .github/workflows/vigia.yml usa isso
para abrir ou atualizar a issue "Dados atrasados", e fecha a issue quando tudo volta ao normal).
"""

from __future__ import annotations

import argparse
import calendar
import json
import sys
from collections.abc import Callable
from dataclasses import dataclass
from datetime import date, timedelta
from pathlib import Path

PASTA = Path(__file__).resolve().parents[2] / "web" / "public" / "dados"
SEMANAL = "atualização semanal automática (Actions > Atualizar dados)"


def fim_do_mes(aaaa_mm: str) -> date:
    a, m = int(aaaa_mm[:4]), int(aaaa_mm[5:7])
    return date(a, m, calendar.monthrange(a, m)[1])


def dia(texto: str) -> date:
    return date.fromisoformat(str(texto)[:10])


def mes(texto: str) -> date:
    """ "2026-11" -> 30/11/2026 (o dado do mês só fica completo no fim dele)."""
    return fim_do_mes(str(texto)[:7])


@dataclass
class Tema:
    nome: str
    arquivo: str
    # lê o arquivo e devolve (data de referência, rótulo mostrado no relatório)
    referencia: Callable[[dict], tuple[date, str]]
    # dias depois da data de referência em que o próximo dado normalmente já saiu
    tolerancia: int
    como: str  # como atualizar


def _campo(*chaves: str, conv=dia):
    def ler(d: dict) -> tuple[date, str]:
        v = d
        for c in chaves:
            v = v[c]
        return conv(v), str(v)

    return ler


def _mod(chave: str, conv=dia):
    """Data de um módulo em metadados.json."""

    def ler(d: dict) -> tuple[date, str]:
        m = d["modulos"][chave]
        if "data" in m:
            return conv(m["data"]), str(m["data"])
        if "inicio_semana" in m:
            return dia(m["inicio_semana"]), f"semana de {m['inicio_semana']}"
        ano, numero = m["ano"], m.get("mes", m.get("mes_fim"))
        texto = f"{ano}-{int(numero):02d}"
        return fim_do_mes(texto), texto

    return ler


def _anual(chave: str, sai_em: tuple[int, int], defasagem: int):
    """Dado anual: a edição V sai por volta de (mês, dia) do ano V + defasagem (gastos de 2025 saem em 2026)."""

    def ler(d: dict) -> tuple[date, str]:
        ano = int(d[chave])
        mes_sai, dia_sai = sai_em
        # data em que a PRÓXIMA edição (V + 1) deve sair; o "atraso" conta a partir dela
        proxima = date(ano + 1 + defasagem, mes_sai, dia_sai)
        return proxima, str(ano)

    return ler


def _publicado(d: dict) -> tuple[date, str]:
    """Para temas sem data fixa de atualização: basta o arquivo existir e ser lido."""
    return date.max - timedelta(days=36500), "publicado"


def _cmd(modulo: str, pasta: str) -> str:
    return f"no computador: `python -m dadofacil.coletores.{modulo}` e `git add -A web/public/dados/{pasta}`"


TEMAS: list[Tema] = [
    # coleta semanal automática
    Tema("Atualização semanal", "metadados.json", _campo("atualizado_em"), 9, SEMANAL),
    Tema("Dengue e chikungunya", "metadados.json", _mod("arboviroses"), 21, SEMANAL),
    Tema("Nível dos rios", "metadados.json", _mod("rios"), 10, SEMANAL),
    Tema("Temperatura", "metadados.json", _mod("calor"), 10, SEMANAL),
    Tema("Qualidade do ar", "metadados.json", _mod("ar"), 10, SEMANAL),
    Tema("Dólar e inflação", "metadados.json", _mod("economia"), 10, SEMANAL),
    Tema("Conta de luz (reservatórios)", "metadados.json", _mod("energia"), 14, SEMANAL),
    Tema("Combustíveis", "metadados.json", _mod("combustiveis"), 45, SEMANAL),
    Tema("Alimentos (IPCA)", "metadados.json", _mod("alimentos"), 45, SEMANAL),
    Tema("Queimadas", "metadados.json", _mod("queimadas"), 45, SEMANAL),
    Tema("Emprego (Caged)", "metadados.json", _mod("emprego"), 75, SEMANAL),
    Tema("Voos", "metadados.json", _mod("voos"), 90, SEMANAL),
    Tema("Rodovias", "metadados.json", _mod("rodovias"), 90, SEMANAL),
    Tema("Desmatamento (avisos do Deter)", "metadados.json", _mod("desmatamento", mes), 75, SEMANAL),
    Tema("Moradia (aluguel)", "metadados.json", _mod("moradia", mes), 75, SEMANAL),
    # mensais, rodados no computador
    Tema("Vacinação", "vacinacao/resumo.json", _campo("ate", conv=mes), 47, _cmd("pni_vacinacao", "vacinacao")),
    Tema(
        "Portos e rios",
        "portos/resumo.json",
        _campo("ate", conv=mes),
        120,
        _cmd("antaq_portos", "portos"),
    ),
    Tema("Brasil no mundo", "mundo/resumo.json", _publicado, 0, _cmd("banco_mundial", "mundo")),
    Tema(
        "Aposentadorias e INSS",
        "inss/resumo.json",
        _campo("mes", conv=mes),
        45,
        _cmd("inss_beneficios", "inss"),
    ),
    Tema(
        "Bolsa Família",
        "bolsa-familia/resumo.json",
        _campo("mes", conv=mes),
        45,
        _cmd("mds_bolsa_familia", "bolsa-familia"),
    ),
    Tema("Frota de veículos", "frota/resumo.json", _campo("mes", conv=mes), 75, _cmd("senatran_frota", "frota")),
    Tema("Internet", "internet/resumo.json", _campo("mes", conv=mes), 90, _cmd("anatel_internet", "internet")),
    Tema("Seca agora", "secas/resumo.json", _campo("mes", conv=mes), 100, _cmd("cemaden_secas", "secas")),
    Tema(
        "Segurança pública",
        "seguranca/resumo.json",
        _campo("ate", conv=mes),
        90,
        _cmd("seguranca_publica", "seguranca"),
    ),
    Tema("Leitos de hospital", "leitos/resumo.json", _campo("ref", conv=mes), 90, _cmd("cnes_leitos", "leitos")),
    Tema("Unidades de saúde", "ubs/resumo.json", _campo("baixado_em"), 40, _cmd("cnes_ubs", "ubs")),
    Tema("Farmácia Popular", "farmacia/resumo.json", _campo("baixada_em"), 40, _cmd("farmacia_popular", "farmacia")),
    Tema("Energia solar", "solar/resumo.json", _campo("ref"), 40, _cmd("aneel_solar", "solar")),
    Tema(
        "Transporte público",
        "transporte-publico/resumo.json",
        _campo("baixado_em"),
        40,
        _cmd("transporte_publico", "transporte-publico"),
    ),
    # anuais: a referência é a data em que a próxima edição costuma sair
    Tema(
        "Dinheiro público", "gastos/resumo.json", _anual("exercicio", (5, 15), 1), 30, _cmd("siconfi_gastos", "gastos")
    ),
    Tema("Progresso social (IPS)", "ips/resumo.json", _anual("edicao", (6, 15), 0), 30, _cmd("ips_brasil", "ips")),
    # PNAD Contínua do ano V (Rendimento de todas as fontes) sai em maio do ano V + 1
    Tema(
        "Renda e desigualdade (PNAD)",
        "desigualdade/resumo.json",
        _anual("pnad_ano", (5, 15), 1),
        30,
        "no computador: `python -m dadofacil.coletores.ibge_renda --novo` e `git add -A web/public/dados/desigualdade`",
    ),
    # PIB dos Municípios do ano V sai em dezembro do ano V + 2 (o de 2023 saiu em dez/2025)
    Tema("Economia da cidade (PIB)", "pib/resumo.json", _anual("ano", (12, 20), 2), 30, _cmd("ibge_pib", "pib")),
    # Censo SUAS do ano V sai no GitHub do MDS ao longo do ano V + 1 (o de 2024 saiu em 2025-2026)
    Tema(
        "Assistência social (Censo SUAS)",
        "suas/resumo.json",
        _anual("ano", (12, 31), 1),
        90,
        _cmd("censo_suas", "suas"),
    ),
    Tema(
        "Escolas (Censo Escolar)",
        "educacao/resumo.json",
        _anual("ano_censo", (4, 30), 1),
        30,
        _cmd("inep_educacao", "educacao"),
    ),
    Tema(
        "Enchentes e secas (Atlas)",
        "desastres/resumo.json",
        _anual("ano_fim", (10, 1), 1),
        30,
        _cmd("atlas_desastres", "desastres"),
    ),
]


@dataclass
class Resultado:
    tema: Tema
    referencia: str | None
    atraso: int | None  # dias além do normal (> 0 = atrasado)
    erro: str | None = None


def conferir(hoje: date | None = None, pasta: Path = PASTA) -> list[Resultado]:
    hoje = hoje or date.today()
    saida = []
    for t in TEMAS:
        try:
            dados = json.loads((pasta / t.arquivo).read_text(encoding="utf-8"))
            ref, rotulo = t.referencia(dados)
        except FileNotFoundError:
            saida.append(Resultado(t, None, None, f"arquivo {t.arquivo} não existe"))
            continue
        except (KeyError, TypeError, ValueError, json.JSONDecodeError) as e:
            saida.append(Resultado(t, None, None, f"não deu para ler a data em {t.arquivo} ({type(e).__name__}: {e})"))
            continue
        saida.append(Resultado(t, rotulo, (hoje - (ref + timedelta(days=t.tolerancia))).days))
    return saida


def relatorio(resultados: list[Resultado], hoje: date | None = None) -> tuple[str, bool]:
    hoje = hoje or date.today()
    ruins = [r for r in resultados if r.erro or (r.atraso is not None and r.atraso > 0)]
    ruins.sort(key=lambda r: -(r.atraso or 10**6))
    linhas = [f"Conferido em {hoje.strftime('%d/%m/%Y')} pelo vigia dos dados (`python -m dadofacil.vigia`).", ""]
    if not ruins:
        linhas.append(f"Tudo em dia: {len(resultados)} temas conferidos.")
        return "\n".join(linhas), False
    linhas += [f"**{len(ruins)} de {len(resultados)} temas** estão atrasados ou com problema:", ""]
    linhas += ["| Tema | Dado no site | Atraso | Como atualizar |", "|---|---|---|---|"]
    for r in ruins:
        atraso = r.erro if r.erro else f"{r.atraso} {'dia' if r.atraso == 1 else 'dias'} além do normal"
        linhas.append(f"| {r.tema.nome} | {r.referencia or '—'} | {atraso} | {r.tema.como} |")
    linhas += [
        "",
        "Se a fonte ainda não publicou, é só esperar: a issue fecha sozinha quando os dados voltarem ao normal.",
        "Os prazos de cada tema ficam em `TEMAS`, no início de `src/dadofacil/vigia.py`.",
    ]
    return "\n".join(linhas), True


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    p.add_argument("--saida", type=Path, help="grava o relatório em Markdown neste arquivo")
    p.add_argument("--hoje", type=date.fromisoformat, help="finge que hoje é esta data (AAAA-MM-DD), para testar")
    a = p.parse_args(argv)
    texto, atrasado = relatorio(conferir(a.hoje), a.hoje)
    print(texto)
    if a.saida:
        a.saida.write_text(texto + "\n", encoding="utf-8")
    return 1 if atrasado else 0


if __name__ == "__main__":
    sys.exit(main())
