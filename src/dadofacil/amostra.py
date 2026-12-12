"""Gera dados de exemplo FICTÍCIOS no formato da API do InfoDengue, para rodar sem internet e para testes.

Curvas sazonais sintéticas (pico no 1º semestre, como é típico da dengue no Brasil), com
intensidade diferente por capital. Os números NÃO representam a realidade.
"""

from __future__ import annotations

import math
import random
from datetime import date, datetime, timedelta

import pandas as pd

from dadofacil.coletores.infodengue import capitais

INICIO = date(2025, 1, 5)  # domingo: início da semana epidemiológica 2025-01
SEMANAS = 96
LIMIAR_EPIDEMICO = 300.0  # casos por 100 mil hab. na semana (só para o exemplo)


def _semana_epi(d: date) -> int:
    # aproximação suficiente para o exemplo: semanas de domingo a sábado contadas a partir de INICIO
    n = (d - INICIO).days // 7
    ano = 2025 + n // 52
    return ano * 100 + (n % 52) + 1


def gerar(seed: int = 42) -> pd.DataFrame:
    rnd = random.Random(seed)
    linhas = []
    for i, cap in enumerate(capitais()):
        pop = rnd.randint(300_000, 3_000_000)
        intensidade = rnd.uniform(0.2, 2.2)
        defasagem = rnd.randint(0, 51)  # fase sazonal variada: no exemplo, cada capital num momento
        for doenca, fator in (("dengue", 1.0), ("chikungunya", 0.15)):
            for s in range(SEMANAS):
                d = INICIO + timedelta(weeks=s)
                sazonal = max(0.0, math.sin(2 * math.pi * ((s + defasagem) % 52) / 52 - 0.3))
                inc = (4 + 260 * intensidade * sazonal**3) * fator * rnd.uniform(0.85, 1.15)
                # última capital: surto recente, para exercitar alerta e tendência de alta
                if i == len(capitais()) - 1 and doenca == "dengue" and s >= SEMANAS - 5:
                    inc = max(inc, 40) * (1 + 1.4 * (s - (SEMANAS - 6)))
                casos_est = round(inc * pop / 100_000, 1)
                nivel = 4 if inc >= LIMIAR_EPIDEMICO else 3 if inc >= 100 else 2 if sazonal > 0.15 else 1
                linhas.append(
                    {
                        "data_iniSE": int(datetime(d.year, d.month, d.day).timestamp() * 1000),
                        "SE": _semana_epi(d),
                        "casos_est": casos_est,
                        "casos": int(casos_est * rnd.uniform(0.8, 1.0)),
                        "p_inc100k": round(inc, 2),
                        "nivel": nivel,
                        "Rt": round(rnd.uniform(0.7, 1.4), 2),
                        "pop": pop,
                        "receptivo": int(sazonal > 0.15),
                        "transmissao": int(nivel >= 3),
                        "geocode": cap["geocode"],
                        "doenca": doenca,
                    }
                )
    return pd.DataFrame(linhas)


# ---------------------------------------------------------------------------------------------
# Queimadas: focos FICTÍCIOS por mês, UF e município, no formato que o coletor do INPE produz
# ---------------------------------------------------------------------------------------------

HOJE_QUEIMADAS = date(2026, 11, 20)  # "hoje" do exemplo: outubro fechado, novembro em andamento

# peso relativo de cada UF no exemplo (maior no arco do desmatamento e no Cerrado)
PESO_UF = {
    "PA": 9, "MT": 9, "AM": 6, "MA": 6, "TO": 5, "RO": 5, "AC": 3, "PI": 3, "BA": 3, "MS": 3,
    "RR": 2, "GO": 2, "MG": 2, "AP": 1, "CE": 1, "SP": 1, "PR": 1, "RS": 1, "SC": 0.5, "PE": 0.5,
    "PB": 0.3, "RN": 0.3, "AL": 0.2, "SE": 0.2, "ES": 0.2, "RJ": 0.2, "DF": 0.1,
}  # fmt: skip
# sazonalidade: quase nada no início do ano, pico em agosto/setembro
SAZONAL = [0.02, 0.02, 0.02, 0.03, 0.05, 0.08, 0.2, 0.55, 0.75, 0.4, 0.12, 0.04]


def gerar_queimadas(seed: int = 7, hoje: date = HOJE_QUEIMADAS, anos: int = 10) -> pd.DataFrame:
    rnd = random.Random(seed)
    linhas = []
    for ano in range(hoje.year - anos, hoje.year + 1):
        fator_ano = rnd.uniform(0.6, 1.5)
        ultimo_mes = 12 if ano < hoje.year else hoje.month
        for mes in range(1, ultimo_mes + 1):
            parcial = ano == hoje.year and mes == hoje.month
            for uf, peso in PESO_UF.items():
                total = peso * 900 * SAZONAL[mes - 1] * fator_ano * rnd.uniform(0.7, 1.3)
                if parcial:
                    total *= hoje.day / 30
                for k in range(1, 13):  # 12 municípios fictícios por UF, com pesos decrescentes
                    focos = int(total * (0.35 / k) * rnd.uniform(0.6, 1.4))
                    if focos > 0:
                        linhas.append(
                            {
                                "mes": f"{ano}-{mes:02d}",
                                "uf": uf,
                                "municipio": f"MUNICÍPIO EXEMPLO {k}",
                                "focos": focos,
                                "fechado": not parcial,
                            }
                        )
    return pd.DataFrame(linhas)


