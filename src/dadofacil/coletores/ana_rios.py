"""Nível dos rios: HidroWebService da ANA (Agência Nacional de Águas e Saneamento Básico).

Para cada estado, escolhemos até 6 estações de rio com envio automático (telemétricas) em funcionamento:
a da capital primeiro, depois as das cidades com mais moradores (Censo 2022), uma por cidade; sem a
população, as dos maiores rios. De cada uma vêm:
- o nível dos últimos 30 dias, medido a cada 15 minutos (série telemétrica "adotada"), virando média do dia;
- o histórico diário dos últimos 10 anos (série de cotas), para saber o que é normal em cada época do ano.
  A API entrega no máximo 366 dias por pedido; os anos fechados ficam em data/cache/rios e não são baixados
  de novo.

Quando a ANA cai no meio da coleta (503/504), cada pedido é tentado de novo algumas vezes; se ela seguir fora,
o coletor espera 5 minutos e tenta outra vez os estados que ficaram para trás. Se ainda assim não vier, cada
estado fica com a última cópia guardada (estações escolhidas, ano corrente e telemetria), em vez de sumir.

A API pede usuário e senha (cadastro na ANA); eles nunca ficam no código:
- no GitHub Actions, vêm dos segredos ANA_USUARIO e ANA_SENHA;
- no computador, das variáveis de ambiente de mesmo nome ou, se não existirem, são perguntados na hora
  (a senha não aparece na tela nem fica no histórico do terminal).

    python -m dadofacil.coletores.ana_rios --explorar        # mostra o formato das respostas (sem a senha)
    python -m dadofacil.coletores.ana_rios --explorar --uf AM

Documentação: https://www.ana.gov.br/hidrowebservice/swagger-ui/index.html
"""

from __future__ import annotations

import argparse
import getpass
import json
import logging
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import date, timedelta
from pathlib import Path

import pandas as pd

from dadofacil import config
from dadofacil.http import NAVEGADOR

log = logging.getLogger(__name__)

BASE = "https://www.ana.gov.br/hidrowebservice/EstacoesTelemetricas"
# Nomes dos parâmetros exatamente como a API espera (com acento e espaço)
P_CODIGO = "Código da Estação"
P_FILTRO = "Tipo Filtro Data"
P_DATA_BUSCA = "Data de Busca (yyyy-MM-dd)"
P_INTERVALO = "Range Intervalo de busca"
P_DATA_INICIAL = "Data Inicial (yyyy-MM-dd)"
P_DATA_FINAL = "Data Final (yyyy-MM-dd)"
P_UF = "Unidade Federativa"

# Estação do Rio Madeira em Porto Velho (a mais conhecida do estado), para o teste da exploração
EXEMPLO_RO = 15400000
ANOS_HISTORICO = 10  # janela sempre completa (o normal da época usa estes anos)
ANO_INICIO = 1990  # para recordes e grandes cheias e secas, o histórico vai até aqui, aos poucos
MAX_ANOS_ANTIGOS = 4  # anos antigos baixados por estação a cada execução (os fechados ficam em cache)
MAX_MESES_TELEMETRIA = 12  # meses de telemetria antiga por estação a cada execução
MIN_DIAS_CONVENCIONAL = 365  # nos 3 últimos anos fechados; abaixo disso a estação é "só automática"
POR_UF = 6
# Estações que entram sempre, além das escolhidas automaticamente (pedidos de leitores).
# RO: rio Machado (Ji-Paraná) em Ji-Paraná; entra mesmo que a estação não seja automática.
EXTRAS = {"RO": (15560000,)}
COLUNAS_ESTACOES = ["codigo", "uf", "estacao", "rio", "municipio", "capital", "area", "latitude", "longitude", "ordem"]
COLUNAS_NIVEIS = ["codigo", "data", "cota", "fonte"]


class ErroANA(RuntimeError):
    pass


class ANAForaDoAr(ErroANA):
    """O servidor da ANA parou de responder: os pedidos seguintes usam o que está guardado em cache."""


