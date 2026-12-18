"use client";

import { Sheet } from "lucide-react";
import { baixarCsv, type Coluna, montarCsv, nomeArquivo } from "@/lib/csv";

// Primeiro pedaço do nome do arquivo -> título do tema que vai no topo da planilha
const TEMAS: Record<string, string> = {
  "dengue e chikungunya": "Dengue e chikungunya nas capitais",
  queimadas: "Focos de queimadas",
  "qualidade do ar": "Fumaça e qualidade do ar nas capitais",
  voos: "Pontualidade dos voos",
  reservatorios: "Nível dos reservatórios das hidrelétricas",
  tarifas: "Tarifa de energia por distribuidora",
  emprego: "Emprego com carteira assinada",
  alimentos: "Preço dos alimentos",
  combustiveis: "Preço dos combustíveis e do gás",
  rodovias: "Acidentes nas rodovias federais",
  impostos: "ICMS e IPVA por estado",
  saneamento: "Água, esgoto e lixo",
  "bolsa familia": "Bolsa Família por município",
  "assistencia social": "CRAS, CREAS e Centros POP",
  vacinacao: "Vacinação: doses aplicadas por município",
  "progresso social": "Índice de Progresso Social (IPS Brasil) por município",
  "renda e desigualdade": "Renda e desigualdade (IBGE)",
  "economia da cidade": "Economia da cidade: PIB dos Municípios (IBGE)",
  "brasil no mundo": "Brasil no mundo: indicadores do Banco Mundial",
  "transporte publico": "Transporte público",
};
const RECORTES: Record<string, string> = {
  estados: "Brasil e estados",
  aeroportos: "todos os aeroportos",
  capitais: "as 27 capitais",
  distribuidoras: "todas as distribuidoras",
  trechos: "trechos mais perigosos",
  "sexo e cor ou raca": "por sexo e por cor ou raça",
  "todos os paises": "todos os países (dado mais recente)",
  "tarifa zero": "cidades com tarifa zero",
};

/** Link "Dados em planilha (CSV)": monta o arquivo na hora, com título, fonte e endereço no topo. */
export function BotaoBaixar<T>({
  arquivo,
  colunas,
  linhas,
  fonte,
  rotulo = "Dados em planilha (CSV)",
}: {
  arquivo: string[];
  colunas: Coluna<T>[];
  linhas: T[];
  fonte: string;
  rotulo?: string;
}) {
  if (!linhas.length) return null;
  const [tema, ...resto] = arquivo;
  const titulo = [TEMAS[tema] ?? tema, ...resto.map((r) => RECORTES[r] ?? r)].join(" · ");
  return (
    <button
      type="button"
      onClick={() =>
        baixarCsv(
          nomeArquivo("dado-facil", ...arquivo),
          montarCsv(colunas, linhas, [
            `Dado Fácil: ${titulo}`,
            `Fonte: ${fonte}`,
            `Página: ${window.location.origin}${window.location.pathname}`,
            `Baixado em ${new Date().toLocaleDateString("pt-BR")}. Como cada número é calculado: veja "Como calculamos" na página.`,
            "Feito com Dado Fácil (dado-facil.vercel.app). Pode usar e compartilhar, citando a fonte.",
          ]),
        )
      }
      className="inline-flex min-h-11 items-center gap-1.5 rounded-md px-1 text-base font-semibold text-marca-700 underline-offset-4 hover:underline print:hidden"
    >
      <Sheet size={18} aria-hidden="true" />
      {rotulo}
    </button>
  );
}
