"""Testes do pipeline do portal: amostra -> raw -> dbt -> JSON publicado."""

import io
import json
import math
import os
import subprocess
import zipfile
from datetime import date
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

from dadofacil import amostra, config, exportar, pipeline
from dadofacil.coletores import (
    anac_vra,
    aneel_tarifas,
    anp_combustiveis,
    ibge_ipca,
    infodengue,
    inpe_queimadas,
    novo_caged,
    ons_aneel,
    prf_acidentes,
    qualidade_ar,
)

TRANSFORM = config.ROOT / "transform"


@pytest.fixture(scope="module")
def publicado(tmp_path_factory) -> Path:
    """Roda o pipeline completo com dados de amostra num banco e numa pasta temporários."""
    tmp = tmp_path_factory.mktemp("portal")
    banco, destino = tmp / "teste.duckdb", tmp / "dados"
    mp = pytest.MonkeyPatch()
    mp.setattr(config, "DUCKDB_PATH", banco)
    mp.setattr(config, "PUBLICADO_DIR", destino)
    pipeline.rodar(sample=True)
    subprocess.run(
        ["dbt", "build", "--profiles-dir", ".", "--quiet"],
        cwd=TRANSFORM,
        env={**os.environ, "DUCKDB_PATH": str(banco)},
        check=True,
    )
    # como no CI, onde o cache pode ter voos reais: o Laboratório não pode entrar numa rodada de amostra
    from dadofacil.modelos import atraso_voos as lab
    from dadofacil.modelos import queimadas_previsao as lab_queimadas

    with pytest.MonkeyPatch.context() as so_aqui:
        so_aqui.setattr(lab, "exportar", lambda: {"laboratorio/atraso_voos.json": {"data_ref": "2026-10-01"}})
        so_aqui.setattr(lab_queimadas, "exportar", lambda: {"laboratorio/queimadas.json": {"data_ref": "2026-10-01"}})
        exportar.main()
    yield destino
    mp.undo()


def _ler(pasta: Path, nome: str):
    return json.loads((pasta / nome).read_text(encoding="utf-8"))


def test_amostra_tem_formato_da_api():
    df = amostra.gerar()
    for campo in ("data_iniSE", "SE", "casos_est", "casos", "p_inc100k", "nivel", "Rt", "pop", "geocode", "doenca"):
        assert campo in df.columns
    assert df["geocode"].nunique() == 27
    assert set(df["nivel"].unique()) <= {1, 2, 3, 4}


def test_situacao_cobre_as_27_capitais(publicado):
    s = _ler(publicado, "arboviroses/situacao.json")
    assert set(s["doencas"]) == set(config.DOENCAS)
    for capitais in s["doencas"].values():
        assert len(capitais) == 27
        assert len({c["geocode"] for c in capitais}) == 27
        assert all(1 <= c["nivel"] <= 4 for c in capitais)
    ref = s["semana_referencia"]
    assert ref["se"] == ref["ano"] * 100 + ref["semana"]


def test_tendencia_segue_o_limiar_de_15_porcento(publicado):
    for capitais in _ler(publicado, "arboviroses/situacao.json")["doencas"].values():
        for c in capitais:
            v = c["variacao_pct"]
            if c["tendencia"] == "alta":
                assert v > 15
            elif c["tendencia"] == "queda":
                assert v < -15
            elif c["tendencia"] == "estavel":
                assert -15 <= v <= 15


def test_series_em_ordem_e_com_niveis_validos(publicado):
    series = _ler(publicado, "arboviroses/series.json")
    for por_capital in series.values():
        for pontos in por_capital.values():
            datas = [p[0] for p in pontos]
            assert datas == sorted(datas)
            assert len(pontos) <= 104
            assert all(p[3] in (1, 2, 3, 4) for p in pontos)


def test_metadados_marca_amostra_e_mantem_data_sem_mudanca(publicado):
    meta = _ler(publicado, "metadados.json")
    assert meta["amostra"] is True
    assert "laboratorio" not in meta["modulos"]
    assert "laboratorio_queimadas" not in meta["modulos"]
    # Simula uma publicação antiga: com os mesmos dados, a data não pode mudar
    meta["atualizado_em"] = "2020-01-01"
    (publicado / "metadados.json").write_text(json.dumps(meta), encoding="utf-8")
    mp = pytest.MonkeyPatch()
    mp.setattr(config, "PUBLICADO_DIR", publicado)
    try:
        exportar.main()
    finally:
        mp.undo()
    assert _ler(publicado, "metadados.json")["atualizado_em"] == "2020-01-01"


def test_coleta_tolera_falha_isolada_mas_nao_coleta_quebrada(monkeypatch):
    monkeypatch.setattr(infodengue, "PAUSA", 0)
    monkeypatch.setattr(config, "DOENCAS", ["dengue"])
    linha = {"data_iniSE": 1730000000000, "SE": 202644, "casos_est": 1, "casos": 1, "p_inc100k": 0.1, "nivel": 1}

    def uma_falha(geocode, doenca):
        if geocode == "1100205":
            raise OSError("fora do ar")
        return pd.DataFrame([{**linha, "geocode": geocode, "doenca": doenca}])

    monkeypatch.setattr(infodengue, "coletar_municipio", uma_falha)
    assert infodengue.coletar()["geocode"].nunique() == 26

    def tudo_falha(geocode, doenca):
        raise OSError("fora do ar")

    monkeypatch.setattr(infodengue, "coletar_municipio", tudo_falha)
    with pytest.raises(RuntimeError):
        infodengue.coletar()


# ------------------------------------------------------------------------------------------
# Queimadas
# ------------------------------------------------------------------------------------------


def test_queimadas_resumo_tem_brasil_e_27_estados(publicado):
    r = _ler(publicado, "queimadas/resumo.json")
    assert r["amostra"] is True
    assert r["locais"][0]["uf"] == "BR"
    assert len(r["locais"]) == 28
    estados = r["locais"][1:]
    assert sum(e["focos_periodo"] for e in estados) == r["locais"][0]["focos_periodo"]
    assert r["periodo"] == {"ano": 2026, "mes_fim": 10, "rotulo": "janeiro a outubro de 2026"}
    assert r["mes_andamento"]["mes"] == 11


def test_queimadas_mensal_e_municipios(publicado):
    mensal = _ler(publicado, "queimadas/mensal.json")
    assert len(mensal) == 28
    assert all(len(meses) == 12 for anos in mensal.values() for meses in anos.values())
    assert mensal["BR"]["2026"][11] is None  # dezembro ainda não aconteceu
    municipios = _ler(publicado, "queimadas/municipios.json")
    assert all(len(lista) <= 10 for lista in municipios.values())
    focos = [m["focos"] for m in municipios["BR"]]
    assert focos == sorted(focos, reverse=True)


def test_nome_proprio():
    assert exportar.nome_proprio("SÃO FÉLIX DO XINGU") == "São Félix do Xingu"
    assert exportar.nome_proprio("ALTA FLORESTA D'OESTE") == "Alta Floresta D'Oeste"


def _csv_mensal(linhas: list[tuple[str, str, str, str]]) -> io.StringIO:
    texto = "id,lat,lon,data_hora_gmt,satelite,municipio,estado,pais\n" + "\n".join(
        f"{i},0,0,{data},{sat},{mun},{est},Brasil" for i, (data, sat, mun, est) in enumerate(linhas)
    )
    return io.StringIO(texto)


def test_agregar_filtra_satelite_de_referencia_e_mapeia_uf():
    ufs = inpe_queimadas.mapa_uf()
    linhas = [
        ("2026-09-01 17:10:00", "AQUA_M-T", "PORTO VELHO", "RONDÔNIA"),
        ("2026-09-02 17:10:00", "AQUA_M-T", "PORTO VELHO", "RONDONIA"),
        ("2026-09-02 04:00:00", "NPP-375", "PORTO VELHO", "RONDÔNIA"),  # outro satélite: fora
    ]
    df = inpe_queimadas.agregar(inpe_queimadas._partes_csv(_csv_mensal(linhas)), ufs, satelite="AQUA_M-T")
    assert df.to_dict("records") == [{"mes": "2026-09", "uf": "RO", "municipio": "PORTO VELHO", "focos": 2}]


def test_agregar_avisa_se_satelite_de_referencia_sumir():
    ufs = inpe_queimadas.mapa_uf()
    linhas = [("2026-09-01 04:00:00", "NPP-375", "PORTO VELHO", "RONDÔNIA")] * 3000
    with pytest.raises(RuntimeError, match="satélite"):
        inpe_queimadas.agregar(inpe_queimadas._partes_csv(_csv_mensal(linhas)), ufs, satelite="AQUA_M-T")


def test_coleta_queimadas_usa_cache_dos_meses_fechados(tmp_path, monkeypatch):
    monkeypatch.setattr(config, "CACHE_DIR", tmp_path)
    monkeypatch.setattr(config, "QUEIMADAS_ANOS_HISTORICO", 1)
    chamadas = []

    def falso_anual(ano, ufs):
        chamadas.append(("anual", ano))
        return pd.DataFrame(
            [{"mes": f"{ano}-{m:02d}", "uf": "RO", "municipio": "PORTO VELHO", "focos": m} for m in range(1, 13)]
        )

    def falso_mensal(ano, mes, ufs):
        chamadas.append(("mensal", ano, mes))
        return pd.DataFrame([{"mes": f"{ano}-{mes:02d}", "uf": "RO", "municipio": "PORTO VELHO", "focos": 5}])

    monkeypatch.setattr(inpe_queimadas, "_ano_referencia", falso_anual)
    monkeypatch.setattr(inpe_queimadas, "_mes_todos_satelites", falso_mensal)

    hoje = date(2026, 3, 15)
    df = inpe_queimadas.coletar(hoje)
    # 2025 inteiro pelo arquivo anual; jan e fev/2026 pelo mensal; março (em andamento) pelo mensal
    assert chamadas == [("anual", 2025), ("mensal", 2026, 1), ("mensal", 2026, 2), ("mensal", 2026, 3)]
    assert len(df) == 15 and df["fechado"].sum() == 14

    chamadas.clear()
    inpe_queimadas.coletar(hoje)
    assert chamadas == [("mensal", 2026, 3)]  # só o mês em andamento é baixado de novo


# ------------------------------------------------------------------------------------------
# Voos (ANAC/VRA)
# ------------------------------------------------------------------------------------------

VRA_EXEMPLO = (
    "Atualizado em: 2026-10-07\r\n"
    '"ICAO Empresa Aérea";"Número Voo";"Código Autorização (DI)";"Código Tipo Linha";"ICAO Aeródromo Origem";'
    '"ICAO Aeródromo Destino";"Partida Prevista";"Partida Real";"Chegada Prevista";"Chegada Real";'
    '"Situação Voo";"Código Justificativa"\r\n'
    '"AZU";"1";"0";"N";"SBPV";"SBBR";"2026-08-01 10:00:00";"2026-08-01 10:10:00";"x";"x";"REALIZADO";"N/A"\r\n'
    '"AZU";"2";"0";"N";"SBPV";"SBBR";"2026-08-01 12:00:00";"2026-08-01 12:40:00";"x";"x";"REALIZADO";"N/A"\r\n'
    '"GLO";"3";"0";"N";"SBPV";"SBGR";"2026-08-02 09:00:00";"null";"x";"x";"CANCELADO";"N/A"\r\n'
    '"TAM";"4";"0";"I";"SBGR";"KMIA";"2026-08-02 09:00:00";"2026-08-02 11:00:00";"x";"x";"REALIZADO";"N/A"\r\n'
    '"AZU";"5";"0";"N";"SBPV";"SBBR";"2026-07-31 23:00:00";"2026-07-31 23:00:00";"x";"x";"REALIZADO";"N/A"\r\n'
)


def test_vra_le_formato_da_anac_e_classifica_voos():
    df = anac_vra.agregar(anac_vra.ler_vra(VRA_EXEMPLO.encode("utf-8-sig")), 2026, 8, tolerancia=15)
    por_cia = df.set_index("empresa")
    # voo internacional (TAM) e voo de outro mês ficam de fora
    assert set(por_cia.index) == {"AZU", "GLO"}
    assert por_cia.loc["AZU", ["voos", "no_horario", "atrasados", "cancelados"]].tolist() == [2, 1, 1, 0]
    assert por_cia.loc["GLO", ["voos", "cancelados"]].tolist() == [1, 1]


def test_vra_aceita_datas_no_formato_brasileiro():
    texto = VRA_EXEMPLO.replace("2026-08-01 10:00:00", "01/08/2026 10:00").replace(
        "2026-08-01 10:10:00", "01/08/2026 10:10"
    )
    df = anac_vra.agregar(anac_vra.ler_vra(texto.encode("latin-1", "ignore")), 2026, 8, tolerancia=15)
    assert df.set_index("empresa").loc["AZU", "no_horario"] == 1


def test_vra_avisa_quando_o_formato_muda():
    with pytest.raises(RuntimeError, match="Formato do VRA mudou"):
        anac_vra.ler_vra(b"coluna_a;coluna_b\n1;2\n")


def test_coleta_voos_usa_cache(tmp_path, monkeypatch):
    monkeypatch.setattr(config, "CACHE_DIR", tmp_path)
    monkeypatch.setattr(config, "VOOS_MESES_HISTORICO", 2)
    pedidos = []

    def falso_baixar(ano, mes):
        pedidos.append((ano, mes))
        if (ano, mes) >= (2026, 10):  # ainda não publicado
            return None
        return VRA_EXEMPLO.replace("2026-08-0", f"{ano}-{mes:02d}-0").encode("utf-8-sig")

    monkeypatch.setattr(anac_vra, "baixar_mes", falso_baixar)
    df = anac_vra.coletar(date(2026, 12, 8))
    assert sorted(df["mes"].unique()) == ["2026-08", "2026-09"]
    pedidos.clear()
    anac_vra.coletar(date(2026, 12, 8))
    assert pedidos == [(2026, 10), (2026, 11)]  # só os meses ainda não publicados são tentados de novo


def test_voos_publicados(publicado):
    r = _ler(publicado, "voos/resumo.json")
    assert r["amostra"] is True and r["locais"][0]["local"] == "BR"
    assert all(loc["voos"] >= 100 for loc in r["locais"][1:])
    mensal = _ler(publicado, "voos/mensal.json")
    assert len(mensal["BR"]) == 13


# ------------------------------------------------------------------------------------------
# Água e energia (ONS + ANEEL)
# ------------------------------------------------------------------------------------------


def test_ler_ear_do_ons():
    csv = (
        "id_subsistema;nom_subsistema;ear_data;ear_max_subsistema;ear_verif_subsistema_mwmes;"
        "ear_verif_subsistema_percentual\n"
        "SE;SUDESTE;2026-11-19;204000.5;102000.25;50.0\n"
        "N;NORTE;2026-11-19;15300;7650;50,0\n"
    )
    df = ons_aneel.ler_ear(csv.encode())
    assert df.to_dict("records")[0] == {
        "subsistema": "SUDESTE",
        "data": "2026-11-19",
        "ear_max": 204000.5,
        "ear_verificada": 102000.25,
    }


def test_ler_bandeiras_da_aneel_fica_com_a_versao_mais_recente():
    csv = (
        "DatGeracaoConjuntoDados;DatCompetencia;NomBandeiraAcionada;VlrAdicionalBandeira\n"
        "2026-10-01;2026-11-01;Amarela;18,85\n"
        "2026-10-31;2026-11-01;Vermelha Patamar 1;44,63\n"
        "2026-10-31;2026-10-01;Verde;0\n"
    )
    df = ons_aneel.ler_bandeiras(csv.encode("latin-1"))
    assert df.to_dict("records") == [
        {"competencia": "2026-10", "bandeira": "Verde", "adicional": 0.0},
        {"competencia": "2026-11", "bandeira": "Vermelha Patamar 1", "adicional": 44.63},
    ]


def test_energia_publicada(publicado):
    r = _ler(publicado, "energia/resumo.json")
    assert r["amostra"] is True
    assert [loc["local"] for loc in r["locais"]][0] == "SIN"
    assert {loc["local"] for loc in r["locais"]} == {"SIN", "SE", "S", "NE", "N"}
    assert sum(loc["participacao_pct"] for loc in r["locais"][1:]) in range(99, 102)
    assert r["bandeira_atual"]["competencia"] == "2026-11"
    assert r["bandeira_atual"]["adicional_100kwh"] == 4.46  # 44,63 R$/MWh -> R$ 4,46 a cada 100 kWh
    serie = _ler(publicado, "energia/serie.json")
    assert all(len(v) == 53 for anos in serie.values() for v in anos.values())


# ------------------------------------------------------------------------------------------
# Emprego formal (Novo Caged)
# ------------------------------------------------------------------------------------------

CAGED_EXEMPLO = (
    "competênciamov;região;uf;município;seção;subclasse;saldomovimentação;sexo;raçacor;salário;horascontratuais\n"
    "202610;1;11;110020;G;4711302;1;3;3;1800,50;44\n"
    "202610;1;11;110020;G;4711302;1;1;1;100000,00;44\n"
    "202610;1;11;110020;C;1011201;-1;1;3;2500,00;44\n"
    "202609;1;11;110020;F;4120400;1;3;6;2200,00;44\n"
)


def test_caged_agrega_saldo_setor_e_salario():
    df = novo_caged.agregar_txt(io.StringIO(CAGED_EXEMPLO)).set_index(["competencia", "grupamento"])
    comercio = df.loc[("202610", "Comércio")]
    assert (comercio["admissoes"], comercio["saldo"]) == (2, 2)
    # salário de R$ 100 mil fica fora da média (provável erro de digitação)
    assert (comercio["salario_soma"], comercio["salario_n"]) == (1800.5, 1)
    assert df.loc[("202610", "Indústria"), "desligamentos"] == 1
    assert df.loc[("202609", "Construção"), "saldo"] == 1


def test_caged_exclusoes_entram_com_sinal_invertido():
    df = novo_caged.agregar_txt(io.StringIO(CAGED_EXEMPLO), sinal=-1)
    assert df["saldo"].sum() == -2  # (+1 +1 -1 +1) invertido


def test_caged_perfil_por_sexo_e_cor():
    _, perfil = novo_caged.agregar(io.StringIO(CAGED_EXEMPLO))
    p = perfil.set_index(["competencia", "sexo", "racacor"])
    assert p.loc[("202610", "3", "3"), "admissoes"] == 1  # mulher parda
    assert p.loc[("202610", "3", "3"), "salario_soma"] == 1800.5
    assert p.loc[("202610", "1", "3"), "desligamentos"] == 1
    assert perfil["saldo"].sum() == 2  # mesmo saldo do arquivo geral
    assert list(perfil.columns) == novo_caged.COLUNAS_PERFIL


def test_caged_usa_cache_quando_ftp_falha(tmp_path, monkeypatch):
    monkeypatch.setattr(config, "CACHE_DIR", tmp_path)
    (tmp_path / "emprego").mkdir()
    geral, perfil = novo_caged.agregar(io.StringIO(CAGED_EXEMPLO))
    geral.to_csv(tmp_path / "emprego" / "202610.csv.gz", index=False)
    (tmp_path / "emprego" / "perfil").mkdir()
    perfil.to_csv(tmp_path / "emprego" / "perfil" / "202610.csv.gz", index=False)
    pd.DataFrame({"codigo": ["110020"], "nome": ["Porto Velho"]}).to_csv(
        tmp_path / "emprego" / "municipios.csv", index=False
    )

    def sem_ftp(*a, **k):
        raise OSError("connection refused")

    monkeypatch.setattr(novo_caged, "_conectar", sem_ftp)
    dados = novo_caged.coletar()
    assert dados["emprego"]["saldo"].sum() == 2
    assert dados["municipios"]["nome"].tolist() == ["Porto Velho"]
    assert dados["emprego_perfil"]["saldo"].astype(int).sum() == 2


def test_emprego_perfil_publicado(publicado):
    perfil = _ler(publicado, "emprego/perfil.json")
    assert set(perfil) >= {"BR", "SP"}
    br = perfil["BR"]
    assert {g["grupo"] for g in br["sexo"]} == {"homem", "mulher"}
    assert {g["grupo"] for g in br["raca"]} == {"branca", "preta", "parda", "amarela", "indigena", "nao_informada"}
    # Brasil = soma dos estados (a amostra não tem UF não identificada)
    total_uf = sum(g["saldo"] for loc, d in perfil.items() if loc != "BR" for g in d["sexo"])
    assert sum(g["saldo"] for g in br["sexo"]) == total_uf
    homem = next(g for g in br["sexo"] if g["grupo"] == "homem")
    mulher = next(g for g in br["sexo"] if g["grupo"] == "mulher")
    assert mulher["salario_medio_admissao"] < homem["salario_medio_admissao"]


def test_emprego_publicado(publicado):
    r = _ler(publicado, "emprego/resumo.json")
    assert r["amostra"] is True and r["locais"][0]["local"] == "BR"
    assert len(r["locais"]) == 28
    br = r["locais"][0]
    assert br["saldo_mes"] == br["admissoes_mes"] - br["desligamentos_mes"]
    mensal = _ler(publicado, "emprego/mensal.json")
    assert len(mensal["BR"]) == 12
    assert _ler(publicado, "emprego/setores.json")["RO"]


# ------------------------------------------------------------------------------------------
# Preço dos alimentos (IPCA / SIDRA)
# ------------------------------------------------------------------------------------------

SIDRA_EXEMPLO = [
    {"NC": "Nível Territorial (Código)", "NN": "Nível Territorial", "V": "Valor",
     "D1C": "Região Metropolitana (Código)", "D1N": "Região Metropolitana",
     "D2C": "Variável (Código)", "D2N": "Variável", "D3C": "Mês (Código)", "D3N": "Mês",
     "D4C": "Geral, grupo, subgrupo, item e subitem (Código)", "D4N": "Geral, grupo, subgrupo, item e subitem"},
    {"NC": "7", "NN": "Região Metropolitana", "V": "12.34", "D1C": "1501", "D1N": "Belém - PA",
     "D2C": "2265", "D2N": "IPCA - Variação acumulada em 12 meses", "D3C": "202610", "D3N": "outubro 2026",
     "D4C": "7220", "D4N": "1114022.Café moído"},
    {"NC": "7", "NN": "Região Metropolitana", "V": "...", "D1C": "1501", "D1N": "Belém - PA",
     "D2C": "2265", "D2N": "IPCA - Variação acumulada em 12 meses", "D3C": "202610", "D3N": "outubro 2026",
     "D4C": "7221", "D4N": "1114023.Chá"},
]  # fmt: skip


def test_sidra_le_resposta_pelo_cabecalho():
    df = ibge_ipca.ler_resposta(SIDRA_EXEMPLO, "2265")
    assert df.iloc[0].to_dict() == {
        "local": "1501",
        "local_nome": "Belém - PA",
        "variavel": "12m",
        "periodo": "202610",
        "categoria": "1114022.Café moído",
        "valor": 12.34,
    }
    assert pd.isna(df.iloc[1]["valor"])  # "..." = sem dado


def test_alimentos_publicados(publicado):
    r = _ler(publicado, "alimentos/resumo.json")
    assert r["amostra"] is True and r["locais"][0]["local"] == "BR"
    itens = _ler(publicado, "alimentos/itens.json")["BR"]
    nomes = [i[0] for i in itens]
    assert "Café moído" in nomes and "Índice geral" not in nomes
    v12 = [i[3] for i in itens]
    assert v12 == sorted(v12, reverse=True)
    assert len(_ler(publicado, "alimentos/serie.json")["BR"]) == 13


# ------------------------------------------------------------------------------------------
# Tarifas por distribuidora (ANEEL)
# ------------------------------------------------------------------------------------------

TARIFAS_EXEMPLO = (
    "DatGeracaoConjuntoDados;DscREH;SigAgente;NumCNPJDistribuidora;DatInicioVigencia;DatFimVigencia;DscBaseTarifa;"
    "DscSubGrupo;DscModalidadeTarifaria;DscClasse;DscSubClasse;DscDetalhe;NomPostoTarifario;DscUnidadeTerciaria;"
    "SigAgenteAcessante;VlrTUSD;VlrTE\n"
    "2026-11-01;REH 1;ENERGISA RO;05.914.650/0001-66;2025-12-13;2026-12-12;Tarifa de Aplicação;B1;Convencional;"
    "Residencial;Residencial;Não se aplica;Não se aplica;R$/MWh;Não se aplica;400,00;300,00\n"
    "2026-11-01;REH 0;ENERGISA RO;05.914.650/0001-66;2024-12-13;2025-12-12;Tarifa de Aplicação;B1;Convencional;"
    "Residencial;Residencial;Não se aplica;Não se aplica;R$/MWh;Não se aplica;380,00;270,00\n"
    "2026-11-01;REH 1;ENERGISA RO;05.914.650/0001-66;2025-12-13;2026-12-12;Tarifa de Aplicação;B1;Convencional;"
    "Residencial;Baixa Renda;Não se aplica;Não se aplica;R$/MWh;Não se aplica;100,00;100,00\n"
    "2026-11-01;REH 1;ENERGISA RO;05.914.650/0001-66;2025-12-13;2026-12-12;Base Econômica;B1;Convencional;"
    "Residencial;Residencial;Não se aplica;Não se aplica;R$/MWh;Não se aplica;1,00;1,00\n"
)


def test_tarifa_residencial_vigente_e_reajuste():
    df = ons_aneel._ler_csv(TARIFAS_EXEMPLO.encode("utf-8"))
    vig = aneel_tarifas.tarifa_vigente(aneel_tarifas.filtrar_residencial(df), date(2026, 6, 1))
    assert vig.to_dict("records") == [
        {
            "sigla": "ENERGISA RO",
            "cnpj": "05914650000166",
            "inicio": "2025-12-13",
            "tarifa_mwh": 700.0,
            "inicio_anterior": "2024-12-13",
            "tarifa_anterior_mwh": 650.0,
        }
    ]


def test_tarifas_publicadas(publicado):
    t = _ler(publicado, "energia/tarifas.json")
    assert t["amostra"] is True and t["media_concessionarias_kwh"] > 0
    assert all(d["tarifa_kwh"] > 0 for d in t["distribuidoras"])