# ---------------------------------------------------------------------------------------------
# Voos: contagens FICTÍCIAS por mês, companhia e aeroporto de origem (formato do coletor da ANAC)
# ---------------------------------------------------------------------------------------------

AEROPORTOS_EXEMPLO = {
    "SBGR": 9000, "SBSP": 7000, "SBBR": 6000, "SBKP": 4500, "SBGL": 4000, "SBRJ": 3800, "SBCF": 3500,
    "SBPA": 2500, "SBSV": 2500, "SBRF": 2600, "SBCT": 2000, "SBFZ": 1800, "SBFL": 1700, "SBGO": 1400,
    "SBEG": 1200, "SBBE": 1200, "SBCY": 1000, "SBVT": 900, "SBSG": 700, "SBMO": 650, "SBSL": 600,
    "SBTE": 500, "SBJP": 450, "SBCG": 500, "SBAR": 400, "SBPV": 350, "SBPJ": 300, "SBRB": 180,
    "SBBV": 150, "SBMQ": 160, "SBFI": 500, "SBNF": 450, "SBLO": 350, "SBUL": 350, "SBRP": 300,
}  # fmt: skip
COMPANHIAS_EXEMPLO = {"AZU": 0.37, "GLO": 0.30, "TAM": 0.31, "PTB": 0.02}


def gerar_voos(seed: int = 11, hoje: date = HOJE_QUEIMADAS, meses: int = 13) -> pd.DataFrame:
    from dadofacil.coletores.anac_vra import _meses

    rnd = random.Random(seed)
    qualidade = {icao: rnd.uniform(0.72, 0.93) for icao in AEROPORTOS_EXEMPLO}  # pontualidade típica
    linhas = []
    # hoje = nov/2026 -> último mês publicado = set/2026 (a ANAC publica com ~2 meses de atraso)
    for ano, mes in _meses(hoje, meses + 1)[:-1]:
        sazonal = 1.12 if mes in (1, 7, 12) else 1.0
        for icao, base in AEROPORTOS_EXEMPLO.items():
            for cia, fatia in COMPANHIAS_EXEMPLO.items():
                voos = int(base * fatia * sazonal * rnd.uniform(0.9, 1.1))
                if voos == 0:
                    continue
                pct_canc = rnd.uniform(0.005, 0.03)
                pct_ok = min(0.97, qualidade[icao] * rnd.uniform(0.92, 1.05) * (0.95 if sazonal > 1 else 1))
                cancelados = int(voos * pct_canc)
                no_horario = int((voos - cancelados) * pct_ok)
                sem_info = int(voos * 0.002)
                linhas.append(
                    {
                        "mes": f"{ano}-{mes:02d}",
                        "empresa": cia,
                        "origem": icao,
                        "voos": voos,
                        "cancelados": cancelados,
                        "no_horario": no_horario,
                        "atrasados": voos - cancelados - no_horario - sem_info,
                        "sem_info": sem_info,
                    }
                )
    return pd.DataFrame(linhas)


# ---------------------------------------------------------------------------------------------
# Água e energia: reservatórios (EAR, ONS) e bandeiras (ANEEL) FICTÍCIOS
# ---------------------------------------------------------------------------------------------

SUBSISTEMAS_EXEMPLO = {
    "SUDESTE": (204_000, 0.62),
    "SUL": (20_000, 0.70),
    "NORDESTE": (51_800, 0.55),
    "NORTE": (15_300, 0.65),
}
BANDEIRAS_EXEMPLO = {"Verde": 0.0, "Amarela": 18.85, "Vermelha P1": 44.63, "Vermelha P2": 78.77}