TEMPORARIOS = (429, 500, 502, 503, 504)
ESPERAS = (10, 30, 60)  # segundos entre novas tentativas de um mesmo pedido
FALHAS_PARA_FORA = 3  # pedidos seguidos que falharam mesmo depois das novas tentativas
PAUSA_RODADA = 300  # quando a ANA cai, espera 5 minutos e tenta de novo os estados que ficaram para trás


def credenciais() -> tuple[str, str]:
    usuario, senha = os.environ.get("ANA_USUARIO", ""), os.environ.get("ANA_SENHA", "")
    if (not usuario or not senha) and not sys.stdin.isatty():
        raise ErroANA("Faltam os segredos ANA_USUARIO e ANA_SENHA")
    usuario = usuario or input("Usuário da ANA: ").strip()
    senha = senha or getpass.getpass("Senha da ANA (não aparece na tela): ")
    if not usuario or not senha:
        raise ErroANA("Faltam usuário e senha da ANA (ANA_USUARIO e ANA_SENHA)")
    return usuario, senha


def _pedir(caminho: str, params: dict | None = None, cabecalhos: dict | None = None, timeout: int = 120) -> dict:
    url = f"{BASE}/{caminho}"
    if params:
        url += "?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(
        url, headers={"User-Agent": NAVEGADOR, "Accept": "application/json", **(cabecalhos or {})}
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return json.loads(r.read())
    except urllib.error.HTTPError as e:
        corpo = e.read()[:300].decode("utf-8", "replace")
        if "<html" in corpo.lower():  # página de erro do servidor: só o código interessa
            corpo = "servidor fora do ar" if e.code in TEMPORARIOS else "erro do servidor"
        raise ErroANA(f"HTTP {e.code} em {caminho}: {corpo}") from e
    except (urllib.error.URLError, TimeoutError, OSError) as e:
        raise ErroANA(f"sem resposta em {caminho}: {e}") from e


def _temporario(erro: ErroANA) -> bool:
    texto = str(erro)
    return texto.startswith("sem resposta") or any(f"HTTP {c} " in texto for c in TEMPORARIOS)


def _achar_token(itens) -> str | None:
    """O token vem dentro de "items": como texto ou num campo cujo nome tem "token"."""
    if isinstance(itens, str):
        return itens
    if isinstance(itens, dict):
        for chave in sorted(itens, key=lambda k: ("autentic" not in k.lower(), k)):
            valor = itens[chave]
            if "token" in chave.lower() and isinstance(valor, str) and len(valor) > 20:
                return valor
        for valor in itens.values():
            achado = _achar_token(valor)
            if achado:
                return achado
    if isinstance(itens, list):
        for valor in itens:
            achado = _achar_token(valor)
            if achado:
                return achado
    return None


def _forma(valor, nivel: int = 0):
    """Estrutura da resposta sem os valores (para mostrar sem vazar o token)."""
    if isinstance(valor, dict) and nivel < 3:
        return {k: _forma(v, nivel + 1) for k, v in valor.items()}
    if isinstance(valor, list):
        return [_forma(valor[0], nivel + 1)] if valor else []
    if isinstance(valor, str):
        return f"texto({len(valor)})"
    return type(valor).__name__


def autenticar(usuario: str, senha: str, mostrar_forma: bool = False) -> str:
    """Troca usuário e senha por um token (vale por um tempo; renovamos a cada execução)."""
    r = _pedir("OAUth/v1", cabecalhos={"Identificador": usuario, "Senha": senha})
    if mostrar_forma:
        print("Formato da resposta do login (sem valores):", json.dumps(_forma(r), ensure_ascii=False))
    token = _achar_token(r.get("items"))
    if not token:
        raise ErroANA(f"A ANA não devolveu o token: {r.get('message') or _forma(r.get('items'))}")
    return token.strip()


