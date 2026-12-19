"""Acompanhamento dos modelos do Laboratório ao longo do tempo (MLOps).

Toda semana o "Atualizar dados" retreina os modelos com os dados novos e mede de novo quanto eles acertam
nos meses ou semanas de teste. Este módulo guarda essas medidas num histórico
(laboratorio/historico.json) e avisa quando um modelo piora:

- uma linha nova por modelo só quando a medida muda (se os dados não mudaram, nada é acrescentado, e o
  site não marca "atualizado" à toa);
- para cada modelo, uma métrica principal, com o sentido do que é melhor (maior ou menor);
- "piorou" quando a medida mais recente fica pior que a mediana das 8 anteriores além de uma margem;
  nesse caso o Actions mostra um aviso (::warning::).

Isso ajuda a notar quando o mundo muda e o modelo envelhece ("drift"): por exemplo, uma companhia aérea
que mudou a malha ou uma regra nova das bandeiras.
"""

from __future__ import annotations

import json
import logging
from pathlib import Path
from statistics import median

log = logging.getLogger(__name__)

ARQUIVO = "laboratorio/historico.json"
MAX_REGISTROS = 104  # dois anos de semanas
JANELA = 8


def _ler(destino: Path, nome: str) -> dict | None:
    arq = destino / nome
    if not arq.exists():
        return None
    try:
        return json.loads(arq.read_text(encoding="utf-8"))
    except json.JSONDecodeError:
        return None


# modelo -> (arquivo, título, como tirar as medidas, métrica principal, rótulo, maior é melhor?, margem)
def _medidas(destino: Path) -> dict[str, dict]:
    saida: dict[str, dict] = {}

    d = _ler(destino, "laboratorio/atraso_voos.json")
    if d and d.get("validacao"):
        v = d["validacao"]
        m = {"auc": v["auc"], "brier": v["brier"], "brier_sem_modelo": v["brier_sem_modelo"]}
        if d.get("comparacao"):
            m["auc_arvores"] = d["comparacao"]["modelos"][1]["auc"]
        saida["voos"] = {"referencia": v["meses_teste"][1], **m}

    d = _ler(destino, "laboratorio/queimadas.json")
    if d and d.get("validacao"):
        v = d["validacao"]
        saida["queimadas"] = {
            "referencia": v["meses_teste"][1],
            "erro_modelo": v["erro_modelo"],
            "erro_media_historica": v["erro_media_historica"],
            "cobertura_faixa": v["cobertura_faixa"],
        }

    d = _ler(destino, "laboratorio/bandeira.json")
    if d and d.get("validacao"):
        v = d["validacao"]
        saida["bandeira"] = {
            "referencia": v["meses_teste"][1],
            "acerto_modelo": v["acerto_modelo"],
            "acerto_repetir": v["acerto_repetir"],
            "brier_modelo": v["brier_modelo"],
        }

    d = _ler(destino, "laboratorio/dengue.json")
    if d and d.get("validacao"):
        v = {h["h"]: h for h in d["validacao"]["por_horizonte"]}
        saida["dengue"] = {
            "referencia": d["validacao"]["semanas_teste"][1],
            "erro_4_semanas": v[4]["erro_modelo"],
            "erro_repetir_4_semanas": v[4]["erro_repetir"],
            "cobertura_4_semanas": v[4]["cobertura"],
        }

    d = _ler(destino, "laboratorio/gravidade_acidentes.json")
    if d and d.get("validacao"):
        v = d["validacao"]
        saida["acidentes"] = {
            "referencia": v["meses_teste"][1],
            "auc": v["auc"],
            "brier": v["brier"],
            "brier_sem_modelo": v["brier_sem_modelo"],
        }

    d = _ler(destino, "laboratorio/rios.json")
    if d and d.get("validacao", {}).get("7"):
        v7, v14 = d["validacao"]["7"], d["validacao"].get("14", {})
        saida["rios"] = {
            "referencia": d["data_ref"],
            # erro típico (mediana entre as estações); até 11/12/2026 era a média, puxada por poucas estações
            "erro_7_dias_cm": (v7.get("erro_tipico_cm") or v7["erro_medio_cm"])["modelo"],
            "erro_fica_igual_7_dias_cm": (v7.get("erro_tipico_cm") or v7["erro_medio_cm"])["fica_igual"],
            "estacoes_com_previsao_7": v7["publicadas"],
            "estacoes_com_previsao_14": v14.get("publicadas"),
        }

    d = _ler(destino, "laboratorio/gasolina.json")
    if d and d.get("validacao"):
        v = d["validacao"]
        saida["gasolina"] = {
            "referencia": v["semanas_teste"][1],
            "erro_modelo_rs": v["erro_modelo_rs"],
            "erro_fica_igual_rs": v["erro_fica_igual_rs"],
            "acerto_direcao": v["acerto_direcao"],
            "cobertura_faixa": v["cobertura_faixa"],
        }

    d = _ler(destino, "laboratorio/cidades/resumo.json")
    if d:
        saida["cidades"] = {
            "referencia": d.get("data_ref"),
            "silhueta": d["silhueta"],
            "estabilidade": d["estabilidade"],
            "k": d["k"],
        }
    return saida


