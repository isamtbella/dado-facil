"""Exporta os marts para JSON em web/public/dados/, lidos pelo site (Next.js).

A data "atualizado em" só muda quando o conteúdo dos dados muda (assinatura/hash),
então republicar os mesmos dados não engana o leitor.

Uso: python -m monitora.exportar   (ou: make exportar)
"""

from __future__ import annotations

import csv
import hashlib
import json
from datetime import UTC, datetime
from pathlib import Path
from zoneinfo import ZoneInfo

import duckdb

from monitora import config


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


def main() -> None:
    destino = config.PUBLICADO_DIR
    arquivo_meta = destino / "metadados.json"
    anterior = json.loads(arquivo_meta.read_text(encoding="utf-8")) if arquivo_meta.exists() else {}

    with duckdb.connect(str(config.DUCKDB_PATH), read_only=True) as con:
        dados = {
            "arboviroses/situacao.json": situacao(con),
            "arboviroses/series.json": series(con),
            "arboviroses/niveis.json": niveis(),
        }
        origem = con.execute("select fonte from raw.origem").fetchall()
    amostra = bool(origem) and origem[0][0] == "amostra"
    for nome, conteudo in dados.items():
        _json(destino / nome, conteudo)
        print(f"{nome}: {(destino / nome).stat().st_size / 1024:.0f} KB")

    assinatura = hashlib.sha256(json.dumps(dados, sort_keys=True, ensure_ascii=False).encode()).hexdigest()
    if anterior.get("assinatura") == assinatura and anterior.get("atualizado_em"):
        atualizado_em = anterior["atualizado_em"]
        print(f"Dados sem mudança desde {atualizado_em}: data mantida.")
    else:
        atualizado_em = datetime.now(UTC).astimezone(ZoneInfo("America/Sao_Paulo")).strftime("%Y-%m-%d")
        print(f"Dados mudaram: atualizado em {atualizado_em}.")

    ref = dados["arboviroses/situacao.json"]["semana_referencia"]
    _json(
        arquivo_meta,
        {
            "atualizado_em": atualizado_em,
            "assinatura": assinatura,
            "amostra": amostra,
            "modulos": {"arboviroses": {"semana_epidemiologica": ref["se"], "inicio_semana": ref["inicio"]}},
        },
    )


if __name__ == "__main__":
    main()