class ClienteANA:
    # A documentação não diz como mandar o token: testamos os jeitos comuns e ficamos com o que funcionar
    FORMATOS = [
        lambda t: {"Authorization": f"Bearer {t}"},
        lambda t: {"Authorization": t},
        lambda t: {"token": t},
        lambda t: {"Token": f"Bearer {t}"},
    ]

    def __init__(self, token: str, esperas: tuple[int, ...] = ESPERAS):
        self.token = token.removeprefix("Bearer ").strip()
        self.formato = 0
        self.esperas = esperas
        self.falhas_seguidas = 0

    @property
    def fora_do_ar(self) -> bool:
        return self.falhas_seguidas >= FALHAS_PARA_FORA

    def get(self, caminho: str, params: dict) -> dict:
        """Pedido com novas tentativas quando o servidor está sobrecarregado (503/504). Depois de alguns
        pedidos seguidos sem resposta, desiste de vez (ANAForaDoAr) para não ficar esperando à toa."""
        if self.fora_do_ar:
            raise ANAForaDoAr(f"ANA fora do ar; {caminho} não foi pedido")
        for espera in (*self.esperas, None):
            try:
                r = self._get(caminho, params)
                self.falhas_seguidas = 0
                return r
            except ErroANA as e:
                if not _temporario(e):
                    raise
                if espera is None:
                    self.falhas_seguidas += 1
                    raise
                time.sleep(espera)
        raise AssertionError  # inalcançável

    def _get(self, caminho: str, params: dict) -> dict:
        ultimo = None
        for i in [self.formato, *[j for j in range(len(self.FORMATOS)) if j != self.formato]]:
            try:
                r = _pedir(caminho, params, self.FORMATOS[i](self.token))
                if i != self.formato:
                    log.info("ANA: token aceito no formato %d", i)
                self.formato = i
                return r
            except ErroANA as e:
                if "HTTP 401" not in str(e):
                    raise
                ultimo = e
        raise ultimo

    def inventario(self, uf: str) -> list[dict]:
        return self.get("HidroInventarioEstacoes/v1", {P_UF: uf}).get("items") or []

    def telemetrica(self, codigo: int, dia: date, intervalo: str = "DIAS_30") -> list[dict]:
        params = {P_CODIGO: codigo, P_FILTRO: "DATA_LEITURA", P_DATA_BUSCA: dia.isoformat(), P_INTERVALO: intervalo}
        return self.get("HidroinfoanaSerieTelemetricaAdotada/v1", params).get("items") or []

    def cotas(self, codigo: int, inicio: date, fim: date) -> list[dict]:
        params = {P_CODIGO: codigo, P_FILTRO: "DATA_LEITURA", P_DATA_INICIAL: inicio.isoformat(),
                  P_DATA_FINAL: fim.isoformat()}  # fmt: skip
        return self.get("HidroSerieCotas/v1", params).get("items") or []


CAPITAIS = {
    "AC": "RIO BRANCO", "AL": "MACEIO", "AP": "MACAPA", "AM": "MANAUS", "BA": "SALVADOR", "CE": "FORTALEZA",
    "DF": "BRASILIA", "ES": "VITORIA", "GO": "GOIANIA", "MA": "SAO LUIS", "MT": "CUIABA", "MS": "CAMPO GRANDE",
    "MG": "BELO HORIZONTE", "PA": "BELEM", "PB": "JOAO PESSOA", "PR": "CURITIBA", "PE": "RECIFE", "PI": "TERESINA",
    "RJ": "RIO DE JANEIRO", "RN": "NATAL", "RS": "PORTO ALEGRE", "RO": "PORTO VELHO", "RR": "BOA VISTA",
    "SC": "FLORIANOPOLIS", "SP": "SAO PAULO", "SE": "ARACAJU", "TO": "PALMAS",
}  # fmt: skip


def _sem_acento(texto) -> str:
    import unicodedata

    return unicodedata.normalize("NFKD", str(texto or "")).encode("ascii", "ignore").decode().upper().strip()


def _numero(v) -> float:
    try:
        return float(str(v).replace(",", "."))
    except (TypeError, ValueError):
        return 0.0


