"""Coletor das tarifas residenciais de energia por distribuidora (ANEEL).

- "Tarifas de aplicação das distribuidoras de energia elétrica": TUSD + TE homologadas pela ANEEL
  (R$/MWh, sem impostos e sem bandeira). Arquivo grande (~90 MB).
- PDD (Plano de Desenvolvimento da Distribuição): liga o CNPJ de cada distribuidora à UF e ao tipo
  de outorga (concessionária ou permissionária, em geral cooperativas rurais).

Fica a tarifa residencial comum: subgrupo B1, classe e subclasse residencial (sem baixa renda),
modalidade convencional, "Tarifa de Aplicação", sem detalhe nem posto tarifário.

O resultado fica em data/cache/tarifas/tarifas.csv.gz. Se a ANEEL não responder (o arquivo é grande e
o servidor às vezes recusa ou corta o download no GitHub Actions), vale a última versão do cache.
"""

from __future__ import annotations

import logging
from datetime import date

import pandas as pd

from dadofacil import config
from dadofacil.coletores.ons_aneel import _get, _ler_csv, _normalizar, _numero

log = logging.getLogger(__name__)

URL_TARIFAS = (
    "https://dadosabertos.aneel.gov.br/dataset/5a583f3e-1646-4f67-bf0f-69db4203e89e/resource/"
    "fcf2906c-7c32-4b9b-a637-054e7a5234f4/download/tarifas-homologadas-distribuidoras-energia-eletrica.csv"
)
URL_PDD = (
    "https://dadosabertos.aneel.gov.br/dataset/6838f13d-7ea5-4482-a2b9-1515fa56ef42/resource/"
    "30b8fbb7-4d7a-49d1-8985-97e9bb7d65e0/download/pdd-distribuicao-aneel.csv"
)
COLUNAS = ["sigla", "cnpj", "uf", "outorga", "inicio", "tarifa_mwh", "inicio_anterior", "tarifa_anterior_mwh"]
NAO_SE_APLICA = {"nao se aplica", "", "nan"}


def _so_digitos(s: pd.Series) -> pd.Series:
    return s.astype(str).str.replace(r"\D", "", regex=True).str.zfill(14)


def _coluna(df: pd.DataFrame, *prefixos: str) -> str:
    """Acha a coluna pelo começo do nome (a ANEEL já mudou nomes como DscBaseTarifa/DscBaseTarifaria)."""
    for prefixo in prefixos:
        achada = prefixo if prefixo in df.columns else next((c for c in df.columns if c.startswith(prefixo)), None)
        if achada:
            return achada
    raise RuntimeError(f"Formato das tarifas mudou: sem coluna {prefixos}; colunas: {list(df.columns)}")


def filtrar_residencial(df: pd.DataFrame) -> pd.DataFrame:
    """Linhas da tarifa residencial comum (B1 convencional), com TUSD + TE em R$/MWh."""

    def valor(*prefixos: str) -> pd.Series:
        return df[_coluna(df, *prefixos)].astype(str).map(_normalizar)

    filtro = (
        valor("dscbasetarif").eq("tarifa_de_aplicacao")
        & valor("dscsubgrupo").eq("b1")
        & valor("dscmodalidade").eq("convencional")
        & valor("dscclasse").eq("residencial")
        & valor("dscsubclasse").eq("residencial")
        & valor("dscunidade").str.contains("mwh")
    )
    for prefixo in ("dscdetalhe", "nomposto", "sigagenteacessante"):
        if any(c.startswith(prefixo) for c in df.columns):
            filtro &= valor(prefixo).str.replace("_", " ").isin(NAO_SE_APLICA)
    r = df[filtro]
    if r.empty:
        exemplos = {c: sorted(df[c].astype(str).unique())[:8] for c in df.columns if c.startswith("dsc")}
        raise RuntimeError(f"Nenhuma tarifa B1 residencial convencional. Valores encontrados: {exemplos}")
    col_reh = next((c for c in df.columns if c.startswith("dscreh")), None)
    return pd.DataFrame(
        {
            "reh": r[col_reh].astype(str).str.strip() if col_reh else "",
            "sigla": r[_coluna(df, "sigagente")].str.strip(),
            "cnpj": _so_digitos(r[_coluna(df, "numcnpj")]),
            "inicio": pd.to_datetime(r[_coluna(df, "datinicio")].str.slice(0, 10), errors="coerce"),
            "tarifa_mwh": _numero(r[_coluna(df, "vlrtusd")]).fillna(0) + _numero(r[_coluna(df, "vlrte")]).fillna(0),
        }
    ).dropna(subset=["inicio"])


