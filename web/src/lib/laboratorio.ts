import type { LucideIcon } from "lucide-react";
import { Bug, Car, Flame, Fuel, GitCompareArrows, MapPinned, Plane, Shapes, Thermometer, Waves, Zap } from "lucide-react";

// Experimentos do Laboratório. Para incluir um novo, basta acrescentar aqui (a página do laboratório e o
// destaque da página inicial leem desta lista). O selo "Novo" aparece sozinho nos DIAS_NOVO dias
// seguintes à data em "desde" e some no primeiro build depois disso (o site é refeito toda semana).
export type Experimento = {
  href: string;
  curto: string; // nome curto, para a frase da página inicial
  icone: LucideIcon;
  titulo: string;
  pergunta: string;
  tecnica: string;
  desde: string; // AAAA-MM-DD em que o experimento entrou no ar
};

export const DIAS_NOVO = 30;

export const EXPERIMENTOS: Experimento[] = [
  {
    href: "/laboratorio/gasolina/",
    curto: "preço da gasolina",
    icone: Fuel,
    titulo: "A gasolina vai subir?",
    pergunta: "Para onde tende o preço médio da gasolina no seu estado nas próximas 4 semanas, com a faixa provável.",
    tecnica: "Árvores de decisão (gradient boosting)",
    desde: "2026-12-19",
  },
  {
    href: "/laboratorio/o-que-anda-junto/",
    curto: "o que anda junto",
    icone: GitCompareArrows,
    titulo: "O que anda junto?",
    pergunta: "Estados com mais desmatamento têm mais queimadas? O que os dados dos 27 estados mostram, e o que é só acaso.",
    tecnica: "Correlação e teste de permutação",
    desde: "2026-12-11",
  },
  {
    href: "/laboratorio/estados-parecidos/",
    curto: "estados parecidos",
    icone: Shapes,
    titulo: "Estados parecidos com o seu",
    pergunta: "Juntando todos os temas, quais estados têm o perfil mais parecido com o seu.",
    tecnica: "Distância entre perfis",
    desde: "2026-12-11",
  },
  {
    href: "/laboratorio/temperatura/",
    curto: "temperatura nas capitais",
    icone: Thermometer,
    titulo: "A temperatura da sua cidade está mudando?",
    pergunta: "Quanto os dias e as noites esquentaram ou esfriaram em cada capital desde 1981, com a margem de incerteza.",
    tecnica: "Regressão linear e Mann-Kendall",
    desde: "2026-12-10",
  },
  {
    href: "/laboratorio/rios/",
    curto: "nível dos rios",
    icone: Waves,
    titulo: "Quanto o rio vai subir?",
    pergunta: "O nível esperado dos rios do seu estado daqui a 7 e 14 dias, pela época do ano, pelo ritmo atual e pelos rios acima.",
    tecnica: "Regressão linear (ridge)",
    desde: "2026-12-10",
  },
  {
    href: "/laboratorio/dengue/",
    curto: "dengue",
    icone: Bug,
    titulo: "Dengue nas próximas semanas",
    pergunta: "Quantos casos de dengue esperar nas próximas 4 semanas em cada capital, pela tendência recente.",
    tecnica: "Regressão de Poisson",
    desde: "2026-12-08",
  },
  {
    href: "/laboratorio/bandeira/",
    curto: "bandeira tarifária",
    icone: Zap,
    titulo: "Vem bandeira vermelha na conta de luz?",
    pergunta: "A chance de cada bandeira tarifária no próximo mês, pelo nível dos reservatórios e o custo de gerar energia.",
    tecnica: "Regressão logística multinomial",
    desde: "2026-12-08",
  },
  {
    href: "/laboratorio/queimadas/",
    curto: "queimadas",
    icone: Flame,
    titulo: "Focos de queimada no próximo mês",
    pergunta:
      "Quantos focos esperar no seu estado neste mês, e se o ano está mais seco que o normal.",
    tecnica: "Regressão de Poisson",
    desde: "2026-12-07",
  },
  {
    href: "/laboratorio/atraso-de-voos/",
    curto: "atraso de voos",
    icone: Plane,
    titulo: "Chance de atraso de voo",
    pergunta:
      "Qual a chance de um voo decolar atrasado, pelo aeroporto, companhia, horário, dia e mês.",
    tecnica: "Regressão logística",
    desde: "2026-11-01",
  },
  {
    href: "/laboratorio/cidades/",
    curto: "cidades parecidas",
    icone: MapPinned,
    titulo: "Cidades parecidas com a sua",
    pergunta: "Grupos de cidades com perfil parecido e as 5 mais parecidas com a sua, para comparar com quem tem o mesmo tamanho.",
    tecnica: "Agrupamento k-means",
    desde: "2026-12-08",
  },
  {
    href: "/laboratorio/acidentes/",
    curto: "acidentes nas estradas",
    icone: Car,
    titulo: "Quando o acidente na estrada é mais grave?",
    pergunta: "A chance de um acidente numa rodovia federal ter morte ou ferido grave, pelo horário, dia, rodovia e estado.",
    tecnica: "Regressão logística",
    desde: "2026-12-09",
  },
];

/** O experimento entrou no ar há menos de DIAS_NOVO dias (conta feita no build). */
export function ehNovo(e: Experimento, hoje: Date = new Date()): boolean {
  const dias = (hoje.getTime() - new Date(`${e.desde}T00:00:00`).getTime()) / 86_400_000;
  return dias >= 0 && dias < DIAS_NOVO;
}

/** Experimentos do mais recente para o mais antigo. */
export const recentes = () => [...EXPERIMENTOS].sort((a, b) => b.desde.localeCompare(a.desde));