def gerar_energia(seed: int = 5, hoje: date = HOJE_QUEIMADAS, anos: int = 10) -> dict[str, pd.DataFrame]:
    rnd = random.Random(seed)
    linhas = []
    inicio = date(hoje.year - anos, 1, 1)
    fator_ano = {a: rnd.uniform(-0.12, 0.12) for a in range(inicio.year, hoje.year + 1)}
    for nome, (maximo, media) in SUBSISTEMAS_EXEMPLO.items():
        d = inicio
        while d < hoje:
            doy = d.timetuple().tm_yday
            # cheio no fim da estação chuvosa (abril), mais baixo no fim da seca (novembro)
            sazonal = 0.22 * math.cos(2 * math.pi * (doy - 110) / 365)
            pct = min(0.98, max(0.08, media + sazonal + fator_ano[d.year] + rnd.uniform(-0.01, 0.01)))
            linhas.append(
                {"subsistema": nome, "data": d.isoformat(), "ear_max": maximo, "ear_verificada": round(maximo * pct, 1)}
            )
            d += timedelta(days=1)
    bandeiras = []
    a, m = hoje.year - 2, hoje.month
    while (a, m) <= (hoje.year, hoje.month + 1):
        nome = (
            ["Verde", "Verde", "Amarela", "Vermelha P1", "Vermelha P2", "Amarela"][(m + a) % 6]
            if m in range(6, 12)
            else "Verde"
        )
        bandeiras.append({"competencia": f"{a}-{m:02d}", "bandeira": nome, "adicional": BANDEIRAS_EXEMPLO[nome]})
        m += 1
        if m == 13:
            a, m = a + 1, 1
    # CMO semanal (custo de gerar mais energia): mais caro quando os reservatórios do ano estão baixos e na seca
    cmo, d = [], inicio - timedelta(days=inicio.weekday() + 2)  # semanas operativas começam no sábado
    while d < hoje:
        doy = d.timetuple().tm_yday
        seca = -math.cos(2 * math.pi * (doy - 110) / 365) - 6 * fator_ano.get(d.year, 0.0)
        cmo.append(
            {"semana": d.isoformat(), "cmo": round(max(0.0, 160 * math.exp(0.7 * seca) + rnd.uniform(-40, 40)), 2)}
        )
        d += timedelta(days=7)
    return {"ear": pd.DataFrame(linhas), "bandeiras": pd.DataFrame(bandeiras), "cmo": pd.DataFrame(cmo)}


# ---------------------------------------------------------------------------------------------
# Emprego formal: movimentações FICTÍCIAS no formato agregado do coletor do Novo Caged
# ---------------------------------------------------------------------------------------------

UF_CODIGO_EXEMPLO = {"SP": 35, "MG": 31, "RJ": 33, "PR": 41, "RS": 43, "SC": 42, "BA": 29, "GO": 52, "PE": 26, "CE": 23,
                     "PA": 15, "MT": 51, "ES": 32, "DF": 53, "AM": 13, "MA": 21, "MS": 50, "RN": 24, "PB": 25, "AL": 27,
                     "PI": 22, "SE": 28, "RO": 11, "TO": 17, "AC": 12, "AP": 16, "RR": 14}  # fmt: skip
PESO_SETOR = {"Serviços": 0.48, "Comércio": 0.22, "Indústria": 0.17, "Construção": 0.08, "Agropecuária": 0.05}
SALARIO_SETOR = {"Serviços": 2300, "Comércio": 1900, "Indústria": 2500, "Construção": 2400, "Agropecuária": 2000}


def gerar_emprego(seed: int = 3, hoje: date = HOJE_QUEIMADAS) -> dict[str, pd.DataFrame]:
    from dadofacil.coletores.anac_vra import _meses

    rnd = random.Random(seed)
    linhas, municipios = [], []
    # hoje = nov/2026 -> último mês publicado = out/2026 (o Caged sai com ~1 mês de atraso)
    meses = _meses(hoje, 13)
    for uf, cod in UF_CODIGO_EXEMPLO.items():
        porte = rnd.uniform(0.3, 3) if uf != "SP" else 8
        for k in range(1, 6):
            municipios.append({"codigo": f"{cod}{k:04d}", "nome": f"Município Exemplo {k}"})
        for ano, mes in meses:
            sazonal = -1.6 if mes == 12 else 1.2 if mes in (2, 3) else 1.0
            for setor, peso in PESO_SETOR.items():
                for k in range(1, 6):
                    fatia = peso * porte * (0.5 / k)
                    admissoes = int(9000 * fatia * rnd.uniform(0.9, 1.1))
                    saldo = int(admissoes * rnd.uniform(-0.02, 0.06) * sazonal)
                    n = int(admissoes * 0.9)
                    linhas.append(
                        {
                            "competencia": f"{ano}{mes:02d}",
                            "uf": str(cod),
                            "municipio": f"{cod}{k:04d}",
                            "grupamento": setor,
                            "admissoes": admissoes,
                            "desligamentos": admissoes - saldo,
                            "saldo": saldo,
                            "salario_soma": round(n * SALARIO_SETOR[setor] * rnd.uniform(0.85, 1.2), 2),
                            "salario_n": n,
                        }
                    )
    emprego = pd.DataFrame(linhas)
    # Perfil fictício: divide cada UF e mês entre sexo (1 homem, 3 mulher) e cor ou raça (1 a 6)
    base = emprego.groupby(["competencia", "uf"], as_index=False)[["admissoes", "salario_soma", "salario_n"]].sum()
    perfil = []
    for r in base.itertuples():
        for sexo, ps, fs in (("1", 0.57, 1.0), ("3", 0.43, 0.84)):
            for raca, pr, fr in (("1", 0.38, 1.15), ("2", 0.09, 0.88), ("3", 0.42, 0.9), ("4", 0.01, 1.2),
                                 ("5", 0.005, 0.8), ("6", 0.095, 1.0)):  # fmt: skip
                adm = int(r.admissoes * ps * pr)
                saldo = int(adm * rnd.uniform(-0.03, 0.06))
                n = int(r.salario_n * ps * pr)
                perfil.append(
                    {
                        "competencia": r.competencia,
                        "uf": r.uf,
                        "sexo": sexo,
                        "racacor": raca,
                        "admissoes": adm,
                        "desligamentos": adm - saldo,
                        "saldo": saldo,
                        "salario_soma": round(r.salario_soma * ps * pr * fs * fr, 2),
                        "salario_n": n,
                    }  # fmt: skip
                )
    return {"emprego": emprego, "emprego_perfil": pd.DataFrame(perfil), "municipios": pd.DataFrame(municipios)}


