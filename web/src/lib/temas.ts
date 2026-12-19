// Temas do site em ordem alfabética: a mesma ordem vale para o menu e para os cards da página inicial
// grupo: em qual menu suspenso o tema aparece (tema novo só precisa entrar aqui)
export type Grupo = "Saúde" | "Dinheiro e trabalho" | "Meio ambiente" | "Transporte" | "Sociedade";

/** Grupos do menu, na ordem em que aparecem. */
export const GRUPOS: Grupo[] = ["Saúde", "Dinheiro e trabalho", "Meio ambiente", "Transporte", "Sociedade"];

type Tema = { href: string; rotulo: string; curto?: string; grupo: Grupo };

// a lista pode ficar em qualquer ordem: TEMAS sai em ordem alfabética pelo rótulo
const LISTA: Tema[] = [
  { href: "/alimentacao/precos/", rotulo: "Alimentos", grupo: "Dinheiro e trabalho" },
  { href: "/combustiveis/precos/", rotulo: "Combustíveis", grupo: "Dinheiro e trabalho" },
  { href: "/energia/reservatorios/", rotulo: "Conta de luz", grupo: "Dinheiro e trabalho" },
  { href: "/sociedade/cultura-e-lazer/", rotulo: "Cultura e lazer", curto: "Cultura", grupo: "Sociedade" },
  { href: "/custo-de-vida/", rotulo: "Custo de vida", grupo: "Dinheiro e trabalho" },
  { href: "/meio-ambiente/desmatamento/", rotulo: "Desmatamento", grupo: "Meio ambiente" },
  { href: "/sociedade/dinheiro-publico/", rotulo: "Dinheiro público", grupo: "Sociedade" },
  { href: "/economia/dolar-e-inflacao/", rotulo: "Dólar e inflação", grupo: "Dinheiro e trabalho" },
  { href: "/saude/arboviroses/", rotulo: "Dengue e chikungunya", curto: "Dengue", grupo: "Saúde" },
  { href: "/meio-ambiente/energia-solar/", rotulo: "Energia solar", grupo: "Meio ambiente" },
  { href: "/meio-ambiente/desastres/", rotulo: "Enchentes e secas", curto: "Desastres", grupo: "Meio ambiente" },
  { href: "/educacao/escolas/", rotulo: "Escolas", grupo: "Sociedade" },
  { href: "/meio-ambiente/rios/", rotulo: "Nível dos rios", curto: "Rios", grupo: "Meio ambiente" },
  { href: "/trabalho/emprego/", rotulo: "Emprego", grupo: "Dinheiro e trabalho" },
  { href: "/saude/farmacia-popular/", rotulo: "Farmácia Popular", curto: "Farmácia", grupo: "Saúde" },
  { href: "/impostos/", rotulo: "Impostos", grupo: "Dinheiro e trabalho" },
  { href: "/saude/leitos/", rotulo: "Leitos de hospital", curto: "Leitos", grupo: "Saúde" },
  { href: "/moradia/", rotulo: "Moradia", grupo: "Dinheiro e trabalho" },
  { href: "/sociedade/pessoas-com-deficiencia/", rotulo: "Pessoas com deficiência", grupo: "Sociedade" },
  { href: "/sociedade/lgbtqia/", rotulo: "Pessoas LGBTQIA+", curto: "LGBTQIA+", grupo: "Sociedade" },
  { href: "/sociedade/prisoes/", rotulo: "Pessoas privadas de liberdade", curto: "Privadas de liberdade", grupo: "Sociedade" },
  { href: "/transporte/frota/", rotulo: "Frota de veículos", curto: "Frota", grupo: "Transporte" },
  { href: "/transporte/portos-e-rios/", rotulo: "Portos e rios", grupo: "Transporte" },
  { href: "/saude/postos-de-saude/", rotulo: "Unidades de saúde", curto: "Postos e UPAs", grupo: "Saúde" },
  { href: "/meio-ambiente/queimadas/", rotulo: "Queimadas e fumaça", curto: "Queimadas", grupo: "Meio ambiente" },
  { href: "/transporte/transporte-publico/", rotulo: "Transporte público", curto: "Passagem", grupo: "Transporte" },
  { href: "/transporte/rodovias/", rotulo: "Rodovias", grupo: "Transporte" },
  { href: "/meio-ambiente/ruas-e-calcadas/", rotulo: "Ruas e calçadas", curto: "Ruas e árvores", grupo: "Meio ambiente" },
  { href: "/saneamento/", rotulo: "Saneamento", grupo: "Meio ambiente" },
  { href: "/sociedade/bolsa-familia/", rotulo: "Bolsa Família", grupo: "Sociedade" },
  { href: "/sociedade/assistencia-social/", rotulo: "Assistência social (CRAS)", curto: "CRAS e CREAS", grupo: "Sociedade" },
  { href: "/sociedade/aposentadorias/", rotulo: "Aposentadorias e INSS", curto: "Aposentadorias", grupo: "Sociedade" },
  { href: "/sociedade/internet/", rotulo: "Internet e celular", curto: "Internet", grupo: "Sociedade" },
  { href: "/sociedade/seguranca-publica/", rotulo: "Segurança pública", curto: "Segurança", grupo: "Sociedade" },
  { href: "/sociedade/brasil-no-mundo/", rotulo: "Brasil no mundo", curto: "Outros países", grupo: "Sociedade" },
  { href: "/sociedade/progresso-social/", rotulo: "Progresso social (IPS)", curto: "Qualidade de vida", grupo: "Sociedade" },
  { href: "/sociedade/renda-e-desigualdade/", rotulo: "Renda e desigualdade", curto: "Renda", grupo: "Sociedade" },
  { href: "/meio-ambiente/temperatura/", rotulo: "Temperatura", curto: "Calor e frio", grupo: "Meio ambiente" },
  { href: "/saude/vacinacao/", rotulo: "Vacinação", curto: "Vacinas", grupo: "Saúde" },
  { href: "/transporte/voos/", rotulo: "Voos", grupo: "Transporte" },
];

