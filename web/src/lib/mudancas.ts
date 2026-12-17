// "O que mudou": as maiores mudanças entre as cidades, calculadas no build a partir dos números que cada
// tema já publica com a comparação embutida (mês anterior, 12 meses antes, ano anterior).
// Nada é guardado entre uma atualização e outra: a comparação é a que a própria fonte oficial permite.
import { caminhoCidade, lerUf, type Linha } from "@/lib/cidades";
import { ESTADOS } from "@/lib/estados";
import { numero } from "@/lib/formato";
import { nomeClasse } from "@/lib/secas";

const MESES = "jan fev mar abr mai jun jul ago set out nov dez".split(" ");
const mes = (m: string) => `${MESES[Number(m.slice(5, 7)) - 1]}/${m.slice(0, 4)}`;

export type ItemMudanca = { nome: string; uf: string; caminho: string; texto: string };
export type BlocoMudanca = {
  id: string;
  titulo: string;
  href: string; // página do tema
  quando: string; // período comparado, em uma linha
  resumo: string; // frase com a contagem
  subiu: { rotulo: string; itens: ItemMudanca[] };
  desceu: { rotulo: string; itens: ItemMudanca[] };
};
/** "BR" e cada UF -> blocos */
export type Mudancas = Record<string, BlocoMudanca[]>;

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const sinal = (v: number, casas = 0) => `${v > 0 ? "+" : ""}${numero(v, casas)}`;
const TOP = 5;

type Candidato = { l: Linha; uf: string; pop: number; delta: number; texto: string };

// nome oficial (Censo) pelo código: alguns temas escrevem o nome de outro jeito ("Cidade_Estado")
let NOMES = new Map<string, string>();

function item(c: Candidato): ItemMudanca {
  const nome = NOMES.get(String(c.l.codigo)) ?? String(c.l.nome);
  return { nome, uf: c.uf, caminho: caminhoCidade(c.uf, nome), texto: c.texto };
}

function extremos(lista: Candidato[]) {
  const sobe = lista.filter((c) => c.delta > 0).sort((a, b) => b.delta - a.delta || b.pop - a.pop);
  const desce = lista.filter((c) => c.delta < 0).sort((a, b) => a.delta - b.delta || b.pop - a.pop);
  return { sobe, desce };
}

/** Cada regra lê as linhas de um estado e devolve os candidatos (cidade, quanto mudou, texto). */
type Regra = {
  id: string;
  titulo: string;
  href: string;
  /** população mínima para entrar na lista (evita que 2 casos numa cidade de 3 mil moradores dominem) */
  popMinima: number;
  popMinimaBrasil: number;
  candidatos: (uf: string, pops: Map<string, number>) => Promise<{ quando: string; lista: Candidato[] } | null>;
  rotulos: [string, string];
  resumo: (sobe: number, desce: number, onde: string) => string;
};

