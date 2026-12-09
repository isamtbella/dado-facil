// Temas do site em ordem alfabética: a mesma ordem vale para o menu e para os cards da página inicial
// curto: nome menor no menu do computador, onde o espaço é contado (no celular vai o nome inteiro)
export const TEMAS: { href: string; rotulo: string; curto?: string }[] = [
  { href: "/alimentacao/precos/", rotulo: "Alimentos" },
  { href: "/combustiveis/precos/", rotulo: "Combustíveis" },
  { href: "/energia/reservatorios/", rotulo: "Conta de luz" },
  { href: "/saude/arboviroses/", rotulo: "Dengue e chikungunya", curto: "Dengue" },
  { href: "/trabalho/emprego/", rotulo: "Emprego" },
  { href: "/saude/farmacia-popular/", rotulo: "Farmácia Popular", curto: "Farmácia" },
  { href: "/impostos/", rotulo: "Impostos" },
  { href: "/saude/postos-de-saude/", rotulo: "Postos de saúde" },
  { href: "/meio-ambiente/queimadas/", rotulo: "Queimadas e fumaça", curto: "Queimadas" },
  { href: "/transporte/rodovias/", rotulo: "Rodovias" },
  { href: "/saneamento/", rotulo: "Saneamento" },
  { href: "/transporte/voos/", rotulo: "Voos" },
];

/** Posição do tema na ordem do menu (temas desconhecidos vão para o fim). */
export const posicaoTema = (href: string) => {
  const i = TEMAS.findIndex((t) => t.href === href);
  return i < 0 ? TEMAS.length : i;
};
