// Seca agora (Cemaden): cores e textos das classes do Índice Integrado de Seca.
import type { ContagemSeca } from "@/lib/dados";

export const CLASSES_SECA: [string, string, string][] = [
  // [classe, nome, cor]
  ["1", "Seca excepcional", "#7f1d1d"],
  ["2", "Seca extrema", "#b91c1c"],
  ["3", "Seca severa", "#ea580c"],
  ["4", "Seca moderada", "#f59e0b"],
  ["5", "Seca fraca", "#fcd34d"],
  ["6", "Normal", "#cbd5e1"],
];
export const nomeClasse = (c: number | string | null | undefined) =>
  c == null ? "sem dado" : (CLASSES_SECA.find(([k]) => k === String(c))?.[1] ?? "sem dado");
export const corClasse = (c: number | string | null | undefined) =>
  c == null ? "#f1f5f9" : (CLASSES_SECA.find(([k]) => k === String(c))?.[2] ?? "#f1f5f9");

/** Municípios com seca moderada ou pior (classes 1 a 4). */
export const emSecaModerada = (c: ContagemSeca | undefined) =>
  c ? ["1", "2", "3", "4"].reduce((s, k) => s + (c[k] ?? 0), 0) : 0;
export const totalMunicipios = (c: ContagemSeca | undefined) =>
  c ? Object.values(c).reduce((s, v) => s + v, 0) : 0;

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
/** "2026-09" -> "set/2026" */
export const mesSeca = (m: string) => `${MESES[Number(m.slice(5, 7)) - 1]}/${m.slice(0, 4)}`;