const REGRAS: Regra[] = [
  {
    id: "secas",
    titulo: "Seca",
    href: "/meio-ambiente/desastres/",
    popMinima: 0,
    popMinimaBrasil: 0,
    rotulos: ["Entraram em seca moderada ou pior", "Saíram da seca moderada ou pior"],
    resumo: (s, d, onde) =>
      s + d === 0
        ? `Nenhuma cidade ${onde} mudou de situação.`
        : `${numero(s)} ${s === 1 ? "cidade entrou" : "cidades entraram"} e ${numero(d)} ${d === 1 ? "saiu" : "saíram"} da seca moderada ou pior ${onde}.`,
    async candidatos(uf, pops) {
      const a = (await lerUf(uf)).arquivos.secas;
      if (!a) return null;
      const meses = (a.meses ?? []) as string[];
      const lista: Candidato[] = [];
      for (const l of a.municipios ?? []) {
        const s = (l.iis3 ?? []) as (number | null)[];
        const agora = s[s.length - 1];
        const antes = s[s.length - 2];
        if (agora == null || antes == null) continue;
        const seca = (c: number) => c <= 4;
        if (seca(agora) === seca(antes)) continue;
        // entrar em seca = +, sair = -; o tamanho é a gravidade da classe nova
        const delta = seca(agora) ? 10 - agora : -(10 - antes);
        lista.push({
          l,
          uf,
          pop: pops.get(String(l.codigo)) ?? 0,
          delta,
          texto: `${nomeClasse(antes)} → ${nomeClasse(agora).toLowerCase()}`,
        });
      }
      const m = String(a.mes);
      return { quando: `${mes(meses[meses.length - 2] ?? m)} → ${mes(m)} (Cemaden)`, lista };
    },
  },
  {
    id: "bolsa-familia",
    titulo: "Bolsa Família",
    href: "/sociedade/bolsa-familia/",
    popMinima: 20000,
    popMinimaBrasil: 100000,
    rotulos: ["Mais famílias atendidas", "Menos famílias atendidas"],
    resumo: (s, d, onde) =>
      `Em 12 meses, o número de famílias subiu em ${numero(s)} e caiu em ${numero(d)} cidades ${onde}.`,
    async candidatos(uf, pops) {
      const a = (await lerUf(uf)).arquivos["bolsa-familia"];
      if (!a) return null;
      const lista: Candidato[] = [];
      for (const l of a.municipios ?? []) {
        const v = num(l.variacao12);
        if (v == null) continue;
        lista.push({ l, uf, pop: pops.get(String(l.codigo)) ?? 0, delta: v, texto: `${sinal(v, 1)}% (${numero(num(l.familias))} famílias)` });
      }
      return { quando: `${mes(String(a.mes))} contra 12 meses antes`, lista };
    },
  },
  {
    id: "seguranca",
    titulo: "Homicídios",
    href: "/sociedade/seguranca-publica/",
    popMinima: 50000,
    popMinimaBrasil: 200000,
    rotulos: ["Mais vítimas", "Menos vítimas"],
    resumo: (s, d, onde) => `Os homicídios aumentaram em ${numero(s)} e diminuíram em ${numero(d)} cidades ${onde} com mais de 50 mil moradores.`,
    async candidatos(uf, pops) {
      const a = (await lerUf(uf)).arquivos.seguranca;
      if (!a) return null;
      const lista: Candidato[] = [];
      for (const l of a.municipios ?? []) {
        const h = num(l.homicidio);
        const ant = num(l.homicidio_ant);
        if (h == null || ant == null || h === ant) continue;
        lista.push({ l, uf, pop: pops.get(String(l.codigo)) ?? 0, delta: h - ant, texto: `${numero(ant)} → ${numero(h)} vítimas` });
      }
      return { quando: `12 meses até ${mes(String(a.ate))} contra os 12 meses anteriores`, lista };
    },
  },
  {
    id: "frota",
    titulo: "Frota de veículos",
    href: "/transporte/frota/",
    popMinima: 20000,
    popMinimaBrasil: 100000,
    rotulos: ["Frota que mais cresceu", "Frota que diminuiu"],
    resumo: (s, d, onde) => `A frota cresceu em ${numero(s)} cidades ${onde} e diminuiu em ${numero(d)}.`,
    async candidatos(uf, pops) {
      const a = (await lerUf(uf)).arquivos.frota;
      if (!a) return null;
      const lista: Candidato[] = [];
      for (const l of a.municipios ?? []) {
        const t = num(l.total);
        const ant = num(l.ha_um_ano);
        if (t == null || !ant) continue;
        const p = (100 * (t - ant)) / ant;
        lista.push({ l, uf, pop: pops.get(String(l.codigo)) ?? 0, delta: p, texto: `${sinal(p, 1)}% (${sinal(t - ant)} veículos)` });
      }
      return { quando: `${mes(String(a.mes))} contra 12 meses antes`, lista };
    },
  },
  {
    id: "desmatamento",
    titulo: "Desmatamento",
    href: "/meio-ambiente/desmatamento/",
    popMinima: 0,
    popMinimaBrasil: 0,
    rotulos: ["Mais desmatamento", "Menos desmatamento"],
    resumo: (s, d, onde) => `O desmatamento aumentou em ${numero(s)} e diminuiu em ${numero(d)} cidades ${onde}.`,
    async candidatos(uf, pops) {
      const a = (await lerUf(uf)).arquivos.desmatamento;
      if (!a) return null;
      const lista: Candidato[] = [];
      for (const l of a.municipios ?? []) {
        const u = num(l.ultimo);
        const ant = num(l.anterior);
        if (u == null || ant == null || Math.abs(u - ant) < 0.05) continue;
        lista.push({ l, uf, pop: pops.get(String(l.codigo)) ?? 0, delta: u - ant, texto: `${numero(ant, 1)} → ${numero(u, 1)} km²` });
      }
      const ano = Number(a.ano);
      return { quando: `${ano} contra ${ano - 1} (Prodes, ano fechado)`, lista };
    },
  },
];

export async function calcularMudancas(): Promise<Mudancas> {
  const porUf: Record<string, { regra: Regra; quando: string; lista: Candidato[] }[]> = {};
  const nomes = new Map<string, string>();
  NOMES = nomes;
  for (const [uf] of ESTADOS) {
    const d = await lerUf(uf);
    const censo = d.arquivos.saneamento?.municipios ?? [];
    const pops = new Map(censo.map((m) => [String(m.codigo), num(m.pop) ?? 0]));
    for (const m of censo) nomes.set(String(m.codigo), String(m.nome));
    porUf[uf] = [];
    for (const regra of REGRAS) {
      const r = await regra.candidatos(uf, pops);
      if (r) porUf[uf].push({ regra, ...r });
    }
  }

  const montar = (
    regra: Regra,
    quando: string,
    lista: Candidato[],
    popLista: number,
    onde: string,
  ): BlocoMudanca | null => {
    const { sobe, desce } = extremos(lista);
    const acima = (x: Candidato[], min: number) => x.filter((c) => c.pop >= min);
    // a contagem usa o mínimo do estado; a lista do Brasil pode exigir cidades maiores
    const nSobe = acima(sobe, regra.popMinima).length;
    const nDesce = acima(desce, regra.popMinima).length;
    if (!nSobe && !nDesce) return null;
    const nota = popLista > regra.popMinima ? ` Na lista, só cidades com mais de ${numero(popLista / 1000)} mil moradores.` : "";
    return {
      id: regra.id,
      titulo: regra.titulo,
      href: regra.href,
      quando,
      resumo: regra.resumo(nSobe, nDesce, onde) + nota,
      subiu: { rotulo: regra.rotulos[0], itens: acima(sobe, popLista).slice(0, TOP).map(item) },
      desceu: { rotulo: regra.rotulos[1], itens: acima(desce, popLista).slice(0, TOP).map(item) },
    };
  };

  const saida: Mudancas = { BR: [] };
  for (const regra of REGRAS) {
    const partes = ESTADOS.flatMap(([uf]) => porUf[uf].filter((p) => p.regra === regra));
    if (!partes.length) continue;
    const b = montar(regra, partes[0].quando, partes.flatMap((p) => p.lista), regra.popMinimaBrasil, "do país");
    if (b) saida.BR.push(b);
  }
  for (const [uf, nome] of ESTADOS) {
    saida[uf] = porUf[uf]
      .map((p) => montar(p.regra, p.quando, p.lista, p.regra.popMinima, `de ${nome}`))
      .filter((b): b is BlocoMudanca => b != null);
  }
  return saida;
}