def inicio_estacao(e: dict, campos: tuple[str, ...] | None = None) -> str:
    """Primeira data de medição da estação no inventário (AAAA-MM-DD), ou "9999" se não houver."""
    campos = campos or (
        "Data_Periodo_Escala_Inicio",
        "Data_Periodo_Registrador_Nivel_Inicio",
        "Data_Periodo_Telemetrica_Inicio",
    )
    datas = [str(e.get(c) or "")[:10] for c in campos]
    datas = [d for d in datas if d[:2] in ("19", "20") and not d.startswith("1800")]
    return min(datas) if datas else "9999"


def _chave_cidade(nome) -> str:
    """Nome da cidade sem acento, espaço, hífen nem apóstrofo (a ANA e o IBGE escrevem diferente)."""
    return "".join(c for c in _sem_acento(nome) if c.isalnum())


def populacao_cidades(uf: str) -> dict[str, int]:
    """Moradores por cidade do estado (Censo 2022), do arquivo já publicado de saneamento."""
    arq = config.PUBLICADO_DIR / "saneamento" / "uf" / f"{uf}.json"
    if not arq.exists():
        return {}
    municipios = json.loads(arq.read_text(encoding="utf-8")).get("municipios", [])
    return {_chave_cidade(m["nome"]): int(m["pop"]) for m in municipios if m.get("pop")}


def escolher_estacoes(
    inventario: list[dict], uf: str, maximo: int = POR_UF, populacao: dict[str, int] | None = None
) -> list[dict]:
    """Estações de rio com envio automático (telemétricas) em funcionamento: a da capital primeiro,
    depois as das cidades com mais moradores, sem repetir cidade. Empate ou sem população: maior rio."""
    populacao = populacao or {}
    candidatas = [
        e for e in inventario
        if str(e.get("Tipo_Estacao", "")).lower().startswith("fluvio")
        and str(e.get("Tipo_Estacao_Telemetrica")) == "1" and str(e.get("Operando")) == "1"
    ]  # fmt: skip
    capital = CAPITAIS.get(uf, "")
    inicio = inicio_estacao

    # na capital, a estação com histórico mais longo (é a de referência da cidade); fora dela, as cidades
    # maiores e, dentro da mesma cidade, o maior rio
    candidatas.sort(
        key=lambda e: (
            _sem_acento(e.get("Municipio_Nome")) != capital,
            inicio(e) if _sem_acento(e.get("Municipio_Nome")) == capital else "",
            -populacao.get(_chave_cidade(e.get("Municipio_Nome")), 0),
            -_numero(e.get("Area_Drenagem")),
        )
    )
    escolhidas, cidades = [], set()
    for e in candidatas:
        cidade = _sem_acento(e.get("Municipio_Nome"))
        if cidade in cidades:
            continue
        cidades.add(cidade)
        escolhidas.append(e)
        if len(escolhidas) >= maximo:
            break
    # extras: entram mesmo acima do máximo e mesmo sem telemetria (o histórico vem da série de cotas)
    ja = {str(e.get("codigoestacao")) for e in escolhidas}
    for codigo in EXTRAS.get(uf, ()):
        if str(codigo) in ja:
            continue
        for e in inventario:
            if str(e.get("codigoestacao")) == str(codigo) and str(e.get("Operando")) == "1":
                escolhidas.append(e)
                break
    return escolhidas


def ler_cotas(itens: list[dict]) -> pd.DataFrame:
    """Série de cotas (uma linha por mês, com Cota_01..Cota_31) -> um nível por dia, em cm.
    Quando o mês vem bruto (1) e consistido (2), fica o consistido."""
    linhas = []
    for item in itens or []:
        mes = pd.to_datetime(str(item.get("Data_Hora_Dado") or "")[:10], errors="coerce")
        if pd.isna(mes):
            continue
        consist = str(item.get("nivelconsistencia") or "1")
        for dia in range(1, 32):
            valor = item.get(f"Cota_{dia:02d}")
            if valor in (None, ""):
                continue
            try:
                data = mes.replace(day=dia)
            except ValueError:  # 31 de um mês de 30 dias
                continue
            linhas.append({"data": data.date().isoformat(), "cota": _numero(valor), "consist": consist})
    if not linhas:
        return pd.DataFrame(columns=["data", "cota"])
    df = pd.DataFrame(linhas).sort_values(["data", "consist"])
    return df.drop_duplicates("data", keep="last")[["data", "cota"]].reset_index(drop=True)