MODELOS = {
    "voos": {"titulo": "Atraso de voo", "metrica": "auc", "rotulo": "AUC", "maior_melhor": True, "margem": 0.02,
             "href": "/laboratorio/atraso-de-voos/", "escala": 100, "sufixo": "%"},
    "queimadas": {"titulo": "Focos de queimada", "metrica": "erro_modelo", "rotulo": "Erro", "maior_melhor": False,
                  "margem": 8.0, "href": "/laboratorio/queimadas/", "escala": 1, "sufixo": "%"},
    "bandeira": {"titulo": "Bandeira tarifária", "metrica": "brier_modelo", "rotulo": "Erro de Brier",
                 "maior_melhor": False, "margem": 0.08, "href": "/laboratorio/bandeira/", "escala": 1, "sufixo": ""},
    "dengue": {"titulo": "Dengue (4 semanas)", "metrica": "erro_4_semanas", "rotulo": "Erro", "maior_melhor": False,
               "margem": 6.0, "href": "/laboratorio/dengue/", "escala": 1, "sufixo": "%"},
    "acidentes": {"titulo": "Gravidade dos acidentes", "metrica": "auc", "rotulo": "AUC", "maior_melhor": True,
                  "margem": 0.02, "href": "/laboratorio/acidentes/", "escala": 100, "sufixo": "%"},
    "rios": {"titulo": "Nível dos rios (7 dias)", "metrica": "erro_7_dias_cm", "rotulo": "Erro", "maior_melhor": False,
             "margem": 5.0, "href": "/laboratorio/rios/", "escala": 1, "sufixo": " cm"},
    "gasolina": {"titulo": "Preço da gasolina (4 semanas)", "metrica": "erro_modelo_rs", "rotulo": "Erro (R$/litro)",
                 "maior_melhor": False, "margem": 0.03, "href": "/laboratorio/gasolina/", "escala": 1, "sufixo": ""},
    "cidades": {"titulo": "Cidades parecidas", "metrica": "estabilidade", "rotulo": "Estabilidade",
                "maior_melhor": True, "margem": 0.1, "href": "/laboratorio/cidades/", "escala": 1, "sufixo": ""},
}  # fmt: skip


def situacao(serie: list[float], maior_melhor: bool, margem: float) -> str:
    """'primeira', 'estavel', 'melhorou' ou 'piorou': a última medida contra a mediana das anteriores."""
    if len(serie) < 2:
        return "primeira"
    base = median(serie[-JANELA - 1 : -1])
    diferenca = serie[-1] - base if maior_melhor else base - serie[-1]
    if diferenca <= -margem:
        return "piorou"
    if diferenca >= margem:
        return "melhorou"
    return "estavel"


def atualizar(destino: Path, hoje: str) -> list[str]:
    """Acrescenta as medidas novas ao histórico e devolve os modelos que pioraram."""
    anterior = _ler(destino, ARQUIVO) or {}
    registros: dict[str, list] = {k: list(v) for k, v in anterior.get("registros", {}).items()}
    for modelo, medidas in _medidas(destino).items():
        lista = registros.setdefault(modelo, [])
        if lista and {k: v for k, v in lista[-1].items() if k != "data"} == medidas:
            continue  # nada mudou nesta semana
        if lista and lista[-1]["data"] == hoje:
            lista.pop()  # rodou duas vezes no mesmo dia: fica a última
        lista.append({"data": hoje, **medidas})
        del lista[:-MAX_REGISTROS]

    if not registros:
        return []
    resumo, pioraram = {}, []
    for modelo, lista in registros.items():
        cfg = MODELOS.get(modelo)
        if not cfg or not lista:
            continue
        serie = [r[cfg["metrica"]] for r in lista if r.get(cfg["metrica"]) is not None]
        estado = situacao(serie, cfg["maior_melhor"], cfg["margem"])
        if estado == "piorou":
            pioraram.append(modelo)
        resumo[modelo] = {**cfg, "situacao": estado, "ultima": serie[-1] if serie else None, "medidas": len(serie)}

    conteudo = {"modelos": resumo, "registros": registros}
    if conteudo != {"modelos": anterior.get("modelos"), "registros": anterior.get("registros")}:
        arq = destino / ARQUIVO
        arq.parent.mkdir(parents=True, exist_ok=True)
        arq.write_text(json.dumps(conteudo, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    for modelo in pioraram:
        cfg = MODELOS[modelo]
        log.warning("Modelo %s piorou (%s)", modelo, cfg["rotulo"])
        print(f"::warning::Laboratório: o modelo '{cfg['titulo']}' piorou ({cfg['rotulo']}). Vale olhar a página.")
    return pioraram
