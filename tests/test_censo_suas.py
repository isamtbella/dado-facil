import pandas as pd

from dadofacil.coletores import censo_suas as cs


def test_coordenada_refaz_virgula_perto_da_cidade():
    pv = (-8.76, -63.9)  # Porto Velho
    assert cs.coordenada("-8.777.316.559.312.480", "-6.381.679.058.074.950", pv) == (-8.777317, -63.816791)
    assert cs.coordenada("-8.75610957527954E+15", "-6.38E+15", pv) == (-8.75611, -63.8)
    # São Paulo: "2355" pode ser 2,355 ou 23,55; a referência decide
    assert cs.coordenada("-2.355.123", "-4.663.456", (-23.6, -46.6)) == (-23.55123, -46.63456)
    # Roraima, sem o sinal: latitude positiva
    assert cs.coordenada("2.821.000", "-6.067.000", (2.82, -60.67)) == (2.821, -60.67)
    # longe demais da cidade ou sem como decidir: fica sem coordenada
    assert cs.coordenada("-2.355.123", "-4.663.456", (-8.76, -63.9)) is None
    assert cs.coordenada("-2.355.123", "-4.663.456", None) is None
    assert cs.coordenada("-8.777.316", "-6.381.679", None) == (-8.777316, -63.81679)
    assert cs.coordenada("", "-6.381.679", None) is None


def test_endereco_tipo_de_logradouro_e_numero():
    assert cs._endereco({"q0_2": "Rua", "q0_3": "TAMARINO", "q0_4": "2946"}) == "Rua Tamarino, 2946"
    assert cs._endereco({"q0_2": "Avenida", "q0_3": "AV. AMAZONAS", "q0_4": "0"}) == "Av. Amazonas, s/n"
    assert cs._endereco({"q0_2": "32", "q0_3": "Geraldo Ferreira", "q0_4": "135", "q0_5": "sala 2"}) == (
        "Rua Geraldo Ferreira, 135 - Sala 2"
    )  # código 32 = Rua (CREAS)
    assert cs._endereco({"q0_2": "Rodovia", "q0_3": "br 364", "q0_4": "km 5"}) == "BR-364, km 5"


def test_referencia_por_porte():
    assert cs.porte(8_000) == ("pequeno porte I", 1)
    assert cs.porte(75_000) == ("médio porte", 2)
    assert cs.porte(460_000) == ("grande porte", 4)
    assert cs.porte(11_000_000) == ("metrópole", 8)
    assert [cs.creas_referencia(p) for p in (8_000, 30_000, 150_000, 460_000)] == [0, 1, 1, 3]


def test_equipe_minima_nob_rh():
    rh = pd.DataFrame(
        [
            {"id": "1", "q65_10": " Assistente Social", "q65_12": " Técnico(a) de Nível Superior"},
            {"id": "1", "q65_10": " Assistente Social", "q65_12": " Técnico(a) de Nível Superior"},
            {"id": "1", "q65_10": " Psicóloga(o)", "q65_12": " Coordenador(a)"},  # coordenação não conta como técnico
            {"id": "1", "q65_10": " Pedagoga(o)", "q65_12": " Técnico(a) de Nível Superior"},
            {"id": "1", "q65_10": " Profissional de nível médio", "q65_12": " Educador(a) Social"},
            {"id": "2", "q65_10": " Advogada(o)", "q65_12": " Outros"},
        ]
    )
    eq = cs.ler_equipes(rh)
    assert eq["1"] == {"pessoas": 5, "coordenador": 1, "superior": 3, "assistentes_sociais": 2, "psicologos": 0,
                       "advogados": 0}  # fmt: skip
    # CRAS de 3.500 famílias: 3 técnicos, 2 assistentes sociais, coordenação -> tem a mínima
    assert cs.equipe_unidade("cras", eq["1"], 3500)["minima"]
    # de 5.000: falta o técnico e a psicóloga(o)
    e = cs.equipe_unidade("cras", eq["1"], 5000)
    assert not e["minima"] and e["ref"] == {"superior": 4, "assistentes_sociais": 2, "psicologos": 1}
    # CREAS sem coordenação nem assistente social
    assert not cs.equipe_unidade("creas", eq["2"], None)["minima"]
    assert cs.equipe_unidade("centro_pop", eq["1"], None) is None