def ler_telemetria(itens: list[dict]) -> pd.DataFrame:
    """Leituras a cada 15 minutos -> média do dia, em cm (só leituras com valor)."""
    linhas = [
        {"data": str(i.get("Data_Hora_Medicao"))[:10], "cota": _numero(i.get("Cota_Adotada"))}
        for i in itens or []
        if i.get("Cota_Adotada") not in (None, "") and i.get("Data_Hora_Medicao")
    ]
    if not linhas:
        return pd.DataFrame(columns=["data", "cota"])
    df = pd.DataFrame(linhas)
    return df.groupby("data", as_index=False)["cota"].mean().round(1)


def _ler_csv(arquivo: Path) -> pd.DataFrame:
    if arquivo.exists():
        return pd.read_csv(arquivo, dtype={"data": str})
    return pd.DataFrame(columns=["data", "cota"])


def _ano_convencional(cliente: ClienteANA, codigo: int, ano: int, hoje: date, pasta: Path) -> pd.DataFrame:
    """Um ano da série de cotas. Ano fechado: do cache ou baixado e guardado. Ano corrente: sempre baixado,
    com cópia à parte (para não passar por ano fechado em janeiro). Levanta ErroANA se a ANA falhar."""
    cache = pasta / f"{codigo}_{ano}.csv"
    if ano < hoje.year and cache.exists():
        return _ler_csv(cache)
    if ano == hoje.year:
        cache = pasta / f"{codigo}_{ano}_parcial.csv"
    df = ler_cotas(cliente.cotas(codigo, date(ano, 1, 1), min(date(ano, 12, 31), hoje)))
    df.to_csv(cache, index=False)
    if ano < hoje.year:
        (pasta / f"{codigo}_{ano}_parcial.csv").unlink(missing_ok=True)
    return df


def _historico(cliente: ClienteANA, codigo: int, hoje: date, pasta: Path, inicio: str = "9999"):
    """Série diária de cotas (estações convencionais).
    - Últimos ANOS_HISTORICO anos e o corrente: sempre completos. Se a ANA falhar, fica a cópia guardada.
    - Anos antigos (até ANO_INICIO, ou até o início da estação): MAX_ANOS_ANTIGOS por execução, do mais
      novo para o mais velho; uma falha aqui só adia o download para a próxima semana.
    Devolve (série, se usou cópia no lugar de dado novo)."""
    partes, de_cache = [], False
    for ano in range(hoje.year - ANOS_HISTORICO, hoje.year + 1):
        try:
            partes.append(_ano_convencional(cliente, codigo, ano, hoje, pasta))
        except ErroANA as e:
            if not isinstance(e, ANAForaDoAr):
                log.warning("ANA: histórico de %s em %d falhou: %s", codigo, ano, e)
            de_cache = True
            cache = pasta / (f"{codigo}_{ano}_parcial.csv" if ano == hoje.year else f"{codigo}_{ano}.csv")
            partes.append(_ler_csv(cache))
    primeiro = max(ANO_INICIO, int(inicio[:4]) if inicio[:4].isdigit() else ANO_INICIO)
    novos = 0
    for ano in range(hoje.year - ANOS_HISTORICO - 1, primeiro - 1, -1):
        cache = pasta / f"{codigo}_{ano}.csv"
        if cache.exists():
            partes.append(_ler_csv(cache))
            continue
        if novos >= MAX_ANOS_ANTIGOS or cliente.fora_do_ar:
            continue
        novos += 1
        try:
            partes.append(_ano_convencional(cliente, codigo, ano, hoje, pasta))
        except ErroANA:
            pass  # tenta de novo na próxima execução
    partes = [p for p in partes if len(p)]
    serie = pd.concat(partes, ignore_index=True) if partes else pd.DataFrame(columns=["data", "cota"])
    return serie.sort_values("data").reset_index(drop=True), de_cache


