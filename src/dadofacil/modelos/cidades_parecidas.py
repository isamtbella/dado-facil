"""Laboratório: cidades parecidas com a sua (agrupamento k-means e vizinhos mais próximos).

Diferente dos outros experimentos, aqui não há o que prever: a ideia é organizar as 5.570 cidades em
grupos de perfil parecido e, para cada uma, achar as mais parecidas do país. Assim dá para comparar uma
cidade com outras do mesmo tamanho e jeito, em vez de compará-la com a capital ou com a média do Brasil.

Perfil de cada cidade (dados que o site já publica):
- tamanho: ln da população (Censo 2022);
- água da rede, esgoto adequado e lixo coletado, em % dos moradores (Censo 2022);
- postos de saúde da atenção primária por 10 mil moradores (CNES).

Cada variável é padronizada (menos a média, dividido pelo desvio), para nenhuma pesar mais só por estar
numa escala maior. Depois:
1. k-means (scikit-learn) separa as cidades em grupos. O número de grupos é escolhido entre 4 e 8 pelo
   coeficiente de silhueta (quanto cada cidade está mais perto do próprio grupo do que do vizinho).
2. Para cada cidade, as 5 mais parecidas são as mais próximas nesse espaço padronizado (distância euclidiana).

Como "testar" um agrupamento, já que não existe resposta certa:
- silhueta média (de -1 a 1; acima de 0,25 indica grupos razoavelmente separados);
- estabilidade: o k-means é refeito com outras sementes e em 80% das cidades sorteadas; o índice de Rand
  ajustado mede quanto os grupos se repetem (1 = idênticos, 0 = ao acaso).
"""

from __future__ import annotations

import json
import logging
import math
from pathlib import Path

import numpy as np
import pandas as pd

from dadofacil import config

log = logging.getLogger(__name__)

VARIAVEIS = ["tamanho", "agua", "esgoto", "lixo", "ubs"]
ROTULOS = {
    "tamanho": "Moradores",
    "agua": "Água da rede",
    "esgoto": "Esgoto adequado",
    "lixo": "Lixo coletado",
    "ubs": "Postos de saúde por 10 mil moradores",
}
K_OPCOES = range(4, 9)
VIZINHOS = 5
SEMENTES = 5


def carregar(pasta: Path | None = None) -> pd.DataFrame:
    pasta = pasta or config.PUBLICADO_DIR
    linhas: dict[str, dict] = {}
    for arq in sorted((pasta / "saneamento" / "uf").glob("*.json")):
        d = json.loads(arq.read_text(encoding="utf-8"))
        for m in d.get("municipios", []):
            total = m.get("total")
            if not total or not m.get("pop"):
                continue
            agua, _rede, esgoto, lixo = total
            linhas[m["codigo"]] = {
                "codigo": m["codigo"],
                "nome": m["nome"],
                "uf": d["uf"],
                "pop": m["pop"],
                "agua": agua,
                "esgoto": esgoto,
                "lixo": lixo,
            }
    ubs: dict[str, int] = {}
    for arq in sorted((pasta / "ubs" / "uf").glob("*.json")):
        for m in json.loads(arq.read_text(encoding="utf-8")).get("municipios", []):
            ubs[str(m["codigo"])[:6]] = len(m.get("unidades", []))
    if not linhas or not ubs:
        return pd.DataFrame()
    df = pd.DataFrame(linhas.values())
    # o CNES usa o código de 6 dígitos; o Censo, o de 7
    df["n_ubs"] = df["codigo"].str[:6].map(ubs)
    df = df.dropna(subset=["agua", "esgoto", "lixo", "n_ubs"])
    df["ubs"] = 10_000 * df["n_ubs"] / df["pop"]
    df["tamanho"] = np.log(df["pop"])
    return df.reset_index(drop=True)


