// Brasil no mundo: formato dos números e comparação com o Brasil, em palavras e sem juízo de valor.
import type { IndicadorMundo } from "@/lib/dados";
import { numero } from "@/lib/formato";

/** Número grande em palavras: 212,6 milhões; 2,17 trilhões. */
export function grande(v: number): string {
  const a = Math.abs(v);
  if (a >= 1e12) return `${numero(v / 1e12, 2)} ${a >= 2e12 ? "trilhões" : "trilhão"}`;
  if (a >= 1e9) return `${numero(v / 1e9, 1)} ${a >= 2e9 ? "bilhões" : "bilhão"}`;
  if (a >= 1e6) return `${numero(v / 1e6, 1)} ${a >= 2e6 ? "milhões" : "milhão"}`;
  if (a >= 1e4) return `${numero(v / 1e3, 0)} mil`;
  return numero(v, 0);
}

/** Valor com a unidade do indicador. */
export function valorMundo(ind: IndicadorMundo, v: number | null | undefined): string {
  if (v == null) return "sem dado";
  switch (ind.unidade) {
    case "pessoas":
      return `${grande(v)} de pessoas`;
    case "usd":
      return `US$ ${grande(v)}`;
    case "usd_ppc":
      return `US$ ${numero(v, 0)} (PPC)`;
    case "pct":
      return `${numero(v, ind.casas)}%`;
    case "anos":
      return `${numero(v, ind.casas)} anos`;
    case "por_mil":
      return `${numero(v, ind.casas)} por mil`;
    case "filhos":
      return `${numero(v, ind.casas)} ${v >= 1.995 ? "filhos" : "filho"} por mulher`;
    case "t":
      return `${numero(v, ind.casas)} t por pessoa`;
    case "km2":
      return `${grande(v)} de km²`;
    default:
      return numero(v, ind.casas);
  }
}

const vezes = (r: number) => `${numero(r, r >= 10 ? 0 : 1)} ${r >= 1.95 ? "vezes" : "vez"}`;

/** Como o valor se compara com o de referência (o Brasil, normalmente), sem dizer se é melhor ou pior. */
export function comparar(ind: IndicadorMundo, v: number | null | undefined, ref: number | null | undefined, nomeRef = "o Brasil"): string | null {
  if (v == null || ref == null) return null;
  if (ind.tipo === "razao") {
    if (ref <= 0) return null;
    const r = v / ref;
    if (r >= 0.95 && r <= 1.05) return `parecido com ${nomeRef}`;
    if (r > 1) return `${vezes(r)} ${nomeRef}`;
    const p = r * 100;
    return `${numero(p, p < 1 ? 2 : p < 10 ? 1 : 0)}% d${nomeRef}`;
  }
  const d = v - ref;
  const passo = 10 ** -ind.casas / 2;
  if (Math.abs(d) < passo) return `igual a${nomeRef}`; // "ao Brasil", "ao mundo"
  const lado = d > 0 ? "a mais" : "a menos";
  const q = numero(Math.abs(d), ind.casas);
  const um = Number(Math.abs(d).toFixed(ind.casas)) < 2;
  const que = `que ${nomeRef}`;
  switch (ind.unidade) {
    case "pct":
      return `${q} ${um ? "ponto" : "pontos"} percentua${um ? "l" : "is"} ${lado} ${que}`;
    case "anos":
      return `${q} ${um ? "ano" : "anos"} ${lado} ${que}`;
    case "por_mil":
      return `${q} ${lado} por mil ${que}`;
    case "filhos":
      return `${q} ${um ? "filho" : "filhos"} ${lado} por mulher ${que}`;
    default:
      return `${q} ${lado} ${que}`;
  }
}
