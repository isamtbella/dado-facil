import io

import numpy as np
import pandas as pd
from openpyxl import Workbook

from dadofacil.coletores import anp_semanal
from dadofacil.modelos import gasolina_previsao as gp


def _planilha() -> bytes:
    """Imita a planilha da ANP: avisos no topo, cabeçalho em 'DATA INICIAL', vários produtos."""
    wb = Workbook()
    ws = wb.active
    ws.append(["AGÊNCIA NACIONAL DO PETRÓLEO, GÁS NATURAL E BIOCOMBUSTÍVEIS - ANP"])
    ws.append(["Não houve pesquisa de preços entre 18/8/20 e 17/10/20."])
    ws.append([])
    ws.append(
        ["DATA INICIAL", "DATA FINAL", "REGIÃO", "ESTADO", "PRODUTO", "NÚMERO DE POSTOS PESQUISADOS",
         "UNIDADE DE MEDIDA", "PREÇO MÉDIO REVENDA"]
    )  # fmt: skip
    ws.append(
        [
            pd.Timestamp("2025-01-05"),
            pd.Timestamp("2025-01-11"),
            "NORTE",
            "RONDONIA",
            "GASOLINA COMUM",
            37,
            "R$/l",
            6.99,
        ]
    )
    ws.append(
        [
            pd.Timestamp("2025-01-05"),
            pd.Timestamp("2025-01-11"),
            "NORTE",
            "RONDONIA",
            "ETANOL HIDRATADO",
            30,
            "R$/l",
            5.1,
        ]
    )
    ws.append(
        [
            pd.Timestamp("2025-01-05"),
            pd.Timestamp("2025-01-11"),
            "SUDESTE",
            "SÃO PAULO",
            "GASOLINA COMUM",
            900,
            "R$/l",
            6.01,
        ]
    )
    ws.append(
        [pd.Timestamp("2025-01-05"), pd.Timestamp("2025-01-11"), "NORTE", "ACRE", "GASOLINA COMUM", 0, "R$/l", "-"]
    )
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def test_ler_semanal_acha_o_cabecalho_e_fica_so_com_a_gasolina():
    df = anp_semanal.ler_semanal(_planilha())
    assert list(df.columns) == anp_semanal.COLUNAS_SEMANAL
    assert df[["uf", "preco"]].values.tolist() == [["RO", 6.99], ["SP", 6.01]]  # sem etanol nem preço "-"
    assert df["semana"].unique().tolist() == ["2025-01-05"]


def test_ler_brent():
    csv = b"Date,Price\n2011-12-30,100\n2025-01-02,75.9\n2025-01-03,76.5\n"
    df = anp_semanal.ler_brent(csv)
    assert df.values.tolist() == [["2025-01-02", 75.9], ["2025-01-03", 76.5]]


def _dados(semanas: int = 420, seed: int = 1):
    rng = np.random.default_rng(seed)
    inicio = pd.Timestamp("2017-01-01")  # domingo
    idx = pd.date_range(inicio, periods=semanas, freq="W-SUN")
    base = 4 + np.cumsum(rng.normal(0, 0.03, semanas))
    precos = pd.DataFrame(
        {uf: base * f + rng.normal(0, 0.02, semanas) for uf, f in [("RO", 1.08), ("SP", 1.0), ("AC", 1.15)]}, index=idx
    )
    dias = pd.date_range(inicio, idx[-1] + pd.Timedelta(days=6), freq="D")
    brent = pd.Series(70 + np.cumsum(rng.normal(0, 0.5, len(dias))), index=dias).clip(lower=20)
    dolar = pd.Series(5 + np.cumsum(rng.normal(0, 0.01, len(dias))), index=dias).clip(lower=2)
    return precos, brent, dolar


def test_montar_nao_usa_o_futuro():
    precos, brent, dolar = _dados()
    df, variaveis = gp.montar(precos, brent, dolar)
    assert variaveis == gp.VAR_PRECO + gp.VAR_PETROLEO
    # mudar o preço das últimas semanas não pode mexer nas variáveis de semanas anteriores
    alterado = precos.copy()
    alterado.iloc[-4:] *= 1.5
    df2, _ = gp.montar(alterado, brent, dolar)
    corte = precos.index[-5]
    a = df[df["semana"] <= corte].set_index(["semana", "uf"])[variaveis]
    b = df2[df2["semana"] <= corte].set_index(["semana", "uf"])[variaveis]
    pd.testing.assert_frame_equal(a, b)


def test_petroleo_desatualizado_fica_de_fora():
    precos, brent, dolar = _dados()
    _, variaveis = gp.montar(precos, brent[:-60], dolar)
    assert variaveis == gp.VAR_PRECO


def test_exportar_publica_previsao_tendencia_e_validacao():
    precos, brent, dolar = _dados()
    d = gp.exportar_de(precos, brent, dolar)["laboratorio/gasolina.json"]
    assert set(d["estados"]) == {"AC", "RO", "SP"}
    ro = d["estados"]["RO"]
    p = ro["previsao"]
    assert p["baixo"] <= p["preco"] <= p["alto"]
    assert p["tendencia"] in gp.CLASSES
    assert ro["serie"][-1][0] == ro["atual"]["semana"]
    v = d["validacao"]
    assert v["previsoes_teste"] == gp.SEMANAS_TESTE * 3
    assert sum(v["quando_disse"][c]["n"] for c in gp.CLASSES) == v["previsoes_teste"]
    assert 0 <= v["cobertura_faixa"] <= 100


def test_tendencia():
    assert gp.tendencia(0.02) == "sobe"
    assert gp.tendencia(-0.02) == "desce"
    assert gp.tendencia(0.005) == "estavel"