def test_ipca_usa_cache_quando_sidra_falha(tmp_path, monkeypatch):
    monkeypatch.setattr(config, "CACHE_DIR", tmp_path)
    df = amostra.gerar_alimentos()
    monkeypatch.setattr(ibge_ipca, "_baixar", lambda: df)
    assert len(ibge_ipca.coletar()) == len(df)  # primeira coleta grava o cache

    def fora_do_ar():
        raise OSError("timed out")

    monkeypatch.setattr(ibge_ipca, "_baixar", fora_do_ar)
    assert len(ibge_ipca.coletar()) == len(df)  # depois, sem API, usa o cache


# ------------------------------------------------------------------------------------------
# Combustíveis e gás (ANP)
# ------------------------------------------------------------------------------------------

ANP_HTML = (
    '<a href="https://www.gov.br/anp/pt-br/centrais-de-conteudo/dados-abertos/arquivos/shpc/dsan/2026/'
    '02-cados-abertos-preco-gasolina-etanol.csv/view">a</a>'
    '<a href="https://www.gov.br/anp/pt-br/centrais-de-conteudo/dados-abertos/arquivos/shpc/dsan/2026/'
    '06-dados-abertos-precos-2026-06-glp.csv/view">b</a>'
    '<a href="https://www.gov.br/anp/pt-br/centrais-de-conteudo/dados-abertos/arquivos/shpc/dsan/2026/'
    '04-dados-abertos-precos-diesel-gnv/view">c</a>'
    '<a href="https://www.gov.br/anp/pt-br/outra-pasta/07-precos-glp.csv">fora da pasta</a>'
)

ANP_CSV = (
    "Regiao - Sigla;Estado - Sigla;Municipio;Revenda;CNPJ da Revenda;Nome da Rua;Numero Rua;Complemento;Bairro;Cep;"
    "Produto;Data da Coleta;Valor de Venda;Valor de Compra;Unidade de Medida;Bandeira\n"
    "N;RO;PORTO VELHO;POSTO A;1;AV SETE DE SETEMBRO;100;;CENTRO;76800;GASOLINA;03/11/2026;6,89;;R$ / litro;IPIRANGA\n"
    "N;RO;PORTO VELHO;POSTO B;2;RUA X;5;;CENTRO;76800;GASOLINA;04/11/2026;6,59;;R$ / litro;BRANCA\n"
    "N;RO;PORTO VELHO;REV C;3;RUA Y;7;;CENTRO;76800;GLP;03/11/2026;125,00;;R$ / 13 kg;ULTRAGAZ\n"
    "N;RO;PORTO VELHO;POSTO D;4;RUA Z;9;;CENTRO;76800;GASOLINA ADITIVADA;03/11/2026;7,10;;R$ / litro;BR\n"
    "N;RO;PORTO VELHO;POSTO E;5;RUA W;1;;CENTRO;76800;GASOLINA;03/11/2026;69,90;;R$ / litro;BR\n"
)


def test_anp_descobre_arquivos_pelo_nome():
    achados = anp_combustiveis.listar_arquivos(ANP_HTML, 2026)
    assert set(achados) == {(2, "gasolina"), (6, "glp"), (4, "diesel")}
    assert not achados[(2, "gasolina")].endswith("/view")


def test_anp_agrega_e_descarta_preco_absurdo():
    coletas = anp_combustiveis.preparar(anp_combustiveis.ler(ANP_CSV.encode("latin-1")))
    df = anp_combustiveis.agregar(coletas, "2026-11").set_index("produto")
    # gasolina aditivada fica de fora; R$ 69,90 por litro é erro de digitação
    assert set(df.index) == {"gasolina", "glp"}
    assert df.loc["gasolina", "postos"] == 2 and df.loc["gasolina", "preco_medio"] == 6.74
    baratos = anp_combustiveis.mais_baratos(coletas, "2026-11")
    assert baratos[baratos["produto"] == "gasolina"].iloc[0]["revenda"] == "POSTO B"


def test_combustiveis_publicados(publicado):
    r = _ler(publicado, "combustiveis/resumo.json")
    assert r["amostra"] is True and r["brasil"]["gasolina"]["preco"] > 0
    ro = _ler(publicado, "combustiveis/uf/RO.json")
    assert "Porto Velho" in ro["cidades"]
    assert ro["cidades"]["Porto Velho"]["postos"]["gasolina"][0]["preco"] > 0


# ------------------------------------------------------------------------------------------
# Qualidade do ar
# ------------------------------------------------------------------------------------------


def test_ar_media_diaria_ignora_dias_incompletos():
    horas = [f"2026-09-01T{h:02d}:00" for h in range(24)] + ["2026-09-02T00:00", "2026-09-02T01:00"]
    valores = [20.0] * 12 + [40.0] * 12 + [10.0, None]
    df = qualidade_ar.medias_diarias({"hourly": {"time": horas, "pm2_5": valores}})
    assert df.to_dict("records") == [{"data": "2026-09-01", "pm25": 30.0}]


def test_ar_publicado(publicado):
    a = _ler(publicado, "queimadas/ar.json")
    assert a["amostra"] is True and a["limite"] == 15
    assert len(a["capitais"]) == 27
    pvh = next(c for c in a["capitais"] if c["uf"] == "RO")
    assert pvh["dias_acima_12m"] >= pvh["dias_acima_30d"]


# ------------------------------------------------------------------------------------------
# Rodovias federais (PRF)
# ------------------------------------------------------------------------------------------


def test_prf_links_da_pagina():
    pagina = """
    <tr><td>Documento CSV de Acidentes 2026 (Agrupados por ocorrência)</td>
        <td><a href="https://drive.google.com/file/d/AAAAAAAAAAAAAAAAAAAAAAA1/view?usp=sharing">Baixar</a></td></tr>
    <tr><td>Documento CSV de Acidentes 2026 (Agrupados por pessoa)</td>
        <td><a href="https://drive.google.com/file/d/BBBBBBBBBBBBBBBBBBBBBBB2/view">Baixar</a></td></tr>
    <tr><td>Documento CSV de Acidentes 2025 (Agrupados por ocorr&ecirc;ncia)</td>
        <td><a href="https://drive.google.com/file/d/CCCCCCCCCCCCCCCCCCCCCCC3/view">Baixar</a></td></tr>
    """
    assert prf_acidentes.links_da_pagina(pagina) == {
        2026: "AAAAAAAAAAAAAAAAAAAAAAA1",
        2025: "CCCCCCCCCCCCCCCCCCCCCCC3",
    }


def test_prf_ler_e_preparar():
    csv = (
        "id;data_inversa;dia_semana;horario;uf;br;km;municipio;causa_acidente;tipo_acidente;"
        "classificacao_acidente;mortos;feridos_leves;feridos_graves;veiculos\n"
        "1;2026-03-01;domingo;22:10:00;ro;364;12,5;PORTO VELHO;Velocidade Incompatível;Colisão frontal;"
        "Com Vítimas Fatais;1;0;2;2\n"
        "1;2026-03-01;domingo;22:10:00;ro;364;12,5;PORTO VELHO;x;y;z;1;0;2;2\n"
    ).encode("latin-1")
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        z.writestr("datatran2026.csv", csv)
    df = prf_acidentes.preparar(prf_acidentes.ler(buf.getvalue()))
    assert len(df) == 1
    linha = df.iloc[0]
    assert (linha["uf"], linha["km"], linha["data"], linha["causa"]) == (
        "RO",
        "12.5",
        "2026-03-01",
        "Velocidade Incompatível",
    )


def test_rodovias_publicado(publicado):
    r = _ler(publicado, "rodovias/resumo.json")
    assert r["amostra"] is True and len(r["ufs"]) == 27
    ro = _ler(publicado, "rodovias/uf/RO.json")
    assert ro["ano"]["mortos"] <= ro["ano"]["acidentes"]
    assert ro["trechos"] and ro["trechos"][0]["km_fim"] - ro["trechos"][0]["km_inicio"] == 10
    assert ro["trechos"] == sorted(ro["trechos"], key=lambda t: -t["mortos"])
    assert sum(p["mortos"] for p in ro["periodos"]) <= ro["doze_meses"]["mortos"]


def test_nome_proprio_tolera_vazio():
    assert exportar.nome_proprio(None) == ""
    assert exportar.nome_proprio(float("nan")) == ""
    assert exportar.nome_proprio("SÃO FÉLIX DO XINGU") == "São Félix do Xingu"


def test_tarifas_usa_cache_quando_aneel_falha(tmp_path, monkeypatch):
    monkeypatch.setattr(config, "CACHE_DIR", tmp_path)
    linha = {c: "x" for c in aneel_tarifas.COLUNAS} | {"cnpj": "00123", "tarifa_mwh": 800.0}
    monkeypatch.setattr(aneel_tarifas, "_coletar_aneel", lambda hoje=None: pd.DataFrame([linha]))
    assert len(aneel_tarifas.coletar()) == 1

    def fora_do_ar(hoje=None):
        raise OSError("timeout")

    monkeypatch.setattr(aneel_tarifas, "_coletar_aneel", fora_do_ar)
    df = aneel_tarifas.coletar()
    assert df["cnpj"].iat[0] == "00123" and df["tarifa_mwh"].iat[0] == 800.0


def test_tarifas_mesma_resolucao_dividida_nao_conta_como_reajuste():
    res = pd.DataFrame(
        {
            "reh": ["REH 3.312", "REH 3.435", "REH 3.435", "REH 3.570"],
            "sigla": ["ENEL RJ"] * 4,
            "cnpj": ["33050071000158"] * 4,
            "inicio": pd.to_datetime(["2024-03-15", "2025-03-15", "2026-01-01", "2026-03-15"]),
            "tarifa_mwh": [912.87, 925.39, 925.39, 1061.10],
        }
    )
    v = aneel_tarifas.tarifa_vigente(res, date(2026, 12, 8)).iloc[0]
    assert (v["inicio"], v["tarifa_mwh"]) == ("2026-03-15", 1061.10)
    assert (v["inicio_anterior"], v["tarifa_anterior_mwh"]) == ("2025-03-15", 925.39)
    # antes do reajuste de março: a vigente é a de 2025, com a data original
    v = aneel_tarifas.tarifa_vigente(res, date(2026, 2, 1)).iloc[0]
    assert (v["inicio"], v["inicio_anterior"]) == ("2025-03-15", "2024-03-15")


# ---- Saneamento (Censo 2022) ----
from dadofacil.coletores import ibge_saneamento as san  # noqa: E402

META_ESGOTO = {
    "variaveis": [
        {
            "id": 1000382,
            "nome": "Moradores em domicílios particulares permanentes ocupados - percentual",
            "unidade": "%",
        },
        {"id": 382, "nome": "Moradores em domicílios particulares permanentes ocupados", "unidade": "Pessoas"},
    ],
    "classificacoes": [
        {
            "id": 458,
            "nome": "Existência de banheiro ou sanitário e número de banheiros de uso exclusivo do domicílio",
            "categorias": [
                {"id": 72117, "nivel": 0, "nome": "Total"},
                {"id": 12032, "nivel": 1, "nome": "Tinham banheiro de uso exclusivo do domicílio"},
            ],
        },
        {
            "id": 11558,
            "nome": "Tipo de esgotamento sanitário",
            "categorias": [
                {"id": 46292, "nivel": 0, "nome": "Total"},
                {"id": 46290, "nivel": 1, "nome": "Rede geral, rede pluvial ou fossa ligada à rede"},
                {"id": 72110, "nivel": 2, "nome": "Rede geral ou pluvial"},
                {"id": 72111, "nivel": 2, "nome": "Fossa séptica ou fossa filtro ligada à rede"},
                {"id": 72112, "nivel": 1, "nome": "Fossa séptica ou fossa filtro não ligada à rede"},
                {"id": 72113, "nivel": 1, "nome": "Fossa rudimentar ou buraco"},
            ],
        },
        {"id": 58, "nome": "Grupo de idade", "categorias": [{"id": 95253, "nivel": 0, "nome": "Total"}]},
        {
            "id": 86,
            "nome": "Cor ou raça",
            "categorias": [
                {"id": 95251, "nivel": 0, "nome": "Total"},
                {"id": 2776, "nivel": 1, "nome": "Branca"},
                {"id": 2779, "nivel": 1, "nome": "Parda"},
                {"id": 2780, "nivel": 1, "nome": "Indígena"},
            ],
        },
    ],
}


def _resultado(cor_id, cor_nome, tema_id, tema_nome, valores):
    return {
        "classificacoes": [
            {"id": "458", "nome": "Banheiro", "categoria": {"72117": "Total"}},
            {"id": "86", "nome": "Cor ou raça", "categoria": {cor_id: cor_nome}},
            {"id": "11558", "nome": "Tipo de esgotamento sanitário", "categoria": {tema_id: tema_nome}},
        ],
        "series": [
            {"localidade": {"id": loc, "nivel": {}, "nome": nome}, "serie": {"2022": v}} for loc, nome, v in valores
        ],
    }


def test_saneamento_consulta_escolhe_moradores_e_categorias():
    variavel, info = san.montar_consulta(META_ESGOTO, r"tipo de esgotamento sanitario", san.TEMAS["esgoto"][2])
    assert variavel == "382"
    # subcategorias de nível 2 ficam de fora para não contar a mesma pessoa duas vezes
    assert info["classificacao"] == "458[72117]|11558[46290,46292,72112]|58[95253]|86[all]"
    assert info["categorias"] == {"esgoto_rede": {"46290"}, "esgoto_adequado": {"46290", "72112"}}


def test_saneamento_soma_categorias_e_calcula_percentuais():
    _, info = san.montar_consulta(META_ESGOTO, r"tipo de esgotamento sanitario", san.TEMAS["esgoto"][2])
    pv = ("1100205", "Porto Velho - RO")
    resposta = [
        {
            "resultados": [
                _resultado("95251", "Total", "46292", "Total", [(*pv, "1000")]),
                _resultado("95251", "Total", "46290", "Rede geral", [(*pv, "300")]),
                _resultado("95251", "Total", "72112", "Fossa séptica", [(*pv, "200")]),
                _resultado("2780", "Indígena", "46292", "Total", [(*pv, "50")]),
                _resultado("2780", "Indígena", "46290", "Rede geral", [(*pv, "-")]),
            ]
        }
    ]
    valores = san.ler_valores(resposta, info)
    assert valores.pop("_nomes") == {"1100205": "Porto Velho - RO"}
    assert valores["1100205"]["total"] == {"total": 1000, "esgoto_rede": 300, "esgoto_adequado": 500}
    assert valores["1100205"]["indigena"]["esgoto_rede"] == 0  # "-" no SIDRA é zero

    dados = {
        "total": {
            "total_agua": 1000,
            "agua": 900,
            "total_esgoto": 1000,
            "esgoto_rede": 300,
            "esgoto_adequado": 500,
            "total_lixo": 1000,
            "lixo": 950,
        },
        "indigena": {"total_agua": 50, "agua": 10},  # poucos moradores: fica de fora
    }
    assert san.bloco(dados) == {"pop": 1000, "total": [90.0, 30.0, 50.0, 95.0]}


def test_saneamento_arquivos_por_estado(tmp_path):
    linha = {
        "total_agua": 200,
        "agua": 100,
        "total_esgoto": 200,
        "esgoto_rede": 50,
        "esgoto_adequado": 80,
        "total_lixo": 200,
        "lixo": 190,
    }
    locais = {
        "1": {"nome": "Brasil", "total": linha, "parda": linha},
        "11": {"nome": "Rondônia", "total": linha},
        "1100205": {"nome": "Porto Velho - RO", "total": linha},
        "1100015": {"nome": "Alta Floresta D'Oeste - RO", "total": linha},
    }
    arquivos = san.montar_arquivos(locais)
    assert set(arquivos) == {"saneamento/resumo.json", "saneamento/uf/RO.json"}
    resumo = arquivos["saneamento/resumo.json"]
    assert resumo["brasil"]["parda"] == [50.0, 25.0, 40.0, 95.0]
    assert resumo["brasil"]["pop_cor"] == {"parda": 200}
    ro = arquivos["saneamento/uf/RO.json"]
    assert ro["capital"] == "1100205"
    assert [m["nome"] for m in ro["municipios"]] == ["Alta Floresta D'Oeste", "Porto Velho"]
    san.gravar(arquivos, tmp_path)
    assert json.loads((tmp_path / "saneamento" / "uf" / "RO.json").read_text())["uf"] == "RO"


def test_saneamento_descobre_tabela_pelo_nome():
    catalogo = [
        {
            "id": "CD",
            "agregados": [
                {"id": "6892", "nome": "Domicílios particulares permanentes ocupados, por destino do lixo"},
                {
                    "id": "9999",
                    "nome": "Moradores em domicílios particulares permanentes ocupados, por destino do lixo, "
                    "segundo grupos de idade e cor ou raça",
                },
            ],
        }
    ]
    assert san.descobrir_tabela(catalogo, san.TEMAS["lixo"][0], None) == 9999
    with pytest.raises(RuntimeError):
        san.descobrir_tabela([], san.TEMAS["lixo"][0], None)


def test_saneamento_categorias_reais_de_agua_e_lixo():
    """Nomes das categorias como vêm da API do IBGE (tabelas 6894 e 9541)."""

    def meta(cid, nome, cats):
        return {
            "variaveis": [
                {"id": 382, "nome": "Moradores em domicílios particulares permanentes ocupados", "unidade": "Pessoas"}
            ],
            "classificacoes": [
                {"id": cid, "nome": nome, "categorias": [{"id": i, "nivel": n, "nome": c} for i, n, c in cats]},
                {"id": 58, "nome": "Grupo de idade", "categorias": [{"id": 95253, "nivel": 0, "nome": "Total"}]},
                {"id": 86, "nome": "Cor ou raça", "categorias": [{"id": 95251, "nivel": 0, "nome": "Total"}]},
            ],
        }

    nome_agua = "Existência de ligação à rede geral de distribuição de água e principal forma de abastecimento de água"
    agua = meta(1821, nome_agua, [
        (72129, 0, "Total"),
        (72144, 1, "Possui ligação à rede geral e a utiliza como forma principal"),
        (72145, 1, "Possui ligação à rede geral, mas utiliza principalmente outra forma"),
        (72146, 2, "Possui ligação à rede geral, mas utiliza principalmente outra forma - Poço profundo ou artesiano"),
        (72153, 1, "Não possui ligação com a rede geral"),
    ])  # fmt: skip
    _, info = san.montar_consulta(agua, san.TEMAS["agua"][3], san.TEMAS["agua"][2])
    assert info["categorias"] == {"agua": {"72144"}}

    lixo = meta(67, "Destino do lixo", [
        (10972, 0, "Total"),
        (2520, 1, "Coletado"),
        (72120, 2, "Coletado no domicílio por serviço de limpeza"),
        (72121, 2, "Depositado em caçamba de serviço de limpeza"),
        (72122, 1, "Queimado na propriedade"),
    ])  # fmt: skip
    _, info = san.montar_consulta(lixo, san.TEMAS["lixo"][3], san.TEMAS["lixo"][2])
    assert info["categorias"] == {"lixo": {"2520"}}


def test_saneamento_fontes_de_agua_somam_os_dois_grupos():
    cats = [
        (72129, 0, "Total"),
        (72144, 1, "Possui ligação à rede geral e a utiliza como forma principal"),
        (72145, 1, "Possui ligação à rede geral, mas utiliza principalmente outra forma"),
        (72146, 2, "Possui ligação à rede geral, mas utiliza principalmente outra forma - Poço profundo ou artesiano"),
        (
            72147,
            2,
            "Possui ligação à rede geral, mas utiliza principalmente outra forma - Poço raso, freático ou cacimba",
        ),
        (72152, 2, "Possui ligação à rede geral, mas utiliza principalmente outra forma - Outra"),
        (72153, 1, "Não possui ligação com a rede geral"),
        (72154, 2, "Não possui ligação com a rede geral - Poço profundo ou artesiano"),
        (72156, 2, "Não possui ligação com a rede geral - Fonte, nascente ou mina"),
        (72157, 2, "Não possui ligação com a rede geral - Carro-pipa"),
        (72158, 2, "Não possui ligação com a rede geral - Água da chuva armazenada"),
        (72159, 2, "Não possui ligação com a rede geral - Rios, açudes, córregos, lagos e igarapés"),
        (72160, 2, "Não possui ligação com a rede geral - Outra"),
    ]
    meta = {
        "variaveis": [{"id": 382, "nome": "Moradores em domicílios", "unidade": "Pessoas"}],
        "classificacoes": [
            {"id": 1821, "nome": "Existência de ligação à rede geral e principal forma de abastecimento de água",
             "categorias": [{"id": i, "nivel": n, "nome": c} for i, n, c in cats]},
            {"id": 86, "nome": "Cor ou raça", "categorias": [{"id": 95251, "nivel": 0, "nome": "Total"},
                                                             {"id": 2776, "nivel": 1, "nome": "Branca"}]},
        ],
    }  # fmt: skip
    _, info = san.montar_consulta(meta, san.TEMAS["agua"][3], san.FONTES_AGUA, nivel=2, so_total_cor=True)
    assert info["classificacao"] == "1821[72129,72146,72147,72152,72154,72156,72157,72158,72159,72160]|86[95251]"
    assert info["categorias"]["poco_profundo"] == {"72146", "72154"}
    assert info["categorias"]["outra_fonte"] == {"72152", "72160"}
    assert info["categorias"]["rio"] == {"72159"}

    dados = {"total": {"total_agua": 200, "agua": 100, "total_fontes": 200, "poco_profundo": 60, "rio": 40}}
    assert san.bloco(dados)["fontes"] == [50.0, 30.0, 0.0, 0.0, 20.0, 0.0, 0.0, 0.0]


# ---- Coleta seletiva (SINISA) ----
from dadofacil.coletores import sinisa_coleta_seletiva as sinisa  # noqa: E402


def test_sinisa_acha_indicador_e_codigo_pelo_conteudo():
    linhas = [["Ministério das Cidades", None, None, None], [None, None, None, None]]
    linhas.append(["Código IBGE", "Município", "IRS0001 - Cobertura coleta", "IRS0005 - Cobertura coleta seletiva"])
    linhas += [[f"{1100000 + i}", f"Cidade {i}", 90, f"{i},5"] for i in range(12)]
    linhas.append(["1100205", "Porto Velho", 95, None])  # sem resposta
    linhas.append([110001, "Código de 6 dígitos", 80, 150])  # acima de 100% vira 100
    bruto = pd.DataFrame(linhas)
    tabela = sinisa.achar_tabela(bruto)
    saida = sinisa.montar(tabela, {"110001": "1100015"})
    m = saida["municipios"]
    assert m["1100003"] == 3.5
    assert "1100205" not in m
    assert m["1100015"] == 100.0
    assert sinisa.achar_tabela(pd.DataFrame([["sem indicador", 1]])) is None


# ---- Farmácia Popular ----
from dadofacil.coletores import farmacia_popular as fp  # noqa: E402


def test_farmacia_popular_le_planilha_e_liga_ao_censo():
    bruto = pd.DataFrame(
        [
            ["Farmácias participantes do Programa Farmácia Popular do Brasil", None, None, None, None, None],
            ["CNPJ", "Razão Social", "Endereço", "Bairro", "Município", "UF"],
            [
                "04.509.006/0001-40",
                "DROGARIA SAO JOSE LTDA - ME",
                "RUA DOM PEDRO II, 100",
                "CENTRO",
                "PORTO VELHO",
                "RO",
            ],
            [
                "04.509.006/0001-40",
                "DROGARIA SAO JOSE LTDA - ME",
                "RUA DOM PEDRO II, 100",
                "CENTRO",
                "PORTO VELHO",
                "RO",
            ],
            ["11.111.111/0001-11", "FARMACIA DO POVO", "AV BRASIL, 5", "JARDIM", "ALTA FLORESTA DOESTE", "RO"],
            ["22.222.222/0001-22", "OUTRA", "RUA X", "Y", "CIDADE INEXISTENTE", "RO"],
        ]
    )
    tabela = fp.achar_tabela(bruto)
    assert list(tabela.columns) == ["cnpj", "razao", "endereco", "bairro", "municipio", "uf"]
    nomes = [("1100205", "Porto Velho"), ("1100015", "Alta Floresta D'Oeste"), ("1100023", "Ariquemes")]
    cidades = {"RO": {fp.normalizar(n): (c, n) for c, n in nomes}}
    arquivos, nao_achados = fp.montar(tabela, cidades, None, "2026-12-08", cnpjs={})
    assert arquivos["farmacia/resumo.json"]["data_lista"] is None
    assert nao_achados == ["CIDADE INEXISTENTE (RO)"]
    assert arquivos["farmacia/resumo.json"]["ufs"]["RO"] == {"farmacias": 2, "municipios_com": 2, "municipios": 3}
    ro = {m["codigo"]: m for m in arquivos["farmacia/uf/RO.json"]["municipios"]}
    assert ro["1100205"]["farmacias"] == [
        {"nome": "Drogaria São José Ltda - ME", "endereco": "Rua Dom Pedro II, 100", "bairro": "Centro", "cep": None,
         "cnpj": "04509006000140"}
    ]  # fmt: skip
    assert ro["1100023"]["farmacias"] == []  # cidade sem farmácia credenciada


def test_farmacia_popular_usa_nome_fantasia_e_endereco_da_receita():
    bruto = pd.DataFrame(
        [
            ["CNPJ", "Razão Social", "Endereço", "Bairro", "Município", "UF"],
            ["06626253030735", "EMPREENDIMENTOS PAGUE MENOS S/A", "SETE DE SETEMBRO", "CENTRO", "PORTO VELHO", "RO"],
            ["11111111000111", "FARMACIA FECHADA LTDA", "RUA Y", "CENTRO", "PORTO VELHO", "RO"],
            ["22222222000122", "SEM CADASTRO NA RECEITA", "RUA Z", "CENTRO", "PORTO VELHO", "RO"],
        ]
    )
    receita = {
        "06626253030735": {"cnpj": "06626253030735", "fantasia": "PAGUE MENOS", "situacao": "ativa", "tipo": "AVENIDA",
                           "logradouro": "SETE DE SETEMBRO", "numero": "1500", "complemento": "", "bairro": "CENTRO",
                           "cep": "76801000", "origem": "Receita Federal, dados abertos do CNPJ de 2026-11"},
        "11111111000111": {"cnpj": "11111111000111", "fantasia": "", "situacao": "baixada", "origem": "x"},
    }  # fmt: skip
    cidades = {"RO": {"porto velho": ("1100205", "Porto Velho")}}
    arquivos, _ = fp.montar(fp.achar_tabela(bruto), cidades, None, "2026-12-08", cnpjs=receita)
    resumo = arquivos["farmacia/resumo.json"]
    assert resumo["fora_receita"] == 1 and resumo["receita"].startswith("Receita Federal")
    farmacias = arquivos["farmacia/uf/RO.json"]["municipios"][0]["farmacias"]
    pague = next(f for f in farmacias if f["cnpj"] == "06626253030735")
    assert pague["nome"] == "Pague Menos" and pague["razao"] == "Empreendimentos Pague Menos S/A"
    assert (pague["endereco"], pague["bairro"], pague["cep"]) == (
        "Avenida Sete de Setembro, 1500",
        "Centro",
        "76801-000",
    )
    assert len(farmacias) == 2  # a baixada saiu; a sem cadastro na Receita fica como veio do ministério