def test_montar_conta_por_cidade_e_estado():
    cras = pd.DataFrame(
        [
            {"ibge7": "1100205", "q0_1": "CRAS PAULO FREIRE", "q0_2": "Rua", "q0_3": "A", "q0_4": "1",
             "q0_12": "69984736076", "q2_1": " 5 dias por semana", "q2_2": " 8 horas", "q12_11": " Sim",
             "q46_1": " Sim", "q47_1": " Sim", "q1": "5.000", "latitude": "-8.761.512", "longitude": "-6.386.844"},
            {"ibge7": "1100205", "q0_1": "cras dona cotinha", "q0_3": "B", "q12_11": " Não"},
            {"ibge7": "1100122", "q0_1": "CRAS I", "q0_3": "C"},
        ]
    )  # fmt: skip
    creas = pd.DataFrame(
        [
            {"ibge7": "1100205", "q0_1": "CREAS", "q0_3": "D", "q1": "1", "q4_1": "5", "q4_2": "8", "q14": "1"},
            {"ibge7": "", "ibge": "11", "q0_9": "JI-PARANA", "q0_1": "CREAS REGIONAL", "q0_3": "E", "q1": "1"},
        ]
    )  # fmt: skip
    pop = pd.DataFrame([{"ibge7": "1100205", "q0_1": "CENTRO POP", "q0_3": "F", "q10": " Sim", "q6_8": "2"}])
    cidades = {"110020": ("1100205", "Porto Velho", "RO"), "110012": ("1100122", "Ji-Paraná", "RO"),
               "110001": ("1100015", "Alta Floresta D'Oeste", "RO")}  # fmt: skip
    arquivos, numeros = cs.montar(
        {"cras": cras, "creas": creas, "centro_pop": pop},
        cidades,
        {"1100205": 460_434, "1100122": 124_333, "1100015": 21_494},
        {"1100205": (-8.76, -63.9)},
        2024,
        "2026-12-17",
    )
    assert numeros == {"sem_cidade": 0, "sem_coordenada": 5, "unidades": 6}
    pv = arquivos["suas/m/1100205.json"]
    assert [u["tipo"] for u in pv["unidades"]] == ["cras", "cras", "creas", "centro_pop"]
    paulo = next(u for u in pv["unidades"] if u["nome"] == "CRAS Paulo Freire")
    assert paulo["telefone"] == "(69) 98473-6076" and paulo["horario"] == "5 dias por semana, 8 horas por dia"
    assert (
        paulo["cadunico"]
        and paulo["familias"] == 5000
        and paulo["beneficios"] == ["auxílio-funeral", "cesta básica ou leite"]
    )
    assert (paulo["lat"], paulo["lon"]) == (-8.761512, -63.86844)
    assert pv["porte"] == "grande porte" and pv["ref"] == {"cras": 4, "creas": 3}
    pop_u = next(u for u in pv["unidades"] if u["tipo"] == "centro_pop")
    assert pop_u["nome"] == "Centro POP" and pop_u["refeicao"] and pop_u["banho"]
    # CREAS regional do estado (só com o código do estado) vai para a cidade pelo nome
    ji = arquivos["suas/m/1100122.json"]["unidades"]
    assert any(u["tipo"] == "creas" and u["regional"] for u in ji)
    # cidade sem unidade não tem arquivo próprio, mas aparece no estado com contagem vazia
    assert "suas/m/1100015.json" not in arquivos
    ro = arquivos["suas/uf/RO.json"]["municipios"]
    assert next(m for m in ro if m["codigo"] == "1100015")["contagem"] == {}
    res = arquivos["suas/resumo.json"]["ufs"]["RO"]
    assert (res["cras"], res["creas"], res["centro_pop"]) == (3, 2, 1)
    assert res["cras_no_minimo_pct"] == 0.0  # Porto Velho tem 2 de 4; Ji-Paraná 1 de 4; Alta Floresta 0 de 1
    assert res["creas_acima_20mil_pct"] == 66.7
    assert arquivos["suas/resumo.json"]["brasil"]["municipios_com"]["centro_pop"] == 1