# ---------------------------------------------------------------------------------------------
# Preço dos alimentos: IPCA FICTÍCIO no formato do coletor do SIDRA
# ---------------------------------------------------------------------------------------------

LOCAIS_IPCA_EXEMPLO = {"BR": "Brasil", "1501": "Belém - PA", "1200401": "Rio Branco - AC", "3501": "São Paulo - SP"}
CATEGORIAS_IPCA_EXEMPLO = [
    "2101001.Aluguel residencial",
    "Índice geral", "1.Alimentação e bebidas", "11.Alimentação no domicílio", "12.Alimentação fora do domicílio",
    "1101.Cereais, leguminosas e oleaginosas", "1101002.Arroz", "1101051.Feijão - carioca (rajado)",
    "1103003.Batata-inglesa", "1103028.Tomate", "1105.Frutas", "1105010.Banana - prata", "1107.Carnes",
    "1107018.Contrafilé", "1107031.Carne de porco", "1110010.Frango inteiro", "1111004.Leite longa vida",
    "1111019.Queijo", "1112015.Pão francês", "1113013.Ovo de galinha", "1114022.Café moído", "1116010.Óleo de soja",
    "1117001.Açúcar refinado", "1114083.Refrigerante e água mineral", "1201001.Refeição", "1201003.Lanche",
    "2.Habitação", "3.Artigos de residência", "4.Vestuário", "5.Transportes", "6.Saúde e cuidados pessoais",
    "7.Despesas pessoais", "8.Educação", "9.Comunicação",
]  # fmt: skip


def gerar_alimentos(seed: int = 9, hoje: date = HOJE_QUEIMADAS) -> pd.DataFrame:
    from dadofacil.coletores.anac_vra import _meses

    rnd = random.Random(seed)
    tendencia = {c: rnd.uniform(-0.8, 1.4) for c in CATEGORIAS_IPCA_EXEMPLO}
    tendencia["Índice geral"] = 0.38
    linhas = []
    for local, nome in LOCAIS_IPCA_EXEMPLO.items():
        for ano, mes in _meses(hoje, 13):
            for cat in CATEGORIAS_IPCA_EXEMPLO:
                base = tendencia[cat] + rnd.uniform(-0.3, 0.3)
                for variavel, valor in (("mes", base + rnd.uniform(-1, 1)), ("12m", base * 12 + rnd.uniform(-3, 3))):
                    linhas.append(
                        {
                            "local": local,
                            "local_nome": nome,
                            "variavel": variavel,
                            "periodo": f"{ano}{mes:02d}",
                            "categoria": cat,
                            "valor": round(valor, 2),
                        }
                    )
    return pd.DataFrame(linhas)


# ---------------------------------------------------------------------------------------------
# Tarifas residenciais FICTÍCIAS por distribuidora (formato do coletor da ANEEL)
# ---------------------------------------------------------------------------------------------


def gerar_tarifas(seed: int = 13) -> pd.DataFrame:
    rnd = random.Random(seed)
    linhas = []
    for i, uf in enumerate(sorted(UF_CODIGO_EXEMPLO)):
        for k, outorga in ((1, "Concessão"), (2, "Permissão")):
            if k == 2 and i % 3:
                continue  # só alguns estados com cooperativa no exemplo
            tarifa = rnd.uniform(620, 980)
            reajuste = rnd.uniform(-0.04, 0.12)
            linhas.append(
                {
                    "sigla": f"DISTRIBUIDORA {uf}{'' if k == 1 else ' COOP'}",
                    "cnpj": f"{i:02d}{k:012d}",
                    "uf": uf,
                    "outorga": outorga,
                    "inicio": f"2026-{rnd.randint(1, 11):02d}-01",
                    "tarifa_mwh": round(tarifa, 2),
                    "inicio_anterior": "2025-06-01",
                    "tarifa_anterior_mwh": round(tarifa / (1 + reajuste), 2),
                }
            )
    return pd.DataFrame(linhas)


