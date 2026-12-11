"""Laboratório: o que anda junto entre os estados, e quais estados são parecidos.

Usa os indicadores da página "Compare estados" (comparar/estados.json), um valor por estado e tema.

O que anda junto: para cada par de indicadores, a correlação de Spearman (só a ordem dos estados importa, então
um estado muito fora da curva não domina a conta). Para saber se a relação poderia ser acaso, um teste de
permutação: os valores de um dos indicadores são embaralhados entre os estados 5.000 vezes, e o p é a fração de
embaralhamentos com relação tão forte quanto a real. Como são muitos pares testados ao mesmo tempo, alguns
passariam por sorte: a correção de Benjamini-Hochberg ajusta isso (q). Um par só é chamado de "relação clara"
com q < 0,10 e pelo menos 20 estados com os dois dados.

Estados parecidos: cada indicador vira percentil (0 = o menor valor entre os estados, 1 = o maior), para todos
pesarem igual. A distância entre dois estados é a diferença média de percentil nos indicadores que os dois têm
(pelo menos 8). Para cada estado, os 3 mais próximos, com os temas em que mais se parecem e mais diferem.
"""

from __future__ import annotations

import json
import logging
from itertools import combinations
from pathlib import Path

import numpy as np
from scipy import stats

log = logging.getLogger(__name__)

PERMUTACOES = 5000
MIN_ESTADOS = 20
Q_CLARA = 0.10
MIN_COMUNS = 8
VIZINHOS = 3
SEMENTE = 20261210


def correlacao(x: np.ndarray, y: np.ndarray, rng: np.random.Generator) -> tuple[float, float]:
    """Spearman e p do teste de permutação (bilateral)."""
    rx, ry = stats.rankdata(x), stats.rankdata(y)
    rho = float(np.corrcoef(rx, ry)[0, 1])
    embaralhados = np.array([rng.permutation(ry) for _ in range(PERMUTACOES)])
    rx_c = rx - rx.mean()
    emb_c = embaralhados - embaralhados.mean(axis=1, keepdims=True)
    rhos = (emb_c @ rx_c) / (np.linalg.norm(emb_c, axis=1) * np.linalg.norm(rx_c))
    p = float((np.sum(np.abs(rhos) >= abs(rho) - 1e-12) + 1) / (PERMUTACOES + 1))
    return rho, p


def benjamini_hochberg(ps: list[float]) -> list[float]:
    p = np.asarray(ps, float)
    n = len(p)
    ordem = np.argsort(p)
    ajustado = p[ordem] * n / np.arange(1, n + 1)
    ajustado = np.minimum.accumulate(ajustado[::-1])[::-1]
    q = np.empty(n)
    q[ordem] = np.minimum(ajustado, 1.0)
    return [float(v) for v in q]


def o_que_anda_junto(indicadores: list[dict]) -> list[dict]:
    rng = np.random.default_rng(SEMENTE)
    pares = []
    for a, b in combinations(indicadores, 2):
        comuns = sorted(set(a["valores"]) & set(b["valores"]))
        if len(comuns) < MIN_ESTADOS:
            continue
        x = np.array([a["valores"][u] for u in comuns], float)
        y = np.array([b["valores"][u] for u in comuns], float)
        if np.ptp(x) == 0 or np.ptp(y) == 0:
            continue
        rho, p = correlacao(x, y, rng)
        pares.append({"a": a["id"], "b": b["id"], "rho": round(rho, 3), "p": round(p, 4), "n": len(comuns)})
    for par, q in zip(pares, benjamini_hochberg([p["p"] for p in pares]), strict=True):
        par["q"] = round(q, 4)
        par["clara"] = q < Q_CLARA
    return sorted(pares, key=lambda p: -abs(p["rho"]))


def percentis(indicadores: list[dict]) -> dict[str, dict[str, float]]:
    """id -> {uf: percentil de 0 a 1} (empates ficam com a média)."""
    saida = {}
    for i in indicadores:
        ufs = list(i["valores"])
        if len(ufs) < 2:
            continue
        r = stats.rankdata([i["valores"][u] for u in ufs])
        saida[i["id"]] = {u: float((v - 1) / (len(ufs) - 1)) for u, v in zip(ufs, r, strict=True)}
    return saida


def parecidos(indicadores: list[dict], estados: list[str]) -> dict[str, list[dict]]:
    pct = percentis(indicadores)
    saida = {}
    for uf in estados:
        candidatos = []
        for outro in estados:
            if outro == uf:
                continue
            difs = {i: abs(v[uf] - v[outro]) for i, v in pct.items() if uf in v and outro in v}
            if len(difs) < MIN_COMUNS:
                continue
            ordem = sorted(difs, key=difs.get)
            candidatos.append({
                "uf": outro,
                "distancia": round(float(np.mean(list(difs.values()))), 3),
                "parecidos_em": ordem[:3],
                "diferentes_em": [i for i in ordem[::-1][:2] if difs[i] >= 0.3],
                "temas": len(difs),
            })  # fmt: skip
        saida[uf] = sorted(candidatos, key=lambda c: c["distancia"])[:VIZINHOS]
    return saida


def montar(comparacao: dict) -> dict | None:
    indicadores = comparacao.get("indicadores", [])
    if len(indicadores) < 4:
        return None
    pares = o_que_anda_junto(indicadores)
    claras = sum(p["clara"] for p in pares)
    log.info("Laboratório (estados): %d pares testados, %d com relação clara", len(pares), claras)
    return {
        "modelo": "Correlação de Spearman com teste de permutação e correção de Benjamini-Hochberg; "
        "distância média entre percentis para os estados parecidos",
        "criterio": {"q": Q_CLARA, "min_estados": MIN_ESTADOS, "permutacoes": PERMUTACOES},
        "pares": pares,
        "pares_claros": claras,
        "parecidos": parecidos(indicadores, list(comparacao.get("estados", {}))),
    }


def gravar(destino: Path) -> None:
    arquivo = destino / "comparar" / "estados.json"
    if not arquivo.exists():
        return
    dados = montar(json.loads(arquivo.read_text(encoding="utf-8")))
    if dados:
        (destino / "laboratorio").mkdir(parents=True, exist_ok=True)
        (destino / "laboratorio" / "estados.json").write_text(
            json.dumps(dados, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
        )
        print(f"laboratorio/estados.json: {len(dados['pares'])} pares, {dados['pares_claros']} com relação clara")
