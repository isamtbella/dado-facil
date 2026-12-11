"""Custo de vida por estado: junta os preços que o site já publica, sem índice próprio.

Lê os arquivos já gravados de outros temas (como comparar.py) e grava custo_vida/resumo.json:
- gasolina, etanol e gás de cozinha: preço médio do mês e variação em 12 meses (ANP, combustíveis);
- luz: tarifa residencial média das distribuidoras do estado e o último reajuste anual (ANEEL), sem
  impostos e bandeira;
- mercado: IPCA de alimentação no domicílio em 12 meses da região pesquisada mais próxima (IBGE);
- imóvel financiado: valor típico em 12 meses e variação (Banco Central, moradia);
- referências: inflação oficial (IPCA) do Brasil e da região mais próxima, e o salário mínimo.

O IPCA só é medido em 16 lugares. Para os outros estados, usamos a região mais próxima e dizemos qual.
"""

from __future__ import annotations

import json
import logging
from datetime import date
from pathlib import Path

log = logging.getLogger(__name__)

# estado -> começo do nome da região do IPCA (como o IBGE escreve) usada para ele
REGIAO_IPCA = {
    "AC": "Rio Branco", "AM": "Rio Branco", "RO": "Rio Branco",
    "AP": "Belém", "PA": "Belém", "RR": "Belém",
    "MA": "São Luís", "PI": "São Luís", "CE": "Fortaleza",
    "RN": "Recife", "PB": "Recife", "PE": "Recife", "AL": "Recife", "SE": "Aracaju", "BA": "Salvador",
    "MG": "Belo Horizonte", "ES": "Vitória", "RJ": "Rio de Janeiro", "SP": "São Paulo",
    "PR": "Curitiba", "SC": "Curitiba", "RS": "Porto Alegre",
    "MS": "Campo Grande", "MT": "Campo Grande", "GO": "Goiânia", "DF": "Brasília", "TO": "Brasília",
}  # fmt: skip
# estados que têm a própria região no IPCA (a capital ou a região metropolitana)
COM_IPCA_PROPRIO = {"AC", "PA", "MA", "CE", "PE", "SE", "BA", "MG", "ES", "RJ", "SP", "PR", "RS", "MS", "GO", "DF"}
COMBUSTIVEIS = {"gasolina": "Gasolina comum", "etanol": "Etanol", "glp": "Gás de cozinha (botijão de 13 kg)"}
UNIDADES = {"gasolina": "litro", "etanol": "litro", "glp": "botijão"}