# ---------------------------------------------------------------------------------------------
# Combustíveis e gás: preços FICTÍCIOS no formato do coletor da ANP
# ---------------------------------------------------------------------------------------------

PRECO_BASE = {"gasolina": 6.2, "etanol": 4.3, "diesel": 6.3, "glp": 110.0}


def gerar_combustiveis(seed: int = 17, hoje: date = HOJE_QUEIMADAS) -> dict[str, pd.DataFrame]:
    from dadofacil.coletores.anac_vra import _meses

    rnd = random.Random(seed)
    cidades = [(c["uf"], c["capital"].upper()) for c in capitais()]
    cidades += [(uf, f"CIDADE EXEMPLO {k}") for uf, _ in cidades[:27] for k in (1, 2)]
    fator_uf = {uf: rnd.uniform(0.92, 1.12) for uf, _ in cidades}
    meses = _meses(hoje, 14)[1:]  # outubro/2026 é o último mês completo no exemplo
    precos, postos, postos_acima = [], [], []
    for i, (ano, mes) in enumerate(meses):
        tendencia = 1 + 0.004 * i
        for uf, cidade in cidades:
            for produto, base in PRECO_BASE.items():
                medio = base * fator_uf[uf] * tendencia * rnd.uniform(0.97, 1.03)
                precos.append(
                    {
                        "mes": f"{ano}-{mes:02d}",
                        "uf": uf,
                        "municipio": cidade,
                        "produto": produto,
                        "postos": rnd.randint(4, 40),
                        "preco_medio": round(medio, 3),
                        "preco_min": round(medio * 0.93, 2),
                    }
                )
                if i == len(meses) - 1:
                    for k in range(1, 4):
                        postos.append(
                            {
                                "mes": f"{ano}-{mes:02d}",
                                "uf": uf,
                                "municipio": cidade,
                                "produto": produto,
                                "revenda": f"POSTO EXEMPLO {k}",
                                "bandeira": "BRANCA",
                                "endereco": f"RUA EXEMPLO, {k * 100}",
                                "bairro": "CENTRO",
                                "data": f"{ano}-{mes:02d}-0{k + 2}",
                                "preco": round(medio * (0.92 + 0.02 * k), 2),
                            }
                        )
                    if produto != "glp" and cidade.startswith("CIDADE EXEMPLO 1"):
                        postos_acima.append(
                            {
                                **postos[-1],
                                "revenda": "POSTO EXEMPLO CARO",
                                "endereco": "AVENIDA EXEMPLO, 900",
                                "preco": round(medio * 1.18, 2),
                                "mediana": round(medio, 3),
                            }
                        )
    return {
        "combustiveis": pd.DataFrame(precos),
        "postos": pd.DataFrame(postos),
        "postos_acima": pd.DataFrame(postos_acima),
    }


# ---------------------------------------------------------------------------------------------
# Qualidade do ar: PM2.5 diário FICTÍCIO nas capitais (fumaça maior de agosto a outubro no Norte e
# no Centro-Oeste)
# ---------------------------------------------------------------------------------------------


def gerar_ar(seed: int = 21, hoje: date = HOJE_QUEIMADAS, dias: int = 400) -> pd.DataFrame:
    rnd = random.Random(seed)
    linhas = []
    for cap in capitais():
        fumaca = 45 if cap["regiao"] in ("Norte", "Centro-Oeste") else 10
        for i in range(dias, 0, -1):
            d = hoje - timedelta(days=i)
            pico = math.exp(-(((d.timetuple().tm_yday - 255) / 30) ** 2))  # pico em meados de setembro
            pm = 6 + fumaca * pico * rnd.uniform(0.5, 1.5) + rnd.uniform(0, 6)
            linhas.append({"geocode": cap["geocode"], "data": d.isoformat(), "pm25": round(pm, 1)})
    return pd.DataFrame(linhas)


CAUSAS_EXEMPLO = [
    ("Reação tardia ou ineficiente do condutor", 18),
    ("Ausência de reação do condutor", 14),
    ("Velocidade Incompatível", 10),
    ("Acessar a via sem observar a presença dos outros veículos", 9),
    ("Ingestão de álcool pelo condutor", 7),
    ("Condutor deixou de manter distância do veículo da frente", 7),
    ("Transitar na contramão", 5),
    ("Ultrapassagem Indevida", 4),
    ("Pista Escorregadia", 4),
    ("Condutor Dormindo", 3),
]
TIPOS_EXEMPLO = [
    ("Colisão traseira", 20),
    ("Saída de leito carroçável", 15),
    ("Colisão transversal", 13),
    ("Tombamento", 9),
    ("Colisão frontal", 6),
    ("Atropelamento de Pedestre", 4),
    ("Colisão lateral mesmo sentido", 10),
]


