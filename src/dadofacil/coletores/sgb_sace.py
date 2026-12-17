"""Alertas de cheia e seca dos rios: boletins do Serviço Geológico do Brasil (SGB, Sistema de Alerta de Eventos
Críticos, SACE).

O SACE publica toda semana boletins em PDF:
- Bacia do Rio Madeira (SAH Madeira): tabela-resumo das estações (Porto Velho, Guajará-Mirim, Jirau-Jusante
  Beni, Morada Nova-Jusante Abunã) com o nível atual, a variação em 7 dias, a cota mediana para a data e a
  tendência prevista ("Diminuir o nível lentamente"...). Sai com mais frequência na cheia e na seca;
- Bacia do Amazonas (SAH Amazonas): tabela das estações de referência (Porto Velho incluída), cotas máximas e
  mínimas da série e um parágrafo por bacia ("Bacia do rio Madeira: ...").

O site mostra o que o boletim diz, com a data e o link do PDF; não calcula previsão própria.

    python -m dadofacil.coletores.sgb_sace --explorar   # baixa os PDFs, guarda o texto e mostra as linhas úteis
    python -m dadofacil.coletores.sgb_sace              # grava web/public/dados/rios/sace.json

Precisa do pacote pypdf (pip install pypdf).
"""

from __future__ import annotations

import argparse
import io
import json
import logging
import re
from datetime import date

from dadofacil import config
from dadofacil.http import abrir_insistindo

log = logging.getLogger(__name__)

BOLETINS = {
    "madeira": "https://www.sgb.gov.br/sace/madeira/ultimo_boletim.php",
    "amazonas": "https://www.sgb.gov.br/sace/amazonas/ultimo_boletim.php",
}
PAGINAS = {"madeira": "https://www.sgb.gov.br/sace/madeira", "amazonas": "https://www.sgb.gov.br/sace/amazonas"}
CACHE = config.CACHE_DIR / "sace"
MESES = {m: i for i, m in enumerate(
    "janeiro fevereiro março abril maio junho julho agosto setembro outubro novembro dezembro".split(), 1)}  # fmt: skip
TENDENCIAS = ["Aumentar o nível rapidamente", "Aumentar o nível lentamente", "Estabilizar o nível",
              "Diminuir o nível lentamente", "Diminuir o nível rapidamente"]  # fmt: skip
# linha da tabela-resumo do boletim do Madeira: ESTAÇÃO RIO MUNICÍPIO nível variação mediana
ESTACOES_MADEIRA = ["PORTO VELHO", "GUAJARÁ-MIRIM", "JIRAU JUSANTE BENI", "MORADA NOVA JUS. ABUNÃ"]


def texto_pdf(conteudo: bytes) -> str:
    from pypdf import PdfReader

    return "\n".join((p.extract_text() or "") for p in PdfReader(io.BytesIO(conteudo)).pages)


def data_boletim(texto: str) -> str | None:
    """Data do boletim por extenso ("22 de abril de 2026") em ISO ("2026-04-22")."""
    m = re.search(r"(\d{1,2}) de (" + "|".join(MESES) + r") de (\d{4})", texto, flags=re.I)
    if not m:
        return None
    return f"{m.group(3)}-{MESES[m.group(2).lower()]:02d}-{int(m.group(1)):02d}"


def resumo_madeira(texto: str) -> list[dict]:
    """Estações da tabela-resumo: nível atual, variação em 7 dias e mediana para a data, em centímetros."""
    saida = []
    for nome in ESTACOES_MADEIRA:
        m = re.search(re.escape(nome) + r"\s+[A-ZÁÉÍÓÚÂÊÔÃÕÇ .\-]*?\s+(-?\d{2,4})\s+(-?\d{1,4})\s+(\d{2,4}|#)", texto)
        if m:
            saida.append({
                "estacao": nome.title().replace("Jus.", "Jusante"),
                "nivel_cm": int(m.group(1)),
                "var7_cm": int(m.group(2)),
                "mediana_cm": int(m.group(3)) if m.group(3).isdigit() else None,
            })  # fmt: skip
    # as tendências aparecem na ordem das estações, num bloco à parte da tabela
    achadas = [t for t in re.findall("|".join(map(re.escape, TENDENCIAS)), texto)]
    if len(achadas) >= len(saida) and saida:
        for est, t in zip(saida, achadas, strict=False):
            est["tendencia"] = t
    return saida