/** Temas em ordem alfabética (pt-BR, sem diferenciar acento e maiúscula): vale para o menu e para os cards. */
export const TEMAS: Tema[] = [...LISTA].sort((a, b) => a.rotulo.localeCompare(b.rotulo, "pt-BR", { sensitivity: "base" }));

/** Posição do tema na ordem do menu (temas desconhecidos vão para o fim). */
/** Grupo do menu de um tema, pelo endereço (os cards da página inicial seguem os mesmos grupos). */
export const grupoTema = (href: string): Grupo | null => TEMAS.find((t) => t.href === href)?.grupo ?? null;

export const posicaoTema = (href: string) => {
  const i = TEMAS.findIndex((t) => t.href === href);
  return i < 0 ? TEMAS.length : i;
};

/** Nome da página para o formulário de contato, a partir do endereço (temas novos entram sozinhos). */
export function nomePagina(caminho: string): string {
  const c = caminho.endsWith("/") ? caminho : `${caminho}/`;
  if (c === "/") return "Página inicial";
  const extras = [
    { href: "/laboratorio/gasolina/", rotulo: "Laboratório: preço da gasolina" },
    { href: "/laboratorio/rios/", rotulo: "Laboratório: nível dos rios" },
    { href: "/laboratorio/temperatura/", rotulo: "Laboratório: temperatura nas capitais" },
    { href: "/laboratorio/o-que-anda-junto/", rotulo: "Laboratório: o que anda junto" },
    { href: "/laboratorio/estados-parecidos/", rotulo: "Laboratório: estados parecidos" },
    { href: "/laboratorio/dengue/", rotulo: "Laboratório: dengue" },
    { href: "/laboratorio/cidades/", rotulo: "Laboratório: cidades parecidas" },
    { href: "/laboratorio/acidentes/", rotulo: "Laboratório: acidentes nas rodovias" },
    { href: "/laboratorio/bandeira/", rotulo: "Laboratório: bandeira tarifária" },
    { href: "/laboratorio/queimadas/", rotulo: "Laboratório: queimadas" },
    { href: "/laboratorio/atraso-de-voos/", rotulo: "Laboratório: atraso de voos" },
    { href: "/laboratorio/", rotulo: "Laboratório" },
    { href: "/comparar/cidades/", rotulo: "Compare cidades" },
    { href: "/comparar/", rotulo: "Compare estados" },
    { href: "/cidade/", rotulo: "Sua cidade" },
    { href: "/o-que-mudou/", rotulo: "O que mudou este mês" },
    { href: "/pergunte/", rotulo: "Pergunte ao Dado Fácil" },
    { href: "/sobre/", rotulo: "Sobre" },
  ];
  const tema = [...TEMAS, ...extras].find((t) => c.startsWith(t.href));
  return tema?.rotulo ?? c;
}
