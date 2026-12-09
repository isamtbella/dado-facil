// Siglas e nomes das 27 unidades da federação
export const ESTADOS: [string, string][] = [
  ["AC", "Acre"], ["AL", "Alagoas"], ["AP", "Amapá"], ["AM", "Amazonas"], ["BA", "Bahia"], ["CE", "Ceará"],
  ["DF", "Distrito Federal"], ["ES", "Espírito Santo"], ["GO", "Goiás"], ["MA", "Maranhão"], ["MT", "Mato Grosso"],
  ["MS", "Mato Grosso do Sul"], ["MG", "Minas Gerais"], ["PA", "Pará"], ["PB", "Paraíba"], ["PR", "Paraná"],
  ["PE", "Pernambuco"], ["PI", "Piauí"], ["RJ", "Rio de Janeiro"], ["RN", "Rio Grande do Norte"],
  ["RS", "Rio Grande do Sul"], ["RO", "Rondônia"], ["RR", "Roraima"], ["SC", "Santa Catarina"], ["SP", "São Paulo"],
  ["SE", "Sergipe"], ["TO", "Tocantins"],
];


// Capitais (código IBGE), para abrir o estado já na capital
export const CAPITAIS: Record<string, string> = {
  AC: "1200401", AL: "2704302", AM: "1302603", AP: "1600303", BA: "2927408", CE: "2304400", DF: "5300108",
  ES: "3205309", GO: "5208707", MA: "2111300", MG: "3106200", MS: "5002704", MT: "5103403", PA: "1501402",
  PB: "2507507", PE: "2611606", PI: "2211001", PR: "4106902", RJ: "3304557", RN: "2408102", RO: "1100205",
  RR: "1400100", RS: "4314902", SC: "4205407", SE: "2800308", SP: "3550308", TO: "1721000",
}; // prettier-ignore
