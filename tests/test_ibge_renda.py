from dadofacil.coletores import ibge_renda as ir


def _resposta(var: str, resultados: list[tuple[dict[str, str], dict[str, dict]]]) -> list[dict]:
    """Formato da API de agregados do IBGE: [(categorias, {local: {período: valor}})]."""
    return [
        {
            "id": var,
            "resultados": [
                {
                    "classificacoes": [{"id": "x", "categoria": {k: v}} for k, v in cats.items()],
                    "series": [
                        {"localidade": {"id": loc, "nome": nome}, "serie": serie}
                        for loc, (nome, serie) in locais.items()
                    ],
                }
                for cats, locais in resultados
            ],
        }
    ]


def test_ler_pega_a_categoria_que_varia_e_guarda_os_anos():
    resp = _resposta(
        "10816",
        [
            ({"49243": "Total"}, {"1": ("Brasil", {"2024": "2118", "2025": "2264"})}),
            ({"49255": "Maior que o P90"}, {"1": ("Brasil", {"2024": "8900", "2025": "9117"})}),
        ],
    )
    lido = ir.ler(resp, {"49243": "rdpc", "49255": "_p90"})
    assert lido["1"]["rdpc"] == {2024: 2118.0, 2025: 2264.0}
    assert lido["1"]["_p90"][2025] == 9117.0
    # valor em sigilo ou ausente não entra
    resp2 = _resposta("13431", [({"2776": "Branca"}, {"1100205": ("Porto Velho - RO", {"2022": "X"})})])
    assert "cor_branca" not in ir.ler(resp2, {"2776": "cor_branca"})["1100205"]


def test_linha_censo_soma_sem_rendimento_no_quarto_de_salario():
    d = {
        "pop": {2022: 202044547.0},
        "rdpc": {2022: 1638.0},
        "mediana": {2022: 1000.0},
        "_moradores": {2022: 202044547.0},
        "_ate_quarto": {2022: 21081892.0},
        "_sem_renda": {2022: 5771024.0},
        "gini": {2022: 0.542},
        "cor_branca": {2022: 2207.0},
        "cor_indigena": {2022: 669.0},
    }
    linha = ir.linha_censo(d)
    assert linha["quarto"] == 13.3  # como no informativo do IBGE
    assert linha["rdpc"] == 1638 and linha["gini"] == 0.542
    assert linha["cor"] == {"branca": 2207, "indigena": 669}
    assert "cor" not in ir.linha_censo({"rdpc": {2022: 900.0}})


def test_serie_pnad_calcula_razao_10_40():
    d = {
        "gini": {2024: 0.504, 2025: 0.511},
        "rdpc": {2024: 2118.0, 2025: 2264.0},
        "_p90": {2024: 8034.0, 2025: 9117.0},
        "_p40": {2024: 601.0, 2025: 663.0},
    }
    assert ir.serie_pnad(d) == [[2024, 0.504, 2118, 13.4], [2025, 0.511, 2264, 13.8]]
    b = ir.bloco({"rdpc": {2022: 1638.0}}, d)
    assert b["pnad"] == {"ano": 2025, "gini": 0.511, "rdpc": 2264, "razao": 13.8}


def test_montar_arquivos_em_ordem_alfabetica(monkeypatch):
    monkeypatch.setattr(ir, "_ufs", lambda: {"11": "RO"})
    censo = {
        "1": {"nome": "Brasil", "rdpc": {2022: 1638.0}},
        "11": {"nome": "Rondônia", "rdpc": {2022: 1500.0}, "gini": {2022: 0.5}},
        "1100205": {"nome": "Porto Velho - RO", "rdpc": {2022: 1900.0}},
        "1100015": {"nome": "Alta Floresta D'Oeste - RO", "rdpc": {2022: 1100.0}},
        "1100023": {"nome": "Ariquemes - RO"},  # sem renda: fica de fora
    }
    pnad = {"1": {"nome": "Brasil", "gini": {2025: 0.511}}, "11": {"nome": "Rondônia", "gini": {2025: 0.48}}}
    arq = ir.montar_arquivos(censo, pnad)
    r = arq["desigualdade/resumo.json"]
    assert r["pnad_ano"] == 2025 and r["ufs"]["RO"]["censo"]["gini"] == 0.5
    nomes = [m["nome"] for m in arq["desigualdade/uf/RO.json"]["municipios"]]
    assert nomes == ["Alta Floresta D'Oeste", "Porto Velho"]


def test_comparar_estados_inclui_renda_e_gini(tmp_path):
    import json

    from dadofacil import comparar

    ufs = list(comparar.ESTADOS)[:12]
    resumo = {
        "censo_ano": 2022,
        "pnad_ano": 2025,
        "ufs": {
            uf: {"censo": {"rdpc": 1000 + i, "quarto": 10 + i / 10}, "pnad": {"gini": 0.5 + i / 1000}}
            for i, uf in enumerate(ufs)
        },
    }
    (tmp_path / "desigualdade").mkdir()
    (tmp_path / "desigualdade" / "resumo.json").write_text(json.dumps(resumo), encoding="utf-8")
    saida = comparar.montar(tmp_path)
    por_id = {i["id"]: i for i in saida["indicadores"]}
    assert {"renda", "renda_quarto", "gini"} <= set(por_id)
    assert por_id["gini"]["valores"][ufs[0]] == 0.5