def _padronizar(df: pd.DataFrame):
    x = df[VARIAVEIS].to_numpy(float)
    media, desvio = x.mean(axis=0), x.std(axis=0)
    desvio[desvio == 0] = 1
    return (x - media) / desvio, media, desvio


def escolher_k(z: np.ndarray, semente: int = 0) -> tuple[int, list[list[float]]]:
    from sklearn.cluster import KMeans
    from sklearn.metrics import silhouette_score

    notas = []
    amostra = np.random.default_rng(semente).choice(len(z), size=min(len(z), 3000), replace=False)
    for k in K_OPCOES:
        rotulos = KMeans(n_clusters=k, n_init=10, random_state=semente).fit_predict(z)
        notas.append([k, round(float(silhouette_score(z[amostra], rotulos[amostra])), 3)])
    melhor = max(notas, key=lambda n: n[1])[0]
    return int(melhor), notas


def estabilidade(z: np.ndarray, k: int, rotulos: np.ndarray) -> float:
    from sklearn.cluster import KMeans
    from sklearn.metrics import adjusted_rand_score

    rnd = np.random.default_rng(7)
    notas = []
    for s in range(1, SEMENTES + 1):
        idx = rnd.choice(len(z), size=int(0.8 * len(z)), replace=False)
        outro = KMeans(n_clusters=k, n_init=10, random_state=s).fit(z[idx]).predict(z)
        notas.append(adjusted_rand_score(rotulos, outro))
    return round(float(np.mean(notas)), 3)


def _faixa_pop(pop: float) -> str:
    if pop < 20_000:
        return "pequenas"
    if pop < 100_000:
        return "médias"
    if pop < 500_000:
        return "grandes"
    return "muito grandes"


FRASES = {
    "agua": ("muita água da rede", "pouca água da rede"),
    "esgoto": ("esgoto bem cuidado", "pouco esgoto adequado"),
    "lixo": ("lixo bem coletado", "pouca coleta de lixo"),
    "ubs": ("muitos postos de saúde por morador", "poucos postos de saúde por morador"),
}


def descrever(grupo: pd.DataFrame, geral: pd.DataFrame) -> str:
    """Nome em linguagem simples: o tamanho típico e as duas características que mais fogem da média do país."""
    tamanho = _faixa_pop(float(grupo["pop"].median()))
    desvios = {v: (float(grupo[v].median()) - float(geral[v].mean())) / (float(geral[v].std()) or 1) for v in FRASES}
    fortes = sorted((v for v in desvios if abs(desvios[v]) >= 0.4), key=lambda v: -abs(desvios[v]))[:2]
    if not fortes:
        return f"Cidades {tamanho}, perto da média do país"
    partes = [FRASES[v][0 if desvios[v] > 0 else 1] for v in fortes]
    return f"Cidades {tamanho}, com {' e '.join(partes)}"


def _valores(r) -> list:
    return [
        int(r.pop),
        round(float(r.agua), 1),
        round(float(r.esgoto), 1),
        round(float(r.lixo), 1),
        round(float(r.ubs), 2),
    ]


