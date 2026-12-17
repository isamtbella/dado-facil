"""FPM por município: quanto cada prefeitura recebe do Fundo de Participação dos Municípios (SICONFI, Tesouro).

Fonte: API pública do SICONFI (https://apidatalake.tesouro.gov.br/ords/siconfi/tt), Relatório Resumido da
Execução Orçamentária (RREO), Anexo 3 (Receita Corrente Líquida), que cada prefeitura entrega a cada dois
meses. A linha "Cota-Parte do FPM" traz o valor de cada um dos últimos 12 meses e o total; usamos o total
dividido por 12, porque o FPM varia muito de um mês para outro (três repasses por mês e as parcelas extras
de 1% em julho, setembro e dezembro). É o valor que a própria prefeitura informa.

(A API de Transferências Constitucionais do Tesouro, primeira opção, respondia "Serviço não encontrado" em
dez/2026.)

Serve para comparar, na página de cada cidade, o que o INSS paga por mês aos moradores com o que a prefeitura
recebe de FPM. São cerca de 5.570 consultas no ritmo que a API aceita (de 30 a 60 minutos na primeira vez);
as respostas ficam em data/cache/fpm/, então dá para interromper e rodar de novo.

    python -m dadofacil.coletores.tesouro_fpm --teste   # Porto Velho e Alta Floresta D'Oeste: mostra o formato
    python -m dadofacil.coletores.tesouro_fpm           # grava web/public/dados/fpm/
"""

from __future__ import annotations

import argparse
import json
import logging
import re
import unicodedata
import urllib.parse
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import date

from dadofacil import config
from dadofacil.coletores.siconfi_gastos import API, _baixar
from dadofacil.http import abrir_insistindo

log = logging.getLogger(__name__)

CACHE = config.CACHE_DIR / "fpm"
ANEXO = "RREO-Anexo 03"
TOTAL = "totalultimos12meses"
CONTA = "cotapartedofpm"


def _norm(texto) -> str:
    sem = unicodedata.normalize("NFKD", str(texto)).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]", "", sem)


def periodos(hoje: date) -> list[tuple[int, int]]:
    """Bimestres a tentar, do mais recente que já deve ter sido entregue (prazo: 30 dias após o fim)."""
    ultimo = (hoje.month - 2) // 2  # dez -> 5º bimestre (set-out); fev -> 0 (6º do ano anterior)
    saida, ano, b = [], hoje.year, ultimo
    for _ in range(3):
        if b <= 0:
            ano, b = ano - 1, 6 + b
        saida.append((ano, b))
        b -= 1
    return saida


def fpm_12_meses(itens: list[dict]) -> float | None:
    """Total dos últimos 12 meses da linha "Cota-Parte do FPM" (a maior, se houver subitens com o mesmo nome)."""
    valores = [float(i["valor"]) for i in itens
               if _norm(i.get("coluna", "")) == TOTAL and _norm(i.get("conta", "")).startswith(CONTA)
               and i.get("valor") is not None]  # fmt: skip
    return max(valores) if valores else None


def consultar(ente: int, ano: int, bimestre: int) -> list[dict]:
    arq = CACHE / f"{ano}_{bimestre}_{ente}.json"
    if arq.exists():
        return json.loads(arq.read_text(encoding="utf-8"))
    q = urllib.parse.urlencode({"an_exercicio": ano, "nr_periodo": bimestre, "co_tipo_demonstrativo": "RREO",
                                "no_anexo": ANEXO, "co_esfera": "M", "id_ente": ente})  # fmt: skip
    itens = json.loads(_baixar(f"{API}/rreo?{q}")).get("items", [])
    arq.write_text(json.dumps(itens, ensure_ascii=False), encoding="utf-8")
    return itens


def do_municipio(ente: int, hoje: date) -> tuple[float, str] | None:
    """(FPM em 12 meses, último mês "AAAA-MM") do relatório mais recente que a prefeitura entregou."""
    for ano, b in periodos(hoje):
        v = fpm_12_meses(consultar(ente, ano, b))
        if v:
            return v, f"{ano}-{2 * b:02d}"
    return None