def test_receita_cnpj_filtra_estabelecimentos():
    from dadofacil.coletores import receita_cnpj as rc

    linha = ['"06626253"', '"0307"', '"35"', '"2"', '"PAGUE MENOS"', '"02"', '"20200101"', '"00"', '""', '""',
             '"20000101"', '"4771701"', '""', '"AVENIDA"', '"SETE DE SETEMBRO"', '"1500"', '""', '"CENTRO"',
             '"76801000"', '"RO"', '"0003"', '""', '""', '""', '""', '""', '""', '""', '""', '""']  # fmt: skip
    outra = ["99999999", "0001", "99"] + ['""'] * 27
    texto = ";".join(linha) + "\n" + ";".join(outra) + "\n"
    df = rc.filtrar(io.BytesIO(texto.encode("latin-1")), {"06626253030735"})
    assert len(df) == 1
    r = df.iloc[0]
    assert (r["cnpj"], r["fantasia"], r["situacao"], r["numero"]) == ("06626253030735", "PAGUE MENOS", "02", "1500")


# ---- Postos de saúde (CNES) ----
from dadofacil.coletores import cnes_ubs  # noqa: E402

CNES_EXEMPLO = (
    "CO_CNES;CO_UNIDADE;CO_UF;CO_IBGE;NO_RAZAO_SOCIAL;NO_FANTASIA;TP_UNIDADE;NO_LOGRADOURO;NU_ENDERECO;"
    "NO_COMPLEMENTO;NO_BAIRRO;CO_CEP;NU_TELEFONE;NU_LATITUDE;NU_LONGITUDE;DS_TURNO_ATENDIMENTO\n"
    "2808056;1100202808056;11;110020;SEMUSA;UBS AGENOR DE CARVALHO;2;RUA JATUARANA;1234;;AGENOR DE CARVALHO;"
    "76820000;6932111234;-8,7612;-63,8567;ATENDIMENTOS NOS TURNOS DA MANHA E A TARDE\n"
    "2808057;1100202808057;11;110020;SEMUSA;UNIDADE FLUVIAL PV;32;RIO MADEIRA;S/N;;BAIXO MADEIRA;;;;;\n"
    "2808058;1100202808058;11;110020;HOSPITAL X;HOSPITAL DE BASE;5;AV X;1;;CENTRO;;;;;\n"
)


def test_cnes_separa_por_categoria_e_liga_ao_censo():
    unidades = cnes_ubs.ler(CNES_EXEMPLO.encode("latin-1"), "cnes.csv")
    assert dict(zip(unidades["tipo"], unidades["categoria"], strict=True)) == {
        "02": "posto", "32": "posto", "05": "hospital"
    }  # fmt: skip
    cidades = {"110020": ("1100205", "Porto Velho", "RO"), "110001": ("1100015", "Alta Floresta D'Oeste", "RO")}
    arquivos, sem_cidade = cnes_ubs.montar(unidades, cidades, "2026-12-08")
    assert sem_cidade == 0
    ro = arquivos["ubs/resumo.json"]["ufs"]["RO"]
    assert (ro["unidades"], ro["por_categoria"]["hospital"], ro["municipios_com"], ro["municipios"]) == (2, 1, 1, 2)
    # o estado só lista as cidades e as contagens; as unidades ficam no arquivo da cidade
    pv = next(m for m in arquivos["ubs/uf/RO.json"]["municipios"] if m["codigo"] == "1100205")
    assert pv["contagem"] == {"posto": 2, "hospital": 1}
    assert "ubs/m/1100015.json" not in arquivos  # cidade sem unidade não ganha arquivo
    lista = arquivos["ubs/m/1100205.json"]["unidades"]
    assert [u["categoria"] for u in lista] == ["posto", "posto", "hospital"]
    ubs = next(u for u in lista if u["tipo"] == "Unidade Básica de Saúde")
    assert ubs["nome"] == "UBS Agenor de Carvalho"
    assert (ubs["endereco"], ubs["cep"], ubs["telefone"]) == ("Rua Jatuarana, 1234", "76820-000", "(69) 3211-1234")
    assert (ubs["lat"], ubs["lon"]) == (-8.7612, -63.8567)
    assert ubs["turno"] == "Atendimentos nos turnos da manhã e a tarde"
    fluvial = next(u for u in lista if u["tipo"] == "Unidade fluvial")
    assert fluvial["endereco"] == "Rio Madeira, s/n" and fluvial["lat"] is None


def test_cnes_grava_e_apaga_cidade_que_ficou_sem_unidade(tmp_path):
    velho = tmp_path / "ubs" / "m" / "9999999.json"
    velho.parent.mkdir(parents=True)
    velho.write_text("{}")
    cnes_ubs.gravar({"ubs/m/1100205.json": {"x": 1}}, tmp_path)
    assert not velho.exists() and (tmp_path / "ubs" / "m" / "1100205.json").exists()


# ---- Laboratório: atraso de voos ----
from dadofacil.modelos import atraso_voos  # noqa: E402


def _voos_sinteticos(meses=8, seed=1):
    """Atraso maior à noite e na companhia XXX, igual nos demais: o modelo tem de achar isso."""
    rnd = np.random.default_rng(seed)
    linhas = []
    for m in range(1, meses + 1):
        for empresa, efeito_cia in (("AAA", 0.0), ("XXX", 0.8)):
            for origem in ("SBGR", "SBPV"):
                for hora in (7, 13, 19):
                    for dia in range(7):
                        z = -2.0 + efeito_cia + (1.0 if hora == 19 else 0.0)
                        n = 200
                        atrasados = int(rnd.binomial(n, 1 / (1 + np.exp(-z))))
                        linhas.append([f"2026-{m:02d}", empresa, origem, hora, dia, n - atrasados, atrasados])
    return pd.DataFrame(linhas, columns=anac_vra.COLUNAS_MODELO)


def test_laboratorio_regressao_logistica_acha_os_efeitos(tmp_path, monkeypatch):
    pasta = tmp_path / "voos" / "modelo"
    pasta.mkdir(parents=True)
    df = _voos_sinteticos()
    for mes, parte in df.groupby("mes"):
        parte.to_csv(pasta / f"{mes.replace('-', '')}.csv.gz", index=False, compression="gzip")
    monkeypatch.setattr(config, "CACHE_DIR", tmp_path)
    saida = atraso_voos.exportar()["laboratorio/atraso_voos.json"]
    v = saida["validacao"]
    assert v["meses_teste"] == ["2026-07", "2026-08"] and v["auc"] > 0.6
    assert v["brier"] < v["brier_sem_modelo"]  # erra menos que chutar a média
    noite = {
        "aeroporto": "SBPV",
        "companhia": "XXX",
        "faixa": "Noite (18h às 20h59)",
        "dia": "Terça",
        "mes_ano": "Março",
    }
    manha = {**noite, "faixa": "Início da manhã (6h às 8h59)", "companhia": "AAA"}
    p_noite, p_manha = atraso_voos.probabilidade(saida, noite), atraso_voos.probabilidade(saida, manha)
    assert abs(p_noite - 1 / (1 + np.exp(-(-2.0 + 0.8 + 1.0)))) < 0.05  # perto do verdadeiro (45%)
    assert abs(p_manha - 1 / (1 + np.exp(2.0))) < 0.03  # perto do verdadeiro (12%)
    assert [o["valor"] for o in saida["opcoes"]["dia"]][:2] == ["Segunda", "Terça"]


def test_vra_guarda_contagens_para_o_modelo():
    _, modelo = anac_vra.agregar_tudo(anac_vra.ler_vra(VRA_EXEMPLO.encode("utf-8-sig")), 2026, 8, tolerancia=15)
    assert list(modelo.columns) == anac_vra.COLUNAS_MODELO
    assert (modelo["no_horario"] + modelo["atrasados"]).sum() > 0


def test_cnes_aceita_arquivo_com_codificacao_misturada():
    texto = CNES_EXEMPLO.replace("UBS AGENOR DE CARVALHO", "UBS SÃO JOÃO")
    # começa em UTF-8 e tem um byte solto de latin-1 (espaço especial 0xA0) numa linha
    dados = texto.encode("utf-8").replace(b"RIO MADEIRA", b"RIO\xa0MADEIRA")
    aps = cnes_ubs.ler(dados, "cnes.csv")
    assert "UBS SÃO JOÃO" in set(aps["nome"]) and len(aps) == 3  # UBS, fluvial e hospital


def test_corrige_acentos_perdidos_nos_cadastros():
    from dadofacil.texto import corrigir

    assert corrigir("Farmcias Pague Menos") == "Farmácias Pague Menos"
    assert corrigir("Unidade de Saude da Familia Sao Joao") == "Unidade de Saúde da Família São João"
    assert corrigir("UBS SAO JOSE") == "UBS SÃO JOSÉ"
    assert corrigir("Rua Para, 10") == "Rua Para, 10"  # palavras ambíguas ficam como estão
    assert corrigir("Atendimentos nos turnos da manha e a tarde") == "Atendimentos nos turnos da manhã e a tarde"
    assert cnes_ubs._frase("ATENDIMENTO CONTINUO DE 24 HORAS/DIA") == "Atendimento contínuo de 24 horas/dia"
    assert fp.titulo("FARMCIAS PAGUE MENOS") == "Farmácias Pague Menos"
    assert cnes_ubs.titulo("UNIDADE DE SAUDE DA FAMILIA AGENOR DE CARVALHO") == (
        "Unidade de Saúde da Família Agenor de Carvalho"
    )


def _focos_sinteticos(anos: int = 10) -> pd.DataFrame:
    """Dois estados com estação seca e anos secos que duram (anomalia que persiste de um mês para o outro)."""
    rnd = np.random.default_rng(3)
    sazonal = np.array([1, 1, 1, 1.5, 3, 6, 15, 40, 60, 30, 8, 2], dtype=float)
    linhas, anomalia = [], 0.0
    for ano in range(2016, 2016 + anos):
        for m in range(12):
            anomalia = 0.85 * anomalia + rnd.normal(0, 0.3)
            for uf, escala in (("RO", 50.0), ("AC", 15.0)):
                media = escala * sazonal[m] * np.exp(anomalia)
                linhas.append([f"{ano}-{m + 1:02d}", uf, "X", int(rnd.poisson(media))])
    return pd.DataFrame(linhas, columns=["mes", "uf", "municipio", "focos"])


def test_laboratorio_queimadas_poisson_bate_a_media_historica(tmp_path, monkeypatch):
    from dadofacil.modelos import queimadas_previsao

    pasta = tmp_path / "queimadas"
    pasta.mkdir(parents=True)
    for mes, parte in _focos_sinteticos().groupby("mes"):
        parte.to_csv(pasta / f"{mes.replace('-', '')}.csv.gz", index=False, compression="gzip")
    monkeypatch.setattr(config, "CACHE_DIR", tmp_path)
    saida = queimadas_previsao.exportar()["laboratorio/queimadas.json"]
    v = saida["validacao"]
    assert v["meses_teste"] == ["2024-01", "2025-12"] and v["previsoes_teste"] == 48
    assert v["erro_modelo"] < v["erro_media_historica"]  # a anomalia do mês anterior ajuda
    assert 0.4 < saida["coef"]["anomalia"] < 1.0 and 0.8 < saida["coef"]["normal"] < 1.2
    assert 60 <= v["cobertura_faixa"] <= 98
    ro = saida["estados"]["RO"]
    assert ro["nome"] == "Rondônia" and ro["previsao"]["mes"] == "2026-01" and len(ro["serie"]) == 24
    p = ro["previsao"]
    assert p["baixo"] <= p["esperado"] <= p["alto"]
    conta = queimadas_previsao.esperado(saida, p["normal"], p["anomalia_anterior"])
    assert abs(conta - p["esperado"]) < 0.2  # o navegador refaz a mesma conta


def test_laboratorio_queimadas_normal_so_usa_anos_anteriores():
    from dadofacil.modelos import queimadas_previsao

    df = pd.DataFrame({"mes": [f"{a}-08" for a in range(2018, 2023)], "uf": "RO", "focos": [10, 20, 30, 40, 1000]})
    prep = queimadas_previsao.preparar(df).set_index("mes")
    assert pd.isna(prep.loc["2020-08", "normal"])  # só 2 anos antes: ainda sem normal
    assert prep.loc["2021-08", "normal"] == 20  # média de 2018-2020
    assert prep.loc["2022-08", "normal"] == 25  # o próprio ano (1000) nunca entra


def test_economia_le_respostas_do_banco_central_e_do_sidra():
    from dadofacil.coletores import economia

    dolar = economia.ler_dolar([{"data": "03/11/2026", "valor": "5.4012"}, {"data": "02/11/2026", "valor": "5.38"}])
    assert dolar["data"].tolist() == ["2026-11-02", "2026-11-03"] and dolar["valor"].iloc[-1] == 5.4012
    sidra = [
        {
            "NC": "Nível Territorial (Código)",
            "D1N": "Brasil",
            "D2N": "Variável",
            "D3C": "Mês (Código)",
            "D3N": "Mês",
            "V": "Valor",
        },
        {"D1N": "Brasil", "D2N": "IPCA", "D3C": "202610", "D3N": "outubro 2026", "V": "0.09"},
        {"D1N": "Brasil", "D2N": "IPCA", "D3C": "202611", "D3N": "novembro 2026", "V": "..."},
    ]
    ipca = economia.ler_ipca(sidra, "2265")
    assert ipca.to_dict("records") == [{"periodo": "202610", "variavel": "12m", "valor": 0.09}]


def test_economia_exporta_dolar_inflacao_e_grupos(publicado):
    d = _ler(publicado, "economia/dolar_inflacao.json")
    assert d["amostra"] is True and d["data_ref"] == d["dolar"]["data"]
    dolar, ipca = d["dolar"], d["ipca"]
    assert dolar["min_12m"] <= dolar["valor"] <= dolar["max_12m"]
    assert dolar["serie_diaria"][-1] == [dolar["data"], dolar["valor"]]
    assert len(ipca["serie"]) == 120 and ipca["serie"][-1][1] == ipca["var_12m"]
    assert ipca["meta"] == {"centro": 3.0, "tolerancia": 1.5, "desde": "2025-01"}
    br = ipca["grupos"]["BR"]
    assert br["nome"] == "Brasil" and [g[0] for g in br["grupos"]] == [str(i) for i in range(1, 10)]


def _energia_sintetica(anos: int = 10):
    """Reservatórios com estação seca e anos secos; a bandeira sobe quando o nível do país cai."""
    rnd = np.random.default_rng(5)
    dias = pd.date_range("2016-01-01", f"{2016 + anos - 1}-12-31", freq="D")
    seco = {a: rnd.normal(0, 8) for a in range(2016, 2016 + anos)}
    pct = 55 + 22 * np.cos(2 * np.pi * (dias.dayofyear.to_numpy() - 110) / 365) + np.array([seco[d.year] for d in dias])
    ear = pd.DataFrame(
        [
            {
                "data": d.date(),
                "local": loc,
                "ear_max": 100.0,
                "ear_verificada": float(np.clip(p + rnd.normal(0, 1), 5, 99)),
            }
            for d, p in zip(dias, pct, strict=True)
            for loc in ("SE", "S", "NE", "N")
        ]
    )
    bandeiras, nivel = [], 0
    for mes in pd.date_range("2016-02-01", dias[-1], freq="MS"):
        ref = pct[(dias >= mes - pd.Timedelta(days=12)) & (dias < mes)].mean()
        alvo = 0 if ref > 55 else 1 if ref > 42 else 2
        nivel = alvo if abs(alvo - nivel) <= 1 else nivel + np.sign(alvo - nivel)  # sobe ou desce um degrau
        nome = ["verde", "amarela", "vermelha1"][int(nivel)]
        bandeiras.append({"competencia": mes.strftime("%Y-%m"), "bandeira": nome})
    semanas = pd.date_range("2015-12-26", dias[-1], freq="7D")
    nivel_semana = np.interp(semanas.asi8, dias.asi8, pct)
    cmo = pd.DataFrame(
        {"semana": semanas.strftime("%Y-%m-%d"), "cmo": np.clip(700 * np.exp(-nivel_semana / 18), 60, 700)}
    )
    return ear, pd.DataFrame(bandeiras), cmo


def test_laboratorio_bandeira_logistica_multinomial():
    from dadofacil.modelos import bandeira_previsao as bp

    ear, bandeiras, cmo = _energia_sintetica()
    sem_cmo = bp.exportar_de(ear, bandeiras)["laboratorio/bandeira.json"]
    assert not sem_cmo["usa_cmo"] and "cmo" not in sem_cmo["variaveis"]
    saida = bp.exportar_de(ear, bandeiras, cmo)["laboratorio/bandeira.json"]
    assert saida["usa_cmo"] and saida["variaveis"][-1] == "cmo"
    v = saida["validacao"]
    assert len(v["meses"]) == 24 and v["meses_teste"][1] == "2025-12"
    assert v["acerto_modelo"] >= v["acerto_mais_comum"] and v["brier_modelo"] < v["brier_frequencia"]
    assert v["brier_modelo"] < v["brier_repetir"] and 0 <= v["mudancas_pct"] <= 100
    p = saida["previsao"]
    assert 0 <= p["cmo"] <= 700
    assert p["mes"] == "2026-01" and abs(sum(p["probabilidades"].values()) - 100) < 0.5
    # o navegador refaz a mesma conta a partir dos coeficientes
    valores = {
        "ear": p["ear"],
        "ear_var30": p["ear_var30"],
        "anterior": bp.ORDEM[p["bandeira_atual"]],
        "mes_sen": math.sin(2 * math.pi * 1 / 12),
        "mes_cos": math.cos(2 * math.pi * 1 / 12),
        "cmo": math.log(min(max(p["cmo"], 50), 800)),
    }
    conta = bp.probabilidade(saida, valores)
    assert all(abs(c * 100 - p["probabilidades"][k]) < 0.6 for c, k in zip(conta, saida["classes"], strict=True))
    # reservatório mais baixo -> mais chance de vermelha
    seco = bp.probabilidade(saida, {**valores, "ear": 25})[2]
    cheio = bp.probabilidade(saida, {**valores, "ear": 85})[2]
    assert seco > cheio


def test_laboratorio_dengue_poisson_bate_repetir_a_ultima_semana():
    from dadofacil.modelos import dengue_previsao as dp

    rnd = np.random.default_rng(8)
    linhas = []
    for geocode, escala in (("1100205", 30.0), ("2611606", 300.0), ("3550308", 120.0)):
        log_casos = np.log(escala)
        for i, inicio in enumerate(pd.date_range("2024-12-29", periods=100, freq="7D")):
            sazonal = 1.2 * np.sin(2 * np.pi * (i % 52) / 52)
            log_casos = 0.8 * log_casos + 0.2 * (np.log(escala) + sazonal) + rnd.normal(0, 0.12)
            se = int(inicio.strftime("%Y")) * 100 + (i % 52) + 1
            linhas.append(
                {"geocode": geocode, "se": se, "data_inicio": inicio, "casos": float(rnd.poisson(np.exp(log_casos)))}
            )
    nomes = {"1100205": {"capital": "Porto Velho", "uf": "RO"}}
    saida = dp.exportar_de(pd.DataFrame(linhas), nomes)["laboratorio/dengue.json"]
    v = saida["validacao"]["por_horizonte"]
    assert [h["h"] for h in v] == [1, 2, 3, 4]
    assert v[-1]["erro_modelo"] < v[-1]["erro_repetir"]  # 4 semanas à frente, a tendência ajuda
    pvh = saida["capitais"]["1100205"]
    assert pvh["nome"] == "Porto Velho" and len(pvh["previsao"]) == 4 and len(pvh["historico"]) == 16
    assert all(b <= e <= a for _, e, b, a in pvh["previsao"])
    assert pvh["previsao"][0][0] == (pd.Timestamp(pvh["historico"][-1][0]) + pd.Timedelta(weeks=1)).strftime("%Y-%m-%d")