def gerar_acidentes(seed: int = 23, fim: date = date(2026, 10, 31)) -> pd.DataFrame:
    """Acidentes FICTÍCIOS nas rodovias federais, de jan/2024 até `fim`."""
    rnd = random.Random(seed)
    linhas = []
    causas, pesos_causa = zip(*CAUSAS_EXEMPLO, strict=True)
    tipos, pesos_tipo = zip(*TIPOS_EXEMPLO, strict=True)
    n = 0
    for cap in capitais():
        uf = cap["uf"]
        por_dia = rnd.uniform(0.6, 4.0)
        brs = rnd.sample(["101", "116", "153", "364", "040", "381", "230", "163", "070", "020"], 3)
        cidades = [cap["capital"].upper(), f"CIDADE EXEMPLO {uf} 1", f"CIDADE EXEMPLO {uf} 2"]
        d = date(2024, 1, 1)
        while d <= fim:
            feriado = d.month in (1, 7, 12)
            for _ in range(int(por_dia * (1.3 if feriado else 1.0) * rnd.uniform(0.3, 1.7) + 0.5)):
                n += 1
                br = rnd.choices(brs, weights=[5, 3, 1])[0]
                km = rnd.choice([rnd.uniform(0, 40), rnd.uniform(0, 600)])  # parte concentrada perto do km 0
                hora = rnd.choices(
                    range(24), weights=[2, 2, 2, 2, 2, 3, 4, 5, 5, 5, 5, 5, 5, 5, 5, 6, 6, 7, 8, 7, 5, 4, 3, 2]
                )[0]
                grave = rnd.random()
                mortos = 1 if grave < 0.07 else 0
                feridos_graves = rnd.choice([1, 2]) if grave < 0.2 else 0
                linhas.append(
                    {
                        "id": str(n),
                        "data": d.isoformat(),
                        "horario": f"{hora:02d}:{rnd.randint(0, 59):02d}:00",
                        "uf": uf,
                        "br": br,
                        "km": f"{km:.1f}",
                        "municipio": rnd.choices(cidades, weights=[5, 2, 2])[0],
                        "causa": rnd.choices(causas, weights=pesos_causa)[0],
                        "tipo": rnd.choices(tipos, weights=pesos_tipo)[0],
                        "classificacao": "Com Vítimas Fatais"
                        if mortos
                        else ("Com Vítimas Feridas" if grave < 0.75 else "Sem Vítimas"),
                        "mortos": str(mortos),
                        "feridos_graves": str(feridos_graves),
                        "feridos_leves": str(rnd.choice([0, 1, 1, 2]) if grave < 0.75 else 0),
                        "veiculos": str(rnd.choice([1, 2, 2, 3])),
                    }
                )
            d += timedelta(days=1)
    return pd.DataFrame(linhas)


# ---------------------------------------------------------------------------------------------
# Dólar (PTAX) e IPCA histórico FICTÍCIOS (formato do coletor de economia)
# ---------------------------------------------------------------------------------------------


def gerar_economia(seed: int = 21, hoje: date = HOJE_QUEIMADAS) -> dict[str, pd.DataFrame]:
    rnd = random.Random(seed)
    dias, valor, d = [], 3.9, hoje - timedelta(days=365 * 10)
    while d <= hoje:
        if d.weekday() < 5:  # PTAX só em dia útil
            valor = max(3.0, valor * math.exp(rnd.gauss(0.00012, 0.008)))
            dias.append({"data": d.isoformat(), "valor": round(valor, 4)})
        d += timedelta(days=1)
    meses, indice = [], []
    ano, mes = hoje.year - 11, hoje.month
    for _ in range(12 * 11):
        mes += 1
        if mes > 12:
            ano, mes = ano + 1, 1
        if (ano, mes) >= (hoje.year, hoje.month):
            break
        v = max(-0.6, rnd.gauss(0.42, 0.3))
        meses.append((f"{ano}{mes:02d}", v))
        indice.append(v)
    linhas = []
    for i, (periodo, v) in enumerate(meses):
        linhas.append({"periodo": periodo, "variavel": "mes", "valor": round(v, 2)})
        if i >= 11:
            acum = math.prod(1 + x / 100 for x in indice[i - 11 : i + 1]) - 1
            linhas.append({"periodo": periodo, "variavel": "12m", "valor": round(acum * 100, 2)})
    salario = [
        {"data": f"{a}-{m:02d}-01", "valor": 1518.0 if a < 2026 else 1621.0}
        for a in (2024, 2025, 2026)
        for m in range(1, 13)
        if (a, m) <= (hoje.year, hoje.month)
    ]
    return {
        "dolar": pd.DataFrame(dias),
        "ipca_historico": pd.DataFrame(linhas),
        "salario_minimo": pd.DataFrame(salario),
        "igpm": pd.DataFrame(
            [
                {"data": f"{a}-{m:02d}-01", "valor": round(((a * 12 + m) % 7 - 2.5) / 5, 2)}
                for a in (2023, 2024, 2025, 2026)
                for m in range(1, 13)
                if (a, m) <= (hoje.year, hoje.month)
            ]
        ),
    }


