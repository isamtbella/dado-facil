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

// ICMS geral (alíquota "modal") de cada estado: vale para a maioria dos produtos e serviços sem regra
// própria. Combustíveis, energia, cesta básica e outros itens têm alíquotas diferentes.
// Conferido em dezembro de 2026 no Buscador NCM (buscadorncm.com.br/icms), que cita a lei de cada estado.
export const ICMS_CONFERIDO = "dezembro de 2026";
export const ICMS_GERAL: Record<string, { aliquota: number; lei: string; desde: string | null }> = {
  AC: { aliquota: 19, lei: "LC 422/2022", desde: "2023-04-01" },
  AL: { aliquota: 20.5, lei: "Lei 9.776/2025", desde: "2026-04-01" },
  AM: { aliquota: 20, lei: "LC 242/2022", desde: "2023-03-29" },
  AP: { aliquota: 18, lei: "Lei 400/1997", desde: null },
  BA: { aliquota: 20.5, lei: "Lei 14.629/2023", desde: "2024-02-07" },
  CE: { aliquota: 20, lei: "Lei 18.305/2023", desde: "2024-01-01" },
  DF: { aliquota: 20, lei: "Lei 7.326/2023", desde: "2024-01-22" },
  ES: { aliquota: 17, lei: "Lei 12.020/2023", desde: null },
  GO: { aliquota: 19, lei: "Lei 22.460/2023", desde: "2024-04-01" },
  MA: { aliquota: 23, lei: "Lei 12.426/2024", desde: "2025-02-23" },
  MG: { aliquota: 18, lei: "Lei 6.763/1975", desde: null },
  MS: { aliquota: 17, lei: "Lei 1.810/1997", desde: null },
  MT: { aliquota: 17, lei: "Lei 7.098/1998", desde: null },
  PA: { aliquota: 19, lei: "Lei 9.755/2022", desde: "2023-03-16" },
  PB: { aliquota: 20, lei: "Lei 12.788/2023", desde: "2024-01-01" },
  PE: { aliquota: 20.5, lei: "Lei 18.305/2023", desde: "2024-01-01" },
  PI: { aliquota: 22.5, lei: "Lei 8.558/2024", desde: "2025-04-01" },
  PR: { aliquota: 19.5, lei: "Lei 21.850/2023", desde: "2024-03-18" },
  RJ: { aliquota: 20, lei: "Lei 10.253/2023", desde: "2024-03-20" },
  RN: { aliquota: 20, lei: "Lei 11.999/2024", desde: "2025-03-20" },
  RO: { aliquota: 19.5, lei: "Lei 5.634/2023", desde: "2024-01-12" },
  RR: { aliquota: 20, lei: "Lei 1.767/2022", desde: "2023-03-30" },
  RS: { aliquota: 17, lei: "Lei 8.820/1989", desde: null },
  SC: { aliquota: 17, lei: "Lei 10.297/1996", desde: null },
  SE: { aliquota: 19, lei: "Lei 9.120/2022", desde: "2023-04-01" },
  SP: { aliquota: 18, lei: "Lei 6.374/1989", desde: null },
  TO: { aliquota: 20, lei: "Lei 4.141/2023", desde: "2023-04-01" },
};

// IPVA de 2026 (percentual do valor do veículo pela Tabela Fipe, por ano). Onde o estado tem várias
// faixas, o texto diz do que depende. Conferido em dezembro de 2026 no ValorFinal
// (valorfinal.com.br/tabela-fipe/ipva), que lê a fonte oficial de cada estado.
export const IPVA_CONFERIDO = "dezembro de 2026";
export const IPVA: Record<string, { carro: string; moto: string }> = {
  AC: { carro: "2%", moto: "varia com a cilindrada" },
  AL: { carro: "varia com a potência", moto: "varia com a cilindrada" },
  AM: { carro: "varia com a potência", moto: "varia com a cilindrada" },
  AP: { carro: "3%", moto: "varia com a cilindrada" },
  BA: { carro: "2,5%", moto: "1%" },
  CE: { carro: "varia com a potência", moto: "varia com a cilindrada" },
  DF: { carro: "3%", moto: "2%" },
  ES: { carro: "2%", moto: "1%" },
  GO: { carro: "varia com a potência", moto: "3%" },
  MA: { carro: "consulte a Sefaz-MA", moto: "consulte a Sefaz-MA" },
  MG: { carro: "4%", moto: "2%" },
  MS: { carro: "3%", moto: "2%" },
  MT: { carro: "varia com a potência", moto: "varia com a cilindrada" },
  PA: { carro: "2,5%", moto: "varia com a cilindrada" },
  PB: { carro: "2,5%", moto: "varia com a cilindrada" },
  PE: { carro: "2,4%", moto: "varia com a cilindrada" },
  PI: { carro: "2,5% a 3%", moto: "consulte a Sefaz-PI" },
  PR: { carro: "1,9%", moto: "varia com a cilindrada" },
  RJ: { carro: "4%", moto: "2%" },
  RN: { carro: "3%", moto: "consulte a Sefaz-RN" },
  RO: { carro: "varia com a potência", moto: "varia com a cilindrada" },
  RR: { carro: "3%", moto: "2%" },
  RS: { carro: "3%", moto: "2%" },
  SC: { carro: "2%", moto: "1%" },
  SE: { carro: "2,5% a 3%", moto: "varia com a cilindrada" },
  SP: { carro: "4%", moto: "2%" },
  TO: { carro: "varia com a potência", moto: "varia com a cilindrada" },
};