def tarifa_vigente(res: pd.DataFrame, hoje: date) -> pd.DataFrame:
    """Para cada distribuidora: a tarifa em vigor hoje e a anterior a ela."""
    hoje_ts = pd.Timestamp(hoje)
    linhas = []
    if "reh" not in res.columns:
        res = res.assign(reh="")
    for (sigla, cnpj), g in res.groupby(["sigla", "cnpj"]):
        # mesma data de início em duas resoluções: média dos valores
        g = g.groupby("inicio", as_index=False).agg(tarifa_mwh=("tarifa_mwh", "mean"), reh=("reh", "first"))
        g = g.sort_values("inicio")
        g = g[g["inicio"] <= hoje_ts]
        # A ANEEL às vezes divide a mesma resolução em dois períodos (ex.: até 31/12 e a partir de 01/01),
        # com o mesmo valor. Isso não é reajuste: junta os períodos e fica com a data do primeiro.
        mudou = (g["reh"] != g["reh"].shift()) | (g["tarifa_mwh"].round(2) != g["tarifa_mwh"].shift().round(2))
        g = g[mudou]
        if g.empty:
            continue
        atual = g.iloc[-1]
        anterior = g.iloc[-2] if len(g) > 1 else None
        if atual["inicio"] < hoje_ts - pd.DateOffset(years=2):
            continue  # distribuidora sem reajuste há mais de 2 anos: provavelmente extinta ou incorporada
        linhas.append(
            {
                "sigla": sigla,
                "cnpj": cnpj,
                "inicio": atual["inicio"].date().isoformat(),
                "tarifa_mwh": round(float(atual["tarifa_mwh"]), 2),
                "inicio_anterior": None if anterior is None else anterior["inicio"].date().isoformat(),
                "tarifa_anterior_mwh": None if anterior is None else round(float(anterior["tarifa_mwh"]), 2),
            }
        )
    return pd.DataFrame(linhas)


def ler_pdd(conteudo: bytes) -> pd.DataFrame:
    df = _ler_csv(conteudo)
    col_cnpj = next(c for c in df.columns if "cnpj" in c)
    pdd = pd.DataFrame(
        {
            "cnpj": _so_digitos(df[col_cnpj]),
            "uf": df["siguf"].str.strip().str.upper(),
            "outorga": df["dsctipooutorga"].str.strip(),
        }
    )
    # a UF mais frequente de cada CNPJ
    return pdd.groupby("cnpj").agg(uf=("uf", lambda s: s.mode().iat[0]), outorga=("outorga", "first")).reset_index()


def _caminho_cache():
    pasta = config.CACHE_DIR / "tarifas"
    pasta.mkdir(parents=True, exist_ok=True)
    return pasta / "tarifas.csv.gz"


def coletar(hoje: date | None = None) -> pd.DataFrame:
    cache = _caminho_cache()
    try:
        df = _coletar_aneel(hoje)
    except Exception as e:  # noqa: BLE001 - qualquer falha na ANEEL cai para o cache
        if not cache.exists():
            raise
        log.warning("Tarifas da ANEEL indisponíveis (%s); usando o cache de %s.", e, cache)
        return pd.read_csv(cache, dtype={"cnpj": str})[COLUNAS]
    df.to_csv(cache, index=False, compression="gzip")
    return df


def _coletar_aneel(hoje: date | None = None) -> pd.DataFrame:
    hoje = hoje or date.today()
    conteudo = _get(URL_TARIFAS)
    if conteudo is None:
        raise RuntimeError("Arquivo de tarifas da ANEEL não encontrado")
    vigentes = tarifa_vigente(filtrar_residencial(_ler_csv(conteudo)), hoje)
    if vigentes.empty:
        raise RuntimeError("Nenhuma tarifa residencial B1 encontrada: o formato do arquivo pode ter mudado")
    pdd_bruto = _get(URL_PDD)
    pdd = ler_pdd(pdd_bruto) if pdd_bruto else pd.DataFrame(columns=["cnpj", "uf", "outorga"])
    df = vigentes.merge(pdd, on="cnpj", how="left")
    log.info("Tarifas: %d distribuidoras (%d sem UF)", len(df), df["uf"].isna().sum())
    return df[COLUNAS]


if __name__ == "__main__":
    # Diagnóstico local: python -m dadofacil.coletores.aneel_tarifas
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    df = _coletar_aneel()
    df.to_csv(_caminho_cache(), index=False, compression="gzip")
    print(df.sort_values("tarifa_mwh").to_string(max_rows=20))
    print(f"Cache salvo em {_caminho_cache()}")
