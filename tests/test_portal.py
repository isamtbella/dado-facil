"""Testes do pipeline do portal: amostra -> raw -> dbt -> JSON publicado."""

import json
import os
import subprocess
from pathlib import Path

import pandas as pd
import pytest

from monitora import amostra, config, exportar, pipeline
from monitora.coletores import infodengue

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