def _ler(destino: Path, nome: str) -> dict | None:
    try:
        return json.loads((destino / nome).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None


def _r(v, casas=1):
    return None if v is None else round(float(v), casas)


def _regiao(locais: list[dict], uf: str) -> dict | None:
    prefixo = REGIAO_IPCA.get(uf)
    return next((loc for loc in locais if prefixo and loc.get("nome", "").startswith(prefixo)), None)


def _luz(distribuidoras: list[dict], uf: str | None, hoje: date) -> dict | None:
    """Média das concessionárias do estado (ou do país); o reajuste conta se começou nos últimos 12 meses."""
    ds = [
        d
        for d in distribuidoras
        if d.get("concessionaria") and d.get("tarifa_kwh") and (uf is None or d.get("uf") == uf)
    ]
    if not ds:
        return None
    hoje_ano_antes = date(hoje.year - 1, hoje.month, min(hoje.day, 28)).isoformat()
    agora, antes = [], []
    for d in ds:
        agora.append(d["tarifa_kwh"])
        reajuste = d.get("reajuste_pct") if (d.get("inicio") or "") > hoje_ano_antes else 0
        antes.append(d["tarifa_kwh"] / (1 + (reajuste or 0) / 100))
    media, media_antes = sum(agora) / len(agora), sum(antes) / len(antes)
    return {"preco": _r(media, 3), "var_12m": _r((media / media_antes - 1) * 100), "distribuidoras": len(ds)}


MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"]


def _desde_o_inicio(serie: list | None) -> tuple[float, str] | None:
    """Sem 12 meses de preços guardados: variação desde o primeiro mês da série, e qual é esse mês."""
    pontos = [(m, v) for m, v in (serie or []) if v]
    if len(pontos) < 3:
        return None
    (m0, v0), (_, v1) = pontos[0], pontos[-1]
    return round((v1 / v0 - 1) * 100, 1), f"desde {MESES[int(m0[5:7]) - 1]}/{m0[:4]}"


def montar(destino: Path, hoje: date | None = None) -> dict | None:
    hoje = hoje or date.today()
    comb = _ler(destino, "combustiveis/resumo.json")
    tar = _ler(destino, "energia/tarifas.json")
    ali = _ler(destino, "alimentos/resumo.json")
    eco = _ler(destino, "economia/dolar_inflacao.json")
    mor = _ler(destino, "moradia/resumo.json")
    if not (comb or tar or ali):
        return None
    locais_ipca = (ali or {}).get("locais", [])

    def bloco(uf: str | None) -> dict:
        itens = []
        fonte_comb = (comb or {}).get("ufs", {}).get(uf, {}) if uf else (comb or {}).get("brasil", {})
        series_comb = (
            (_ler(destino, f"combustiveis/uf/{uf}.json") or {}).get("serie_uf", {})
            if uf
            else (comb or {}).get("serie_brasil", {})
        )
        for chave, nome in COMBUSTIVEIS.items():
            c = fonte_comb.get(chave) or {}
            if c.get("preco") is None:
                continue
            item = {"id": chave, "nome": nome, "unidade": UNIDADES[chave], "preco": c["preco"],
                    "var_12m": c.get("var_12m"), "href": "/combustiveis/precos/"}  # fmt: skip
            if item["var_12m"] is None and (curta := _desde_o_inicio(series_comb.get(chave))):
                item["var_12m"], item["periodo"] = curta
            itens.append(item)
        luz = _luz((tar or {}).get("distribuidoras", []), uf, hoje)
        if luz:
            itens.append({"id": "luz", "nome": "Energia elétrica (tarifa)", "unidade": "kWh", "preco": luz["preco"],
                          "var_12m": luz["var_12m"], "href": "/energia/reservatorios/",
                          "nota": "Sem impostos e bandeira tarifária."})  # fmt: skip
        regiao = _regiao(locais_ipca, uf) if uf else next((x for x in locais_ipca if x.get("local") == "BR"), None)
        if regiao and regiao.get("domicilio_12m") is not None:
            itens.append({"id": "mercado", "nome": "Comida de mercado", "unidade": None, "preco": None,
                          "var_12m": regiao["domicilio_12m"], "href": "/alimentacao/precos/",
                          "nota": f"Alimentação no domicílio, IPCA de {regiao['nome']}."})  # fmt: skip
        m = ((mor or {}).get("ufs", {}).get(uf) if uf else (mor or {}).get("brasil")) or {}
        im = m.get("imoveis") or {}
        if im.get("valor"):
            itens.append({"id": "imovel", "nome": "Imóvel financiado (valor típico)", "unidade": "imóvel",
                          "preco": im["valor"], "var_12m": im.get("variacao"), "href": "/moradia/",
                          "nota": "Mediana de 12 meses contra os 12 anteriores."})  # fmt: skip
        saida: dict = {"itens": itens}
        if uf and regiao:
            saida["ipca"] = {
                "regiao": regiao["nome"],
                "proprio": uf in COM_IPCA_PROPRIO,
                "geral_12m": regiao.get("geral_12m"),
            }
        return saida

    ufs = sorted(
        set((comb or {}).get("ufs", {})) | {d.get("uf") for d in (tar or {}).get("distribuidoras", []) if d.get("uf")}
    )
    ipca = (eco or {}).get("ipca") or {}
    return {
        "fonte": "ANP (combustíveis), ANEEL (tarifas), IBGE (IPCA) e Banco Central (imóveis e salário mínimo)",
        "data_ref": hoje.isoformat(),
        "referencias": {
            "combustiveis": ((comb or {}).get("mes_ref") or {}).get("rotulo"),
            "tarifas": (tar or {}).get("data_ref"),
            "ipca": ((ali or {}).get("mes_ref") or {}).get("rotulo"),
            "imoveis": ((mor or {}).get("referencias") or {}).get("imoveis"),
        },
        "inflacao_brasil": {"var_12m": ipca.get("var_12m"), "mes": (ipca.get("mes_ref") or {}).get("rotulo")},
        "salario_minimo": (eco or {}).get("salario_minimo"),
        "brasil": bloco(None),
        "ufs": {uf: bloco(uf) for uf in ufs if uf},
    }


def gravar(destino: Path) -> None:
    dados = montar(destino)
    if not dados:
        return
    caminho = destino / "custo_vida" / "resumo.json"
    caminho.parent.mkdir(parents=True, exist_ok=True)
    caminho.write_text(json.dumps(dados, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"custo_vida/resumo.json: {len(dados['ufs'])} estados")
