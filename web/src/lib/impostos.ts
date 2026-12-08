// ICMS dos combustíveis: desde 2023 é um valor fixo por litro (ou por kg, no gás), igual em todos os
// estados, definido por convênio do Confaz (Lei Complementar 192/2022). O Confaz atualiza os valores
// uma vez por ano, em geral anunciando em setembro ou outubro. Para atualizar, acrescente uma linha.
export type IcmsCombustiveis = {
  desde: string; // AAAA-MM-DD, primeiro dia de vigência
  gasolina: number; // R$ por litro (gasolina e etanol anidro misturado a ela)
  diesel: number; // R$ por litro
  glpKg: number; // R$ por kg de gás de cozinha
  fonte: string;
};

export const ICMS_COMBUSTIVEIS: IcmsCombustiveis[] = [
  { desde: "2025-02-01", gasolina: 1.47, diesel: 1.12, glpKg: 1.39, fonte: "Confaz, convênios de 2024" },
  {
    desde: "2026-01-01",
    gasolina: 1.57,
    diesel: 1.17,
    glpKg: 1.47,
    fonte: "Confaz, Convênios ICMS 112/2025 e 113/2025",
  },
  {
    desde: "2027-02-01",
    gasolina: 1.64,
    diesel: 1.3,
    glpKg: 1.54,
    fonte: "Confaz, Convênios ICMS 127/2026 e 128/2026",
  },
];

export const KG_BOTIJAO = 13;

/** Valores em vigor na data (AAAA-MM-DD). */
export function icmsEm(data: string): IcmsCombustiveis | undefined {
  return [...ICMS_COMBUSTIVEIS].reverse().find((v) => v.desde <= data);
}

/** Próxima mudança já aprovada depois da data, se houver. */
export function proximoIcms(data: string): IcmsCombustiveis | undefined {
  return ICMS_COMBUSTIVEIS.find((v) => v.desde > data);
}