def _so_automatica(hist: pd.DataFrame, hoje: date) -> bool:
    """A estação quase não tem série de cotas nos 3 últimos anos fechados (só mede pela telemetria)."""
    anos = {str(a) for a in range(hoje.year - 3, hoje.year)}
    return int(hist["data"].astype(str).str[:4].isin(anos).sum()) < MIN_DIAS_CONVENCIONAL


def _meses_telemetria(hoje: date, inicio: str, anos: int = ANOS_HISTORICO) -> list[pd.Period]:
    """Meses fechados, do mais recente para o mais antigo, até `anos` anos atrás ou até o início da
    telemetria da estação."""
    limite = f"{hoje.year - anos}-01-01"
    if inicio[:2] in ("19", "20"):
        limite = max(limite, inicio[:7] + "-01")
    return list(pd.period_range(limite, pd.Timestamp(hoje), freq="M")[:-1][::-1])  # sem o mês corrente


def _telemetria_antiga(cliente: ClienteANA, codigo: int, meses: list[pd.Period], pasta: Path) -> pd.DataFrame:
    """Telemetria de meses passados (média do dia), mês a mês. Meses fechados ficam em cache; a cada
    execução baixa até MAX_MESES_TELEMETRIA meses que faltam, na ordem da lista."""
    partes, novos = [], 0
    for mes in meses:
        cache = pasta / f"{codigo}_tele_{mes}.csv"
        if cache.exists():
            partes.append(_ler_csv(cache))
            continue
        if novos >= MAX_MESES_TELEMETRIA or cliente.fora_do_ar:
            continue
        novos += 1
        try:
            df = ler_telemetria(cliente.telemetrica(codigo, mes.end_time.date()))
        except ErroANA:
            continue  # tenta de novo na próxima execução
        df = df[df["data"].str[:7] == str(mes)]
        df.to_csv(cache, index=False)
        partes.append(df)
    partes = [p for p in partes if len(p)]
    return pd.concat(partes, ignore_index=True) if partes else pd.DataFrame(columns=["data", "cota"])


def _meses_sem_cotas(hist: pd.DataFrame, hoje: date) -> list[pd.Period]:
    """Nos últimos 12 meses fechados, os que a série de cotas ainda não cobre (ela sai com meses de atraso)."""
    dias = hist["data"].astype(str).str[:7].value_counts()
    return [m for m in _meses_telemetria(hoje, "", anos=1)[:12] if dias.get(str(m), 0) < 20]


def _estacoes_da_uf(cliente: ClienteANA, uf: str, pasta: Path) -> tuple[list[dict], bool]:
    """Estações escolhidas do estado; se o inventário falhar, usa a última escolha guardada."""
    cache = pasta / f"estacoes_{uf}.json"
    try:
        escolhidas = escolher_estacoes(cliente.inventario(uf), uf, populacao=populacao_cidades(uf))
    except ErroANA as e:
        if not isinstance(e, ANAForaDoAr):
            log.warning("ANA: inventário de %s falhou: %s", uf, e)
        return (json.loads(cache.read_text()) if cache.exists() else []), True
    cache.write_text(json.dumps(escolhidas, ensure_ascii=False))
    return escolhidas, False