def montar(resultado: dict[str, dict]) -> tuple[dict, dict[str, dict]]:
    """resultado: {código IBGE: {"nome", "uf", "fpm_12m", "ate"}}."""
    arquivos: dict[str, dict] = {}
    for cod, r in sorted(resultado.items()):
        arquivos.setdefault(r["uf"], {"uf": r["uf"], "municipios": []})["municipios"].append({
            "codigo": cod, "nome": r["nome"], "fpm_12m": round(r["fpm_12m"]), "fpm_mes": round(r["fpm_12m"] / 12),
            "ate": r["ate"]})  # fmt: skip
    ate = Counter(r["ate"] for r in resultado.values()).most_common(1)[0][0] if resultado else None
    for a in arquivos.values():
        a["ate"] = Counter(m["ate"] for m in a["municipios"]).most_common(1)[0][0]
    ufs = {uf: {"municipios": len(a["municipios"]), "fpm_mes": sum(m["fpm_mes"] for m in a["municipios"])}
           for uf, a in arquivos.items()}  # fmt: skip
    resumo = {"fonte": "SICONFI (Tesouro Nacional), RREO Anexo 3: Cota-Parte do FPM nos últimos 12 meses",
              "baixado_em": date.today().isoformat(), "ate": ate, "ufs": ufs}  # fmt: skip
    return resumo, arquivos


def gravar(resumo: dict, arquivos: dict[str, dict]) -> None:
    pasta = config.PUBLICADO_DIR / "fpm"
    (pasta / "uf").mkdir(parents=True, exist_ok=True)
    escrever = lambda p, d: p.write_text(json.dumps(d, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")  # noqa: E731
    escrever(pasta / "resumo.json", resumo)
    for uf, d in arquivos.items():
        escrever(pasta / "uf" / f"{uf}.json", d)


def coletar(hoje: date) -> dict[str, dict]:
    entes = [e for e in json.loads(abrir_insistindo(f"{API}/entes", timeout=120))["items"] if e["esfera"] == "M"]

    def um(e: dict):
        try:
            return e, do_municipio(int(e["cod_ibge"]), hoje)
        except OSError as erro:
            log.warning("%s (%s): %s", e["ente"], e["uf"], erro)
            return e, None

    resultado = {}
    with ThreadPoolExecutor(max_workers=3) as pool:
        for i, (e, r) in enumerate(pool.map(um, entes), 1):
            if r:
                resultado[str(e["cod_ibge"])] = {"nome": e["ente"], "uf": e["uf"], "fpm_12m": r[0], "ate": r[1]}
            if i % 250 == 0:
                log.info("%d de %d prefeituras consultadas", i, len(entes))
    return resultado


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--teste", action="store_true", help="Porto Velho e Alta Floresta D'Oeste")
    args = ap.parse_args()
    CACHE.mkdir(parents=True, exist_ok=True)
    hoje = date.today()

    if args.teste:
        print(f"Bimestres que vou tentar: {periodos(hoje)}")
        for ente, nome in [(1100205, "Porto Velho"), (1100015, "Alta Floresta D'Oeste")]:
            for ano, b in periodos(hoje):
                itens = consultar(ente, ano, b)
                fpm = [i for i in itens if "fpm" in _norm(i.get("conta", ""))]
                print(f"\n{nome}, {ano} bimestre {b}: {len(itens)} linhas; com FPM: {len(fpm)}")
                if fpm:
                    print(f"  colunas: {sorted({i.get('coluna') for i in fpm})}")
                    print(f"  exemplo: {fpm[0]}")
                    print(f"  total 12 meses: {fpm_12_meses(itens)}")
                    break
        raise SystemExit(0)

    resultado = coletar(hoje)
    resumo, arquivos = montar(resultado)
    gravar(resumo, arquivos)
    print(f"FPM (SICONFI) até {resumo['ate']}: {len(resultado)} prefeituras com relatório")
    for m in arquivos.get("RO", {}).get("municipios", [])[:8]:
        print(f"  {m['codigo']} {m['nome']}: R$ {m['fpm_mes']:,} por mês (média; até {m['ate']})")
