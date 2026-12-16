// Transporte público: textos curtos a partir dos números do IPCA e da tarifa zero.
import { numero } from "@/lib/formato";

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

/** "202611" -> "nov/2026" */
export const mesSidra = (p: string) => `${MESES[Number(p.slice(4, 6)) - 1]}/${p.slice(0, 4)}`;

/** 12,3 -> "+12,3%"; -1,2 -> "-1,2%" */
export const variacao = (v: number | null | undefined) =>
  v == null ? "sem dado" : `${v > 0 ? "+" : ""}${numero(v, 1)}%`;

/** Quanto o ônibus subiu a mais (ou a menos) que a inflação, em palavras. */
export function contraInflacao(onibus: number | null | undefined, geral: number | null | undefined): string | null {
  if (onibus == null || geral == null) return null;
  const d = onibus - geral;
  if (Math.abs(d) < 0.5) return "quase igual à inflação geral";
  return `${numero(Math.abs(d), 1)} ${Math.abs(d) >= 1.95 ? "pontos percentuais" : "ponto percentual"} ${d > 0 ? "acima" : "abaixo"} da inflação geral (${variacao(geral)})`;
}