def test_laboratorio_cidades_kmeans_e_vizinhos(tmp_path):
    from dadofacil.modelos import cidades_parecidas as cp

    rnd = np.random.default_rng(4)
    for uf, cod, (agua0, esgoto0) in (("RO", 11, (55, 10)), ("SP", 35, (95, 85)), ("PI", 22, (75, 5))):
        san, ubs = [], []
        for i in range(120):
            pop = int(np.exp(rnd.normal(9.5, 1.2)))
            agua = float(np.clip(agua0 + rnd.normal(0, 8), 5, 100))
            esgoto = float(np.clip(esgoto0 + rnd.normal(0, 8), 0, 100))
            codigo = f"{cod}{i:04d}0"
            san.append({"codigo": codigo, "nome": f"C{uf}{i}", "pop": pop, "total": [agua, esgoto, esgoto, 80.0]})
            ubs.append({"codigo": codigo[:6], "unidades": [{}] * max(1, pop // 3000)})
        for sub, conteudo in (("saneamento", {"uf": uf, "municipios": san}), ("ubs", {"uf": uf, "municipios": ubs})):
            (tmp_path / sub / "uf").mkdir(parents=True, exist_ok=True)
            (tmp_path / sub / "uf" / f"{uf}.json").write_text(json.dumps(conteudo), encoding="utf-8")
    df = cp.carregar(tmp_path)
    assert len(df) == 360 and {"tamanho", "ubs"} <= set(df.columns)
    saida = cp.exportar_de(df)
    resumo = saida["laboratorio/cidades/resumo.json"]
    assert 4 <= resumo["k"] <= 8 and sum(g["cidades"] for g in resumo["grupos"]) == 360
    assert len({g["nome"] for g in resumo["grupos"]}) == resumo["k"]  # nomes não se repetem
    assert resumo["silhueta"] > 0.2 and resumo["estabilidade"] > 0.5
    ro = saida["laboratorio/cidades/uf/RO.json"]["cidades"]
    primeira = next(iter(ro.values()))
    assert len(primeira["parecidas"]) == 5
    distancias = [p[3] for p in primeira["parecidas"]]
    assert distancias == sorted(distancias)  # da mais para a menos parecida


def test_laboratorio_gravidade_acidentes_aprende_que_a_madrugada_e_mais_grave():
    from dadofacil.modelos import gravidade_acidentes as ga

    rnd = np.random.default_rng(11)
    n = 30_000
    datas = pd.to_datetime("2025-01-01") + pd.to_timedelta(rnd.integers(0, 600, n), unit="D")
    hora = rnd.integers(0, 24, n)
    br = rnd.choice(["364", "116", "101", "040"], n)
    chance = 0.12 + 0.18 * (hora < 6) + 0.08 * (br == "364")  # madrugada e BR-364 mais graves
    grave = rnd.random(n) < chance
    acidentes = pd.DataFrame(
        {
            "data": datas,
            "hora": hora,
            "uf": rnd.choice(["RO", "SP"], n),
            "br": br,
            "mortos": grave.astype(int),
            "feridos_graves": 0,
        }
    )
    saida = ga.exportar_de(acidentes, {"RO": "Rondônia", "SP": "São Paulo"})["laboratorio/gravidade_acidentes.json"]
    v = saida["validacao"]
    assert v["auc"] > 0.6 and v["brier"] < v["brier_sem_modelo"]
    faixas = {o["valor"]: o["coef"] for o in saida["opcoes"]["faixa"]}
    assert faixas["Madrugada (0h às 5h59)"] == max(faixas.values())
    assert [o["valor"] for o in saida["opcoes"]["uf"]] == ["RO", "SP"] and saida["opcoes"]["uf"][0][
        "rotulo"
    ] == "Rondônia"
    madrugada = ga.probabilidade(
        saida, {"uf": "RO", "rodovia": "BR-364", "faixa": "Madrugada (0h às 5h59)", "dia": "Domingo"}
    )
    tarde = ga.probabilidade(
        saida, {"uf": "RO", "rodovia": "BR-364", "faixa": "Tarde (12h às 17h59)", "dia": "Domingo"}
    )
    assert madrugada > tarde


def test_laboratorio_compara_logistica_e_arvores(tmp_path, monkeypatch):
    # efeito "combinado": a companhia XXX só atrasa à noite. A logística soma efeitos e não vê isso direito;
    # as árvores conseguem separar a combinação
    rnd = np.random.default_rng(2)
    linhas = []
    for m in range(1, 9):
        for empresa in ("AAA", "XXX"):
            for origem in ("SBGR", "SBPV"):
                for hora in (7, 13, 19):
                    for dia in range(7):
                        z = -2.2 + (2.0 if (empresa == "XXX" and hora == 19) else 0.0)
                        atrasados = int(rnd.binomial(300, 1 / (1 + np.exp(-z))))
                        linhas.append([f"2026-{m:02d}", empresa, origem, hora, dia, 300 - atrasados, atrasados])
    pasta = tmp_path / "voos" / "modelo"
    pasta.mkdir(parents=True)
    df = pd.DataFrame(linhas, columns=anac_vra.COLUNAS_MODELO)
    for mes, parte in df.groupby("mes"):
        parte.to_csv(pasta / f"{mes.replace('-', '')}.csv.gz", index=False, compression="gzip")
    monkeypatch.setattr(config, "CACHE_DIR", tmp_path)
    c = atraso_voos.exportar()["laboratorio/atraso_voos.json"]["comparacao"]
    logistica, arvores = c["modelos"]
    # a ordem dos voos pode ser a mesma (AUC igual), mas as chances das árvores ficam mais certas
    assert arvores["auc"] >= logistica["auc"] and arvores["brier"] < logistica["brier"]
    importantes = [i["variavel"] for i in c["importancia"][:2]]
    assert set(importantes) == {"companhia", "faixa"}  # os dois fatores que de fato importam
    assert next(i for i in c["importancia"] if i["variavel"] == "aeroporto")["arvores"] < 0.5


def test_monitor_guarda_historico_e_avisa_quando_o_modelo_piora(tmp_path):
    from dadofacil.modelos import monitor

    lab = tmp_path / "laboratorio"
    lab.mkdir()

    def publicar(auc, mes):
        validacao = {"auc": auc, "brier": 0.14, "brier_sem_modelo": 0.15, "meses_teste": ["2026-01", mes]}
        (lab / "atraso_voos.json").write_text(json.dumps({"validacao": validacao}), encoding="utf-8")

    publicar(0.66, "2026-02")
    assert monitor.atualizar(tmp_path, "2026-03-01") == []
    hist = json.loads((lab / "historico.json").read_text(encoding="utf-8"))
    assert hist["modelos"]["voos"]["situacao"] == "primeira" and len(hist["registros"]["voos"]) == 1

    antes = (lab / "historico.json").read_bytes()
    monitor.atualizar(tmp_path, "2026-03-08")  # mesmos números: nada muda no arquivo
    assert (lab / "historico.json").read_bytes() == antes

    for i, auc in enumerate([0.665, 0.662, 0.668]):
        publicar(auc, f"2026-0{3 + i}")
        monitor.atualizar(tmp_path, f"2026-04-0{1 + i}")
    publicar(0.60, "2026-06")  # caiu bem abaixo da mediana das anteriores
    assert monitor.atualizar(tmp_path, "2026-04-20") == ["voos"]
    hist = json.loads((lab / "historico.json").read_text(encoding="utf-8"))
    assert hist["modelos"]["voos"]["situacao"] == "piorou" and len(hist["registros"]["voos"]) == 5


def test_combustiveis_acha_postos_bem_acima_do_normal(tmp_path):
    from dadofacil.coletores import anp_combustiveis as anp

    def posto(cidade, i, preco, produto="gasolina"):
        return {"uf": "RO", "municipio": cidade, "produto": produto, "revenda": f"P{i}", "bandeira": "B",
                "endereco": f"R {i}", "bairro": "C", "data": pd.Timestamp("2026-10-05"), "preco": preco}  # fmt: skip

    linhas = [posto("A", i, p) for i, p in enumerate([6.40, 6.45, 6.50, 6.50, 6.55, 6.60, 7.30, 6.75])]
    linhas += [posto("B", i, p) for i, p in enumerate([6.0, 9.0, 6.1])]  # só 3 postos: não entra
    linhas += [posto("A", i, p, "glp") for i, p in enumerate([110, 112, 112, 115, 128])]  # R$ 16 acima: entra
    acima = anp.acima_do_normal(pd.DataFrame(linhas), "2026-10")
    assert list(acima.columns) == anp.COLUNAS_ACIMA
    assert sorted(zip(acima["produto"], acima["preco"], strict=True)) == [("gasolina", 7.30), ("glp", 128)]
    # 6,75 está R$ 0,23 acima da mediana: abaixo da diferença mínima, não é "fora do padrão"
    assert 6.75 not in acima["preco"].tolist()
    assert acima.set_index("produto").loc["gasolina", "mediana"] == 6.525

    arquivo = tmp_path / "postos.csv.gz"
    acima.to_csv(arquivo, index=False, compression="gzip")
    assert anp._mes_do_arquivo(arquivo) == "202610"  # compara com o nome AAAAMM dos arquivos de preço


def test_ler_cmo_do_ons_fica_com_o_sudeste():
    from dadofacil.coletores import ons_aneel

    csv = (
        "id_subsistema;nom_subsistema;din_instante;val_cmomediasemanal;val_cmoleve;val_cmomedia;val_cmopesada\n"
        "SE;SUDESTE;2026-11-28;68.5;1;2;3\nNE;NORDESTE;2026-11-28;70;1;2;3\nSE;SUDESTE;2026-11-21;120.25;1;2;3\n"
    )
    df = ons_aneel.ler_cmo(csv.encode())
    assert df.to_dict("records") == [{"semana": "2026-11-21", "cmo": 120.25}, {"semana": "2026-11-28", "cmo": 68.5}]
    with pytest.raises(RuntimeError, match="mudou"):
        ons_aneel.ler_cmo(b"a;b\n1;2\n")


def test_cmo_da_bandeira_usa_so_semanas_fechadas():
    from dadofacil.modelos import bandeira_previsao as bp

    cmo = bp.cmo_semanal(pd.DataFrame({"semana": ["2026-10-17", "2026-10-24", "2026-10-31", "2026-11-07", "2026-11-14"],
                                       "cmo": [100.0, 200.0, 300.0, 400.0, 999.0]}))  # fmt: skip
    # no dia 19/11 a semana que começou no sábado 14/11 ainda não fechou: entram as 4 anteriores
    assert bp._cmo_no_dia(cmo, pd.Timestamp("2026-11-19")) == 250.0
    assert bp._cmo_no_dia(cmo, pd.Timestamp("2026-11-20")) == (200 + 300 + 400 + 999) / 4
    assert bp._cmo_no_dia(cmo, pd.Timestamp("2026-01-20")) is None


def test_bandeira_sem_cmo_recente_segue_sem_ele():
    from dadofacil.modelos import bandeira_previsao as bp

    ear, bandeiras, cmo = _energia_sintetica()
    velho = cmo[cmo["semana"] < "2020-01-01"]  # parou de atualizar: não dá para prever o mês que vem com ele
    saida = bp.exportar_de(ear, bandeiras, velho)["laboratorio/bandeira.json"]
    assert not saida["usa_cmo"] and "cmo" not in saida["previsao"]


def _atlas_csv() -> bytes:
    cab = ("Protocolo_S2iD;Nome_Municipio;Sigla_UF;regiao;Data_Registro;Data_Evento;Cod_Cobrade;tipologia;"
           "descricao_tipologia;grupo_de_desastre;Cod_IBGE_Mun;Status;DH_Descricao;DH_MORTOS;DH_DESABRIGADOS;"
           "DH_DESALOJADOS;DH_total_danos_humanos_diretos")  # fmt: skip
    linhas = [
        "P1;Porto Velho;RO;Norte;;10/04/2025;12100;x;Inundações;Hidrológico;1100205;Reconhecido;"
        '"rio subiu;\nmuito";0;157;5233;5390',
        "P2;Porto Velho;RO;Norte;;04/07/2024;14110;x;Estiagem e Seca;Climatológico;1100205;Reconhecido;;0;0;0;460000",
        "P3;Porto Velho;RO;Norte;;26/05/2010;0;x;Outros;Outros;1100205;Registro;;1;0;0;0",
        "P3;Porto Velho;RO;Norte;;26/05/2010;0;x;Outros;Outros;1100205;Registro;;1;0;0;0",  # repetido
        "P4;Ariquemes;ro;Norte;;01/02/2024;12200;x;Enxurradas;Hidrológico;1100023;Registro;;0;3;7;10.00",
        "P5;Rio Branco;AC;Norte;;05/03/2023;12100;x;Inundações;Hidrológico;1200401;Reconhecido;;2;10;20;30",
        "P6;Sem data;AC;Norte;;;12100;x;Inundações;Hidrológico;1200401;Reconhecido;;0;0;0;0",
    ]
    return ("\n".join([cab, *linhas]) + "\n").encode("utf-8")


def test_atlas_desastres_le_o_csv_e_monta_os_arquivos(tmp_path):
    from dadofacil.coletores import atlas_desastres as ad

    html = '<a href="/arquivos/2026/BD_Atlas_1991_2025_v1.1_Consolidado.xlsx">x</a> <a href="/arquivos/2026/BD_Atlas_1991_2025_v1.1_Consolidado.csv">y</a>'  # noqa: E501
    url, nome = ad.descobrir_csv(html)
    assert url == "https://atlasdigital.mdr.gov.br/arquivos/2026/BD_Atlas_1991_2025_v1.1_Consolidado.csv"
    assert nome == "BD_Atlas_1991_2025_v1.1_Consolidado.csv"

    df = ad.ler(_atlas_csv())
    assert len(df) == 5  # repetido e sem data saem; o texto com quebra de linha não atrapalha
    assert df["reconhecido"].sum() == 3 and df["afetados"].max() == 460000

    arquivos = ad.montar_arquivos(df, nome)
    assert set(arquivos) == {"desastres/resumo.json", "desastres/uf/AC.json", "desastres/uf/RO.json"}
    resumo = arquivos["desastres/resumo.json"]
    assert resumo["ano_fim"] == 2025 and resumo["anos_recentes"] == [2016, 2025] and resumo["ano_inicio"] == 2010
    assert resumo["brasil"]["eventos"] == 4  # o de 2010 fica fora dos últimos 10 anos
    assert resumo["brasil"]["fora_de_casa"] == 157 + 5233 + 10 + 30 and resumo["brasil"]["mortos"] == 2
    assert resumo["brasil"]["por_tipo"][0] == ["Inundações", 2]
    assert resumo["brasil"]["serie"][0] == [2010, 1] and len(resumo["brasil"]["serie"]) == 16
    assert resumo["ufs"]["RO"]["tipo_mais_comum"] in {"Enxurradas", "Estiagem e Seca", "Inundações"}

    ro = arquivos["desastres/uf/RO.json"]
    assert [m["nome"] for m in ro["municipios"]] == ["Ariquemes", "Porto Velho"]
    pvh = ro["municipios"][1]
    assert pvh["total"] == 3 and pvh["eventos"] == 2 and pvh["reconhecidos"] == 2
    assert pvh["ultimos"][0] == ["2025-04-10", "Inundações", 1, 5390, 5390, 0]
    ad.gravar(arquivos, tmp_path)
    assert json.loads((tmp_path / "desastres" / "uf" / "RO.json").read_text())["uf"] == "RO"


def test_atlas_desastres_avisa_se_o_formato_mudar():
    from dadofacil.coletores import atlas_desastres as ad

    with pytest.raises(RuntimeError, match="mudou"):
        ad.ler(b"a;b\n1;2\n")
    with pytest.raises(RuntimeError, match="CSV"):
        ad.descobrir_csv("<html>sem link</html>")


def test_cnes_categorias_e_quem_fica_fora():
    cab = "CO_CNES;CO_IBGE;NO_FANTASIA;TP_UNIDADE;CO_NATUREZA_JUR;DS_ESFERA_ADMINISTRATIVA;CO_AMBULATORIAL_SUS\n"
    linhas = [
        "1;110020;UBS AGENOR DE CARVALHO;2;1244;MUNICIPAL;SIM",
        "2;110020;POSTO DE SAUDE SANTO ANTONIO;1;1244;MUNICIPAL;NAO",  # pública municipal: fica mesmo sem a marca SUS
        "3;110020;MEDICANDO SERVICOS MEDICOS;2;2062;MUNICIPAL;SIM",  # empresa cadastrada como UBS: sai
        "4;110020;COMISSAO PERMANENTE TOMADA CONTAS ESPECIAL CPTCE;2;1023;ESTADUAL;NAO",  # órgão: sai
        "5;110020;POSTO DE SAUDE DA PENITENCIARIA FEDERAL;1;1015;MUNICIPAL;NAO",  # acesso restrito: sai
        "6;110020;APAE POSTO;2;3999;MUNICIPAL;SIM",  # sem fins lucrativos que atende SUS: fica
        "7;110020;PESTALOZZI;2;3999;MUNICIPAL;NAO",  # sem fins lucrativos sem SUS: sai
        "8;110020;SERVICOS DE PRATICAS INTEGRATIVAS E COMPLEMENTARES EM SAUDE;2;1244;MUNICIPAL;SIM",
        "9;110020;UBS DR ALVARO RIBEIRO CEO I;2;1244;MUNICIPAL;SIM",  # é UBS, mesmo com o CEO junto
        "10;110020;CASA DE DETENCAO DR JOSE MARIO;2;1244;MUNICIPAL;SIM",  # acesso restrito: sai
        "11;110020;EMULTI ZONA RURAL;2;1244;MUNICIPAL;SIM",  # equipe que circula entre as UBS: sai
        "12;110020;VIGILANCIA EM SAUDE MUNICIPAL;2;1244;MUNICIPAL;SIM",  # posto que é vigilância
        "13;110020;UPA ZONA LESTE;73;1244;MUNICIPAL;SIM",
        "14;110020;HOSPITAL DE BASE;5;1023;ESTADUAL;NAO",  # hospital público: fica (a marca SUS é só ambulatorial)
        "15;110020;HOSPITAL PARTICULAR SEM SUS;5;2062;MUNICIPAL;NAO",  # sai
        "16;110020;HOSPITAL MILITAR DE AREA;5;1015;FEDERAL;NAO",  # acesso restrito: sai
        "17;110020;SANTA CASA;5;3069;MUNICIPAL;SIM",  # filantrópico com SUS: fica
        "18;110020;CAPS III;70;1244;MUNICIPAL;SIM",
        "19;110020;CLINICA CONVENIADA;36;2062;MUNICIPAL;SIM",  # particular que atende SUS: especializado
        "20;110020;HEMOCENTRO;69;1023;ESTADUAL;SIM",
        "21;110020;FARMACIA X;43;2062;MUNICIPAL;NAO",  # tipo fora do interesse
    ]
    df = cnes_ubs.ler((cab + "\n".join(linhas) + "\n").encode("latin-1"), "cnes.csv")
    assert dict(zip(df["cnes"], df["categoria"], strict=True)) == {
        "1": "posto", "2": "posto", "6": "posto", "8": "especializado", "9": "posto", "12": "vigilancia",
        "13": "urgencia", "14": "hospital", "17": "hospital", "18": "caps", "19": "especializado", "20": "sangue",
    }  # fmt: skip


def test_ana_autentica_e_nunca_guarda_a_senha(monkeypatch):
    from dadofacil.coletores import ana_rios

    pedidos = []

    def falso(caminho, params=None, cabecalhos=None, timeout=120):
        pedidos.append((caminho, params, cabecalhos))
        if caminho.startswith("OAUth"):
            return {"status": "OK", "items": {"sucesso": True, "tokenautenticacao": "Bearer " + "x" * 30}}
        return {"items": []}

    monkeypatch.setattr(ana_rios, "_pedir", falso)
    cliente = ana_rios.ClienteANA(ana_rios.autenticar("usuario", "senha"))
    assert cliente.token == "x" * 30
    cliente.inventario("RO")
    assert pedidos[1][1] == {"Unidade Federativa": "RO"} and pedidos[1][2] == {"Authorization": "Bearer " + "x" * 30}
    monkeypatch.setattr(ana_rios, "_pedir", lambda *a, **k: {"message": "Usuário inválido", "items": None})
    with pytest.raises(ana_rios.ErroANA, match="token"):
        ana_rios.autenticar("x", "y")


def test_ana_le_cotas_mensais_e_telemetria():
    from dadofacil.coletores import ana_rios

    mes = {"Data_Hora_Dado": "2025-02-01 00:00:00.0", "nivelconsistencia": "1", "Cota_01": "100.0", "Cota_30": "999"}
    consistido = {**mes, "nivelconsistencia": "2", "Cota_01": "110.0", "Cota_02": "120.0"}
    df = ana_rios.ler_cotas([mes, consistido])
    # o consistido vence; 30 de fevereiro não existe
    assert df.to_dict("records") == [{"data": "2025-02-01", "cota": 110.0}, {"data": "2025-02-02", "cota": 120.0}]
    leituras = [
        {"Data_Hora_Medicao": "2026-12-10 12:00:00.0", "Cota_Adotada": "790.0"},
        {"Data_Hora_Medicao": "2026-12-10 12:15:00.0", "Cota_Adotada": "792.0"},
        {"Data_Hora_Medicao": "2026-12-10 12:30:00.0", "Cota_Adotada": None},
    ]
    assert ana_rios.ler_telemetria(leituras).to_dict("records") == [{"data": "2026-12-10", "cota": 791.0}]


def test_ana_tenta_de_novo_e_usa_copia_quando_cai(monkeypatch, tmp_path):
    from datetime import date

    from dadofacil import config
    from dadofacil.coletores import ana_rios

    monkeypatch.setattr(config, "CACHE_DIR", tmp_path)
    monkeypatch.setattr(ana_rios, "CAPITAIS", {"AC": "RIO BRANCO", "RO": "PORTO VELHO"})
    monkeypatch.setattr(ana_rios, "ANOS_HISTORICO", 1)
    monkeypatch.setattr(ana_rios.time, "sleep", lambda s: None)
    estacao = {"codigoestacao": "15400000", "Municipio_Nome": "PORTO VELHO", "Area_Drenagem": "1",
               "Tipo_Estacao": "Fluviometrica", "Tipo_Estacao_Telemetrica": "1", "Operando": "1"}  # fmt: skip
    estado = {"no_ar": True, "pedidos": 0}

    def falso(caminho, params=None, cabecalhos=None, timeout=120):
        estado["pedidos"] += 1
        if not estado["no_ar"]:
            raise ana_rios.ErroANA(f"HTTP 503 em {caminho}: servidor fora do ar")
        if caminho.startswith("HidroInventario"):
            return {"items": [estacao] if params["Unidade Federativa"] == "RO" else []}
        if caminho.startswith("HidroSerieCotas"):
            ano = params["Data Inicial (yyyy-MM-dd)"][:4]
            return {"items": [{"Data_Hora_Dado": f"{ano}-12-01", "Cota_01": "500"}]}
        return {"items": [{"Data_Hora_Medicao": "2026-12-10 12:00", "Cota_Adotada": "800"}]}

    monkeypatch.setattr(ana_rios, "_pedir", falso)
    cliente = ana_rios.ClienteANA("t", esperas=(0,))
    primeira = ana_rios.coletar(date(2026, 12, 10), cliente, pausa=0)
    assert primeira["rios_estacoes"]["uf"].tolist() == ["RO"] and len(primeira["rios_niveis"]) == 3

    # a ANA cai: cada pedido é tentado de novo, e depois de algumas falhas seguidas o coletor para de pedir
    estado.update(no_ar=False, pedidos=0)
    segunda = ana_rios.coletar(date(2026, 12, 10), ana_rios.ClienteANA("t", esperas=(0,)), pausa=0)
    assert estado["pedidos"] == 2 * ana_rios.FALHAS_PARA_FORA * 2  # 2 tentativas x 3 pedidos x 2 rodadas
    # e o estado fica com a última cópia guardada, em vez de sumir
    assert segunda["rios_estacoes"]["uf"].tolist() == ["RO"]
    ordem = ["data", "fonte"]
    assert segunda["rios_niveis"].sort_values(ordem).equals(primeira["rios_niveis"].sort_values(ordem))


def test_ana_escolhe_estacao_da_capital_com_historico_mais_longo():
    from dadofacil.coletores import ana_rios

    def est(codigo, cidade, area, inicio, telemetrica="1", operando="1"):
        return {"codigoestacao": codigo, "Municipio_Nome": cidade, "Area_Drenagem": area,
                "Tipo_Estacao": "Fluviometrica", "Tipo_Estacao_Telemetrica": telemetrica, "Operando": operando,
                "Data_Periodo_Escala_Inicio": inicio}  # fmt: skip

    inventario = [
        est("15490200", "PORTO VELHO", "1400000", "2010-01-01 00:00:00.0"),
        est("15400000", "PORTO VELHO", "988997", "1967-01-01 00:00:00.0"),
        est("15250001", "GUAJARÁ-MIRIM", "609000", None),
        est("15318000", "NOVA MAMORÉ", "834000", None),
        est("1", "ARIQUEMES", "999999999", None, telemetrica="0"),  # sem envio automático: fica fora
    ]
    escolhidas = [e["codigoestacao"] for e in ana_rios.escolher_estacoes(inventario, "RO")]
    assert escolhidas == ["15400000", "15318000", "15250001"]  # uma por cidade


def test_ana_prioriza_cidades_com_mais_moradores():
    from dadofacil.coletores import ana_rios

    def est(codigo, cidade, area):
        return {"codigoestacao": codigo, "Municipio_Nome": cidade, "Area_Drenagem": area,
                "Tipo_Estacao": "Fluviometrica", "Tipo_Estacao_Telemetrica": "1", "Operando": "1"}  # fmt: skip

    inventario = [
        est("15400000", "PORTO VELHO", "988997"),
        est("15318000", "NOVA MAMORÉ", "834000"),
        est("15560001", "JI-PARANÁ", "32800"),
        est("9", "ALTA FLORESTA DOESTE", "1000"),
    ]
    pop = {"PORTOVELHO": 460000, "JIPARANA": 124000, "NOVAMAMORE": 25000, "ALTAFLORESTADOESTE": 21000}
    escolhidas = [e["codigoestacao"] for e in ana_rios.escolher_estacoes(inventario, "RO", 3, pop)]
    assert escolhidas == ["15400000", "15560001", "15318000"]  # capital, depois a maior cidade
    assert ana_rios._chave_cidade("Alta Floresta D'Oeste") == "ALTAFLORESTADOESTE"


def test_ana_inclui_estacao_extra_do_estado():
    from dadofacil.coletores import ana_rios

    def est(codigo, cidade, area, telemetrica="1"):
        return {"codigoestacao": codigo, "Municipio_Nome": cidade, "Area_Drenagem": area,
                "Tipo_Estacao": "Fluviometrica", "Tipo_Estacao_Telemetrica": telemetrica, "Operando": "1"}  # fmt: skip

    inventario = [est(str(i), f"CIDADE {i}", str(1000000 - i)) for i in range(5)]
    inventario.append(est("15560000", "JI-PARANÁ", "32800", telemetrica="0"))
    escolhidas = [e["codigoestacao"] for e in ana_rios.escolher_estacoes(inventario, "RO", 4)]
    assert len(escolhidas) == 5 and escolhidas[-1] == "15560000"  # rio Machado entra além do máximo


def test_rios_estacao_nova_sem_anos_para_o_normal():
    from dadofacil import rios

    dias = pd.date_range("2024-01-01", "2026-12-10")  # só 2 anos antes do atual: sem "normal"
    hist = pd.DataFrame({"data": dias, "cota": 500.0, "fonte": "historico"})
    meta = {"codigo": 1, "rio": "RIO X", "municipio": "CIDADE", "capital": False}
    e = rios.estacao(meta, hist)
    assert e["situacao"] is None and e["normal"] == [] and e["nivel"] == 5.0


def test_rios_normal_situacao_e_regua_diferente():
    from dadofacil import rios

    dias = pd.date_range("2016-01-01", "2026-12-10")
    cota = 900 + 600 * np.cos(2 * np.pi * (dias.dayofyear - 80) / 365)
    hist = pd.DataFrame({"data": dias, "cota": cota, "fonte": "historico"})
    meta = {"codigo": 1, "rio": "RIO MADEIRA", "municipio": "PORTO VELHO", "capital": True}
    e = rios.estacao(meta, hist)
    assert e["situacao"] == "normal" and e["anos_historico"] == 10 and e["recorde"]["max"]["nivel"] == 15.0
    assert e["normal"][0][0] == 1 and len(e["normal"]) == 366
    # uma cheia fora do comum no último dia
    cheia = pd.concat([hist.iloc[:-1], pd.DataFrame({"data": [dias[-1]], "cota": [2500.0], "fonte": ["telemetria"]})])
    assert rios.estacao(meta, cheia)["situacao"] == "acima"
    # telemetria numa régua diferente da do histórico: não compara com o normal
    tele = hist.tail(10).assign(cota=lambda d: d["cota"] + 300, fonte="telemetria")
    e = rios.estacao(meta, pd.concat([hist, tele]))
    assert e["referencia_diferente"] and e["situacao"] is None and e["recorde"] is None


def _rio_sintetico(anos=9, atraso=0, semente=0, fim="2026-12-10"):
    """Rio com cheia anual (seno) e anos mais altos ou mais baixos, medido todo dia."""
    rng = np.random.default_rng(semente)
    dias = pd.date_range(end=fim, periods=365 * anos)
    ano_extra = {a: rng.normal(0, 20) for a in dias.year.unique()}
    base = 900 + 500 * np.sin(2 * np.pi * (dias.dayofyear - 60 - atraso) / 365)
    # desvio do normal que dura semanas e depois volta (AR(1)): é o que o modelo consegue aproveitar
    desvio = np.zeros(len(dias))
    for i in range(1, len(dias)):
        desvio[i] = 0.97 * desvio[i - 1] + rng.normal(0, 12)
    cota = base + np.array([ano_extra[a] for a in dias.year]) + desvio
    return pd.DataFrame({"data": dias, "cota": cota})


def test_laboratorio_rios_previsao_testada_ano_a_ano():
    from dadofacil.modelos import rio_previsao as rp

    meta = pd.DataFrame([
        {"codigo": 1, "uf": "RO", "rio": "RIO A", "municipio": "CIDADE A", "capital": True, "ordem": 0},
        {"codigo": 2, "uf": "RO", "rio": "RIO B", "municipio": "CIDADE B", "capital": False, "ordem": 1},
        {"codigo": 3, "uf": "RO", "rio": "RIO C", "municipio": "CIDADE C", "capital": False, "ordem": 2},
    ])  # fmt: skip
    curta = _rio_sintetico(anos=2, semente=3)  # pouco histórico: fica sem previsão
    saida = rp.exportar_de(meta, {1: _rio_sintetico(), 2: _rio_sintetico(semente=1), 3: curta})
    m = saida["laboratorio/rios.json"]
    assert set(m["estacoes"]) == {"1", "2"} and m["data_ref"] == "2026-12-10"
    e = m["estacoes"]["1"]
    v = e["validacao"]["7"]
    # rio com estação do ano bem marcada: o modelo erra bem menos que "fica igual" e passa no critério
    assert v["publica"] and v["erro_cm"]["modelo"] < 0.9 * v["erro_cm"]["fica_igual"] and v["anos_teste"] >= 3
    assert 70 <= v["cobertura"] <= 100
    p = e["previsao"]["7"]
    assert p["data"] == "2026-12-17" and p["baixo"] <= p["nivel"] <= p["alto"]
    assert e["ultimo"]["data"] == "2026-12-10" and len(e["recentes"]) == rp.DIAS_RECENTES + 1
    assert m["validacao"]["7"]["estacoes"] == 2


def test_laboratorio_rios_nao_usa_o_futuro_no_teste():
    from dadofacil.modelos import rio_previsao as rp

    d = rp.diaria(_rio_sintetico())
    anos = rp.anos_validos(d)
    prev = rp.Previsor(d, 7, anos[:-1], None, ate=pd.Timestamp(f"{anos[-1]}-01-01"))
    # mexer no último ano não muda o modelo treinado com os anteriores
    d2 = d.copy()
    d2[d2.index.year == anos[-1]] += 1000
    prev2 = rp.Previsor(d2, 7, anos[:-1], None, ate=pd.Timestamp(f"{anos[-1]}-01-01"))
    assert np.allclose(prev.sem.coef_, prev2.sem.coef_)


def test_laboratorio_rios_usa_rio_acima_quando_tem(monkeypatch):
    from dadofacil.modelos import rio_previsao as rp

    monkeypatch.setattr(rp, "RIOS_ACIMA", {1: (2,)})
    meta = pd.DataFrame([
        {"codigo": 1, "uf": "RO", "rio": "RIO MADEIRA", "municipio": "PORTO VELHO", "capital": True, "ordem": 0},
        {"codigo": 2, "uf": "RO", "rio": "RIO MAMORÉ", "municipio": "GUAJARÁ-MIRIM", "capital": False, "ordem": 1},
    ])  # fmt: skip
    # o rio de baixo repete o de cima com 5 dias de atraso
    acima = _rio_sintetico(semente=5)
    abaixo = acima.assign(data=acima["data"] + pd.Timedelta(days=5)).iloc[:-5]
    abaixo = pd.concat([acima.iloc[:5].assign(cota=abaixo["cota"].iloc[0]), abaixo]).reset_index(drop=True)
    e = rp.exportar_de(meta, {1: abaixo, 2: acima})["laboratorio/rios.json"]["estacoes"]["1"]
    assert e["rios_acima"] == ["Rio Mamoré em Guajará-Mirim"]
    assert e["previsao"]["7"]["com_rios_acima"] is True


def test_laboratorio_rios_le_as_tabelas_staging():
    import duckdb

    from dadofacil.modelos import rio_previsao as rp

    serie = _rio_sintetico()
    hist = serie.iloc[:-30].assign(fonte="historico")
    tele = serie.iloc[-31:].assign(fonte="telemetria")
    niveis = pd.concat([hist, tele]).assign(codigo=1)[["codigo", "data", "cota", "fonte"]]
    niveis["data"] = niveis["data"].dt.date.astype(str)
    meta = pd.DataFrame([{"codigo": 1, "uf": "RO", "rio": "RIO A", "municipio": "CIDADE", "capital": 1, "ordem": 0}])
    con = duckdb.connect()
    con.execute("create schema staging")
    con.register("meta_df", meta)
    con.register("niveis_df", niveis)
    con.execute("create table staging.stg_rios_estacoes as select * from meta_df")
    con.execute("create table staging.stg_rios_niveis as select * from niveis_df")
    m = rp.exportar(con)["laboratorio/rios.json"]
    assert m["data_ref"] == "2026-12-10" and m["estacoes"]["1"]["ultimo"]["data"] == "2026-12-10"


def test_ana_historico_antigo_e_telemetria_antiga_aos_poucos(monkeypatch, tmp_path):
    from datetime import date

    from dadofacil import config
    from dadofacil.coletores import ana_rios

    monkeypatch.setattr(config, "CACHE_DIR", tmp_path)
    monkeypatch.setattr(ana_rios, "CAPITAIS", {"RO": "PORTO VELHO", "RS": "PORTO ALEGRE"})
    monkeypatch.setattr(ana_rios.time, "sleep", lambda s: None)
    base = {"Tipo_Estacao": "Fluviometrica", "Tipo_Estacao_Telemetrica": "1", "Operando": "1", "Area_Drenagem": "1"}
    convencional = {**base, "codigoestacao": "1", "Municipio_Nome": "PORTO VELHO",
                    "Data_Periodo_Escala_Inicio": "2010-03-01 00:00:00.0"}  # fmt: skip
    automatica = {**base, "codigoestacao": "2", "Municipio_Nome": "PORTO ALEGRE",
                  "Data_Periodo_Telemetrica_Inicio": "2025-06-01 00:00:00.0"}  # fmt: skip
    pedidos = []

    def falso(caminho, params=None, cabecalhos=None, timeout=120):
        if caminho.startswith("HidroInventario"):
            return {"items": [convencional] if params["Unidade Federativa"] == "RO" else [automatica]}
        codigo = params["Código da Estação"]
        if caminho.startswith("HidroSerieCotas"):
            ano = params["Data Inicial (yyyy-MM-dd)"][:4]
            pedidos.append(("cotas", codigo, ano))
            if codigo == 2:  # só automática: sem série de cotas
                return {"items": []}
            return {"items": [{"Data_Hora_Dado": f"{ano}-{m:02d}-01", **{f"Cota_{d:02d}": "500" for d in range(1, 29)}}
                              for m in range(1, 13)]}  # fmt: skip
        dia = params["Data de Busca (yyyy-MM-dd)"]
        pedidos.append(("tele", codigo, dia))
        fim = pd.Timestamp(dia)
        return {"items": [{"Data_Hora_Medicao": f"{d.date()} 12:00", "Cota_Adotada": "300"}
                          for d in pd.date_range(fim - pd.Timedelta(days=30), fim)]}  # fmt: skip

    monkeypatch.setattr(ana_rios, "_pedir", falso)
    hoje = date(2026, 12, 10)
    ana_rios.coletar(hoje, ana_rios.ClienteANA("t", esperas=(0,)), pausa=0)
    antigos = sorted(a for t, c, a in pedidos if t == "cotas" and c == 1 and int(a) < 2016)
    assert antigos == ["2012", "2013", "2014", "2015"]  # 4 por vez, do mais novo para o mais velho
    meses = [d for t, c, d in pedidos if t == "tele" and c == 2 and d != "2026-12-10"]
    assert len(meses) == ana_rios.MAX_MESES_TELEMETRIA and meses[0] == "2026-11-30"

    pedidos.clear()
    saida = ana_rios.coletar(hoje, ana_rios.ClienteANA("t", esperas=(0,)), pausa=0)
    antigos = sorted(a for t, c, a in pedidos if t == "cotas" and c == 1 and int(a) < 2016)
    assert antigos == ["2010", "2011"]  # o resto, até o início da estação
    meses = [d for t, c, d in pedidos if t == "tele" and c == 2 and d != "2026-12-10"]
    assert len(meses) == 6 and meses[-1] == "2025-06-30"  # o resto, até o início da telemetria
    niveis = saida["rios_niveis"]
    auto = niveis[(niveis["codigo"] == 2) & (niveis["fonte"] == "historico")]
    assert auto["data"].min() == "2025-06-01" and auto["data"].max() == "2026-11-30"
    conv = niveis[(niveis["codigo"] == 1) & (niveis["fonte"] == "historico")]
    assert conv["data"].min() == "2010-01-01"


def test_ana_meses_recentes_sem_cotas_vem_da_telemetria():
    from datetime import date

    from dadofacil.coletores import ana_rios

    dias = pd.date_range("2025-01-01", "2026-07-31").strftime("%Y-%m-%d")
    hist = pd.DataFrame({"data": dias, "cota": 500.0})
    meses = [str(m) for m in ana_rios._meses_sem_cotas(hist, date(2026, 12, 10))]
    assert meses == ["2026-11", "2026-10", "2026-09", "2026-08"]


def test_calor_le_resposta_e_anos_que_faltam(tmp_path):
    from datetime import date

    from dadofacil.coletores import clima_calor

    resposta = {"daily": {"time": ["2026-12-01", "2026-12-02"], "temperature_2m_max": [34.1, None],
                          "temperature_2m_min": [23.0, 22.0], "apparent_temperature_max": [38.2, 37.0]}}  # fmt: skip
    df = clima_calor.ler_resposta(resposta)
    assert df.to_dict("records") == [{"data": "2026-12-01", "tmax": 34.1, "tmin": 23.0, "sensacao": 38.2}]
    (tmp_path / "1100205_2025.csv").write_text("data,tmax\n")
    faltam = clima_calor.anos_faltando(tmp_path, "1100205", date(2026, 12, 10))
    assert faltam[:2] == [2024, 2023] and faltam[-1] == clima_calor.ANO_INICIO


def test_temperatura_normal_previsao_ajustada_e_tendencia():
    import duckdb

    from dadofacil import amostra, calor
    from dadofacil.modelos import calor_tendencia

    df = amostra.gerar_calor()
    con = duckdb.connect()
    con.execute("create schema staging")
    con.register("x", df)
    con.execute("create table staging.stg_calor as select * replace (cast(data as date) as data) from x")
    saida = calor.exportar(con)["calor/capitais.json"]
    pvh = next(c for c in saida["capitais"] if c["uf"] == "RO")
    assert len(saida["capitais"]) == 27 and len(pvh["proximos"]) == 7
    assert 0.5 <= pvh["ajuste_previsao"] <= 1.1  # a amostra põe a previsão 0,8 °C acima do ERA5
    assert pvh["normal_periodo"] == [1996, 2025] and pvh["desde"] == 1981
    assert all(d["normal_max"] is not None and d["normal_min"] is not None for d in pvh["proximos"])
    assert {d["calor"] for d in pvh["proximos"]} <= {"muito_acima", "acima", "normal"}
    assert len(pvh["mais_frias"]) == 5 and len(pvh["anos"][0]) == 6
    # a amostra esquenta 0,25 °C por década: a tendência acha isso, com margem que inclui o valor certo
    lab = calor_tendencia.exportar_de(saida)["laboratorio/calor.json"]
    ro = next(c for c in lab["capitais"] if c["uf"] == "RO")
    t = ro["media_maxima"]
    assert t["significativa"] and t["intervalo"][0] <= 0.25 + 0.03 and t["intervalo"][1] >= 0.25 - 0.03
    assert ro["media_minima"]["significativa"] and len(ro["noites_frias"]["serie"]) == len(t["serie"])


def test_calor_tendencia_sem_alta_nao_passa():
    from dadofacil.modelos import calor_tendencia

    rng = np.random.default_rng(3)
    anos = list(range(1981, 2026))
    t = calor_tendencia.tendencia(anos, list(32 + rng.normal(0, 0.3, len(anos))))
    assert not t["significativa"] and t["intervalo"][0] < 0 < t["intervalo"][1]


def test_abrir_insistindo_tenta_de_novo_so_quando_vale(monkeypatch):
    import urllib.error

    from dadofacil import http

    chamadas = []

    def falso(url, timeout=120):
        chamadas.append(url)
        if len(chamadas) < 3:
            raise urllib.error.URLError("_ssl.c:994: The handshake operation timed out")
        return b"ok"

    monkeypatch.setattr(http, "abrir", falso)
    monkeypatch.setattr("time.sleep", lambda s: None)
    assert http.abrir_insistindo("https://x") == b"ok" and len(chamadas) == 3
    chamadas.clear()

    def nao_achou(url, timeout=120):
        chamadas.append(url)
        raise urllib.error.HTTPError(url, 404, "não achou", {}, None)

    monkeypatch.setattr(http, "abrir", nao_achou)
    with pytest.raises(urllib.error.HTTPError):
        http.abrir_insistindo("https://x")
    assert len(chamadas) == 1  # erro do pedido: não adianta repetir


def test_desmatamento_le_arquivos_do_terrabrasilis():
    from dadofacil.coletores import inpe_desmatamento as d

    loinames = {"lois": [
        {"gid": 1, "name": "uf", "loinames": [{"gid": 18277, "loiname": "Rondônia"}]},
        {"gid": 2, "name": "mun", "loinames": [{"gid": 19260, "loiname": "Porto Velho", "codibge": 1100205}]},
        {"gid": 3, "name": "consunit", "loinames": [{"gid": 1, "loiname": "RESEX X"}]},
    ]}  # fmt: skip
    periodo = lambda a, b, feats: {"startDate": {"year": a}, "endDate": {"year": b}, "features": feats}  # noqa: E731
    dados = {"periods": [
        periodo(2025, 2026, [{"loi": 2, "loiname": 19260, "areas": [{"type": 1, "area": 46.05}]},
                             {"loi": 1, "loiname": 18277, "areas": [{"type": 1, "area": 142.06}]},
                             {"loi": 3, "loiname": 1, "areas": [{"type": 1, "area": 9.0}]}]),
        periodo(1500, 2007, [{"loi": 2, "loiname": 19260, "areas": [{"type": 1, "area": 7326.6}]}]),  # acumulado: sai
    ]}  # fmt: skip
    inc = d.ler_incrementos("amazonia", dados, loinames)
    assert inc[["ano", "nivel", "codigo", "uf", "area_km2"]].values.tolist() == [
        [2026, "mun", "1100205", "RO", 46.05], [2026, "uf", "RO", "RO", 142.06]]  # fmt: skip
    rates = {"periods": [periodo(2025, 2026, [{"loi": 1, "loiname": 18277, "areas": [{"area": 149}]}])]}
    taxas = d.ler_taxas(rates, loinames)
    assert taxas.values.tolist() == [[2026, "RO", 149.0]]
    texto = ("FID,classname,view_date,areamunkm,municipality,mun_geocod,uf\n"
             "a,DESMATAMENTO_CR,2026-10-07,0.5,Porto Velho,1100205,RO\n"
             "b,DESMATAMENTO_CR,2026-10-20,0.25,Porto Velho,1100205,RO\n"
             "c,CICATRIZ_DE_QUEIMADA,2026-10-07,9.0,Porto Velho,1100205,RO\n"
             "d,MINERACAO,2026-11-01,0.1,BATAYPORÃ,,MS\n")  # fmt: skip
    av = d.ler_avisos("cerrado", texto)
    assert av[["mes", "uf", "municipio", "area_km2"]].values.tolist() == [
        ["2026-10", "RO", "PORTO VELHO", 0.75], ["2026-11", "MS", "BATAYPORA", 0.1]]  # fmt: skip
    assert d.inicio_avisos(date(2026, 12, 10)).isoformat() == "2023-08-01"
    assert d.inicio_avisos(date(2026, 7, 10)).isoformat() == "2022-08-01"


def test_desmatamento_compara_ano_de_monitoramento_e_municipios():
    from dadofacil import amostra, desmatamento

    d = amostra.gerar_desmatamento()
    out = desmatamento.exportar_de(
        d["desmatamento_taxas"], d["desmatamento_incrementos"], d["desmatamento_avisos"], hoje=date(2026, 11, 20)
    )
    r = out["desmatamento/resumo.json"]
    ro = r["ufs"]["RO"]["avisos"]
    assert r["data_ref"] == "2026-10" and ro["ano"] == 2027 and ro["ate"] == "2026-10"  # novembro ainda não fechou
    assert [m[0] for m in ro["meses"]][:3] == ["2026-08", "2026-09", "2026-10"] and ro["meses"][3][1] is None
    av = d["desmatamento_avisos"]
    soma = av[(av["uf"] == "RO") & av["mes"].isin(["2026-08", "2026-09", "2026-10"])]["area_km2"].sum()
    assert abs(ro["acumulado"] - soma) < 0.2
    mt = out["desmatamento/uf/MT.json"]
    cuiaba = next(m for m in mt["municipios"] if m["codigo"] == "5103403")
    assert set(cuiaba["biomas"]) == {"amazonia", "cerrado"}  # soma os dois biomas
    assert abs(cuiaba["ultimo"] - sum(cuiaba["biomas"].values())) < 0.2


def test_desmatamento_tira_o_estado_do_nome_do_municipio():
    from dadofacil.desmatamento import nome_municipio

    assert nome_municipio("Canto do Buriti_Piauí") == "Canto do Buriti"
    assert nome_municipio("Corumbá_Mato Grosso do Sul") == "Corumbá"
    assert nome_municipio("Porto Velho") == "Porto Velho"


def test_comparar_estados_usa_proporcoes_e_ordena(tmp_path):
    import json as _json

    from dadofacil import comparar

    ufs = list(comparar.ESTADOS)
    pop = {uf: 1_000_000 * (i + 1) for i, uf in enumerate(ufs)}

    def escrever(nome, dados):
        (tmp_path / nome).parent.mkdir(parents=True, exist_ok=True)
        (tmp_path / nome).write_text(_json.dumps(dados), encoding="utf-8")

    saneamento = {uf: {"pop": p, "total": [90, 60, 80, 95]} for uf, p in pop.items()}
    escrever("saneamento/resumo.json", {"ano": 2022, "ufs": saneamento})
    # rodovias: o mesmo número de mortes em todo estado; por morador, o menor estado fica em 1º
    mortes = {uf: {"doze_meses": {"mortos": 100}} for uf in ufs}
    escrever("rodovias/resumo.json", {"data_ref": "2026-10-31", "ufs": mortes})
    escrever("combustiveis/resumo.json", {"mes_ref": {"rotulo": "outubro de 2026"},
              "ufs": {uf: {"gasolina": {"preco": 6 + i / 100}} for i, uf in enumerate(ufs)}})  # fmt: skip
    dados = comparar.montar(tmp_path)
    por_id = {i["id"]: i for i in dados["indicadores"]}
    rod = por_id["rodovias"]
    assert rod["ranking"][0] == ufs[0] and rod["valores"][ufs[0]] == 10.0  # 100 mortes / 1 milhão = 10 por 100 mil
    assert por_id["gasolina"]["ranking"][0] == ufs[-1] and por_id["gasolina"]["posicao"] == "mais cara"
    assert por_id["esgoto"]["valores"]["RO"] == 80
    assert "dengue" not in por_id  # sem o arquivo do tema, o indicador não aparece
    comparar.gravar(tmp_path)
    assert (tmp_path / "comparar" / "estados.json").exists()


def test_laboratorio_estados_acha_relacao_real_e_nao_inventa():
    from dadofacil import comparar
    from dadofacil.modelos import estados_lab

    rng = np.random.default_rng(1)
    ufs = list(comparar.ESTADOS)
    base = rng.normal(size=len(ufs))

    def ind(id, valores):
        return {"id": id, "valores": dict(zip(ufs, valores, strict=True))}

    indicadores = [
        ind("a", base),
        ind("b", base * 2 + rng.normal(0, 0.3, len(ufs))),  # anda junto com "a"
        ind("c", rng.normal(size=len(ufs))),  # ruído
        ind("d", rng.normal(size=len(ufs))),  # ruído
    ]
    dados = estados_lab.montar({"estados": comparar.ESTADOS, "indicadores": indicadores})
    pares = {(p["a"], p["b"]): p for p in dados["pares"]}
    assert pares[("a", "b")]["clara"] and pares[("a", "b")]["rho"] > 0.8
    assert not pares[("c", "d")]["clara"]
    assert all(0 <= p["q"] <= 1 and p["q"] >= p["p"] for p in dados["pares"])
    # parecidos: precisa de pelo menos 8 temas em comum; com 4, ninguém tem vizinho
    assert all(v == [] for v in dados["parecidos"].values())
    muitos = [ind(f"x{i}", base + rng.normal(0, 0.1, len(ufs))) for i in range(9)]
    vizinhos = estados_lab.montar({"estados": comparar.ESTADOS, "indicadores": muitos})["parecidos"]
    ordem = sorted(ufs, key=lambda u: base[ufs.index(u)])
    meio = ordem[13]
    assert {v["uf"] for v in vizinhos[meio]} <= set(ordem[10:17])  # os vizinhos são os de valor próximo


def test_moradia_le_fontes_e_ignora_mes_incompleto():
    from dadofacil import amostra, moradia
    from dadofacil.coletores import ibge_domicilios
    from dadofacil.coletores import moradia as coletor

    linhas = [
        {"Info": "imoveis_tipo_casa_ro", "Data": "2026-08-31", "Valor": 7},
        {"Info": "imoveis_tipo_casa_xx", "Data": "2026-08-31", "Valor": 1},
        {"Info": "imoveis_tipo_casa_br", "Data": "2026-08-31", "Valor": 900},
    ]
    df = coletor.ler_bcb(linhas, "casas", "imoveis_tipo_casa_")
    assert list(df["local"]) == ["RO", "BR"] and list(df["mes"]) == ["2026-08", "2026-08"]

    sidra = [
        {"D1C": "Brasil e Unidade da Federação (Código)", "D3C": "Mês (Código)", "V": "Valor"},
        {"D1C": "1", "D3C": "202611", "V": "2010.15"},
        {"D1C": "11", "D3C": "202611", "V": "2211.39"},
    ]
    s = coletor.ler_sinapi(sidra)
    assert s.to_dict("records") == [
        {"mes": "2026-11", "local": "BR", "custo_m2": 2010.15},
        {"mes": "2026-11", "local": "RO", "custo_m2": 2211.39},
    ]

    d = amostra.gerar_moradia()
    r = moradia.exportar_de(d["moradia_bcb"], d["moradia_sinapi"])["moradia/resumo.json"]
    ro = r["ufs"]["RO"]
    # o último mês da amostra tem só 15% dos registros: fica de fora
    assert ro["imoveis"]["ate"] == "2026-09" and ro["imoveis"]["serie"][-1][0] == "2026-09"
    assert ro["imoveis"]["variacao"] > 0 and ro["construcao"]["mes"] == "2026-10"
    assert r["referencias"]["imoveis"] == "2026-09"

    resposta = [
        {
            "resultados": [
                {
                    "classificacoes": [{"id": "3", "categoria": {"9697": "Particular"}}],
                    "series": [{"localidade": {"id": "11", "nome": "Rondônia"}, "serie": {"2022": "729244"}}],
                },
                {
                    "classificacoes": [{"id": "3", "categoria": {"60002": "vago"}}],
                    "series": [{"localidade": {"id": "11", "nome": "Rondônia"}, "serie": {"2022": "121896"}}],
                },
            ]
        }
    ]
    lido = ibge_domicilios.ler(resposta, "2022", ibge_domicilios.CONSULTAS["2022"][2])
    assert lido["11"] == {"nome": "Rondônia", "particular": 729244, "vago": 121896}
    assert ibge_domicilios.linha({"2022": lido["11"]})[4:] == [729244, None, 121896, None]


def test_custo_de_vida_junta_os_temas_e_usa_a_regiao_mais_proxima(tmp_path):
    import json
    from datetime import date

    from dadofacil import custo_vida

    def grava(nome, dados):
        (tmp_path / nome).parent.mkdir(parents=True, exist_ok=True)
        (tmp_path / nome).write_text(json.dumps(dados), encoding="utf-8")

    grava("combustiveis/resumo.json", {"mes_ref": {"rotulo": "outubro de 2026"}, "brasil": {},
                                       "ufs": {"RO": {"gasolina": {"preco": 7.4, "var_12m": 5.0},
                                                      "glp": {"preco": 110.0, "var_12m": None}}}})  # fmt: skip
    glp = [["2026-01", 100.0], ["2026-06", 105.0], ["2026-11", 110.0]]
    grava("combustiveis/uf/RO.json", {"serie_uf": {"glp": glp}})
    grava("energia/tarifas.json", {"data_ref": "2026-11-01", "distribuidoras": [
        {"uf": "RO", "concessionaria": True, "inicio": "2026-03-01", "tarifa_kwh": 1.1, "reajuste_pct": 10.0},
        {"uf": "RO", "concessionaria": True, "inicio": "2024-12-01", "tarifa_kwh": 0.9, "reajuste_pct": 50.0},
    ]})  # fmt: skip
    grava("alimentos/resumo.json", {"mes_ref": {"rotulo": "outubro de 2026"}, "locais": [
        {"local": "1200401", "nome": "Rio Branco - AC", "geral_12m": 5.2, "domicilio_12m": 3.0}]})  # fmt: skip
    r = custo_vida.montar(tmp_path, hoje=date(2026, 12, 11))
    ro = {i["id"]: i for i in r["ufs"]["RO"]["itens"]}
    assert ro["gasolina"]["preco"] == 7.4 and "periodo" not in ro["gasolina"]
    # sem 12 meses guardados: variação desde o primeiro mês, dizendo qual
    assert ro["glp"]["var_12m"] == 10.0 and ro["glp"]["periodo"] == "desde jan/2026"
    # só o reajuste dos últimos 12 meses conta: (1,1 + 0,9) / (1,0 + 0,9) - 1 = 5,3%
    assert ro["luz"]["preco"] == 1.0 and ro["luz"]["var_12m"] == 5.3
    assert ro["mercado"]["var_12m"] == 3.0
    assert r["ufs"]["RO"]["ipca"] == {"regiao": "Rio Branco - AC", "proprio": False, "geral_12m": 5.2}


def test_prisoes_le_sisdepen_separa_domiciliar_e_federal():
    from dadofacil.coletores import sisdepen

    cab = ";".join(["ciclo", *sisdepen.COLUNAS.values(), "Outra"])
    linhas = [
        cab,
        '19;Cela física;Estadual;RO;100;20;80.0;10.0;"a;b"',
        "19;Cela física;Estadual;RO;50;5;40.0;0.0;x",
        "19;Domiciliar com monitoramento eletrônico;Estadual;RO;30;0;0.0;0.0;x",
        "19;Cela física;Federal;RO;7;0;10.0;0.0;x",
    ]
    r = sisdepen.resumir(sisdepen.ler_csv("\n".join(linhas).encode("utf-8")))
    assert r["RO"] == {"presos": 150, "domiciliar": 30, "vagas": 130, "provisorios": 25}
    assert r["BR"]["presos"] == 157  # a federal entra só no Brasil

    html = '<a href="/senappen/b/2025/19o-ciclo-base-de-dados-2025-2-semestre.csv/@@download/file">'
    url = "https://www.gov.br/senappen/b/2025/19o-ciclo-base-de-dados-2025-2-semestre.csv/@@download/file"
    assert sisdepen.links(html) == {19: ("2025/2", url)}
    # ciclos retificados chamam a coluna de "Tipo de Recolhimento"
    sin = "\n".join(linhas).replace(sisdepen.COLUNAS["tipo"], "Tipo de Recolhimento", 1)
    assert sisdepen.resumir(sisdepen.ler_csv(sin.encode("utf-8"))) == r

    ciclos = {"2024/2": r, "2025/1": r, "2025/2": r}
    m = sisdepen.montar(ciclos, {"RO": 1_500_000})
    ro = m["ufs"]["RO"]
    assert ro["por_vaga"] == 1.15 and ro["deficit"] == 20 and ro["por_100mil"] == 10.0
    assert ro["pct_provisorios"] == 16.7 and ro["presos_ano_antes"] == 150 and len(ro["serie"]) == 3


def test_gastos_publicos_le_funcoes_e_natureza_da_dca():
    from dadofacil.coletores import siconfi_gastos as g

    liq = "Despesas Liquidadas"
    ie = [
        {"coluna": liq, "conta": "Despesas Exceto Intraorçamentárias", "valor": 1000.4, "populacao": 50},
        {"coluna": liq, "conta": "10 - Saúde", "valor": 300},
        {"coluna": liq, "conta": "10.301 - Atenção Básica", "valor": 200},  # subfunção: não soma de novo
        {"coluna": liq, "conta": "12 - Educação", "valor": 400},
        {"coluna": "Despesas Empenhadas", "conta": "12 - Educação", "valor": 999},
        {"coluna": liq, "conta": "04 - Administração", "valor": 0},
    ]
    f = g.por_funcao(ie)
    assert f == {"total": 1000, "pop": 50, "funcoes": {"10": 300, "12": 400}}
    idd = [
        {"coluna": liq, "cod_conta": "DO3.1.00.00.00.00", "valor": 500},
        {"coluna": liq, "cod_conta": "DO4.4.00.00.00.00", "valor": 40},
        {"coluna": liq, "cod_conta": "DO3.2.00.00.00.00", "valor": 10},
        {"coluna": liq, "cod_conta": "DO4.6.00.00.00.00", "valor": 5},
    ]
    b = g.bloco({"ente": "Cidade", "populacao": 49}, ie, idd, [])
    assert b["funcoes"] == {"12": 400, "10": 300} and b["investimentos"] == 40 and b["divida"] == 15
    assert b["total_antes"] is None and g.bloco({"ente": "X"}, [], [], []) is None

    resultado = {
        11: {**b, "nome": "Rondônia", "uf": "RO", "esfera": "E", "capital": False},
        1100205: {**b, "nome": "Porto Velho", "uf": "RO", "esfera": "M", "capital": True},
    }
    arq = g.montar(resultado, 2025)
    assert set(arq) == {"gastos/resumo.json", "gastos/uf/RO.json"}
    assert arq["gastos/resumo.json"]["capitais"]["RO"]["nome"] == "Porto Velho"
    assert arq["gastos/uf/RO.json"]["municipios"][0]["codigo"] == 1100205


def test_pcd_le_tabelas_do_censo():
    from dadofacil.coletores import ibge_pcd

    def bloco(cats, valores):
        return {
            "classificacoes": [{"id": "x", "categoria": {c: ""}} for c in cats],
            "series": [{"localidade": {"id": k, "nome": n}, "serie": {"2022": v}} for k, n, v in valores],
        }

    resposta = [{"resultados": [
        bloco(["6794", "95253"], [("11", "Rondônia", "7.1"), ("1100205", "Porto Velho - RO", "7.4")]),
        bloco(["6794", "3302"], [("11", "Rondônia", "21.0"), ("1100205", "Porto Velho - RO", "-")]),
    ]}]  # fmt: skip
    lido = ibge_pcd.ler(resposta, {"95253": "pct", **ibge_pcd.IDADES})
    assert lido["11"] == {"nome": "Rondônia", "pct": 7.1, "pct_60": 21.0}
    assert lido["1100205"] == {"nome": "Porto Velho - RO", "pct": 7.4}

    lido["11"].update(pop=1_000_000, pcd=71_000)
    arq = ibge_pcd.montar_arquivos({**lido, "1": {"nome": "Brasil", "pct": 7.3}})
    assert arq["pcd/resumo.json"]["ufs"]["RO"] == {"pop": 1_000_000, "pcd": 71_000, "pct": 7.1, "pct_60": 21.0}
    assert arq["pcd/uf/RO.json"]["municipios"] == [{"codigo": "1100205", "nome": "Porto Velho", "pct": 7.4}]


def test_portos_le_antaq_e_resume(tmp_path):
    import zipfile

    from dadofacil.coletores import antaq_portos as ap

    atr = ["IDAtracacao;Porto Atracação;Complexo Portuário;Município;UF;SGUF;Data Desatracação;Ano;Mes"]
    car = [
        "IDCarga;IDAtracacao;CDMercadoria;Tipo Navegação;Sentido;VLPesoCargaBruta;FlagMCOperacaoCarga;FlagAutorizacao"
    ]
    n = 0
    for ano in (2018, 2019):
        for mes in range(1, 13):
            for porto, uf, nome_uf in (("Porto Velho", "RO", "Rondônia"), ("Santos", "SP", "São Paulo")):
                n += 1
                atr.append(f"{n};{porto};{porto};{porto};{nome_uf};{uf};15/{mes:02d}/{ano} 10:00:00;{ano};x")
                car.append(f"{n}0;{n};1201;Interior;Embarcados;1.000,5;1;S")
                car.append(f"{n}1;{n};2710;Longo Curso;Desembarcados;500;1;S")
                car.append(f"{n}2;{n};2710;Longo Curso;Desembarcados;999;0;S")  # não operada
    zip_ = tmp_path / "2019.zip"
    with zipfile.ZipFile(zip_, "w") as z:
        z.writestr("2019Atracacao.txt", "\n".join(atr).encode("latin-1"))
        z.writestr("2019Carga.txt", "\n".join(car))
        z.writestr("2019Carga_Conteinerizada.txt", "x")
    df = ap.processar_ano(2019, tmp_path, refazer=False)
    assert set(df["uf"]) == {"RO", "SP"} and df["t"].sum() == pytest.approx(48 * 1500.5)
    resumo, ufs = ap.montar(df)
    assert resumo["ate"] == "2019-12"
    ro = ufs["RO"]
    assert ro["total"] == round(12 * 1500.5) and ro["anterior"] == round(12 * 1500.5)
    assert ro["navegacao"]["interior"] == round(12 * 1000.5)
    assert ro["mercadorias"][0][0] == "Soja" and ro["portos"][0]["nome"] == "Porto Velho"
    assert ro["embarque"] == round(12 * 1000.5)
    assert ap.nome_mercadoria("3105") == "Adubos e fertilizantes"
    assert ap.nome_mercadoria("2799") == "Combustíveis e derivados de petróleo"
    with pytest.raises(ValueError, match="Colunas do arquivo"):
        ap.achar_colunas(["a", "b"], "carga")


def test_leitos_le_cnes_dos_dois_formatos():
    from dadofacil.coletores import cnes_leitos as cl

    novo = (
        '"COMP";"REGIAO";"UF";CO_IBGE;"MUNICIPIO";"MOTIVO_DESABILITACAO";"CNES";"NOME_ESTABELECIMENTO";'
        '"NATUREZA_JURIDICA";LEITOS_EXISTENTES;LEITOS_SUS;UTI_TOTAL_EXIST;UTI_TOTAL_SUS;UTI_ADULTO_EXIST;'
        "UTI_ADULTO_SUS;UTI_PEDIATRICO_EXIST;UTI_PEDIATRICO_SUS;UTI_NEONATAL_EXIST;UTI_NEONATAL_SUS\n"
        '"202609";"NORTE";"RO";"110020";"PORTO VELHO";;"1";"HOSPITAL DE BASE";"1023";'
        '"300";"300";"40";"40";"30";"30";"5";"5";"5";"5"\n'
        '"202610";"NORTE";"RO";"110020";"PORTO VELHO";;"1";"HOSPITAL DE BASE";"1023";'
        '"310";"310";"40";"40";"30";"30";"5";"5";"5";"5"\n'
        '"202610";"NORTE";"RO";"110020";"PORTO VELHO";;"2";"HOSPITAL PARTICULAR";"2062";'
        '"90";"0";"10";"0";"10";"0";"0";"0";"0";"0"\n'
    ).encode("latin-1")
    antigo = (
        '"COMP","REGIAO","UF","MUNICIPIO","MOTIVO DESABILITACAO","CNES","NOME ESTABELECIMENTO","LEITOS EXISTENTE",'
        '"LEITOS SUS","UTI TOTAL - EXIST","UTI TOTAL - SUS","UTI ADULTO - EXIST"\n'
        '"201901","NORTE","RO","PORTO VELHO","","1","HOSPITAL DE BASE",250,250,20,20,20\n'
    ).encode("latin-1")
    anos = {2019: cl.resumir_ano(cl.ler_csv(antigo)), 2026: cl.resumir_ano(cl.ler_csv(novo))}
    cidades = {"110020": ("1100205", "Porto Velho", "RO")}
    resumo, detalhe = cl.montar(anos, cidades, {"1100205": 400000})
    ro = resumo["ufs"]["RO"]
    assert resumo["ref"] == "2026-10" and ro["leitos"] == 400 and ro["leitos_sus"] == 310 and ro["uti"] == 50
    assert ro["por_mil"] == 1.0 and ro["uti_por_10mil"] == 1.25
    assert [s[0] for s in ro["serie"]] == ["2019-01", "2026-09", "2026-10"]
    pv = detalhe["RO"]["municipios"][0]
    assert pv["codigo"] == "1100205" and pv["hospitais"][0][0] == "Hospital de Base"
    assert pv["hospitais"][0][5] == "Público" and pv["hospitais"][1][5] == "Privado"
    assert ro["por_tipo"]["Público"] == {"leitos": 310, "uti": 40, "hospitais": 1} and ro["hospitais"] == 2
    assert ro["sus_por_mil"] == 0.78 and ro["municipios"] == {"total": 1, "com_leito": 1, "com_uti": 1}
    assert resumo["brasil"]["municipios"]["com_uti"] == 1


def test_prisoes_perfil_soma_idade_crimes_trabalho_e_obitos():
    from dadofacil.coletores import sisdepen

    c = sisdepen.COLUNAS
    # fmt: off
    cols = {
        "5.1 Quantidade de pessoas privadas de liberdade por faixa etária | 18 a 24 anos | Total": (30, 10),
        "5.1 Quantidade de pessoas privadas de liberdade por faixa etária | 25 a 29 anos | Total": (70, 0),
        "5.1 Quantidade de pessoas privadas de liberdade por faixa etária | Não informado | Total": (5, 0),
        "5.1 Quantidade de pessoas privadas de liberdade por faixa etária | Masculino | Total": (95, 10),
        "5.1 Quantidade de pessoas privadas de liberdade por faixa etária | Feminino | Total": (5, 0),
        "5.1 Quantidade de pessoas privadas de liberdade por faixa etária | Total": (105, 10),
        "5.2 Quantidade de pessoas privadas de liberdade por cor de pele/raça/etnia | Parda | Total": (60, 0),
        "5.6 Quantidade de pessoas privadas de liberdade por grau de instrução | Analfabeto | Total": (4, 0),
        "5.6 Quantidade de pessoas privadas de liberdade por grau de instrução | Alfabetizado (sem cursos regulares) | Total": (6, 0),  # noqa: E501
        "5.9 Faixa etária dos filhos que estão no estabelecimento (aplicável apenas para estabelecimentos com mulheres) | Quantidade de gestantes/parturientes": (2, 0),  # noqa: E501
        "5.14 Quantidade de incidências por tipo penal | GRUPO: CÓDIGO PENAL | Grupo: Crimes contra o patrimônio | Roubo qualificado (Art. 157, § 2°) | Total": (40, 0),  # noqa: E501
        "5.14 Quantidade de incidências por tipo penal | LEGISLAÇÃO ESPECÍFICA | Grupo: Drogas (Lei 6.368/76 e Lei 11.343/06) | Tráfico de drogas (Art. 12 da Lei 6.368/76 e Art. 33 da Lei 11.343/06) | Total": (50, 0),  # noqa: E501
        "6.1 Quantidade de pessoas privadas de liberdade em programas de laborterapia | Quantidade de pessoas em vagas disponibilizadas pela administração prisional como apoio ao próprio estabelecimento | Total": (20, 0),  # noqa: E501
        "6.3 Quantidade de pessoas privadas de liberdade em atividade educacional | Ensino Fundamental | Total": (15, 0),  # noqa: E501
        "6.4 Quantidade de pessoas trabalhando e estudando, simultaneamente | Pessoas que trabalham e estudam | Masculino": (3, 0),  # noqa: E501
        "6.8 Mortalidade no Sistema Prisional (total do período) | Óbitos naturais/ óbitos por motivos de saúde | Total": (1, 0),  # noqa: E501
        "6.8 Mortalidade no Sistema Prisional (total do período) | Óbitos criminais | Total": (1, 0),
    }
    # fmt: on
    cab = [c["tipo"], c["ambito"], c["uf"], *cols]
    linhas = [";".join(cab), ";".join(["Penitenciária", "Estadual", "RO", *(str(v[0]) for v in cols.values())]),
              ";".join(["Prisão domiciliar", "Estadual", "RO", *(str(v[1]) for v in cols.values())])]  # fmt: skip
    perfis = sisdepen.resumir_perfis(sisdepen.ler_perfil("\n".join(linhas).encode("utf-8")))
    ro = perfis["RO"]
    assert ro["idade"] == [["18 a 24 anos", 30], ["25 a 29 anos", 70]] and ro["sexo"] == {"homens": 95, "mulheres": 5}
    assert ro["instrucao"] == [["Sem estudo ou só alfabetizado", 10]] and ro["raca"] == [["Parda", 60]]
    assert ro["crimes"][0] == ["Tráfico de drogas", 50] and ro["grupos_crime"][1][0] == "Crimes contra o patrimônio"
    assert ro["trabalho"] == 20 and ro["estudo"] == 15 and ro["trabalha_e_estuda"] == 3
    assert ro["mulheres"]["gestantes"] == 2 and ro["obitos"]["total"] == 2 and ro["incidencias"] == 90


def test_lgbt_conta_denuncias_sem_repetir_linhas():
    from dadofacil.coletores import disque100_lgbt as d

    cab = (
        "hash;Data_de_cadastro;UF;Grupo_vulnerável;Orientação_sexual_da_vítima;Cenário_da_violação;"
        "Relação_vítima_suspeito"
    )
    linhas = [
        cab,
        "a;2025-03-01 10:00:00;RO;VIOLÊNCIA CONTRA POPULAÇÃO LGBTQIA+;HOMOSSEXUAL.GAY;CASA DA VÍTIMA;PAI",
        "a;2025-03-01 10:00:00;RO;VIOLÊNCIA CONTRA POPULAÇÃO LGBTQIA+;HOMOSSEXUAL.GAY;CASA DA VÍTIMA;MÃE",
        "b;2025-04-02 10:00:00;RO;VIOLÊNCIA CONTRA POPULAÇÃO LGBTQIA+;PESSOA TRANS.TRANSGÊNERO;VIA PÚBLICA;NULL",
        "c;2025-04-02 10:00:00;SP;VIOLÊNCIA CONTRA A MULHER;NÃO;CASA DA VÍTIMA;PAI",
        "d;2025-04-03 10:00:00;XX;VIOLÊNCIA CONTRA POPULAÇÃO LGBTQIA+;BISSEXUAL;CASA DA VÍTIMA;PAI",
    ]
    r = d.resumir_linhas(linhas)
    dados = d.montar([r, r], {"RO": 100_000})
    ro = dados["ufs"]["RO"]
    assert dados["ate"] == "2025-04" and ro["denuncias_12m"] == 2 and ro["por_100mil"] == 2.0
    assert ro["serie"] == [["2025-03", 1], ["2025-04", 1]] and "SP" not in dados["ufs"]
    assert ro["orientacao"] == [["Gay", 1], ["Pessoa trans", 1]] or ro["orientacao"] == [
        ["Pessoa trans", 1],
        ["Gay", 1],
    ]
    assert dict(ro["relacao"]) == {"Pai": 1, "Mãe": 1}
    # um arquivo de fora deixa um buraco: o período para nele
    buraco = [cab, linhas[1].replace("2025-03", "2024-11"), linhas[3]]
    p = d.montar([d.resumir_linhas(buraco)], {})
    assert p["de"] == "2025-04" and p["meses"] == 1
    assert d.links('<a href="/mdh/pt-br/acesso-a-informacao/dados-abertos/disque100/primeiro-semestre-2024">x</a>') == [
        "https://www.gov.br/mdh/pt-br/acesso-a-informacao/dados-abertos/disque100/primeiro-semestre-2024"
    ]


def test_educacao_censo_escolar_e_ideb():
    import zipfile

    from dadofacil.coletores import inep_educacao as ie

    esc = (
        "CO_ENTIDADE;SG_UF;CO_MUNICIPIO;NO_MUNICIPIO;TP_DEPENDENCIA;TP_LOCALIZACAO;TP_SITUACAO_FUNCIONAMENTO;"
        "IN_INTERNET;IN_BIBLIOTECA;IN_BIBLIOTECA_SALA_LEITURA;IN_ACESSIBILIDADE_INEXISTENTE\n"
        "1;RO;1100205;Porto Velho;3;1;1;1;0;1;0\n"
        "2;RO;1100205;Porto Velho;2;2;1;0;0;0;1\n"
        "3;RO;1100205;Porto Velho;4;1;1;1;1;0;0\n"
        "4;RO;1100205;Porto Velho;3;1;2;1;1;1;0\n"  # paralisada: fica de fora
    )
    mat = "CO_ENTIDADE;QT_MAT_BAS;QT_MAT_INF;QT_MAT_MED\n1;300;100;0\n2;500;0;200\n3;100;20;10\n"
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        z.writestr("m/dados/Tabela_Escola_2025_V2.csv", esc.encode("latin-1"))
        z.writestr("m/dados/Tabela_Matricula_2025_V2.csv", mat)
    with zipfile.ZipFile(buf) as z:
        escolas = ie.ler_censo(z)
    assert len(escolas) == 3
    b = ie._bloco_censo(escolas)
    assert b["escolas"] == 3 and b["por_rede"]["municipal"] == 1 and b["rurais"] == 1 and b["publicas"] == 2
    assert b["matriculas"] == {"total": 900, "infantil": 120, "medio": 210} and b["matriculas_publicas"] == 800
    assert b["estrutura_publicas"] == {"internet": 50.0, "biblioteca": 50.0, "acessibilidade": 50.0}

    nan = float("nan")
    mun = pd.DataFrame([
        ["Ministério da Educação", nan, nan, nan, nan, nan],
        ["Sigla da UF", "Código do Município", "Nome do Município", "Rede",
         "IDEB\n2023\n(N x P)", "IDEB\n2025\n(N x P)"],
        [nan, nan, nan, nan, nan, nan],
        [nan, nan, nan, nan, nan, nan],
        ["RO", 1100205, "Porto Velho", "Estadual", 4.1, 4.4],
        ["RO", 1100205, "Porto Velho", "Pública", 4.0, 4.3],
        ["RO", 1100015, "Alta Floresta", "Municipal", "-", 5.2],
    ])  # fmt: skip
    r = ie.ler_ideb_municipios(mun)
    assert r["1100205"] == {"ano": 2025, "ideb": 4.3, "anterior": 4.0, "ano_anterior": 2023, "rede": "publica"}
    assert r["1100015"]["ideb"] == 5.2 and r["1100015"]["anterior"] is None
    ufs = pd.DataFrame([
        ["Região/\nUnidade da Federação", "Rede", "IDEB\n2023\n(N x P)", "IDEB\n2025\n(N x P)"],
        [nan, nan, nan, nan],
        [nan, nan, nan, nan],
        ["Rondônia", "Total", 5.5, 5.7],
        [nan, "Pública", 5.3, 5.5],
        ["R. G. do Sul", "Total", 5.9, 6.0],
        ["Brasil", "Total", 6.0, 6.1],
    ])  # fmt: skip
    u = ie.ler_ideb_ufs(ufs)
    assert u["RO"] == {"ano": 2025, "ano_anterior": 2023, "total": 5.7, "anterior_total": 5.5, "publica": 5.5,
                       "anterior_publica": 5.3}  # fmt: skip
    assert u["RS"]["total"] == 6.0 and u["BR"]["total"] == 6.1
    html = "x https://download.inep.gov.br/dados_abertos/microdados_censo_escolar_2024.zip y https://download.inep.gov.br/dados_abertos/microdados_censo_escolar_2025_.zip"
    assert ie.link_censo(html) == (
        2025,
        "https://download.inep.gov.br/dados_abertos/microdados_censo_escolar_2025_.zip",
    )


def test_serie_cache_baixa_so_os_dias_novos(tmp_path):
    from datetime import date

    import pandas as pd

    from dadofacil import serie_cache

    pedidos = []

    def baixar(inicio, fim):
        pedidos.append((inicio, fim))
        dias = pd.date_range(inicio, fim).strftime("%Y-%m-%d")
        return pd.DataFrame({"data": dias, "v": 2.0})

    arquivo = tmp_path / "x" / "1100205.csv"
    df = serie_cache.atualizar(arquivo, date(2026, 1, 1), date(2026, 1, 31), baixar)
    assert len(df) == 31 and pedidos[-1] == (date(2026, 1, 1), date(2026, 1, 31))
    df = serie_cache.atualizar(arquivo, date(2026, 1, 10), date(2026, 2, 5), baixar)
    assert pedidos[-1] == (date(2026, 1, 24), date(2026, 2, 5))  # refaz os últimos 7 dias guardados
    assert df["data"].min() == "2026-01-10" and df["data"].max() == "2026-02-05" and df["data"].is_unique
    serie_cache.atualizar(arquivo, date(2026, 1, 10), date(2026, 1, 20), baixar)  # nada novo: não pede
    assert len(pedidos) == 2


# ------------------------------------------------------------------------------------------
# Segurança pública (Sinesp VDE)
# ------------------------------------------------------------------------------------------


def _xlsx_vde(linhas: list[list]) -> bytes:
    import io
    import zipfile
    from xml.sax.saxutils import escape

    def celula(col: str, n: int, v) -> str:
        if v is None:
            return ""
        if isinstance(v, (int, float)):
            return f'<c r="{col}{n}"><v>{v}</v></c>'
        return f'<c r="{col}{n}" t="inlineStr"><is><t>{escape(str(v))}</t></is></c>'

    cab = ["uf", "municipio", "evento", "data_referencia", "agente", "arma", "faixa_etaria", "feminino",
           "masculino", "nao_informado", "total_vitima", "total", "total_peso", "abrangencia"]  # fmt: skip
    cols = "ABCDEFGHIJKLMN"
    rows = "".join(
        f'<row r="{n}">' + "".join(celula(cols[i], n, v) for i, v in enumerate(linha)) + "</row>"
        for n, linha in enumerate([cab, *linhas], start=1)
    )
    xml = (
        '<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/'
        f'spreadsheetml/2006/main"><sheetData>{rows}</sheetData></worksheet>'
    )
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        z.writestr("xl/worksheets/sheet1.xml", xml)
    return buf.getvalue()


def test_seguranca_le_planilha_e_monta():
    from dadofacil.coletores import seguranca_publica as sp

    def linha(uf, mun, evento, serial, vitimas=None, total=None, abr="Estadual"):
        return [uf, mun, evento, serial, None, None, None, None, None, None, vitimas, total, None, abr]

    # 46023 = 2026-01-01; 45658 = 2025-01-01
    linhas = [
        linha("RO", "PORTO VELHO", "Homicídio doloso", 46023, vitimas=10),
        linha("RO", "PORTO VELHO", "Homicídio doloso", 45658, vitimas=7),
        linha("RO", "JI-PARANÁ", "Homicídio doloso", 46023, vitimas=2),
        linha("RO", "PORTO VELHO", "Morte no trânsito ou em decorrência dele (exceto homicídio doloso)", 46023, 3),
        linha("RO", "PORTO VELHO", "Mortes no trânsito", 46023, vitimas=5, abr="Polícia Rodoviária Federal"),
        linha("RO", "NÃO INFORMADO", "Roubo de veículo", 46023, total=40),
        linha("RO", "NÃO INFORMADO", "Suicídio", 46023, vitimas=9),
        linha("RO", "CIDADE INVENTADA", "Homicídio doloso", 46023, vitimas=1),
        linha("RN", "AÇU", "Homicídio doloso", 46023, vitimas=4),
        linha("RO", "PORTO VELHO", "Homicídio doloso", 46054, vitimas=0),  # fevereiro ainda não lançado
    ]
    df = sp.ler_planilha(_xlsx_vde(linhas))
    assert set(df["chave"]) == {"homicidio", "transito", "roubo_veiculo"}  # sem suicídio e sem a PRF
    assert df[(df["chave"] == "transito")]["valor"].sum() == 3
    assert sp._data("46023") == "2026-01" and sp._data("2025-03-01") == "2025-03"

    cidades = {
        "110020": ("1100205", "Porto Velho", "RO"),
        "110012": ("1100122", "Ji-Paraná", "RO"),
        "240020": ("2400208", "Assú", "RN"),
    }
    resumo, detalhe, faltando = sp.montar(df, cidades, {"1100205": 460000, "1100122": 124000})
    assert resumo["ate"] == "2026-01" and resumo["ano_fechado"] == 2025
    ro = resumo["ufs"]["RO"]
    assert ro["ultimos12"]["homicidio"] == 13 and ro["anteriores12"]["homicidio"] == 7
    assert ro["anual"]["homicidio"] == [[2025, 7]]
    assert ro["ultimos12"]["roubo_veiculo"] == 40
    pv = next(m for m in detalhe["RO"]["municipios"] if m["codigo"] == "1100205")
    assert pv["homicidio"] == 10 and pv["transito"] == 3 and pv["taxa_homicidio"] == round(1e6 / 460000, 1)
    assert faltando == ["RO: CIDADE INVENTADA"]  # "AÇU" vira Assú pelo apelido
    assert detalhe["RN"]["municipios"][0]["homicidio"] == 4


def test_entorno_linha_e_arquivos(monkeypatch):
    from dadofacil.coletores import ibge_entorno as ie

    monkeypatch.setattr(ie, "_ufs", lambda: {"11": "RO"})
    locais = {
        "1": {"nome": "Brasil", "moradores": 174162485, "calcada": 84.05, "arvores_0": 33.73,
              "arvores_1_2": 20.45, "arvores_3_4": 13.48, "arvores_5": 32.06},  # fmt: skip
        "11": {"nome": "Rondônia", "moradores": 1223859, "calcada": 70.0},
        "1100205": {"nome": "Porto Velho - RO", "moradores": 419325, "arvores_1_2": 28.56, "arvores_3_4": 14.84,
                    "arvores_5": 21.46},  # fmt: skip
        "1100015": {"nome": "Alta Floresta D'Oeste - RO"},  # sem moradores na pesquisa: fica de fora
    }
    arq = ie.montar_arquivos(locais)
    assert arq["entorno/resumo.json"]["brasil"]["arvores_1"] == 66.0
    assert "arvores_1" not in arq["entorno/resumo.json"]["ufs"]["RO"]
    (pv,) = arq["entorno/uf/RO.json"]["municipios"]
    assert pv["nome"] == "Porto Velho" and pv["arvores_1"] == 64.9 and pv["moradores"] == 419325


def test_solar_le_e_monta():
    import io
    import zipfile

    from dadofacil.coletores import aneel_solar as so

    cab = ";".join(f'"{c}"' for c in so.COLUNAS)
    def lin(uf, cod, nome, classe, tipo, data, ucs, kw):  # noqa: E306
        return ";".join(f'"{v}"' for v in ["2026-12-13", uf, cod, nome, classe, tipo, data, ucs, kw])

    csv = "\n".join([
        cab,
        lin("RO", "1100205", "Porto Velho", "Residencial", "UFV", "2024-05-10", "1", "5,50"),
        lin("RO", "1100205", "Porto Velho", "Comercial", "UFV", "2026-11-02", "3", "1.200,00"),
        lin("RO", "1100205", "Porto Velho", "Residencial", "UTE", "2024-05-10", "1", "100,00"),
        lin("RO", "1100122", "Ji-Paraná", "Poder Público", "UFV", "2025-01-20", "", "10,00"),
    ])  # fmt: skip
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        z.writestr("empreendimento-geracao-distribuida.csv", csv.encode("utf-8"))
    df = so.ler(buf.getvalue())
    assert len(df) == 3 and df["kw"].sum() == 1215.5 and df["ucs"].sum() == 5
    resumo, detalhe = so.montar(df, {"1100205": 460000, "1100122": 124000})
    ro = resumo["ufs"]["RO"]
    assert ro["sistemas"] == 3 and ro["mw"] == 1.2 and ro["ultimos12"] == 1  # dez/2025 a nov/2026
    assert ro["classes"]["outros"] == [1, 0.0] and ro["por_ano"] == [[2024, 1, 0.0], [2025, 1, 0.0]]
    pv = next(m for m in detalhe["RO"]["municipios"] if m["codigo"] == "1100205")
    assert pv["sistemas"] == 2 and pv["residencial"] == 1 and pv["kw"] == 1205.5


def test_anatel_zip_remoto_e_resumo(monkeypatch):
    import io
    import zipfile

    from dadofacil.coletores import anatel_internet as an

    fixa = "\n".join([
        "Ano;Mês;Grupo Econômico;Empresa;CNPJ;Porte da Prestadora;UF;Município;Código IBGE Município;"
        "Faixa de Velocidade;Velocidade;Tecnologia;Meio de Acesso;Tipo de Pessoa;Tipo de Produto;Acessos",
        "2026;9;G;VELHA;1;P;RO;Porto Velho;1100205;> 34Mbps;100;FTTH;Fibra;PF;INTERNET;999",
        "2026;10;G;NET RO;1;P;RO;Porto Velho;1100205;> 34Mbps;100;FTTH;Fibra;PF;INTERNET;60",
        "2026;10;G;OUTRA;1;P;RO;Porto Velho;1100205;2Mbps a 12Mbps;10;ADSL2;Cabo;PF;INTERNET;40",
        "2026;10;G;NET RO;1;P;RO;Ji-Paraná;1100122;> 34Mbps;100;Cable Modem;Cabo;PF;INTERNET;1.000",
    ])  # fmt: skip
    dens = "\n".join([
        "Ano;Mês;UF;Município;Código IBGE;Densidade;Nível Geográfico Densidade",
        "2026;10;Brasil;Brasil;0000000;26,66;Brasil",
        "2026;9;Brasil;Brasil;0000000;27,44;Brasil",
        "2026;10;RO;Rondônia;11;20,1;UF",
        "2014;10;RO;Rondônia;11;5,0;UF",
    ])  # fmt: skip
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("Acessos_Banda_Larga_Fixa_2026.csv", fixa)
        z.writestr("Densidade_Banda_Larga_Fixa.csv", dens + "\r\n")
    dados = buf.getvalue()

    class Resp(io.BytesIO):
        headers: dict = {}

        def __enter__(self):
            return self

        def __exit__(self, *a):
            return False

    def pedir(url, inicio=None, fim=None):
        r = Resp(dados[inicio : (None if fim is None else fim + 1)])
        r.headers = {"Content-Range": f"bytes {inicio}-{fim}/{len(dados)}"}
        return r

    monkeypatch.setattr(an, "_pedir", pedir)
    idx = an.indice_zip("x")
    mes, mun = an.resumir_acessos(an.linhas_remotas("x", idx["Acessos_Banda_Larga_Fixa_2026.csv"]))
    assert mes == "2026-10" and mun["1100205"]["acessos"] == 100 and mun["1100122"]["acessos"] == 1000
    dens_s = an.resumir_densidade(an.linhas_remotas("x", idx["Densidade_Banda_Larga_Fixa.csv"]))
    assert dens_s == {"BR": [["2026-09", 27.4], ["2026-10", 26.7]], "RO": [["2026-10", 20.1]]}
    resumo, detalhe = an.montar(mes, mun, dens_s, {"BR": [["2026-10", 103.2]]}, {"1100205": 460000})
    pv = next(m for m in detalhe["RO"]["municipios"] if m["codigo"] == "1100205")
    assert pv["fibra"] == 60.0 and pv["rapida"] == 60.0 and pv["empresas"] == 2
    assert pv["principais"][0] == ["Net Ro", 60.0] and pv["por100"] == round(100 * 100 / 460000, 1)
    assert resumo["brasil"]["acessos"] == 1100 and resumo["brasil"]["celular_por100"] == 103.2


def test_bolsa_familia_mes_publicado_e_contas():
    import datetime as dt

    from dadofacil.coletores import mds_bolsa_familia as bf

    assert bf._meses(dt.date(2026, 2, 10), 3) == ["202512", "202601", "202602"]
    censo = {"110020": ("1100205", "Porto Velho", "RO"), "110012": ("1100122", "Ji-Paraná", "RO")}
    pop = {"1100205": 460000, "1100122": 124000}
    F, P, V = bf.FAMILIAS, bf.PESSOAS, bf.VALOR

    def doc(cod, mes, f, p, v):
        return {"codigo_ibge": cod, "anomes_s": mes, F: f, P: p, V: v}

    docs = [
        doc("110020", "202510", 40000, 120000, 26_000_000.0),
        doc("110012", "202510", 9000, 25000, 5_900_000.0),
        doc("110020", "202410", 32000, 100000, 21_000_000.0),
        doc("110012", "202410", 10000, 30000, 6_500_000.0),
        doc("110020", "202511", 0, 0, 0),  # mês ainda não publicado: a API devolve zero
        doc("110012", "202511", 0, 0, 0),
        doc("999999", "202510", 1, 1, 1.0),  # código sem par no Censo
    ]
    resumo, detalhe, sem_par = bf.montar(docs, censo, pop)
    assert resumo["mes"] == "2025-10" and sem_par == ["999999"]
    pv = next(m for m in detalhe["RO"]["municipios"] if m["codigo"] == "1100205")
    assert pv["familias"] == 40000 and pv["medio"] == 650.0 and pv["variacao12"] == 25.0
    assert pv["por100"] == round(100 * 120000 / 460000, 1)
    ro = resumo["ufs"]["RO"]
    assert ro["familias"] == 49000 and ro["variacao12"] == round(100 * (49000 - 42000) / 42000, 1)
    assert resumo["brasil"]["serie"] == [["2024-10", 42000, 27_500_000.0], ["2025-10", 49000, 31_900_000.0]]
    assert [m["nome"] for m in detalhe["RO"]["municipios"]] == ["Ji-Paraná", "Porto Velho"]


def test_vacinacao_grupos_codigos_e_idades():
    from dadofacil.coletores import pni_vacinacao as pv

    g = lambda nome, sigla="": pv.NOMES_GRUPOS[pv.grupo_da_vacina(nome, sigla)]  # noqa: E731
    assert g("Vacina covid-19 - Pfizer") == "Covid-19"
    assert g("Influenza Trivalente") == "Gripe (influenza)"
    assert g("Tetra Viral (SCR + Varicela)") == "Sarampo, caxumba e rubéola"
    assert g("Varicela") == "Catapora (varicela)"
    assert g("Hexavalente (DTPa-VIP-Hib-HepB)") == "Difteria, tétano e coqueluche"
    assert g("Hepatite B") == "Hepatite B" and g("Hepatite A") == "Hepatite A"
    assert g("Imunoglobulina antitetânica") == pv.OUTRAS
    assert pv.codigo6("110020.0") == "110020" and pv.codigo6("1100205") == "110020"
    assert pv.codigo6("") is None and pv.codigo6("999999") is None
    assert [pv.faixa_da_idade(x) for x in ("0", "4", "5", "19", "20", "59", "60", "x")] == [0, 0, 1, 1, 2, 2, 3, None]
    import datetime as dt

    assert pv.meses_recentes(dt.date(2026, 2, 10), 3) == [(2026, 1), (2025, 12), (2025, 11)]


def test_vacinacao_agrega_csv_e_monta():
    import io
    import zipfile

    from dadofacil.coletores import pni_vacinacao as pv

    csv_txt = (
        "co_documento;dt_vacina;ds_vacina;sg_vacina;nu_idade_paciente;co_municipio_paciente;st_documento\n"
        "a;2025-01-02;Influenza Trivalente;INF;70;110020;final\n"
        "b;2025-01-03;Vacina covid-19 - Pfizer;COV;30;1100205;final\n"
        "c;2025-01-03;Hepatite B;HB;0;110012.0;final\n"
        "d;2025-01-03;Hepatite B;HB;0;;final\n"
        "e;2025-01-03;Hepatite B;HB;0;110020;entered-in-error\n"
    )
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        z.writestr("vacinacao_jan_2025.csv", csv_txt.encode("latin-1"))
    import tempfile
    from pathlib import Path

    with tempfile.TemporaryDirectory() as tmp:
        arq = Path(tmp) / "m.zip"
        arq.write_bytes(buf.getvalue())
        cab, leitor = pv.linhas_do_zip(arq)
        d = pv.agregar(cab, leitor)
    assert d["linhas"] == 5 and d["sem_municipio"] == 1 and d["status_fora"] == {"entered-in-error": 1}
    pvh = d["municipios"]["110020"]
    assert pvh[0] == 2 and pvh[1:5] == [0, 0, 1, 1]

    censo = {"110020": ("1100205", "Porto Velho", "RO"), "110012": ("1100122", "Ji-Paraná", "RO")}
    pop = {"1100205": 400, "1100122": 100}
    resumo, detalhe, sem_par = pv.montar([d | {"mes": "2025-01"}, d | {"mes": "2025-02"}], censo, pop)
    assert resumo["de"] == "2025-01" and resumo["ate"] == "2025-02" and resumo["meses"] == 2
    assert resumo["brasil"]["doses"] == 6 and resumo["brasil"]["por100"] == round(100 * 6 / 500, 1)
    assert resumo["ufs"]["RO"]["serie"] == [["2025-01", 3], ["2025-02", 3]]
    mpvh = next(m for m in detalhe["RO"]["municipios"] if m["codigo"] == "1100205")
    assert mpvh["doses"] == 4 and mpvh["por100"] == 1.0
    assert dict(mpvh["vacinas"]) == {"Covid-19": 2, "Gripe (influenza)": 2}
    assert [m["nome"] for m in detalhe["RO"]["municipios"]] == ["Ji-Paraná", "Porto Velho"] and not sem_par


def test_vacinacao_siglas_e_apagados():
    from dadofacil.coletores import pni_vacinacao as pv

    g = lambda sigla: pv.NOMES_GRUPOS[pv.grupo_da_vacina("", sigla)]  # noqa: E731
    assert g("SCR") == "Sarampo, caxumba e rubéola" and g("VORH") == "Rotavírus" and g("FA") == "Febre amarela"
    assert g("HB") == "Hepatite B" and g("HA") == "Hepatite A" and g("VPC13") == "Pneumonia (pneumocócica)"
    assert g("dTpa") == "Difteria, tétano e coqueluche" and g("INF3") == "Gripe (influenza)"
    cab = ["co_municipio_paciente", "sg_imunobiologico", "nu_idade_paciente", "st_documento", "dt_deletado_rnds"]
    linhas = [["110020", "HB", "0", "final", ""], ["110020", "HB", "0", "final", "2026-11-03"]]
    d = pv.agregar(cab, iter(linhas))
    assert d["municipios"]["110020"][0] == 1 and d["apagados"] == 1


def test_vacinacao_nomes_de_2026():
    from dadofacil.coletores import pni_vacinacao as pv

    g = lambda nome, sigla: pv.NOMES_GRUPOS[pv.grupo_da_vacina(nome, sigla)]  # noqa: E731
    penta = "vacina adsorvida difteria, tétano, pertussis, hepatite B e Haemophilus influenzae B (conjugada)"
    assert g(penta, "Penta") == "Difteria, tétano e coqueluche"
    assert g("vacina Haemophilus influenza B (conjugada)", "Hib") == "Hib (Haemophilus influenzae b)"
    assert g("vacina influenza trivalente (fragmentada, inativada)", "INF3") == "Gripe (influenza)"
    assert g("vacina herpes-zóster (recombinante)", "VHZR") == "Herpes-zóster (cobreiro)"
    assert g("vacina varíola símia (atenuada)", "VVS") == "Mpox (varíola símia)"
    assert g("nirsevimabe 0,5ml", "NIRSEVIMABE 0,5ml") == pv.OUTRAS
    assert g("vacina adsorvida hepatite A (inativada)", "HAinf") == "Hepatite A"


def _planilha_ips() -> pd.DataFrame:
    from dadofacil.coletores import ips_brasil as ib

    nomes_c = [c["nome"] for d in ib.ESTRUTURA for c in d["componentes"]]
    cab = ["Código IBGE", "Município", "UF", "Índice de Progresso Social", "ÁREA km²",
           "Necessidades Humanas Básicas", "Fundamentos do Bem-estar", "Oportunidades", *nomes_c]  # fmt: skip
    linhas = [
        ["1100205", "Porto Velho (RO)", "RO", "60,00", "34.090,95", "70,00", "60,00", "50,00", *["55,5"] * 12],
        ["1100122.0", "Ji-Paraná (RO)", "RO", 62.0, 6896.6, 72.0, 64.0, 50.0, *[60.0] * 11, "-"],
        ["5200050", "Abadia de Goiás (GO)", "GO", "60,24", "143,40", "69,00", "68,96", "42,76", *["50,00"] * 12],
        ["9999999", "Fora do Censo", "XX", "50", "1", "50", "50", "50", *["50"] * 12],
    ]
    return pd.DataFrame([["IPS Brasil 2026", *[None] * (len(cab) - 1)], cab, *linhas])


def test_ips_acha_colunas_e_converte_notas():
    from dadofacil.coletores import ips_brasil as ib

    t = ib.achar_tabela(_planilha_ips())
    assert t is not None and {"codigo", "ips", "dim_nhb", "dim_fbe", "dim_oportunidades"} <= set(t.columns)
    assert all(c in t.columns for c in ib.COMPONENTES) and len(t) == 4
    assert ib.nota("60,24") == 60.24 and ib.nota(62.0) == 62.0 and ib.nota("-") is None and ib.nota("1.011,65") is None
    assert ib.codigo6("1100122.0") == "110012" and ib.codigo6("") is None
    # também aceita os códigos de coluna do site do IPS
    cod = pd.DataFrame([["municipality_id", "ips_overall", *ib.DIMENSOES], ["1100205", "60", "1", "2", "3"]])
    assert list(ib.achar_tabela(cod).columns) == ["codigo", "ips", *ib.DIMENSOES]
    # csv do site (separador ; e vírgula decimal)
    csv_txt = "Código IBGE;Índice de Progresso Social;Necessidades Humanas Básicas;"
    csv_txt += "Fundamentos do Bem-estar;Oportunidades\n"
    csv_txt += "1100205;60,5;70;60;50\n"
    t2 = ib.ler(csv_txt.encode(), "ips.csv")
    assert ib.nota(t2.iloc[0]["ips"]) == 60.5


def test_ips_monta_medias_sem_ranking():
    from dadofacil.coletores import ips_brasil as ib

    censo = {"110020": ("1100205", "Porto Velho", "RO"), "110012": ("1100122", "Ji-Paraná", "RO"),
             "520005": ("5200050", "Abadia de Goiás", "GO")}  # fmt: skip
    resumo, detalhe, sem_par = ib.montar(ib.achar_tabela(_planilha_ips()), censo)
    assert sem_par == ["999999"] and resumo["edicao"] == ib.EDICAO
    ro = resumo["ufs"]["RO"]
    assert ro["municipios"] == 2 and ro["ips"] == 61.0 and ro["d"] == [71.0, 62.0, 50.0]
    assert ro["c"][0] == round((55.5 + 60) / 2, 2) and ro["c"][-1] == 55.5  # "-" fica fora da média
    assert resumo["brasil"]["municipios"] == 3 and resumo["brasil"]["ips"] == round((60 + 62 + 60.24) / 3, 2)
    # ordem alfabética, nunca pela nota
    assert [m["nome"] for m in detalhe["RO"]["municipios"]] == ["Ji-Paraná", "Porto Velho"]
    ji = detalhe["RO"]["municipios"][0]
    assert ji["codigo"] == "1100122" and len(ji["c"]) == 12 and ji["c"][-1] is None
    assert sum(len(c["indicadores"]) for d in resumo["estrutura"] for c in d["componentes"]) == 57


def test_ips_planilha_sem_codigo_acha_pelo_nome():
    from dadofacil.coletores import ips_brasil as ib

    cab = ["Município", "UF", "Índice de Progresso Social", "Necessidades Humanas Básicas",
           "Fundamentos do Bem-estar", "Oportunidades", "Moradia"]  # fmt: skip
    bruto = pd.DataFrame([cab, ["Alta Floresta D'Oeste", "RO", "58.10", "70", "55", "49", "80.5"],
                          ["Porto Velho", "RO", "60.00", "70", "60", "50", "2026-08-10 00:00:00"],
                          ["Cidade Nova Demais", "RO", "50", "50", "50", "50", "50"]])  # fmt: skip
    t = ib.achar_tabela(bruto)
    assert t is not None and "codigo" not in t.columns and {"municipio", "uf", "comp_mor"} <= set(t.columns)
    censo = {"110001": ("1100015", "Alta Floresta D Oeste", "RO"), "110020": ("1100205", "Porto Velho", "RO")}
    resumo, detalhe, sem_par = ib.montar(t, censo)
    assert sem_par == ["Cidade Nova Demais (RO)"]
    ms = {m["codigo"]: m for m in detalhe["RO"]["municipios"]}
    assert ms["1100015"]["ips"] == 58.1 and ms["1100205"]["c"][ib.COMPONENTES.index("comp_mor")] is None


def test_ips_nomes_diferentes_do_censo():
    from dadofacil.coletores import ips_brasil as ib

    cab = ["Município", "UF", "Índice de Progresso Social", "Necessidades Humanas Básicas",
           "Fundamentos do Bem-estar", "Oportunidades"]  # fmt: skip
    bruto = pd.DataFrame([cab, ["Açu", "RN", "55", "60", "55", "50"], ["São Luiz", "RR", "52", "58", "50", "48"]])
    censo = {"240100": ("2401008", "Assú", "RN"), "140060": ("1400605", "São Luiz do Anauá", "RR")}
    _resumo, detalhe, sem_par = ib.montar(ib.achar_tabela(bruto), censo)
    assert not sem_par and detalhe["RR"]["municipios"][0]["nome"] == "São Luiz do Anauá"


def _resposta_bm(registros: list[tuple[str, str, float | None]], indicador: str = "SP.POP.TOTL") -> list:
    """Imita a resposta da API do Banco Mundial: [metadados, registros]."""
    meta = {"page": 1, "pages": 1, "per_page": 20000, "total": len(registros), "lastupdated": "2026-12-03"}
    return [meta, [{"indicator": {"id": indicador, "value": "x"}, "country": {"id": iso3[:2], "value": iso3},
                    "countryiso3code": iso3, "date": ano, "value": v, "unit": "", "obs_status": "", "decimal": 0}
                   for iso3, ano, v in registros]]  # fmt: skip


def test_banco_mundial_le_paises_e_series():
    from dadofacil.coletores import banco_mundial as bm

    lista = [
        {"id": "BRA", "iso2Code": "BR", "name": "Brazil", "region": {"id": "LCN", "value": "Latin America"}},
        {"id": "USA", "iso2Code": "US", "name": "United States", "region": {"id": "NAC", "value": "North America"}},
        {"id": "WLD", "iso2Code": "1W", "name": "World", "region": {"id": "NA", "value": "Aggregates"}},
        {"id": "ZZZ", "iso2Code": "ZQ", "name": "Somewhere", "region": {"id": "SAS", "value": "South Asia"}},
    ]
    paises = bm.ler_paises(lista)
    assert set(paises) == {"BRA", "USA", "ZZZ"}  # agregado fica de fora
    assert paises["USA"]["nome"] == "Estados Unidos" and paises["ZZZ"]["nome"] == "Somewhere"
    _, itens = bm.registros(_resposta_bm([("BRA", "2024", 211.04), ("BRA", "2023", 210.1), ("BRA", "2025", None),
                                          ("WLD", "2024", 8100.0), ("", "2024", 1.0),
                                          ("BRA", "1999", 170.0)]))  # fmt: skip
    s = bm.ler_serie(itens, casas=1)
    assert s["BRA"] == [[2023, 210.1], [2024, 211.04]] and s["WLD"] == [[2024, 8100.0]] and "" not in s
    assert bm.ler_serie(itens, casas=0)["BRA"][-1] == [2024, 211]
    with pytest.raises(ValueError):
        bm.registros([{"message": [{"id": "120", "key": "Invalid value"}]}])


def test_banco_mundial_monta_sem_ranking():
    from dadofacil.coletores import banco_mundial as bm

    paises = {"BRA": {"iso2": "BR", "nome": "Brasil"}, "USA": {"iso2": "US", "nome": "Estados Unidos"},
              "AUT": {"iso2": "AT", "nome": "Áustria"}, "XXX": {"iso2": "", "nome": "Sem dado"}}  # fmt: skip
    series = {
        "populacao": {"BRA": [[2023, 210], [2024, 211]], "USA": [[2024, 340]], "AUT": [[2022, 9]],
                      "WLD": [[2024, 8100]]},  # fmt: skip
        "expectativa": {"BRA": [[2023, 75.8]], "USA": [[2023, 78.4]], "LCN": [[2023, 75.1]]},
    }
    resumo, por_pais = bm.montar(paises, series, "2026-12-03")
    assert [i["chave"] for i in resumo["indicadores"]] == ["populacao", "expectativa"]  # só os que vieram
    assert resumo["brasil"] == {"populacao": [2024, 211], "expectativa": [2023, 75.8]}
    assert resumo["mundo"] == {"populacao": [2024, 8100]} and resumo["america_latina"] == {"expectativa": [2023, 75.1]}
    # ordem alfabética (Áustria antes de Estados Unidos), sem o Brasil e sem país vazio
    assert [p["iso3"] for p in resumo["paises"]] == ["AUT", "USA"]
    assert set(por_pais) == {"AUT", "USA", "BRA", "WLD", "LCN"}
    assert por_pais["BRA"]["s"]["populacao"] == [[2023, 210], [2024, 211]] and por_pais["WLD"]["nome"] == "Mundo"
    assert all("id" not in i and i["codigo"] for i in resumo["indicadores"])
    with pytest.raises(SystemExit):
        bm.montar(paises, {"populacao": {"USA": [[2024, 340]]}}, None)


def test_banco_mundial_cache_por_pagina(tmp_path, monkeypatch):
    from dadofacil.coletores import banco_mundial as bm

    pedidos = []

    def falso(url, **_):
        pedidos.append(url)
        pg = int(url.rsplit("page=", 1)[1])
        if "ERRO" in url:
            return json.dumps([{"message": [{"id": "120"}]}]).encode()
        meta = {"page": pg, "pages": 2, "per_page": bm.POR_PAGINA, "total": 2, "lastupdated": "2026-12-03"}
        return json.dumps([meta, [{"countryiso3code": "BRA", "date": str(2022 + pg), "value": pg}]]).encode()

    monkeypatch.setattr(bm, "CACHE", tmp_path)
    monkeypatch.setattr(bm, "PAUSA", 0)
    monkeypatch.setattr(bm, "abrir_insistindo", falso)
    _, itens = bm.baixar_tudo("https://x/ind?format=json", "IND", novo=False)
    assert [i["date"] for i in itens] == ["2023", "2024"] and len(pedidos) == 2
    assert all(f"per_page={bm.POR_PAGINA}" in u for u in pedidos)
    bm.baixar_tudo("https://x/ind?format=json", "IND", novo=False)
    assert len(pedidos) == 2  # segunda vez sai do cache
    with pytest.raises(ValueError):
        bm.baixar_tudo("https://x/ERRO?format=json", "ERRO", novo=False)
    assert not list(tmp_path.glob("ERRO*"))  # resposta de erro não fica no cache


def test_banco_mundial_pede_em_grupos(tmp_path, monkeypatch):
    from dadofacil.coletores import banco_mundial as bm

    pedidos = []

    def falso(url, **_):
        pedidos.append(url)
        grupo = url.split("/country/", 1)[1].split("/", 1)[0].split(";")
        meta = {"page": 1, "pages": 1, "per_page": bm.POR_PAGINA, "total": len(grupo), "lastupdated": "2026-12-03"}
        return json.dumps([meta, [{"countryiso3code": c, "date": "2023", "value": 70} for c in grupo]]).encode()

    monkeypatch.setattr(bm, "CACHE", tmp_path)
    monkeypatch.setattr(bm, "PAUSA", 0)
    monkeypatch.setattr(bm, "GRUPO", 2)
    monkeypatch.setattr(bm, "abrir_insistindo", falso)
    _, itens = bm.baixar_por_grupos("SP.DYN.LE00.IN", ["ARG", "BRA", "CHL", "WLD", "LCN"], novo=False)
    assert len(pedidos) == 3 and "/country/ARG;BRA/indicator/SP.DYN.LE00.IN" in pedidos[0]
    assert bm.tem_brasil(itens) and len(itens) == 5
    assert not bm.tem_brasil([{"countryiso3code": "ARG"}])


def test_comex_le_consulta_e_monta_sem_ranking(monkeypatch):
    from dadofacil.coletores import comex_portos as cx

    monkeypatch.setattr(cx, "ANO_INICIO", 2025)
    vias = cx.tabela_codigos([{"coVia": "01", "noVia": "MARITIMA"}, {"coVia": "02", "noVia": "FLUVIAL"},
                              {"coVia": "07", "noVia": "RODOVIARIA"}], 2)  # fmt: skip
    urfs = cx.tabela_codigos([{"id": "0227600", "text": "0227600 - ALF - ITACOATIARA"},
                              {"id": "0227700", "text": "0227700 - IRF - PORTO VELHO"}], 7)  # fmt: skip
    assert vias["02"] == "FLUVIAL" and urfs["0227600"] == "ALF - ITACOATIARA"
    lista = []
    for m in range(1, 13):
        lista += [
            {"year": "2025", "monthNumber": f"{m:02d}", "state": "Rondônia", "via": "MARITIMA",
             "urf": "0227600 - ALF - ITACOATIARA", "metricFOB": "1000", "metricKG": "2000000"},
            {"year": "2025", "monthNumber": str(m), "state": "RO", "coVia": "02", "urf": "0227700",
             "metricFOB": "10", "metricKG": "1000000"},
            {"year": "2025", "monthNumber": m, "state": "Mato Grosso", "via": "RODOVIARIA",
             "urf": "0227700", "metricFOB": "5", "metricKG": "500"},
            {"year": "2025", "monthNumber": m, "state": "Não Declarada", "via": "MARITIMA",
             "urf": "0227600", "metricFOB": "1", "metricKG": "1000"},
        ]  # fmt: skip
    df = cx.ler_consulta(lista, "exp", vias, urfs)
    assert set(df["via"]) == {"01", "02", "07"} and set(df["uf"]) == {"RO", "MT", ""}
    assert set(df["urf"]) == {"0227600", "0227700"}
    # importação até novembro: o último mês é o que tem os dois fluxos
    imp = cx.ler_consulta(lista, "imp", vias, urfs)
    assert cx.meses_completos(pd.concat([df, imp[imp["mes"] < "2025-12"]]))[-1] == "2025-11"
    resumo, por_uf = cx.montar(pd.concat([df, imp]), urfs)
    assert resumo["ate"] == "2025-12" and set(por_uf) == {"RO", "MT"}
    ro = por_uf["RO"]
    assert ro["agua"]["exp"]["t"] == 36000 and ro["por_via"]["fluvial"]["exp"]["t"] == 12000
    assert [a["nome"] for a in ro["alfandegas"]] == ["Itacoatiara", "Porto Velho"]  # alfabética
    assert cx.nome_alfandega("PORTO DE SAO FRANCISCO DO SUL") == "Porto de Sao Francisco do Sul"
    assert cx.nome_alfandega("IRF SAO LUIS") == "Sao Luis" and cx.nome_alfandega("ALF - BELÉM") == "Belém"
    assert ro["alfandegas"][1]["fluvial_pct"] == 100.0 and ro["serie"][0] == ["2025-01", 2000, 1000, 2000, 1000]
    assert por_uf["MT"]["alfandegas"] == [] and por_uf["MT"]["por_via"]["outras"]["exp"]["usd"] == 60
    assert resumo["brasil"]["agua"]["exp"]["t"] == 36012  # "não declarada" entra só no Brasil


def test_transporte_passagem_acumula_meses():
    from dadofacil.coletores import transporte_publico as tp

    assert tp.acumulado([10, 10]) == 21.0 and tp.acumulado([1, None]) is None and tp.acumulado([]) is None
    periodos = [f"2025{m:02d}" for m in range(1, 13)] + ["202601", "202602"]
    linhas = []
    for local, nome in [("BR", "Brasil"), ("1501", "Belém - PA")]:
        for p in periodos:
            linhas.append((local, nome, p, "Índice geral", 0.5))
            linhas.append((local, nome, p, "5101001.Ônibus urbano", 6.0 if p == "202601" else 0.0))
            linhas.append((local, nome, p, "5101011.Metrô", float("nan")))
            linhas.append((local, nome, p, "1114022.Café moído", 9.0))
    df = pd.DataFrame(linhas, columns=["local", "local_nome", "periodo", "categoria", "valor"])
    r = tp.montar_passagem(df)
    assert r["inicio"] == "202501" and r["fim"] == "202602" and [x["id"] for x in r["locais"]] == ["BR", "1501"]
    br, belem = r["locais"]
    assert br["uf"] is None and belem["uf"] == "PA" and belem["nome"] == "Belém - PA"
    assert set(br["itens"]) == {"geral", "onibus"}  # metrô sem dado e café ficam de fora
    on = br["itens"]["onibus"]
    assert on["desde_2020"] == 6.0 and on["m12"] == 6.0 and on["ano"] == 6.0 and on["mes"] == 0.0
    assert br["itens"]["geral"]["ano"] == tp.acumulado([0.5, 0.5])
    assert br["indice"][-1][1] == 106.0 and br["altas"] == [["202601", 6.0]]


def test_transporte_le_planilha_tarifa_zero():
    from dadofacil.coletores import transporte_publico as tp

    texto = (
        " ,Cidades com Tarifa Zero universal no Brasil ,Estado,População (2024),Início ,Código IBGE,Tipo,\n"
        "1,Teresina,PI,902.644,2025,2211001,Metrô/VLT,\n"
        '6,Maricá ,RJ,211.986,2014,3302700,"Ônibus , vans e bicicletas",\n'
        "7,Caucaia,CE,375.730,2021,2303709,Ônibus,\n"
        "7,Caucaia,CE,375.730,2021,2303709,Ônibus,\n"
        ",Total,,,,,,\n"
    )
    c = tp.ler_tarifa_zero(texto)
    assert [x["nome"] for x in c] == ["Caucaia", "Teresina", "Maricá"]  # por UF, sem repetir, sem o total
    assert c[2] == {"codigo": "3302700", "nome": "Maricá", "uf": "RJ", "populacao": 211986, "inicio": 2014,
                    "tipo": "Ônibus, vans e bicicletas"}  # fmt: skip
    with pytest.raises(ValueError):
        tp.ler_tarifa_zero("a,b\n1,2\n")


def test_anatel_densidade_sem_vazios_e_sem_pontos_fora():
    from dadofacil.coletores import anatel_internet as an

    cab = ["\ufeffAno", "Mês", "UF", "Município", "Código IBGE", "Densidade", "Nível Geográfico Densidade"]
    br = {f"2022-{m:02d}": f"{20 + m * 0.2:.1f}".replace(".", ",") for m in range(1, 13)}  # 20,2 a 22,4
    br |= {"2023-01": "", "2025-12": "93,99", "2026-01": "55,6", "2026-02": "41,0", "2026-03": "27,4",
           "2026-04": "26,9", "2026-05": "27,2", "2026-06": "27,4"}  # fmt: skip
    ro = {f"2022-{m:02d}": f"{18 + m * 0.15:.2f}".replace(".", ",") for m in range(1, 13)}  # 18,15 a 19,8
    ro |= {"2025-12": "0,07", "2026-01": "1,98", "2026-02": "0,5", "2026-03": "2,9",
           "2026-04": "29,1", "2026-05": "29,7", "2026-06": "30,0", "2026-07": "30,2"}  # fmt: skip
    linhas = [cab]
    for lugar, nivel, d in [("Brasil", "Brasil", br), ("RO", "UF", ro)]:
        for m, v in d.items():
            linhas.append([m[:4], str(int(m[5:])), lugar, lugar, "0", v, nivel])
    s = an.resumir_densidade(iter(linhas))
    b = dict(s["BR"])
    assert b["2022-12"] == 22.4 and b["2023-01"] is None and b["2024-06"] is None  # vazio = sem dado, não 0
    assert b["2025-12"] is None and b["2026-01"] is None and b["2026-02"] is None  # fora da curva
    assert b["2026-03"] == 27.4 and b["2026-06"] == 27.4 and len(s["BR"]) == 54  # todos os meses, jan/22 a jun/26
    r = dict(s["RO"])
    assert r["2022-12"] == 19.8 and all(r[m] is None for m in ("2025-12", "2026-01", "2026-02", "2026-03"))
    assert r["2026-04"] == 29.1 and r["2026-07"] == 30.2


def test_comparar_temas_de_dezembro(tmp_path):
    from dadofacil import comparar

    ufs = list(comparar.ESTADOS)

    def grava(nome, dados):
        (tmp_path / nome).parent.mkdir(parents=True, exist_ok=True)
        (tmp_path / nome).write_text(json.dumps(dados), encoding="utf-8")

    grava("frota/resumo.json", {"mes": "2026-10", "ufs": {uf: {"por_mil": 500 + i} for i, uf in enumerate(ufs)}})
    grava("bolsa-familia/resumo.json", {"mes": "2026-11", "ufs": {uf: {"por100": 10 + i} for i, uf in enumerate(ufs)}})
    grava("vacinacao/resumo.json", {"ate": "2026-11-30", "ufs": {uf: {"por100": 80.0} for uf in ufs}})
    locais = [{"id": "BR", "uf": None, "itens": {"onibus": {"m12": 5.0}}}] + [
        {"id": str(i), "uf": uf, "itens": {"onibus": {"m12": float(i)}}} for i, uf in enumerate(ufs[:12])
    ]
    grava("transporte-publico/resumo.json", {"passagem": {"fim": "202611", "locais": locais}})
    grava("ips/resumo.json", {"ufs": {uf: {"ips": 60} for uf in ufs}})
    d = comparar.montar(tmp_path)
    por_id = {i["id"]: i for i in d["indicadores"]}
    assert {"frota", "bolsa_familia", "vacinacao", "passagem"} <= set(por_id) and "ips" not in por_id
    assert por_id["frota"]["ranking"][0] == ufs[-1] and por_id["frota"]["referencia"] == "10/2026"
    assert len(por_id["passagem"]["valores"]) == 12 and por_id["passagem"]["ranking"][0] == ufs[11]


def test_cemaden_secas_le_planilha_e_monta():
    from dadofacil.coletores import cemaden_secas as cs

    larga = pd.DataFrame({
        "CD_MUN": [1100205, 1100015, 1200401], "NM_MUNICIP": ["PORTO VELHO", "ALTA FLORESTA D'OESTE", "RIO BRANCO"],
        "UF": ["RO", "RO", "AC"], "Regiao": ["Norte"] * 3,
        "IIS3_2026_07": [6, 4, 5], "IIS6_2026_07": [6, 5, 5],
        "IIS1_2026_08": [3, 3, 3], "IIS3_2026_08": [4, 3, None], "IIS6_2026_08": [5, 4, 6],
        "IIS3_2026_09": [3, 4, 9], "IIS6_2026_09": [4, 4, 6],
    })  # fmt: skip
    mun, meses = cs.ler_planilha(larga)
    assert meses == ["2026-07", "2026-08", "2026-09"] and list(mun["codigo"]) == ["1100205", "1100015", "1200401"]
    assert pd.isna(mun.loc[2, "iis3_2026-09"])  # 9 não é classe válida
    resumo, det = cs.montar(mun, meses, {"1100015": "Alta Floresta D'Oeste"})
    assert resumo["mes"] == "2026-09" and resumo["brasil"]["atual"] == {"1": 0, "2": 0, "3": 1, "4": 1, "5": 0, "6": 0}
    assert resumo["ufs"]["RO"]["serie"][0] == ["2026-07", {"1": 0, "2": 0, "3": 0, "4": 1, "5": 0, "6": 1}]
    pv = next(m for m in det["RO"]["municipios"] if m["codigo"] == "1100205")
    assert pv == {"codigo": "1100205", "nome": "Porto Velho", "iis3": [6, 4, 3], "iis6": 4, "meses_seca": 2}
    assert det["RO"]["municipios"][0]["nome"] == "Alta Floresta D'Oeste"  # nome com acento/maiúsculas certas
    assert next(m for m in det["RO"]["municipios"] if m["codigo"] == "1100015")["meses_seca"] == 3
    with pytest.raises(ValueError):
        cs.ler_planilha(pd.DataFrame({"X": [1]}))


def test_cemaden_secas_acha_planilha_do_ultimo_boletim(monkeypatch):
    from datetime import date as d

    from dadofacil.coletores import cemaden_secas as cs

    pedidos = []

    def falso(url, **_):
        pedidos.append(url)
        if url.endswith("dezembro-2026") or url.endswith("novembro-2026"):
            raise OSError("404")
        if url.endswith("outubro-2026"):
            return b'<a href="/cemaden/x/outubro-2026/IIS_Brasil_2026_09.xlsx">IIS</a>'
        return b"PLANILHA"

    monkeypatch.setattr(cs, "abrir", falso)
    url, dados = cs.achar_planilha(d(2026, 12, 16))
    assert url == "https://www.gov.br/cemaden/x/outubro-2026/IIS_Brasil_2026_09.xlsx" and dados == b"PLANILHA"
    assert pedidos[0].endswith("dezembro-2026") and pedidos[-2].endswith("outubro-2026")


def test_portos_nao_guarda_pagina_no_lugar_do_zip(tmp_path, monkeypatch):
    import io

    from dadofacil.coletores import antaq_portos as ap

    class Resp(io.BytesIO):
        def __enter__(self):
            return self

        def __exit__(self, *a):
            return False

    pagina = b'<!doctype html><html><head><title data-x="1">Painel Indisponivel</title></head></html>'
    monkeypatch.setattr(ap.urllib.request, "urlopen", lambda *a, **k: Resp(pagina))
    with pytest.raises(SystemExit, match="Painel Indisponivel"):
        ap._baixar("https://x/2025.zip", tmp_path / "2025.zip")
    assert not list(tmp_path.iterdir())  # nada fica no cache
    monkeypatch.setattr(ap.urllib.request, "urlopen", lambda *a, **k: Resp(b"PK\x03\x04resto"))
    ap._baixar("https://x/2025.zip", tmp_path / "2025.zip")
    assert (tmp_path / "2025.zip").read_bytes().startswith(b"PK")


def test_vigia_acusa_tema_atrasado_e_arquivo_faltando(tmp_path):
    import json as _json

    from dadofacil import vigia

    def escrever(nome, dados):
        (tmp_path / nome).parent.mkdir(parents=True, exist_ok=True)
        (tmp_path / nome).write_text(_json.dumps(dados), encoding="utf-8")

    escrever("vacinacao/resumo.json", {"de": "2025-12", "ate": "2026-11"})
    escrever("gastos/resumo.json", {"exercicio": 2025})
    por_nome = {r.tema.nome: r for r in vigia.conferir(date(2027, 1, 10), tmp_path)}
    # novembro sai por volta de 15/jan: em 10/jan ainda está no prazo; em 20/jan, atrasado
    assert por_nome["Vacinação"].atraso <= 0
    assert {r.tema.nome: r for r in vigia.conferir(date(2027, 1, 20), tmp_path)}["Vacinação"].atraso > 0
    # contas de 2025 saem em 2026; as de 2026 só em maio de 2027
    assert por_nome["Dinheiro público"].atraso <= 0
    assert por_nome["Bolsa Família"].erro  # arquivo não existe
    texto, atrasado = vigia.relatorio(list(por_nome.values()), date(2027, 1, 10))
    assert atrasado and "Bolsa Família" in texto and "Vacinação" not in texto


def test_inss_agrega_por_municipio_de_residencia_e_especie():
    import csv as _csv
    import io as _io

    from dadofacil.coletores import inss_beneficios as inss

    texto = (
        "Competência;Espécie;UF;Município de Residência;Município de Pagamento;Valor Líquido\n"
        "202610;42 - Aposentadoria por Tempo de Contribuição;RO;1100205;1100205;3.000,50\n"
        "202610;88 - Amparo Social ao Idoso;RO;110020;1100122;1.518,00\n"
        "202610;21 - Pensão por Morte Previdenciária;RO;PORTO VELHO;1100205;1.518,00\n"
        "202610;41 - Aposentadoria por Idade;RO;;1100205;1.518,00\n"
    )
    leitor = _csv.reader(_io.StringIO(texto), delimiter=";")
    cab = [c.lower() for c in next(leitor)]
    censo = {"110020": ("1100205", "Porto Velho", "RO")}
    d = {"mes": "2026-10"} | inss.agregar(cab, leitor, inss._por_nome(censo))
    # a linha sem município de residência entra pelo município de pagamento
    assert d["base"] == "residencia" and d["sem_municipio"] == 0 and d["pelo_pagamento"] == 1
    pv = d["municipios"]["110020"]
    assert pv[0] == 4 and abs(pv[1] - 7554.5) < 0.01
    resumo, detalhe, sem_par = inss.montar(d, censo, {"1100205": 100})
    m = detalhe["RO"]["municipios"][0]
    assert m["aposentadorias"] == 2 and m["bpc"] == 1 and m["por100"] == 4.0
    assert {g[0] for g in m["grupos"]} == {
        "Aposentadoria por tempo de contribuição", "Aposentadoria por idade",
        "BPC para pessoa idosa", "Pensão por morte",
    }  # fmt: skip
    assert inss.valor("R$ 1.234,56") == 1234.56 and inss.valor("1234.56") == 1234.56
    assert inss.grupo_da_especie("87") == inss.NOMES_GRUPOS.index("BPC para pessoa com deficiência")


def test_inss_formato_2026_credito_e_duas_colunas_especie():
    import csv as _csv
    import io as _io

    from dadofacil.coletores import inss_beneficios as inss

    texto = (
        "despacho;sexo;clientela;tipo_beneficio;uf;meio_pagamento;banco;municipio_pagamento;"
        "municipio_residencia;credito;ramo_atividade;dt_inicio_validade;especie;especie\n"
        "x;F;Urbana;Previdenciário;RO;Conta;001;110020;110020;1518,00;Comerciário;01/10/2026;"
        "41;Aposentadoria por Idade\n"
    )
    leitor = _csv.reader(_io.StringIO(texto), delimiter=";")
    cab = [c.lower() for c in next(leitor)]
    d = inss.agregar(cab, leitor, {})
    assert d["linhas_curtas"] == 0 and d["valor_total"] == 1518.0
    assert d["especies"][0][0] == "41 - Aposentadoria por Idade" and d["especies"][0][1] == "Aposentadoria por idade"


def test_inss_le_arquivo_real_cabecalho_com_virgula_linhas_com_ponto_e_virgula(tmp_path):
    import zipfile as _zip

    from dadofacil.coletores import inss_beneficios as inss

    linhas = [
        "despacho,sexo,clientela,tipo_beneficio,uf,meio_pagamento,banco,municipio_pagamento,"
        "municipio_residencia,credito,ramo_atividade,dt_inicio_validade,especie,especie",
        "CONCESSAO NORMAL;MASCULINO;URBANA;NORMAL;RONDONIA;CCF - CONTA-CORRENTE;104-CAIXA;"
        "11111-RO-PORTO VELHO;11111-RO-PORTO VELHO;1.621,00;COMERCIARIO;27/10/2026;021;PENSAO POR MORTE      ",
        "CONCESSAO NORMAL;FEMININO;RURAL;NORMAL;RONDONIA;CCF - CONTA-CORRENTE;104-CAIXA;"
        "11111-RO-PORTO VELHO;22222-RO-JI-PARANA;1.518,00;RURAL;27/10/2026;041;APOSENTADORIA POR IDADE",
    ]
    zp = tmp_path / "EMITIDOS_202610.zip"
    with _zip.ZipFile(zp, "w") as z:
        z.writestr("emitidos.csv", "\n".join(linhas).encode("latin-1"))
    cab, leitor = inss.linhas_do_zip(zp)
    censo = {"110020": ("1100205", "Porto Velho", "RO"), "110012": ("1100122", "Ji-Paraná", "RO")}
    d = inss.agregar(cab, leitor, inss._por_nome(censo))
    assert d["linhas_curtas"] == 0 and d["sem_municipio"] == 0 and d["valor_total"] == 3139.0
    assert set(d["municipios"]) == {"110020", "110012"}  # conta pela residência, não pelo pagamento


def test_inss_acha_municipio_pelo_nome_mesmo_com_uf_ou_grafia_diferente():
    from dadofacil.coletores import inss_beneficios as inss

    censo = {
        "430543": ("4305439", "Sant'Ana do Livramento", "RS"),
        "520143": ("5212501", "Luziânia", "GO"),
        "240100": ("2401008", "Assú", "RN"),
        "355030": ("3550308", "São Paulo", "SP"),
    }
    pn = inss._por_nome(censo)
    assert inss.chave_municipio("19172-RS-SANTANA DO LIVRAMENTO", "", pn) == "430543"
    assert inss.chave_municipio("8123-DF-LUZIANIA", "", pn) == "520143"  # UF da superintendência, não da cidade
    assert inss.chave_municipio("18002-RN-ACU", "", pn) == "240100"
    assert inss.chave_municipio("99998-SP-INVÁLIDO", "", pn) is None
    pn2 = inss._por_nome({"410000": ("4100000", "Rio Negro", "PR"), "500000": ("5000000", "Rio Negro", "MS")})
    assert inss.chave_municipio("14212-SC-RIO NEGRO", "", pn2) == "410000"  # nome em 2 estados: vale o apelido
    assert inss.grupo_da_especie("096 - PENSAO ESPECIAL HANSENIASE") == inss.NOMES_GRUPOS.index(inss.OUTROS)


def test_comparar_cobre_todo_tema_por_estado_ou_diz_por_que_nao():
    """Tema novo com dado por estado (ufs no resumo.json) precisa entrar no Compare ou em comparar.FORA."""
    import json as _json
    import re as _re

    from dadofacil import comparar, config

    lidos = set(_re.findall(r'_ler\(destino, "([^/"]+)/', Path(comparar.__file__).read_text(encoding="utf-8")))
    faltando = []
    for arq in sorted(config.PUBLICADO_DIR.glob("*/resumo.json")):
        tema = arq.parent.name
        if tema in lidos or tema in comparar.FORA:
            continue
        if "ufs" in _json.loads(arq.read_text(encoding="utf-8")):
            faltando.append(tema)
    assert not faltando, f"Temas por estado fora do Compare (inclua em comparar.py ou em FORA): {faltando}"


def test_portos_tenta_os_dois_enderecos_e_usa_zip_guardado(tmp_path, monkeypatch):
    from dadofacil.coletores import antaq_portos as ap

    tentativas = []

    def falha(url, destino):
        tentativas.append(url)
        raise SystemExit("A ANTAQ não entregou: Painel Indisponivel")

    monkeypatch.setattr(ap, "_baixar", falha)
    with pytest.raises(SystemExit, match="navegador"):
        ap._obter(2025, tmp_path / "2025.zip")
    assert len(tentativas) == len(ap.BASES) == 2
    (tmp_path / "2025.zip").write_bytes(b"PK\x03\x04")  # baixado pelo navegador
    ap._obter(2025, tmp_path / "2025.zip")  # não levanta: segue com o guardado


def test_nomes_publicados_sem_cpf():
    from dadofacil.privacidade import sem_cpf

    assert sem_cpf("Helio de Souza Junior - Cpf 037.031.976-17") == "Helio de Souza Junior"
    assert sem_cpf("Saulo da Silva Macedo Cpf-593.138.206-25 - ME") == "Saulo da Silva Macedo - ME"
    assert sem_cpf("Posto Bom Lugar Ltda") == "Posto Bom Lugar Ltda"
    assert sem_cpf(None) is None


def test_fpm_siconfi_periodos_e_total_de_12_meses(tmp_path, monkeypatch):
    from datetime import date as _d

    from dadofacil.coletores import tesouro_fpm as fpm

    assert fpm.periodos(_d(2026, 12, 17)) == [(2026, 5), (2026, 4), (2026, 3)]
    assert fpm.periodos(_d(2027, 2, 10)) == [(2026, 6), (2026, 5), (2026, 4)]
    assert fpm.periodos(_d(2027, 4, 1)) == [(2027, 1), (2026, 6), (2026, 5)]
    itens = [
        {"coluna": "<MR>", "conta": "Cota-Parte do FPM", "valor": 900},
        {"coluna": "TOTAL (ÚLTIMOS 12 MESES)", "conta": "Cota-Parte do FPM", "valor": 12000},
        {"coluna": "TOTAL (ÚLTIMOS 12 MESES)", "conta": "Cota-Parte do FPM - 1% julho", "valor": 500},
        {"coluna": "TOTAL (ÚLTIMOS 12 MESES)", "conta": "Cota-Parte do FPE", "valor": 99999},
    ]
    assert fpm.fpm_12_meses(itens) == 12000 and fpm.fpm_12_meses([]) is None
    # a prefeitura que não entregou o 5º bimestre usa o 4º
    monkeypatch.setattr(fpm, "consultar", lambda ente, ano, b: itens if b == 4 else [])
    assert fpm.do_municipio(1100205, _d(2026, 12, 17)) == (12000, "2026-08")
    resumo, arquivos = fpm.montar({"1100205": {"nome": "Porto Velho", "uf": "RO", "fpm_12m": 12000.0,
                                               "ate": "2026-10"}})  # fmt: skip
    assert arquivos["RO"]["municipios"][0]["fpm_mes"] == 1000 and resumo["ate"] == "2026-10"


def test_cultura_soma_cinemas_e_equipamentos():
    from dadofacil.coletores import cultura

    assert cultura.chave("Alta Floresta D'Oeste") == cultura.chave("ALTA FLORESTA DOESTE")
    mapa = {("RO", "PORTOVELHO"): ("1100205", "Porto Velho"), ("RO", "CABIXI"): ("1100031", "Cabixi")}
    cinemas = pd.DataFrame({"salas": [11], "complexos": [3], "assentos": [2083]}, index=pd.Index(["1100205"]))
    munic = pd.DataFrame(
        {k: [True, None] if k == "museu" else [False, None] for k in cultura.EQUIPAMENTOS},
        index=pd.Index(["1100205", "1100031"]),
    )
    resumo, detalhe = cultura.montar(mapa, cinemas, munic, {"1100205": 460000, "1100031": 5000})
    ro = resumo["ufs"]["RO"]
    assert ro["salas"] == 11 and ro["com_cinema"] == 1 and ro["pop_com_cinema_pct"] == 98.9
    assert ro["equipamentos_pct"]["museu"] == 100.0  # Cabixi não respondeu: fica fora da conta
    pv, cab = detalhe["RO"]["municipios"][1], detalhe["RO"]["municipios"][0]
    assert pv["tem"] == ["museu"] and pv["salas_por_100mil"] == 2.4 and cab["tem"] is None and cab["salas"] == 0
