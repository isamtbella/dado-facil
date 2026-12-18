import json

from dadofacil.coletores import ibge_pib as ip


def _resposta(blocos: dict[str, dict[str, tuple[str, dict[str, str]]]]) -> list[dict]:
    """Formato da API de agregados do IBGE: {variável: {local: (nome, {ano: valor})}}."""
    return [
        {
            "id": var,
            "resultados": [
                {
                    "classificacoes": [],
                    "series": [
                        {"localidade": {"id": loc, "nome": nome}, "serie": serie}
                        for loc, (nome, serie) in locais.items()
                    ],
                }
            ],
        }
        for var, locais in blocos.items()
    ]


def test_ler_separa_as_variaveis_e_ignora_valor_nao_publicado():
    resp = _resposta(
        {
            "37": {"1": ("Brasil", {"2021": "9012142000", "2023": "10943345000"})},
            "513": {"1": ("Brasil", {"2021": "616000000", "2023": "..."})},
        }
    )
    lido = ip.ler(resp, ip.VARIAVEIS)
    assert lido["1"]["pib"] == {2021: 9012142000.0, 2023: 10943345000.0}
    assert lido["1"]["agro"] == {2021: 616000000.0}  # 2023 sem setores: não entra


def test_cada_parte_com_o_seu_ano():
    br = {"pib": {2021: 1.0, 2022: 1.0, 2023: 1.0}, **{s: {2020: 1.0, 2021: 1.0} for s in ip.SETORES}}
    assert ip.ultimo_ano(br, ("pib",)) == 2023
    assert ip.ultimo_ano(br, ip.SETORES) == 2021
    assert ip.ultimo_ano({}, ip.SETORES) is None


def test_linha_calcula_per_capita_e_peso_dos_setores():
    d = {
        "pib": {2023: 10943345000.0},
        "pop": {2023: 203080756.0},
        "agro": {2021: 10.0},
        "industria": {2021: 20.0},
        "servicos": {2021: 50.0},
        "adm": {2021: 20.0},
    }
    lin = ip.linha(d, 2023, 2021)
    assert lin["pc"] == 53887  # IBGE: R$ 53,9 mil em 2023
    assert lin["setores"] == {"agro": 10.0, "industria": 20.0, "servicos": 50.0, "adm": 20.0}
    # setor faltando: sem a divisão, para a soma não passar de 100%
    assert "setores" not in ip.linha({**d, "adm": {}}, 2023, 2021)
    assert "pc" not in ip.linha({"pib": {2023: 5.0}}, 2023, None)


def test_montar_arquivos_em_ordem_alfabetica(monkeypatch):
    monkeypatch.setattr(ip, "_ufs", lambda: {"11": "RO", "43": "RS"})
    base = {s: {2021: 25.0} for s in ip.SETORES}
    dados = {
        "1": {"nome": "Brasil", "pib": {2023: 100.0}, "pop": {2023: 2.0}, **base},
        "11": {"nome": "Rondônia", "pib": {2023: 10.0}, "pop": {2023: 1.0}, **base},
        "1100205": {"nome": "Porto Velho - RO", "pib": {2023: 9.0}, "pop": {2023: 0.5}, **base},
        "1100015": {"nome": "Alta Floresta D'Oeste - RO", "pib": {2023: 1.0}, "pop": {2023: 0.1}},
        "4300001": {"nome": "Lagoa Mirim - RS", "pib": {2023: 1.0}},  # sem moradores: fica de fora
    }
    arq = ip.montar_arquivos(dados)
    r = arq["pib/resumo.json"]
    assert r["ano"] == 2023 and r["ano_setores"] == 2021 and r["pop_fonte"] == "Censo 2022"
    assert r["brasil"]["pc"] == 50000 and r["ufs"]["RO"]["setores"]["agro"] == 25.0
    nomes = [m["nome"] for m in arq["pib/uf/RO.json"]["municipios"]]
    assert nomes == ["Alta Floresta D'Oeste", "Porto Velho"]
    assert "pib/uf/RS.json" not in arq


def test_comparar_estados_inclui_pib_per_capita_com_aviso(tmp_path):
    from dadofacil import comparar

    ufs = list(comparar.ESTADOS)[:12]
    resumo = {"ano": 2023, "ufs": {uf: {"pc": 30000 + i} for i, uf in enumerate(ufs)}}
    (tmp_path / "pib").mkdir()
    (tmp_path / "pib" / "resumo.json").write_text(json.dumps(resumo), encoding="utf-8")
    por_id = {i["id"]: i for i in comparar.montar(tmp_path)["indicadores"]}
    assert por_id["pib_pc"]["valores"][ufs[0]] == 30000
    assert "não o que os moradores ganham" in por_id["pib_pc"]["nota"]