def gerar_rios(seed: int = 31, hoje: date = HOJE_QUEIMADAS) -> dict[str, pd.DataFrame]:
    """Duas estações fictícias com cheia no começo do ano e seca no fim, como os rios da Amazônia."""
    rnd = random.Random(seed)
    estacoes = [
        {"codigo": 99000001, "uf": "RO", "estacao": "ESTACAO EXEMPLO 1", "rio": "RIO EXEMPLO",
         "municipio": "PORTO VELHO", "capital": 1, "area": "1000000", "latitude": "-8.76", "longitude": "-63.9",
         "ordem": 0},
        {"codigo": 99000002, "uf": "RO", "estacao": "ESTACAO EXEMPLO 2", "rio": "RIO MODELO",
         "municipio": "CIDADE EXEMPLO 1", "capital": 0, "area": "50000", "latitude": "-10.0", "longitude": "-62.0",
         "ordem": 1},
    ]  # fmt: skip
    linhas = []
    for e, amplitude, media in ((estacoes[0], 600, 900), (estacoes[1], 200, 400)):
        fator = {a: rnd.gauss(0, 0.15) for a in range(hoje.year - 10, hoje.year + 1)}
        d = date(hoje.year - 10, 1, 1)
        while d <= hoje:
            doy = d.timetuple().tm_yday
            cota = media + amplitude * (1 + fator[d.year]) * math.cos(2 * math.pi * (doy - 80) / 365) + rnd.gauss(0, 8)
            fonte = "telemetria" if (hoje - d).days < 30 else "historico"
            linhas.append({"codigo": e["codigo"], "data": d.isoformat(), "cota": round(cota, 1), "fonte": fonte})
            d += timedelta(days=1)
    return {"rios_estacoes": pd.DataFrame(estacoes), "rios_niveis": pd.DataFrame(linhas)}


def gerar_calor(seed: int = 41, hoje: date = HOJE_QUEIMADAS) -> pd.DataFrame:
    """Temperatura FICTÍCIA nas capitais: estação do ano, aquecimento de 0,25 °C por década e ruído.
    A previsão (últimos 60 dias e próximos 7) fica 0,8 °C acima do histórico, como acontece entre modelos."""
    import numpy as np

    rng = np.random.default_rng(seed)
    partes = []
    for cap in capitais():
        lat = float(cap["lat"])
        base = 31 + (abs(lat) < 10) * 1.5 - max(abs(lat) - 15, 0) * 0.35
        amplitude = 1.2 + max(abs(lat) - 10, 0) * 0.25
        dias = pd.date_range(date(1981, 1, 1), hoje - timedelta(days=5))
        anos = (dias.year - 1981 + dias.dayofyear / 366) / 10
        sazonal = amplitude * np.cos(2 * np.pi * (dias.dayofyear - (15 if lat < -10 else 260)) / 365)
        anomalia = pd.Series(rng.normal(0, 0.8, len(dias))).ewm(alpha=0.3).mean().to_numpy()
        tmax = base + sazonal + 0.25 * anos + anomalia + rng.normal(0, 0.9, len(dias))
        hist = pd.DataFrame({"data": dias.strftime("%Y-%m-%d"), "tmax": tmax.round(1)})
        hist["tmin"] = (hist["tmax"] - 9 + rng.normal(0, 0.8, len(dias))).round(1)
        hist["sensacao"] = (hist["tmax"] + 3 + rng.normal(0, 0.8, len(dias))).round(1)
        partes.append(hist.assign(geocode=cap["geocode"], fonte="era5"))
        prev_dias = pd.date_range(hoje - timedelta(days=60), hoje + timedelta(days=6))
        ref = hist.set_index("data")["tmax"]
        p = [ref.get(d.strftime("%Y-%m-%d"), float(np.mean(tmax[-30:]))) + 0.8 + rng.normal(0, 0.3) for d in prev_dias]
        prev = pd.DataFrame({"data": prev_dias.strftime("%Y-%m-%d"), "tmax": np.round(p, 1)})
        prev["tmin"] = (prev["tmax"] - 9).round(1)
        prev["sensacao"] = (prev["tmax"] + 3).round(1)
        partes.append(prev.assign(geocode=cap["geocode"], fonte="previsao"))
    return pd.concat(partes, ignore_index=True)[["geocode", "data", "tmax", "tmin", "sensacao", "fonte"]]