def exportar_de(df: pd.DataFrame) -> dict[str, dict]:
    from sklearn.cluster import KMeans
    from sklearn.metrics import silhouette_score
    from sklearn.neighbors import NearestNeighbors

    if len(df) < 200:
        return {}
    z, media, desvio = _padronizar(df)
    k, notas = escolher_k(z)
    km = KMeans(n_clusters=k, n_init=20, random_state=0).fit(z)
    rotulos = km.labels_
    amostra = np.random.default_rng(1).choice(len(z), size=min(len(z), 3000), replace=False)
    silhueta = round(float(silhouette_score(z[amostra], rotulos[amostra])), 3)
    estavel = estabilidade(z, k, rotulos)

    # grupos numerados do menor para o maior saneamento médio, para a ordem fazer sentido
    df = df.assign(grupo_bruto=rotulos)
    ordem = df.groupby("grupo_bruto")[["agua", "esgoto", "lixo"]].mean().mean(axis=1).sort_values().index.tolist()
    df["grupo"] = df["grupo_bruto"].map({g: i for i, g in enumerate(ordem)})
    grupos = []
    for g, d in df.groupby("grupo"):
        grupos.append(
            {
                "id": int(g),
                "nome": descrever(d, df),
                "cidades": int(len(d)),
                "mediana": [
                    int(d["pop"].median()),
                    round(float(d["agua"].median()), 1),
                    round(float(d["esgoto"].median()), 1),
                    round(float(d["lixo"].median()), 1),
                    round(float(d["ubs"].median()), 2),
                ],
                "exemplos": [f"{r.nome} ({r.uf})" for r in d.sort_values("pop", ascending=False).head(3).itertuples()],
            }
        )

    vistos: dict[str, int] = {}
    for g in grupos:
        vistos[g["nome"]] = vistos.get(g["nome"], 0) + 1
    contagem: dict[str, int] = {}
    for g in grupos:
        if vistos[g["nome"]] > 1:
            contagem[g["nome"]] = contagem.get(g["nome"], 0) + 1
            g["nome"] = f"{g['nome']} ({contagem[g['nome']]})"

    vizinhos = NearestNeighbors(n_neighbors=VIZINHOS + 1).fit(z)
    distancias, indices = vizinhos.kneighbors(z)
    escala = float(np.median(distancias[:, 1:]))  # distância típica, para dizer "muito" ou "pouco" parecida
    por_uf: dict[str, dict] = {}
    linhas = list(df.itertuples())
    for i, r in enumerate(linhas):
        parecidas = []
        for dist, j in zip(distancias[i][1:], indices[i][1:], strict=True):
            o = linhas[j]
            parecidas.append([o.codigo, o.nome, o.uf, round(float(dist) / escala, 2), *_valores(o)])
        por_uf.setdefault(r.uf, {})[r.codigo] = {
            "nome": r.nome,
            "grupo": int(r.grupo),
            "valores": _valores(r),
            "parecidas": parecidas,
        }

    brasil = [
        int(df["pop"].median()),
        *[round(float(df[c].median()), 1) for c in ("agua", "esgoto", "lixo")],
        round(float(df["ubs"].median()), 2),
    ]
    arquivos: dict[str, dict] = {
        "laboratorio/cidades/resumo.json": {
            "data_ref": "2022-08-01",
            "modelo": f"k-means (scikit-learn) com {k} grupos e vizinhos mais próximos",
            "variaveis": VARIAVEIS,
            "rotulos": [ROTULOS[v] for v in VARIAVEIS],
            "media": [round(float(v), 4) for v in media],
            "desvio": [round(float(v), 4) for v in desvio],
            "cidades": int(len(df)),
            "k": int(k),
            "silhueta_por_k": notas,
            "silhueta": silhueta,
            "estabilidade": estavel,
            "mediana_brasil": brasil,
            "grupos": grupos,
            "ufs": sorted(por_uf),
        }
    }
    for uf, cidades in por_uf.items():
        arquivos[f"laboratorio/cidades/uf/{uf}.json"] = {"uf": uf, "cidades": dict(sorted(cidades.items()))}
    log.info("Laboratório (cidades): %d cidades, k=%d, silhueta %.2f, estabilidade %.2f", len(df), k, silhueta, estavel)
    return arquivos


def exportar() -> dict[str, dict]:
    df = carregar()
    if df.empty:
        log.info("Laboratório (cidades): sem saneamento ou postos de saúde publicados ainda")
        return {}
    return exportar_de(df)


def distancia(a: list[float], b: list[float], media: list[float], desvio: list[float]) -> float:
    """Distância no espaço padronizado (usada nos testes)."""
    return math.sqrt(sum(((x - m) / d - (y - m) / d) ** 2 for x, y, m, d in zip(a, b, media, desvio, strict=True)))
