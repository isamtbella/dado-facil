"""Exporta os marts para JSON em web/public/dados/, lidos pelo site (Next.js).

A data "atualizado em" só muda quando o conteúdo dos dados muda (assinatura/hash),
então republicar os mesmos dados não engana o leitor.

Uso: python -m dadofacil.exportar   (ou: make exportar)
"""

from __future__ import annotations

import csv
import hashlib
import json
import re
import traceback
from datetime import UTC, datetime
from pathlib import Path
from zoneinfo import ZoneInfo

import duckdb
import pandas as pd

from dadofacil import calor, comparar, config, custo_vida, desmatamento, moradia, rios
from dadofacil.modelos import (
    atraso_voos,
    bandeira_previsao,
    calor_tendencia,
    cidades_parecidas,
    dengue_previsao,
    estados_lab,
    gasolina_previsao,
    gravidade_acidentes,
    monitor,
    queimadas_previsao,
    rio_previsao,
)
from dadofacil.privacidade import sem_cpf


def _json(caminho: Path, dados) -> None:
    caminho.parent.mkdir(parents=True, exist_ok=True)
    caminho.write_text(json.dumps(dados, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


def _arred(v, casas: int = 1):
    return None if v is None else round(float(v), casas)


def situacao(con: duckdb.DuckDBPyConnection) -> dict:
    cols = [
        "geocode", "capital", "uf", "regiao", "doenca", "se", "data_inicio", "nivel", "nivel_rotulo",
        "casos_estimados", "incidencia_100mil", "rt", "populacao", "casos_4sem", "casos_4sem_anteriores",
        "variacao_pct", "tendencia", "casos_no_ano",
    ]  # fmt: skip
    linhas = con.execute(
        f"select {', '.join(cols)} from marts.fct_arbo_situacao order by doenca, nivel desc, incidencia_100mil desc"
    ).fetchall()
    por_doenca: dict[str, list] = {}
    se_ref, data_ref = 0, None
    for r in linhas:
        d = dict(zip(cols, r, strict=True))
        se_ref = max(se_ref, d["se"])
        data_ref = max(data_ref, d["data_inicio"]) if data_ref else d["data_inicio"]
        por_doenca.setdefault(d.pop("doenca"), []).append(
            {
                **{k: d[k] for k in ("geocode", "capital", "uf", "regiao", "nivel", "nivel_rotulo", "tendencia")},
                "se": d["se"],
                "casos_estimados": _arred(d["casos_estimados"], 0),
                "incidencia_100mil": _arred(d["incidencia_100mil"]),
                "rt": _arred(d["rt"], 2),
                "populacao": d["populacao"],
                "casos_4sem": _arred(d["casos_4sem"], 0),
                "variacao_pct": _arred(d["variacao_pct"]),
                "casos_no_ano": _arred(d["casos_no_ano"], 0),
            }
        )
    return {
        "semana_referencia": {
            "se": se_ref,
            "ano": se_ref // 100,
            "semana": se_ref % 100,
            "inicio": str(data_ref),
        },
        "doencas": por_doenca,
    }


def series(con: duckdb.DuckDBPyConnection) -> dict:
    """{doenca: {geocode: [[data, casos_estimados, incidencia, nivel], ...]}} (formato compacto)."""
    linhas = con.execute(
        """select doenca, geocode, data_inicio, casos_estimados, incidencia_100mil, nivel
           from marts.fct_arbo_series order by doenca, geocode, data_inicio"""
    ).fetchall()
    saida: dict[str, dict[str, list]] = {}
    for doenca, geocode, data, casos, inc, nivel in linhas:
        saida.setdefault(doenca, {}).setdefault(geocode, []).append([str(data), _arred(casos, 0), _arred(inc), nivel])
    return saida


def niveis() -> list[dict]:
    with open(config.SEEDS_DIR / "niveis_alerta.csv", encoding="utf-8") as f:
        return [{**r, "nivel": int(r["nivel"])} for r in csv.DictReader(f)]


MESES = [
    "janeiro", "fevereiro", "março", "abril", "maio", "junho",
    "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
]  # fmt: skip
PARTICULAS = {"de", "da", "do", "das", "dos", "e", "d"}


def nome_proprio(texto: str | None) -> str:
    """SÃO FÉLIX DO XINGU -> São Félix do Xingu; ALTA FLORESTA D'OESTE -> Alta Floresta D'Oeste"""
    if texto is None or texto != texto:  # vazio no arquivo de origem (None ou NaN)
        return ""
    palavras = []
    for i, p in enumerate(texto.lower().split()):
        if i > 0 and p in PARTICULAS:
            palavras.append(p)
        else:
            palavras.append("'".join(parte.capitalize() for parte in p.split("'")))
    return " ".join(palavras)


def queimadas_resumo(con: duckdb.DuckDBPyConnection) -> dict:
    cols = [
        "uf", "nome", "regiao", "ano_ref", "mes_fim", "focos_periodo", "focos_ano_anterior", "media_historica",
        "focos_mes_andamento", "var_ano_anterior_pct", "var_media_pct", "situacao",
    ]  # fmt: skip
    linhas = [
        dict(zip(cols, r, strict=True))
        for r in con.execute(
            f"select {', '.join(cols)} from marts.fct_queimadas_resumo order by uf = 'BR' desc, focos_periodo desc"
        ).fetchall()
    ]
    ano, mes_fim = linhas[0]["ano_ref"], linhas[0]["mes_fim"]
    andamento = con.execute(
        "select max(mes) from marts.fct_queimadas_mensal where not fechado and uf = 'BR'"
    ).fetchone()[0]
    inteiro = lambda v: None if v is None else int(v)  # noqa: E731
    return {
        "periodo": {
            "ano": ano,
            "mes_fim": mes_fim,
            "rotulo": f"janeiro a {MESES[mes_fim - 1]} de {ano}" if mes_fim > 1 else f"janeiro de {ano}",
        },
        "mes_andamento": (
            {
                "ano": andamento.year,
                "mes": andamento.month,
                "rotulo": f"{MESES[andamento.month - 1]} de {andamento.year}",
            }
            if andamento
            else None
        ),
        "locais": [
            {
                **{k: d[k] for k in ("uf", "nome", "regiao", "situacao")},
                **{
                    k: inteiro(d[k])
                    for k in ("focos_periodo", "focos_ano_anterior", "media_historica", "focos_mes_andamento")
                },
                "var_ano_anterior_pct": _arred(d["var_ano_anterior_pct"]),
                "var_media_pct": _arred(d["var_media_pct"]),
            }
            for d in linhas
        ],
    }


def queimadas_mensal(con: duckdb.DuckDBPyConnection) -> dict:
    """{uf: {ano: [focos de jan..dez, null nos meses ainda sem dado]}}"""
    saida: dict[str, dict[str, list]] = {}
    for uf, ano, mes, focos in con.execute(
        "select uf, ano, mes_num, focos from marts.fct_queimadas_mensal order by uf, ano, mes_num"
    ).fetchall():
        saida.setdefault(uf, {}).setdefault(str(ano), [None] * 12)[mes - 1] = int(focos)
    return saida


def queimadas_municipios(con: duckdb.DuckDBPyConnection) -> dict:
    saida: dict[str, list] = {}
    for local, uf, municipio, focos, anterior in con.execute(
        """select local, uf, municipio, focos, focos_ano_anterior
           from marts.fct_queimadas_municipios order by local, posicao"""
    ).fetchall():
        saida.setdefault(local, []).append(
            {
                "municipio": nome_proprio(municipio),
                "uf": uf,
                "focos": int(focos),
                "focos_ano_anterior": None if anterior is None else int(anterior),
            }
        )
    return saida


MIN_VOOS_AEROPORTO = 100  # aeroportos com menos decolagens no mês ficam de fora (percentual instável)


def voos_resumo(con: duckdb.DuckDBPyConnection) -> dict:
    ultimo = con.execute("select max(mes) from marts.fct_voos_mensal").fetchone()[0]
    cols = ["local", "iata", "nome", "cidade", "uf", "voos", "pct_no_horario", "pct_atrasados", "pct_cancelados"]
    linhas = con.execute(
        f"""select {", ".join("m." + c for c in cols)}, a.pct_no_horario as pct_ano_anterior
            from marts.fct_voos_mensal m
            left join marts.fct_voos_mensal a on a.local = m.local and a.mes = m.mes - interval 1 year
            where m.mes = ? and (m.local = 'BR' or m.voos >= ?)
            order by m.local = 'BR' desc, m.voos desc""",
        [ultimo, MIN_VOOS_AEROPORTO],
    ).fetchall()
    locais = []
    for r in linhas:
        d = dict(zip([*cols, "pct_ano_anterior"], r, strict=True))
        d["voos"] = int(d["voos"])
        d["nome"] = "Todos os aeroportos" if d["local"] == "BR" else (d["nome"] or d["local"])
        for k in ("pct_no_horario", "pct_atrasados", "pct_cancelados", "pct_ano_anterior"):
            d[k] = _arred(d[k])
        d["dif_ano_anterior_pp"] = (
            None if d["pct_ano_anterior"] is None else round(d["pct_no_horario"] - d["pct_ano_anterior"], 1)
        )
        locais.append(d)
    return {
        "mes_ref": {"ano": ultimo.year, "mes": ultimo.month, "rotulo": f"{MESES[ultimo.month - 1]} de {ultimo.year}"},
        "tolerancia_min": config.VOOS_TOLERANCIA_MIN,
        "locais": locais,
    }


def voos_mensal(con: duckdb.DuckDBPyConnection, locais: set[str]) -> dict:
    """{local: [[AAAA-MM, voos, % no horário, % cancelados], ...]}"""
    saida: dict[str, list] = {}
    for local, mes, voos, ok, canc in con.execute(
        "select local, mes, voos, pct_no_horario, pct_cancelados from marts.fct_voos_mensal order by local, mes"
    ).fetchall():
        if local in locais:
            saida.setdefault(local, []).append([mes.strftime("%Y-%m"), int(voos), _arred(ok), _arred(canc)])
    return saida


def voos_companhias(con: duckdb.DuckDBPyConnection, locais: set[str]) -> dict:
    saida: dict[str, list] = {}
    for local, empresa, companhia, voos, ok, canc in con.execute(
        """select local, empresa, companhia, voos, pct_no_horario, pct_cancelados
           from marts.fct_voos_companhias where voos >= 20 order by local, voos desc"""
    ).fetchall():
        if local in locais:
            saida.setdefault(local, []).append(
                {
                    "empresa": empresa,
                    "companhia": companhia,
                    "voos": int(voos),
                    "pct_no_horario": _arred(ok),
                    "pct_cancelados": _arred(canc),
                }
            )
    return saida


def _voos(con: duckdb.DuckDBPyConnection) -> dict:
    resumo = voos_resumo(con)
    locais = {loc["local"] for loc in resumo["locais"]}
    return {
        "voos/resumo.json": resumo,
        "voos/mensal.json": voos_mensal(con, locais),
        "voos/companhias.json": voos_companhias(con, locais),
    }


BANDEIRAS = {
    "verde": "Verde",
    "amarela": "Amarela",
    "vermelha1": "Vermelha – patamar 1",
    "vermelha2": "Vermelha – patamar 2",
    "escassez": "Escassez hídrica",
}
MESES_CURTOS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"]


def _bandeira(row) -> dict:
    competencia, chave, nome_original, adicional = row
    return {
        "competencia": competencia.strftime("%Y-%m"),
        "rotulo": f"{MESES[competencia.month - 1]} de {competencia.year}",
        "rotulo_curto": f"{MESES_CURTOS[competencia.month - 1]}/{str(competencia.year)[2:]}",
        "bandeira": chave,
        "nome": BANDEIRAS.get(chave, nome_original),
        "adicional_100kwh": None if adicional is None else round(float(adicional), 2),
    }


def energia_resumo(con: duckdb.DuckDBPyConnection) -> dict:
    cols = [
        "local", "nome", "data", "pct", "pct_ano_anterior", "media_historica", "minimo_historico",
        "anos_historico", "participacao_pct",
    ]  # fmt: skip
    linhas = [
        dict(zip(cols, r, strict=True))
        for r in con.execute(
            f"select {', '.join(cols)} from marts.fct_ear_resumo order by local = 'SIN' desc, participacao_pct desc"
        ).fetchall()
    ]
    data_ref = linhas[0]["data"]
    bandeiras = con.execute(
        "select competencia, bandeira, nome_original, adicional_100kwh from staging.stg_bandeiras order by competencia"
    ).fetchall()
    mes_ref = data_ref.replace(day=1)
    passadas = [b for b in bandeiras if b[0] <= mes_ref]
    futuras = [b for b in bandeiras if b[0] > mes_ref]
    for d in linhas:
        d["data"] = d.pop("data").isoformat()
        for k in ("pct", "pct_ano_anterior", "media_historica", "minimo_historico"):
            d[k] = _arred(d[k])
        d["participacao_pct"] = None if d["participacao_pct"] is None else int(d["participacao_pct"])
        d["dif_media_pp"] = None if d["media_historica"] is None else round(d["pct"] - d["media_historica"], 1)
    return {
        "data_ref": data_ref.isoformat(),
        "locais": linhas,
        "bandeira_atual": _bandeira(passadas[-1]) if passadas else None,
        "bandeira_proxima": _bandeira(futuras[0]) if futuras else None,
        "bandeiras": [_bandeira(b) for b in bandeiras[-24:]],
    }


def energia_serie(con: duckdb.DuckDBPyConnection) -> dict:
    """{local: {ano: [% a cada 7 dias, 53 posições]}}"""
    saida: dict[str, dict[str, list]] = {}
    for local, ano, dia, pct in con.execute(
        "select local, ano, dia_ano, pct from marts.fct_ear_diario where (dia_ano - 1) % 7 = 0 order by 1, 2, 3"
    ).fetchall():
        saida.setdefault(local, {}).setdefault(str(ano), [None] * 53)[(dia - 1) // 7] = _arred(pct)
    return saida


def _emprego(con: duckdb.DuckDBPyConnection) -> dict:
    ultimo = con.execute("select max(mes) from marts.fct_emprego_mensal").fetchone()[0]
    nomes = dict(con.execute("select uf, nome from ref.estados").fetchall()) | {"BR": "Brasil"}
    linhas = con.execute(
        """with m as (
               select local,
                      sum(saldo) filter (where mes = ?) as saldo_mes,
                      sum(admissoes) filter (where mes = ?) as admissoes_mes,
                      sum(desligamentos) filter (where mes = ?) as desligamentos_mes,
                      sum(saldo) as saldo_12m, sum(admissoes) as admissoes_12m
               from marts.fct_emprego_mensal group by local),
           sal as (
               select uf as local, sum(salario_soma) / nullif(sum(salario_n), 0) as salario
               from staging.stg_emprego where mes > ?::date - interval 12 month and uf is not null group by 1
               union all
               select 'BR', sum(salario_soma) / nullif(sum(salario_n), 0)
               from staging.stg_emprego where mes > ?::date - interval 12 month)
           select m.*, sal.salario from m left join sal using (local)
           order by local = 'BR' desc, saldo_12m desc""",
        [ultimo] * 5,
    ).fetchall()
    cols = ["local", "saldo_mes", "admissoes_mes", "desligamentos_mes", "saldo_12m", "admissoes_12m", "salario"]
    locais = []
    for r in linhas:
        d = dict(zip(cols, r, strict=True))
        locais.append(
            {
                "local": d["local"],
                "nome": nomes.get(d["local"], d["local"]),
                **{k: None if d[k] is None else int(d[k]) for k in cols[1:6]},
                "salario_medio_admissao": None if d["salario"] is None else int(round(d["salario"], 0)),
            }
        )
    mensal: dict[str, list] = {}
    for local, mes, adm, desl, saldo in con.execute(
        "select local, mes, admissoes, desligamentos, saldo from marts.fct_emprego_mensal order by local, mes"
    ).fetchall():
        mensal.setdefault(local, []).append([mes.strftime("%Y-%m"), int(adm), int(desl), int(saldo)])
    setores: dict[str, list] = {}
    for local, grup, saldo, adm, sal in con.execute(
        "select local, grupamento, saldo, admissoes, salario_medio_admissao from marts.fct_emprego_setores "
        "order by local, saldo desc"
    ).fetchall():
        setores.setdefault(local, []).append(
            {
                "grupamento": grup,
                "saldo": int(saldo),
                "admissoes": int(adm),
                "salario_medio_admissao": None if sal is None else int(sal),
            }
        )
    municipios: dict[str, list] = {}
    for local, uf, nome, saldo, adm in con.execute(
        "select local, uf, nome, saldo, admissoes from marts.fct_emprego_municipios order by local, posicao"
    ).fetchall():
        if str(nome).isdigit():  # sem o nome do IBGE: melhor dizer que é um código do que mostrar só números
            nome = f"Município (código IBGE {nome})"
        municipios.setdefault(local, []).append({"nome": nome, "uf": uf, "saldo": int(saldo), "admissoes": int(adm)})
    perfil: dict[str, dict[str, list]] = {}
    for local, dimensao, grupo, adm, desl, saldo, sal, n in con.execute(
        "select local, dimensao, grupo, admissoes, desligamentos, saldo, salario_medio_admissao, salario_n "
        "from marts.fct_emprego_perfil order by local, dimensao, admissoes desc"
    ).fetchall():
        perfil.setdefault(local, {}).setdefault(dimensao, []).append(
            {
                "grupo": grupo,
                "admissoes": int(adm),
                "desligamentos": int(desl),
                "saldo": int(saldo),
                # média de poucos salários oscila demais: só a partir de 30 admissões com salário válido
                "salario_medio_admissao": None if sal is None or n < 30 else int(sal),
            }
        )
    return {
        "emprego/resumo.json": {
            "mes_ref": {
                "ano": ultimo.year,
                "mes": ultimo.month,
                "rotulo": f"{MESES[ultimo.month - 1]} de {ultimo.year}",
            },
            "locais": locais,
        },
        "emprego/mensal.json": mensal,
        "emprego/setores.json": setores,
        "emprego/municipios.json": municipios,
        "emprego/perfil.json": perfil,
    }


def _alimentos(con: duckdb.DuckDBPyConnection) -> dict:
    ultimo = con.execute("select max(mes) from staging.stg_ipca").fetchone()[0]
    linhas = con.execute(
        """select s.local, any_value(s.local_nome),
                  max(s.valor) filter (where s.codigo = 'geral' and s.variavel = '12m'),
                  max(s.valor) filter (where s.codigo = '1' and s.variavel = '12m'),
                  max(s.valor) filter (where s.codigo = '11' and s.variavel = '12m'),
                  max(s.valor) filter (where s.codigo = '11' and s.variavel = 'mes')
           from staging.stg_ipca s where s.mes = ?
           group by s.local
           order by s.local = 'BR' desc, any_value(s.local_nome)""",
        [ultimo],
    ).fetchall()
    locais = [
        {
            "local": r[0],
            "nome": "Brasil" if r[0] == "BR" else r[1],
            "geral_12m": _arred(r[2], 2),
            "alimentos_12m": _arred(r[3], 2),
            "domicilio_12m": _arred(r[4], 2),
            "domicilio_mes": _arred(r[5], 2),
        }
        for r in linhas
    ]
    itens: dict[str, list] = {}
    for local, codigo, categoria, nivel, v12, vmes in con.execute(
        "select local, codigo, categoria, nivel, var_12m, var_mes from marts.fct_ipca_alimentos "
        "where var_12m is not null order by local, var_12m desc"
    ).fetchall():
        itens.setdefault(local, []).append([categoria, codigo, nivel, _arred(v12, 2), _arred(vmes, 2)])
    serie: dict[str, list] = {}
    for local, mes, geral, domicilio in con.execute(
        "select local, mes, geral_12m, domicilio_12m from marts.fct_ipca_serie order by local, mes"
    ).fetchall():
        serie.setdefault(local, []).append([mes.strftime("%Y-%m"), _arred(geral, 2), _arred(domicilio, 2)])
    return {
        "alimentos/resumo.json": {
            "mes_ref": {
                "ano": ultimo.year,
                "mes": ultimo.month,
                "rotulo": f"{MESES[ultimo.month - 1]} de {ultimo.year}",
            },
            "locais": locais,
        },
        "alimentos/itens.json": itens,
        "alimentos/serie.json": serie,
    }


# Meta de inflação do Conselho Monetário Nacional: 3% ao ano, com tolerância de 1,5 ponto, desde 2025
META_INFLACAO = {"centro": 3.0, "tolerancia": 1.5, "desde": "2025-01"}


def _economia(con: duckdb.DuckDBPyConnection) -> dict:
    dias = con.execute("select data, valor from staging.stg_dolar order by data").fetchall()
    if not dias:
        raise RuntimeError("Sem cotações do dólar")
    ultimo_dia, ultimo_valor = dias[-1]

    def valor_em(antes_de) -> float | None:
        anteriores = [v for d, v in dias if d <= antes_de]
        return anteriores[-1] if anteriores else None

    def variacao(base) -> float | None:
        return _arred((ultimo_valor / base - 1) * 100, 1) if base else None

    from datetime import timedelta

    ano_atras = ultimo_dia - timedelta(days=365)
    ultimos_12m = [v for d, v in dias if d > ano_atras]
    mensal = con.execute(
        """select strftime(date_trunc('month', data), '%Y-%m') as mes, avg(valor)
           from staging.stg_dolar group by 1 order by 1"""
    ).fetchall()
    dolar = {
        "data": ultimo_dia.isoformat(),
        "valor": round(ultimo_valor, 4),
        "var_30d": variacao(valor_em(ultimo_dia - timedelta(days=30))),
        "var_12m": variacao(valor_em(ano_atras)),
        "min_12m": round(min(ultimos_12m), 4),
        "max_12m": round(max(ultimos_12m), 4),
        "serie_diaria": [[d.isoformat(), round(v, 4)] for d, v in dias if d > ultimo_dia - timedelta(days=400)],
        "serie_mensal": [[m, round(v, 4)] for m, v in mensal],
    }

    historico = con.execute(
        "select mes, var_mes, var_12m from staging.stg_ipca_historico where var_12m is not null order by mes"
    ).fetchall()
    if not historico:
        raise RuntimeError("Sem IPCA histórico")
    mes_ref, var_mes, var_12m = historico[-1]
    ipca = {
        "mes_ref": {
            "ano": mes_ref.year,
            "mes": mes_ref.month,
            "rotulo": f"{MESES[mes_ref.month - 1]} de {mes_ref.year}",
        },
        "var_mes": _arred(var_mes, 2),
        "var_12m": _arred(var_12m, 2),
        "serie": [[m.strftime("%Y-%m"), _arred(v12, 2), _arred(vm, 2)] for m, vm, v12 in historico[-120:]],
        "meta": META_INFLACAO,
    }

    # IPCA por grupo e região: mesma coleta do tema Alimentos (tabela 7060)
    ultimo_7060 = con.execute("select max(mes) from staging.stg_ipca").fetchone()[0]
    grupos: dict[str, dict] = {}
    if ultimo_7060:
        for local, nome, codigo, categoria, v12, vmes in con.execute(
            """select local, any_value(local_nome), codigo, any_value(categoria),
                      max(valor) filter (where variavel = '12m'), max(valor) filter (where variavel = 'mes')
               from staging.stg_ipca
               where mes = ? and (codigo = 'geral' or regexp_matches(codigo, '^[1-9]$'))
               group by local, codigo order by local, codigo""",
            [ultimo_7060],
        ).fetchall():
            g = grupos.setdefault(local, {"nome": "Brasil" if local == "BR" else nome, "geral_12m": None, "grupos": []})
            if codigo == "geral":
                g["geral_12m"] = _arred(v12, 2)
            elif v12 is not None:
                g["grupos"].append([codigo, categoria, _arred(v12, 2), _arred(vmes, 2)])
    ipca["grupos_mes"] = (
        {
            "ano": ultimo_7060.year,
            "mes": ultimo_7060.month,
            "rotulo": f"{MESES[ultimo_7060.month - 1]} de {ultimo_7060.year}",
        }
        if ultimo_7060
        else None
    )
    ipca["grupos"] = dict(sorted(grupos.items(), key=lambda kv: (kv[0] != "BR", kv[1]["nome"])))
    return {
        "economia/dolar_inflacao.json": {
            "data_ref": dolar["data"],
            "dolar": dolar,
            "ipca": ipca,
            "salario_minimo": _salario_minimo(con),
            "aluguel": _aluguel(con),
        }
    }


def _aluguel(con: duckdb.DuckDBPyConnection) -> dict | None:
    """Índices de reajuste (IGP-M e IPCA, mês a mês) e quanto os aluguéis subiram no IPCA de cada região."""

    def serie(sql: str) -> list:
        try:
            return [[d.strftime("%Y-%m"), _arred(v, 2)] for d, v in con.execute(sql).fetchall() if v is not None]
        except duckdb.Error:  # tabela ainda não existe (antes da primeira coleta)
            return []

    igpm = serie("select data, var_mes from staging.stg_igpm order by data")[-48:]
    ipca = serie("select mes, var_mes from staging.stg_ipca_historico order by mes")[-48:]
    try:
        regioes = con.execute(
            """
            select local, local_nome, mes, valor from staging.stg_ipca
            where variavel = '12m' and lower(categoria) = 'aluguel residencial'
            qualify mes = max(mes) over (partition by local)
            order by local_nome
            """
        ).fetchall()
    except duckdb.Error:
        regioes = []
    if not (igpm or ipca or regioes):
        return None
    return {
        "igpm": igpm,
        "ipca": ipca,
        "regioes": [
            {"local": loc, "nome": nome, "mes": m.strftime("%Y-%m"), "var_12m": _arred(v, 2)}
            for loc, nome, m, v in regioes
            if v is not None
        ],
    }


def _salario_minimo(con: duckdb.DuckDBPyConnection) -> dict | None:
    """Valor atual, desde quando vale e a variação contra 12 meses antes."""
    try:
        meses = con.execute("select data, valor from staging.stg_salario_minimo order by data").fetchall()
    except duckdb.Error:  # tabela ainda não existe (antes da primeira coleta)
        return None
    if len(meses) < 13:
        return None
    data, valor = meses[-1]
    i = len(meses) - 1
    while i > 0 and meses[i - 1][1] == valor:
        i -= 1
    vigente = meses[i][0]  # primeiro mês com o valor atual
    antes = meses[-13][1]
    return {
        "valor": _arred(valor, 2),
        "desde": vigente.strftime("%Y-%m"),
        "mes": data.strftime("%Y-%m"),
        "valor_12m": _arred(antes, 2),
        "var_12m": _arred((valor / antes - 1) * 100, 1) if antes else None,
    }


def tarifas(con: duckdb.DuckDBPyConnection) -> dict:
    linhas = con.execute(
        """select sigla, uf, outorga, inicio, tarifa_kwh, reajuste_pct
           from marts.fct_tarifas_residenciais order by tarifa_kwh desc"""
    ).fetchall()
    distribuidoras = [
        {
            "sigla": sigla,
            "uf": uf,
            "concessionaria": (outorga or "").lower().startswith("conc"),
            "inicio": inicio.isoformat(),
            "tarifa_kwh": round(float(tarifa), 4),
            "reajuste_pct": _arred(reajuste),
        }
        for sigla, uf, outorga, inicio, tarifa, reajuste in linhas
    ]
    conc = [d["tarifa_kwh"] for d in distribuidoras if d["concessionaria"]]
    return {
        "data_ref": max(d["inicio"] for d in distribuidoras),
        "media_concessionarias_kwh": round(sum(conc) / len(conc), 4) if conc else None,
        "distribuidoras": distribuidoras,
    }


def _combustiveis(con: duckdb.DuckDBPyConnection) -> dict:
    """resumo.json (Brasil e estados) + um arquivo por UF com as cidades e os postos mais baratos."""
    ultimo = con.execute("select max(mes) from marts.fct_combustiveis_precos").fetchone()[0]
    linhas = con.execute(
        """select nivel, uf, municipio, mes, produto, postos, preco
           from marts.fct_combustiveis_precos order by nivel, uf, municipio, produto, mes"""
    ).fetchall()
    series: dict[tuple, dict[str, list]] = {}
    for nivel, uf, municipio, mes, produto, postos, preco in linhas:
        series.setdefault((nivel, uf, municipio), {}).setdefault(produto, []).append((mes, float(preco), postos))

    mes_ant = (ultimo.replace(day=1) - pd.Timedelta(days=1)).replace(day=1)
    ano_ant = ultimo.replace(year=ultimo.year - 1)

    def variacao(precos: dict, atual: float, ref) -> float | None:
        return None if ref not in precos else round(100 * (atual / precos[ref] - 1), 1)

    def produtos(por_produto: dict[str, list]) -> dict:
        saida = {}
        for produto, pontos in por_produto.items():
            precos = {p[0]: p[1] for p in pontos}
            if ultimo not in precos:
                continue
            atual = precos[ultimo]
            saida[produto] = {
                "preco": round(atual, 2),
                "postos": int(next(p[2] for p in pontos if p[0] == ultimo)),
                "var_mes": variacao(precos, atual, mes_ant),
                "var_12m": variacao(precos, atual, ano_ant),
            }
        return saida

    def serie(por_produto: dict[str, list]) -> dict:
        return {p: [[m.strftime("%Y-%m"), round(v, 2)] for m, v, _ in pts] for p, pts in por_produto.items()}

    resumo = {
        "mes_ref": {"ano": ultimo.year, "mes": ultimo.month, "rotulo": f"{MESES[ultimo.month - 1]} de {ultimo.year}"},
        "brasil": produtos(series[("br", "BR", None)]),
        "serie_brasil": serie(series[("br", "BR", None)]),
        "ufs": {uf: produtos(v) for (nivel, uf, _), v in series.items() if nivel == "uf"},
    }
    postos: dict[tuple[str, str], dict[str, list]] = {}
    for uf, municipio, produto, revenda, bandeira, endereco, bairro, data, preco in con.execute(
        """select "uf", "municipio", "produto", "revenda", "bandeira", "endereco", "bairro", "data",
                  try_cast("preco" as double)
           from raw.postos order by "uf", "municipio", "produto", try_cast("preco" as double)"""
    ).fetchall():
        postos.setdefault((uf, municipio), {}).setdefault(produto, []).append(
            {
                "revenda": sem_cpf(nome_proprio(revenda)),
                "bandeira": nome_proprio(bandeira),
                "endereco": nome_proprio(endereco),
                "bairro": nome_proprio(bairro),
                "data": data,
                "preco": preco,
            }
        )
    # postos com preço bem acima do normal da cidade (mediana + 3 desvios robustos, veja o coletor da ANP)
    acima: dict[tuple[str, str], dict[str, list]] = {}
    for uf, municipio, produto, revenda, bandeira, endereco, bairro, data, preco, mediana in con.execute(
        """select "uf", "municipio", "produto", "revenda", "bandeira", "endereco", "bairro", "data",
                  try_cast("preco" as double), try_cast("mediana" as double)
           from raw.postos_acima order by "uf", "municipio", "produto", try_cast("preco" as double) desc"""
    ).fetchall():
        acima.setdefault((uf, municipio), {}).setdefault(produto, []).append(
            {
                "revenda": sem_cpf(nome_proprio(revenda)),
                "bandeira": nome_proprio(bandeira),
                "endereco": nome_proprio(endereco),
                "bairro": nome_proprio(bairro),
                "data": data,
                "preco": preco,
                "mediana": round(mediana, 2),
            }
        )
    arquivos = {"combustiveis/resumo.json": resumo}
    for (nivel, uf, _), por_produto in series.items():
        if nivel != "uf":
            continue
        cidades = {
            nome_proprio(m): {
                "produtos": produtos(v),
                "serie": serie(v),
                "postos": postos.get((u, m), {}),
                "acima": acima.get((u, m), {}),
            }
            for (n, u, m), v in series.items()
            if n == "cidade" and u == uf
        }
        arquivos[f"combustiveis/uf/{uf}.json"] = {"serie_uf": serie(por_produto), "cidades": cidades}
    return arquivos


LIMITE_PM25_OMS = 15  # µg/m³, média de 24 horas (diretrizes da OMS de 2021)


def qualidade_ar(con: duckdb.DuckDBPyConnection) -> dict:
    ultimo = con.execute("select max(data) from marts.fct_ar_diario").fetchone()[0]
    resumo = con.execute(
        """select geocode, capital, uf,
                  round(avg(pm25) filter (where data > ?::date - 7), 1),
                  round(max(pm25) filter (where data > ?::date - 7), 1),
                  count(*) filter (where data > ?::date - 30 and pm25 > ?),
                  count(*) filter (where data > ?::date - 365 and pm25 > ?)
           from marts.fct_ar_diario group by 1, 2, 3 order by capital""",
        [ultimo, ultimo, ultimo, LIMITE_PM25_OMS, ultimo, LIMITE_PM25_OMS],
    ).fetchall()
    meses: dict[str, list] = {}
    for geocode, mes, acima, dias, media in con.execute(
        """select geocode, date_trunc('month', data), count(*) filter (where pm25 > ?), count(*), round(avg(pm25), 1)
           from marts.fct_ar_diario where data > ?::date - 395 group by 1, 2 order by 1, 2""",
        [LIMITE_PM25_OMS, ultimo],
    ).fetchall():
        meses.setdefault(geocode, []).append([mes.strftime("%Y-%m"), int(acima), int(dias), float(media)])
    return {
        "data_ref": ultimo.isoformat(),
        "limite": LIMITE_PM25_OMS,
        "capitais": [
            {
                "geocode": g,
                "capital": c,
                "uf": uf,
                "media_7d": m7,
                "max_7d": x7,
                "dias_acima_30d": int(d30),
                "dias_acima_12m": int(d365),
                "meses": meses.get(g, []),
            }
            for g, c, uf, m7, x7, d30, d365 in resumo
        ],
    }


PERIODOS_DIA = {
    "madrugada": "Madrugada (0h às 6h)",
    "manha": "Manhã (6h às 12h)",
    "tarde": "Tarde (12h às 18h)",
    "noite": "Noite (18h às 24h)",
}


def _frase(texto: str | None) -> str:
    t = (texto or "").strip()
    return t[:1].upper() + t[1:].lower() if t else "Não informado"


def _bloco_rodovias(con: duckdb.DuckDBPyConnection, ref, uf: str | None) -> dict:
    filtro = "true" if uf is None else "uf = $uf"
    p = {"ref": ref, "uf": uf} if uf else {"ref": ref}
    ini_ano = ref.replace(month=1, day=1)
    ref_ant = (
        ref.replace(year=ref.year - 1, day=28) if (ref.month, ref.day) == (2, 29) else ref.replace(year=ref.year - 1)
    )
    p_kpi = p | {"ini": ini_ano, "ini_ant": ini_ano.replace(year=ref.year - 1), "ref_ant": ref_ant}

    def kpis(intervalo: str) -> dict:
        a, m, fg = con.execute(
            f"select count(*), coalesce(sum(mortos), 0), coalesce(sum(feridos_graves), 0) "
            f"from marts.fct_acidentes where {filtro} and {intervalo}",
            {k: v for k, v in p_kpi.items() if re.search(rf"\${k}\b", f"{filtro} {intervalo}")},
        ).fetchone()
        return {"acidentes": int(a), "mortos": int(m), "feridos_graves": int(fg)}

    doze = f"{filtro} and data > $ref::date - 365"
    serie = [
        [mes.strftime("%Y-%m"), int(a), int(m)]
        for mes, a, m in con.execute(
            f"""select date_trunc('month', data) mes, count(*), sum(mortos) from marts.fct_acidentes
                where {filtro} and data >= date_trunc('month', $ref::date) - interval 24 month
                  and data < date_trunc('month', $ref::date + 1) group by 1 order by 1""",
            p,
        ).fetchall()
    ]
    trechos = [
        {
            "uf": u,
            "br": f"BR-{br}",
            "km_inicio": km,
            "km_fim": km + 10,
            "municipio": nome_proprio(mun),
            "acidentes": int(a),
            "mortos": int(m),
            "feridos_graves": int(fg),
        }
        for u, br, km, mun, a, m, fg in con.execute(
            f"""with base as (select * from marts.fct_acidentes where {doze} and km_inicio is not null),
                cidade as (
                    select uf, br, km_inicio, municipio,
                           row_number() over (partition by uf, br, km_inicio order by count(*) desc, municipio) n
                    from base group by 1, 2, 3, 4)
                select b.uf, b.br, b.km_inicio, c.municipio, count(*), sum(mortos), sum(feridos_graves)
                from base b join cidade c using (uf, br, km_inicio) where c.n = 1
                group by 1, 2, 3, 4 order by 6 desc, 5 desc, 1, 2, 3 limit 10""",
            p,
        ).fetchall()
    ]
    com_vitimas = f"{doze} and (mortos + feridos_graves + feridos_leves) > 0"
    total_vit = con.execute(f"select count(*) from marts.fct_acidentes where {com_vitimas}", p).fetchone()[0] or 1
    causas = [
        {"causa": _frase(c), "acidentes": int(a), "pct": round(100 * a / total_vit, 1), "mortos": int(m)}
        for c, a, m in con.execute(
            f"""select causa, count(*), sum(mortos) from marts.fct_acidentes where {com_vitimas}
                group by 1 order by 2 desc, 1 limit 6""",
            p,
        ).fetchall()
    ]
    tipos = [
        {"tipo": _frase(t), "acidentes": int(a), "mortos": int(m)}
        for t, a, m in con.execute(
            f"""select tipo, count(*), sum(mortos) from marts.fct_acidentes where {doze}
                group by 1 having sum(mortos) > 0 order by 3 desc, 2 desc, 1 limit 5""",
            p,
        ).fetchall()
    ]
    por_periodo = dict(
        (per, (int(a), int(m)))
        for per, a, m in con.execute(
            f"""select periodo, count(*), sum(mortos) from marts.fct_acidentes
                where {doze} and periodo is not null group by 1""",
            p,
        ).fetchall()
    )
    periodos = [
        {"periodo": rotulo, "acidentes": por_periodo.get(chave, (0, 0))[0], "mortos": por_periodo.get(chave, (0, 0))[1]}
        for chave, rotulo in PERIODOS_DIA.items()
    ]
    return {
        "ano": kpis("data between $ini and $ref"),
        "ano_anterior": kpis("data between $ini_ant and $ref_ant"),
        "doze_meses": kpis("data > $ref::date - 365"),
        "serie": serie,
        "trechos": trechos,
        "causas": causas,
        "tipos": tipos,
        "periodos": periodos,
    }


def rodovias(con: duckdb.DuckDBPyConnection) -> dict:
    """rodovias/resumo.json (Brasil + números por UF) e um arquivo por UF."""
    ref = con.execute("select max(data) from marts.fct_acidentes").fetchone()[0]
    ufs = [u for (u,) in con.execute("select distinct uf from marts.fct_acidentes order by 1").fetchall()]
    blocos = {uf: _bloco_rodovias(con, ref, uf) for uf in ufs}
    resumo = {
        "data_ref": ref.isoformat(),
        "brasil": _bloco_rodovias(con, ref, None),
        "ufs": {uf: {k: b[k] for k in ("ano", "ano_anterior", "doze_meses")} for uf, b in blocos.items()},
    }
    arquivos = {"rodovias/resumo.json": resumo}
    for uf, bloco in blocos.items():
        arquivos[f"rodovias/uf/{uf}.json"] = {"data_ref": ref.isoformat(), "uf": uf, **bloco}
    return arquivos


def _origem(con: duckdb.DuckDBPyConnection) -> dict[str, str]:
    try:
        return dict(con.execute("select modulo, fonte from raw.origem").fetchall())
    except duckdb.Error:
        return {}


def _assinatura(destino: Path) -> str:
    h = hashlib.sha256()
    for arq in sorted(destino.rglob("*.json")):
        if arq.name != "metadados.json":
            h.update(arq.relative_to(destino).as_posix().encode())
            h.update(arq.read_bytes())
    return h.hexdigest()


def main() -> None:
    destino = config.PUBLICADO_DIR
    arquivo_meta = destino / "metadados.json"
    anterior = json.loads(arquivo_meta.read_text(encoding="utf-8")) if arquivo_meta.exists() else {}
    modulos = dict(anterior.get("modulos", {}))

    hoje = datetime.now(UTC).astimezone(ZoneInfo("America/Sao_Paulo")).strftime("%Y-%m-%d")
    with duckdb.connect(str(config.DUCKDB_PATH), read_only=True) as con:
        origem = _origem(con)
        exportadores = {
            "arboviroses": lambda: {
                "arboviroses/situacao.json": situacao(con),
                "arboviroses/series.json": series(con),
                "arboviroses/niveis.json": niveis(),
            },
            "queimadas": lambda: {
                "queimadas/resumo.json": queimadas_resumo(con),
                "queimadas/mensal.json": queimadas_mensal(con),
                "queimadas/municipios.json": queimadas_municipios(con),
            },
            "voos": lambda: _voos(con),
            "energia": lambda: {
                "energia/resumo.json": energia_resumo(con),
                "energia/serie.json": energia_serie(con),
            },
            "emprego": lambda: _emprego(con),
            "alimentos": lambda: _alimentos(con),
            "economia": lambda: _economia(con),
            "tarifas": lambda: {"energia/tarifas.json": tarifas(con)},
            "combustiveis": lambda: _combustiveis(con),
            "ar": lambda: {"queimadas/ar.json": qualidade_ar(con)},
            "rodovias": lambda: rodovias(con),
            "rios": lambda: rios.exportar(con),
            "laboratorio": atraso_voos.exportar,
            "laboratorio_queimadas": queimadas_previsao.exportar,
            "laboratorio_bandeira": lambda: bandeira_previsao.exportar(con),
            "laboratorio_dengue": lambda: dengue_previsao.exportar(con),
            "laboratorio_cidades": cidades_parecidas.exportar,
            "laboratorio_acidentes": lambda: gravidade_acidentes.exportar(con),
            "laboratorio_rios": lambda: rio_previsao.exportar(con),
            "calor": lambda: calor.exportar(con),
            "desmatamento": lambda: desmatamento.exportar(con),
            "moradia": lambda: moradia.exportar(con),
            "laboratorio_calor": lambda: calor_tendencia.exportar(con),
            "laboratorio_gasolina": gasolina_previsao.exportar,
        }
        for modulo, exportar_modulo in exportadores.items():
            fonte = origem.get(modulo, "oficial")
            # os modelos do Laboratório treinam com o histórico real: só publicam quando a base é oficial
            base_do_modelo = {
                "laboratorio": "voos",
                "laboratorio_queimadas": "queimadas",
                "laboratorio_bandeira": "energia",
                "laboratorio_dengue": "arboviroses",
                "laboratorio_acidentes": "rodovias",
                "laboratorio_rios": "rios",
                "laboratorio_calor": "calor",
                "laboratorio_gasolina": "combustiveis",
            }.get(modulo)
            if base_do_modelo and origem.get(base_do_modelo, "oficial") != "oficial":
                continue
            if fonte == "falhou":
                print(f"{modulo}: coleta falhou, mantida a versão publicada anterior.")
                modulos.setdefault(modulo, {})["falhou_em"] = hoje
                continue
            try:
                dados = exportar_modulo()
            except Exception:  # um módulo com problema não derruba os outros: fica a versão anterior
                traceback.print_exc()
                print(f"{modulo}: erro ao montar os arquivos, mantida a versão publicada anterior.")
                modulos.setdefault(modulo, {})["falhou_em"] = hoje
                continue
            if not dados:  # módulo sem dados ainda (ex.: Laboratório antes do primeiro treino)
                continue
            principal = next(iter(dados.values()))
            principal["amostra"] = fonte == "amostra"
            for nome, conteudo in dados.items():
                _json(destino / nome, conteudo)
                print(f"{nome}: {(destino / nome).stat().st_size / 1024:.0f} KB")
            if modulo == "arboviroses":
                ref = principal["semana_referencia"]
                modulos[modulo] = {"semana_epidemiologica": ref["se"], "inicio_semana": ref["inicio"]}
            elif modulo == "queimadas":
                modulos[modulo] = {"ano": principal["periodo"]["ano"], "mes_fim": principal["periodo"]["mes_fim"]}
            elif modulo in ("voos", "emprego", "alimentos", "combustiveis"):
                modulos[modulo] = {"ano": principal["mes_ref"]["ano"], "mes": principal["mes_ref"]["mes"]}
            else:
                modulos[modulo] = {"data": principal["data_ref"]}
            modulos[modulo]["amostra"] = fonte == "amostra"
            modulos[modulo]["coletado_em"] = hoje  # última coleta que deu certo

    # comparação entre estados: lê os arquivos já publicados de cada tema
    comparar.gravar(destino)
    custo_vida.gravar(destino)
    estados_lab.gravar(destino)

    # histórico das medidas dos modelos do Laboratório (avisa no Actions se algum piorou)
    monitor.atualizar(destino, hoje)

    assinatura = _assinatura(destino)
    if anterior.get("assinatura") == assinatura and anterior.get("atualizado_em"):
        atualizado_em = anterior["atualizado_em"]
        print(f"Dados sem mudança desde {atualizado_em}: data mantida.")
    else:
        atualizado_em = hoje
        print(f"Dados mudaram: atualizado em {atualizado_em}.")

    _json(
        arquivo_meta,
        {
            "atualizado_em": atualizado_em,
            "assinatura": assinatura,
            # true só quando todo o site está com dados de exemplo (faixa de demonstração no topo)
            "amostra": bool(modulos) and all(m.get("amostra") for m in modulos.values()),
            "modulos": modulos,
        },
    )


if __name__ == "__main__":
    main()