def _coletar_uf(cliente: ClienteANA, uf: str, hoje: date, pasta: Path) -> tuple[list[dict], list[pd.DataFrame], bool]:
    """Estações e níveis de um estado. O último valor diz se algo veio do cache por falha da ANA."""
    escolhidas, faltou = _estacoes_da_uf(cliente, uf, pasta)
    estacoes, niveis = [], []
    for ordem, e in enumerate(escolhidas):
        codigo = int(e["codigoestacao"])
        cache_tele = pasta / f"{codigo}_telemetria.csv"
        try:
            tele = ler_telemetria(cliente.telemetrica(codigo, hoje))
            tele.to_csv(cache_tele, index=False)
        except ErroANA as erro:
            if not isinstance(erro, ANAForaDoAr):
                log.warning("ANA: telemetria de %s falhou: %s", codigo, erro)
            faltou = True
            tele = _ler_csv(cache_tele)
        hist, de_cache = _historico(cliente, codigo, hoje, pasta, inicio_estacao(e))
        faltou = faltou or de_cache
        if _so_automatica(hist, hoje):
            # sem série de cotas: o histórico vem da própria telemetria (mesma régua da medição de hoje)
            inicio_tele = inicio_estacao(e, ("Data_Periodo_Telemetrica_Inicio",))
            antiga = _telemetria_antiga(cliente, codigo, _meses_telemetria(hoje, inicio_tele), pasta)
            antiga = antiga[~antiga["data"].isin(hist["data"])]
            hist = pd.concat([hist, antiga], ignore_index=True).sort_values("data")
        else:
            # a série de cotas sai com meses de atraso: os meses recentes que faltam vêm da telemetria, que
            # entra como telemetria (se a régua for outra, a página percebe e não mistura)
            recente = _telemetria_antiga(cliente, codigo, _meses_sem_cotas(hist, hoje), pasta)
            recente = recente[~recente["data"].isin(tele["data"])]
            tele = pd.concat([recente, tele], ignore_index=True).sort_values("data")
        if tele.empty and hist.empty:
            continue
        estacoes.append({
            "codigo": codigo, "uf": uf, "estacao": e.get("Estacao_Nome"), "rio": e.get("Rio_Nome"),
            "municipio": e.get("Municipio_Nome"),
            "capital": int(_sem_acento(e.get("Municipio_Nome")) == CAPITAIS[uf]),
            "area": e.get("Area_Drenagem"), "latitude": e.get("Latitude"), "longitude": e.get("Longitude"),
            "ordem": ordem,
        })  # fmt: skip
        for df, fonte in ((hist, "historico"), (tele, "telemetria")):
            if len(df):
                niveis.append(df.assign(codigo=codigo, fonte=fonte))
        time.sleep(0.2)  # gentileza com o servidor da ANA
    return estacoes, niveis, faltou


def coletar(hoje: date | None = None, cliente: ClienteANA | None = None, pausa: int = PAUSA_RODADA,
            rodadas: int = 2) -> dict[str, pd.DataFrame]:  # fmt: skip
    """Coleta estado a estado. Se a ANA cair no meio, os estados que ficaram para trás são tentados de
    novo depois de uma pausa; se ainda assim não vier, fica a última cópia guardada de cada estação."""
    hoje = hoje or date.today()
    pasta = config.CACHE_DIR / "rios"
    pasta.mkdir(parents=True, exist_ok=True)
    cliente = cliente or ClienteANA(autenticar(*credenciais()))
    por_uf: dict[str, tuple[list[dict], list[pd.DataFrame]]] = {}
    pendentes = list(CAPITAIS)
    for rodada in range(rodadas):
        if rodada:
            log.info("ANA: %d estados ficaram para trás; nova tentativa em %d s", len(pendentes), pausa)
            time.sleep(pausa)
            cliente.falhas_seguidas = 0
        faltaram = []
        for uf in pendentes:
            estacoes, niveis, faltou = _coletar_uf(cliente, uf, hoje, pasta)
            if uf not in por_uf or estacoes:
                por_uf[uf] = (estacoes, niveis)
            if faltou:
                faltaram.append(uf)
            log.info("ANA: %s com %d estações%s", uf, len(estacoes), " (com dados guardados)" if faltou else "")
        pendentes = faltaram
        if not pendentes:
            break
    if pendentes:
        log.warning("ANA: sem dado novo em %s; ficou a última cópia guardada", ", ".join(pendentes))
    estacoes = [e for est, _ in por_uf.values() for e in est]
    niveis = [n for _, niv in por_uf.values() for n in niv]
    if not estacoes:
        raise ErroANA("Nenhuma estação com dados")
    niveis_df = pd.concat(niveis, ignore_index=True)[COLUNAS_NIVEIS]
    return {"rios_estacoes": pd.DataFrame(estacoes, columns=COLUNAS_ESTACOES), "rios_niveis": niveis_df}