def paragrafo_madeira(texto: str) -> str | None:
    """O parágrafo "Bacia do rio Madeira: ..." do boletim do Amazonas, até o próximo "Bacia do rio"."""
    t = re.sub(r"\s+", " ", texto)
    m = re.search(r"Bacia do rio Madeira:\s*(.+?)(?=Bacia do rio [A-Z]|Mais informações|SERVIÇO GEOLÓGICO|$)", t)
    return m.group(1).strip()[:600] if m else None


def nivel_porto_velho(texto: str) -> int | None:
    m = re.search(r"Em Porto Velho, o nível atual do rio Madeira,? é de (\d+) cm", re.sub(r"\s+", " ", texto))
    return int(m.group(1)) if m else None


def baixar(nome: str) -> tuple[str, str]:
    """(texto, url do PDF). O texto fica guardado em data/cache/sace/ para conferir o formato."""
    CACHE.mkdir(parents=True, exist_ok=True)
    conteudo = abrir_insistindo(BOLETINS[nome], timeout=90)
    texto = texto_pdf(conteudo) if conteudo[:4] == b"%PDF" else conteudo.decode("utf-8", "ignore")
    (CACHE / f"{nome}.txt").write_text(texto, encoding="utf-8")
    return texto, BOLETINS[nome]


def montar(madeira: str | None, amazonas: str | None) -> dict:
    saida: dict = {"fonte": "Serviço Geológico do Brasil (SGB), SACE", "baixado_em": date.today().isoformat()}
    if madeira:
        saida["madeira"] = {"data": data_boletim(madeira), "boletim": BOLETINS["madeira"],
                            "pagina": PAGINAS["madeira"], "estacoes": resumo_madeira(madeira)}  # fmt: skip
    if amazonas:
        saida["amazonas"] = {"data": data_boletim(amazonas), "boletim": BOLETINS["amazonas"],
                             "pagina": PAGINAS["amazonas"], "porto_velho_cm": nivel_porto_velho(amazonas),
                             "texto_madeira": paragrafo_madeira(amazonas)}  # fmt: skip
    return saida


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--explorar", action="store_true", help="mostra as linhas úteis dos PDFs")
    args = ap.parse_args()

    textos = {}
    for nome in BOLETINS:
        try:
            textos[nome], _ = baixar(nome)
        except Exception as e:
            log.warning("Boletim %s: %s", nome, e)
            textos[nome] = None
    if args.explorar:
        for nome, t in textos.items():
            print(f"\n===== {nome}: {len(t or '')} caracteres; texto completo em {CACHE / (nome + '.txt')}")
            for ln in (t or "").splitlines():
                if re.search(
                    r"porto velho|madeira|m[áa]xim|m[íi]nim|recorde|n[íi]vel|previs|\d+ de \w+ de 20", ln, re.I
                ):
                    print("  |", ln[:200])
        print("\nO que o coletor entendeu:")
        print(json.dumps(montar(textos["madeira"], textos["amazonas"]), ensure_ascii=False, indent=1))
        raise SystemExit(0)
    resultado = montar(textos["madeira"], textos["amazonas"])
    destino = config.PUBLICADO_DIR / "rios" / "sace.json"
    destino.write_text(json.dumps(resultado, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(json.dumps(resultado, ensure_ascii=False, indent=1))
    print(f"Gravado em {destino}")