def gerar_desmatamento(seed: int = 51, hoje: date = HOJE_QUEIMADAS) -> dict[str, pd.DataFrame]:
    """Desmatamento FICTÍCIO: taxas por estado da Amazônia Legal, área mapeada por município e avisos mensais."""
    rnd = random.Random(seed)
    amazonia = {
        "RO": ["1100205", "1100023", "1100122"],
        "AC": ["1200401", "1200203"],
        "AM": ["1302603", "1300144"],
        "PA": ["1500107", "1505106", "1508126"],
        "MT": ["5103403", "5106752"],
    }
    nomes = {
        "1100205": "Porto Velho", "1100023": "Ariquemes", "1100122": "Ji-Paraná", "1200401": "Rio Branco",
        "1200203": "Cruzeiro do Sul", "1302603": "Manaus", "1300144": "Apuí", "1500107": "Abaetetuba",
        "1505106": "Óbidos", "1508126": "Uruará", "5103403": "Cuiabá", "5106752": "Pontes e Lacerda",
    }  # fmt: skip
    taxas, inc, av = [], [], []

    def incremento(bioma, ano, nivel, codigo, nome, uf, area):
        inc.append({"bioma": bioma, "ano": ano, "nivel": nivel, "codigo": codigo, "nome": nome, "uf": uf,
                    "area_km2": round(area, 2)})  # fmt: skip

    for uf, muns in amazonia.items():
        base = rnd.uniform(300, 3000)
        for ano in range(1988, hoje.year + 1):
            fator = 1.6 if ano < 2005 else 0.5 if ano < 2019 else 0.9 if ano < 2023 else 0.45
            taxas.append({"ano": ano, "uf": uf, "taxa_km2": round(base * fator * rnd.uniform(0.7, 1.3))})
        for ano in range(2008, hoje.year + 1):
            total = 0.0
            for m in muns:
                a = base * 0.15 * rnd.uniform(0.2, 1.5) * (0.5 if ano >= 2023 else 1)
                total += a
                incremento("amazonia", ano, "mun", m, nomes[m], uf, a)
            incremento("amazonia", ano, "uf", uf, uf, uf, total)
        for mes in pd.period_range("2023-08", pd.Timestamp(hoje), freq="M"):
            seca = 2.0 if mes.month in (6, 7, 8, 9) else 0.6
            for m in muns:
                area = round(base * 0.004 * seca * rnd.uniform(0.3, 1.7), 3)
                av.append({"bioma": "amazonia", "mes": str(mes), "uf": uf, "municipio": nomes[m].upper(), "codigo": m,
                           "area_km2": area})  # fmt: skip
    for ano in range(2013, hoje.year + 1):
        incremento("cerrado", ano, "uf", "MT", "MT", "MT", rnd.uniform(800, 2000))
        incremento("cerrado", ano, "mun", "5103403", "Cuiabá", "MT", rnd.uniform(5, 40))
    return {
        "desmatamento_taxas": pd.DataFrame(taxas),
        "desmatamento_incrementos": pd.DataFrame(inc),
        "desmatamento_avisos": pd.DataFrame(av),
    }


def gerar_moradia(seed: int = 61, hoje: date = HOJE_QUEIMADAS) -> dict[str, pd.DataFrame]:
    """Moradia FICTÍCIA: imóveis financiados e crédito (Banco Central) e custo do m² (SINAPI) por estado."""
    rnd = random.Random(seed)
    ufs = ["AC", "AL", "AM", "AP", "BA", "CE", "DF", "ES", "GO", "MA", "MG", "MS", "MT", "PA", "PB", "PE", "PI",
           "PR", "RJ", "RN", "RO", "RR", "RS", "SC", "SE", "SP", "TO"]  # fmt: skip
    bcb, sinapi = [], []
    ultimo = date(hoje.year, hoje.month, 1)
    meses = [(ultimo.year * 12 + ultimo.month - 1 - k) for k in range(12 * 12, 0, -1)]
    for local in [*ufs, "BR"]:
        escala = 30 if local == "BR" else rnd.uniform(0.3, 6)
        preco = rnd.uniform(180_000, 420_000)
        custo = rnd.uniform(1300, 1700)
        for i, ym in enumerate(meses):
            mes = f"{ym // 12}-{ym % 12 + 1:02d}"
            fator = 1.06 ** (i / 12)
            n = escala * 100 * rnd.uniform(0.8, 1.2) * (0.15 if i == len(meses) - 1 else 1)
            ap = round(n * 0.6)
            for serie, valor in (
                ("valor_compra", round(preco * fator * rnd.uniform(0.95, 1.05), -3)),
                ("apartamentos", ap),
                ("casas", round(n) - ap),
                ("area", round(rnd.uniform(60, 80), 2)),
                ("credito_sfh", round(n * preco * fator * 0.4)),
                ("credito_fgts", round(n * preco * fator * 0.3)),
                ("juros_sfh", round(rnd.uniform(11, 13), 2)),
                ("juros_fgts", round(rnd.uniform(7, 8.5), 2)),
            ):
                bcb.append({"mes": mes, "local": local, "serie": serie, "valor": valor})
            sinapi.append({"mes": mes, "local": local, "custo_m2": round(custo * 1.05 ** (i / 12), 2)})
    return {"moradia_bcb": pd.DataFrame(bcb), "moradia_sinapi": pd.DataFrame(sinapi)}