def _amostra(nome: str, itens) -> None:
    if not isinstance(itens, list):
        print(f"\n== {nome}: resposta não é lista: {str(itens)[:400]}")
        return
    print(f"\n== {nome}: {len(itens)} itens")
    if itens:
        print("   campos:", list(itens[0].keys()) if isinstance(itens[0], dict) else type(itens[0]).__name__)
        for item in itens[:2]:
            print("   ", json.dumps(item, ensure_ascii=False)[:700])
        if len(itens) > 2:
            print("    ... último:", json.dumps(itens[-1], ensure_ascii=False)[:400])


def explorar(uf: str) -> None:
    token = autenticar(*credenciais(), mostrar_forma=True)
    print(f"Login na ANA ok (token com {len(token)} caracteres, não é mostrado).")
    cliente = ClienteANA(token)
    hoje = date.today()

    inventario = cliente.inventario(uf)
    print(f"Token aceito no formato {cliente.formato} de {len(ClienteANA.FORMATOS)}.")
    _amostra(f"Inventário de estações de {uf}", inventario)
    if inventario and isinstance(inventario[0], dict):
        campos = list(inventario[0].keys())
        for campo in campos:
            valores = {str(i.get(campo)) for i in inventario}
            if 1 < len(valores) <= 12:
                print(f"   valores de {campo}: {sorted(valores)}")
        porto = [i for i in inventario if "PORTO VELHO" in json.dumps(i, ensure_ascii=False).upper()]
        print(f"   estações que citam Porto Velho: {len(porto)}")
        for i in porto[:12]:
            print("    ", json.dumps(i, ensure_ascii=False)[:300])

    for nome, chamada in [
        ("Telemétrica adotada (30 dias)", lambda: cliente.telemetrica(EXEMPLO_RO, hoje)),
        ("Cotas (série histórica, último ano)", lambda: cliente.cotas(EXEMPLO_RO, hoje - timedelta(days=365), hoje)),
    ]:
        try:
            _amostra(f"{nome}, estação {EXEMPLO_RO}", chamada())
        except ErroANA as e:
            print(f"\n== {nome}: erro {e}")


def explorar2() -> None:
    """Segunda rodada: histórico longo numa chamada só? quais estações cada estado teria?"""
    cliente = ClienteANA(autenticar(*credenciais()))
    hoje = date.today()
    for inicio in (date(2012, 1, 1), date(2021, 1, 1)):
        try:
            itens = cliente.cotas(EXEMPLO_RO, inicio, hoje)
            meses = sorted({(str(i.get("Data_Hora_Dado"))[:7], str(i.get("nivelconsistencia"))) for i in itens})
            print(f"\nCotas de {inicio} até hoje: {len(itens)} itens; de {meses[:2]} até {meses[-2:]}")
            dez = [i for i in itens if str(i.get("Data_Hora_Dado"))[5:7] == "12"][-2:]
            for i in dez:
                campos = ["Data_Hora_Dado", "nivelconsistencia", "Media", "Maxima", "Minima", "Cota_10"]
                print("   dez:", {c: i.get(c) for c in campos})
        except ErroANA as e:
            print(f"\nCotas de {inicio} até hoje: erro {e}")
    for uf in CAPITAIS:
        try:
            escolhidas = escolher_estacoes(cliente.inventario(uf), uf)
        except ErroANA as e:
            print(f"{uf}: erro {e}")
            continue
        print(f"{uf}: " + "; ".join(
            f"{e.get('codigoestacao')} {e.get('Rio_Nome')} em {e.get('Municipio_Nome')} (área {e.get('Area_Drenagem')})"
            for e in escolhidas))  # fmt: skip


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    args = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    args.add_argument("--explorar", action="store_true", help="mostra o formato das respostas da API")
    args.add_argument("--uf", default="RO")
    args.add_argument("--explorar2", action="store_true", help="testa o histórico longo e a escolha das estações")
    a = args.parse_args()
    if a.explorar2:
        explorar2()
    elif a.explorar:
        explorar(a.uf.upper())
    else:
        args.print_help()
