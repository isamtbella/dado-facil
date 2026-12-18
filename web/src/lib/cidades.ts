// Página da cidade: junta, para cada município, os números que cada tema já publica por estado
// (public/dados/<tema>/uf/<UF>.json). Roda só no build: nada novo é coletado, e quando um tema
// é atualizado a página da cidade acompanha no próximo build.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { ESTADOS, CAPITAIS } from "@/lib/estados";
import { numero } from "@/lib/formato";
import { nomeClasse } from "@/lib/secas";
import {
  faltaParaMeta,
  frenteCurta,
  frenteFaixa,
  META_AGUA_2033,
  META_ESGOTO_2033,
  REF_LEITOS_POR_MIL,
  REF_UTI_POR_10MIL,
} from "@/lib/referencias";

const PASTA = path.join(process.cwd(), "public", "dados");
const NOMES_UF: Record<string, string> = Object.fromEntries(ESTADOS);
const MESES = "jan fev mar abr mai jun jul ago set out nov dez".split(" ");
const mes = (m: string) => `${MESES[Number(m.slice(5, 7)) - 1]}/${m.slice(0, 4)}`;

/** "São José do Rio Preto" -> "sao-jose-do-rio-preto" (único dentro de cada estado). */
export const slugCidade = (nome: string) =>
  nome
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

export const caminhoCidade = (uf: string, nome: string) => `/cidade/${uf.toLowerCase()}/${slugCidade(nome)}/`;

// ---------------------------------------------------------------------------------------------
// Tipos do que sai para as páginas (já com os textos prontos, para a página, o cartão e o modo
// incorporar mostrarem exatamente a mesma coisa)

export type Indicador = {
  id: string;
  tema: string; // nome do tema, como no menu
  href: string; // página do tema
  titulo: string; // o que o número mede
  valor: string; // número principal, já formatado
  detalhe?: string; // contexto em uma linha (posição no estado, período, comparação)
  /** texto curto para o cartão de compartilhar ("85 doses por 100 moradores") */
  curto?: string;
};

export type IdSecao = "saude" | "dinheiro" | "ambiente" | "sociedade" | "transporte";
export type Secao = { id: IdSecao; titulo: string; itens: Indicador[] };

export type CidadeIndice = { codigo: string; nome: string; uf: string; pop: number | null };

export type PerfilCidade = CidadeIndice & {
  estado: string;
  capital: boolean;
  caminho: string;
  secoes: Secao[];
  /** até 6 números para o cartão de compartilhar e o topo da página */
  destaques: Indicador[];
  parecidas: { codigo: string; nome: string; uf: string; caminho: string }[];
  /** outras cidades do mesmo estado, as maiores primeiro (links no fim da página) */
  vizinhas: { nome: string; caminho: string }[];
};

export const TITULOS_SECAO: Record<IdSecao, string> = {
  saude: "Saúde",
  dinheiro: "Dinheiro e trabalho",
  ambiente: "Meio ambiente",
  sociedade: "Sociedade",
  transporte: "Transporte",
};

/** "equivale a 1,8 vez o FPM da prefeitura (média de R$ 2,3 milhões por mês, dez/25 a nov/26)". */
function fpmTexto(fpm: Linha | undefined, inss: number | null | undefined): string | null {
  const porMes = fpm ? Number(fpm.fpm_mes) : NaN;
  if (!inss || !Number.isFinite(porMes) || porMes <= 0) return null;
  const r = Math.round((10 * inss) / porMes) / 10;
  const vezes = r === 1 ? "o mesmo que" : `${numero(r, 1)} ${r < 2 ? "vez" : "vezes"}`;
  const valor = porMes >= 1e6 ? `R$ ${numero(porMes / 1e6, 1)} milhões` : `R$ ${numero(porMes / 1e3)} mil`;
  return `o total pago pelo INSS equivale a ${vezes} o FPM que a prefeitura recebe (média de ${valor} por mês nos últimos 12 meses)`;
}

// ---------------------------------------------------------------------------------------------
// Leitura (cada arquivo de estado é lido uma vez por processo do build)

export type Linha = Record<string, unknown> & { codigo?: string | number; nome?: string };
export type ArquivoUf = Record<string, unknown> & { municipios?: Linha[] };

const cache = new Map<string, Promise<unknown>>();
function ler<T>(arquivo: string): Promise<T | null> {
  if (!cache.has(arquivo)) {
    cache.set(
      arquivo,
      readFile(path.join(PASTA, arquivo), "utf-8")
        .then((t) => JSON.parse(t) as unknown)
        .catch(() => null),
    );
  }
  return cache.get(arquivo) as Promise<T | null>;
}

const TEMAS_UF = [
  "saneamento",
  "cultura",
  "vacinacao",
  "bolsa-familia",
  "desastres",
  "desigualdade",
  "desmatamento",
  "educacao",
  "entorno",
  "farmacia",
  "fpm",
  "frota",
  "gastos",
  "inss",
  "internet",
  "ips",
  "leitos",
  "pcd",
  "pib",
  "secas",
  "seguranca",
  "solar",
  "suas",
  "ubs",
] as const;
type TemaUf = (typeof TEMAS_UF)[number];

export type DadosUf = {
  arquivos: Partial<Record<TemaUf, ArquivoUf>>;
  linhas: Partial<Record<TemaUf, Map<string, Linha>>>;
  moradia: { colunas: string[]; municipios: (string | number | null)[][] } | null;
  rios: { data_ref: string; estacoes: Linha[] } | null;
  parecidas: { cidades: Record<string, { parecidas: [string, string, string, ...unknown[]][] }> } | null;
  combustiveis: { cidades: Record<string, { produtos: Record<string, { preco: number; postos: number }> }> } | null;
};

const dadosUf = new Map<string, Promise<DadosUf>>();
/** Todos os arquivos por estado de um estado (lidos uma vez). Também usado pela página "O que mudou". */
export function lerUf(uf: string): Promise<DadosUf> {
  if (!dadosUf.has(uf)) {
    dadosUf.set(
      uf,
      (async () => {
        const arquivos: DadosUf["arquivos"] = {};
        const linhas: DadosUf["linhas"] = {};
        await Promise.all(
          TEMAS_UF.map(async (t) => {
            const a = await ler<ArquivoUf>(`${t}/uf/${uf}.json`);
            if (!a) return;
            arquivos[t] = a;
            linhas[t] = new Map((a.municipios ?? []).map((m) => [String(m.codigo), m]));
          }),
        );
        const [moradia, rios, parecidas, combustiveis] = await Promise.all([
          ler<DadosUf["moradia"]>(`moradia/domicilios/uf/${uf}.json`),
          ler<DadosUf["rios"]>(`rios/uf/${uf}.json`),
          ler<DadosUf["parecidas"]>(`laboratorio/cidades/uf/${uf}.json`),
          ler<DadosUf["combustiveis"]>(`combustiveis/uf/${uf}.json`),
        ]);
        return { arquivos, linhas, moradia, rios, parecidas, combustiveis };
      })(),
    );
  }
  return dadosUf.get(uf)!;
}

/** Todas as cidades (a lista do Censo 2022 no tema Saneamento), em ordem de estado e nome. */
export async function listarCidades(): Promise<CidadeIndice[]> {
  const todas: CidadeIndice[] = [];
  for (const [uf] of ESTADOS) {
    const d = await lerUf(uf);
    for (const m of d.arquivos.saneamento?.municipios ?? []) {
      todas.push({ codigo: String(m.codigo), nome: String(m.nome), uf, pop: num(m.pop) });
    }
  }
  return todas.sort((a, b) => a.uf.localeCompare(b.uf) || a.nome.localeCompare(b.nome, "pt-BR"));
}

/**
 * Cidades com página pronta no build: as de 20 mil moradores ou mais e as capitais (cerca de 1.700, onde
 * mora a maior parte da população). As 5.570 juntas faziam cada deploy passar de 1 GB; as outras abrem no
 * mesmo endereço pela página /cidade/ver/, montada no navegador a partir do dados.json da cidade.
 */
export const MORADORES_PAGINA_PRONTA = 20_000;

export async function listarCidadesProntas(): Promise<CidadeIndice[]> {
  const capitais = new Set(Object.values(CAPITAIS));
  return (await listarCidades()).filter((c) => (c.pop ?? 0) >= MORADORES_PAGINA_PRONTA || capitais.has(c.codigo));
}

export async function acharCidade(uf: string, slug: string): Promise<CidadeIndice | null> {
  const d = await lerUf(uf.toUpperCase());
  const m = (d.arquivos.saneamento?.municipios ?? []).find((x) => slugCidade(String(x.nome)) === slug);
  return m ? { codigo: String(m.codigo), nome: String(m.nome), uf: uf.toUpperCase(), pop: num(m.pop) } : null;
}

// ---------------------------------------------------------------------------------------------
// Ajudantes

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const semAcento = (s: string) => slugCidade(s);

/** Posição de `valor` entre os municípios do estado, do maior para o menor. */
function posicao(
  linhas: Map<string, Linha> | undefined,
  valor: number | null,
  campo: (l: Linha) => number | null,
): { pos: number; total: number } | null {
  if (!linhas || valor == null) return null;
  const vals = [...linhas.values()].map(campo).filter((v): v is number => v != null);
  if (vals.length < 3) return null;
  return { pos: vals.filter((v) => v > valor).length + 1, total: vals.length };
}

/** "12ª maior taxa entre as 52 cidades de Rondônia" */
function textoPosicao(p: { pos: number; total: number } | null, oQue: string, uf: string, fem = true) {
  if (!p) return undefined;
  const lugar = p.pos === 1 ? `${fem ? "A" : "O"} maior ${oQue}` : `${p.pos}${fem ? "ª" : "º"} maior ${oQue}`;
  return `${lugar} entre as ${p.total} cidades de ${NOMES_UF[uf]}.`;
}

const reais = (v: number | null) => {
  if (v == null) return "—";
  const a = Math.abs(v);
  if (a >= 1e9) return `R$ ${numero(v / 1e9, 1)} ${a < 2e9 ? "bilhão" : "bilhões"}`;
  if (a >= 1e6) return `R$ ${numero(v / 1e6, 1)} ${a < 2e6 ? "milhão" : "milhões"}`;
  return `R$ ${numero(v, a >= 1e4 ? 0 : 2)}`;
};
const sinal = (v: number, casas = 1) => `${v > 0 ? "+" : ""}${numero(v, casas)}`;
const mudanca = (agora: number, antes: number | null, sufixo: string) => {
  if (antes == null || antes === 0) return undefined;
  const p = (100 * (agora - antes)) / antes;
  if (Math.abs(p) < 0.5) return `Praticamente igual ${sufixo}`;
  return `${sinal(p, 0)}% ${sufixo}`;
};

// ---------------------------------------------------------------------------------------------
// Perfil de uma cidade

export async function perfilCidade(c: CidadeIndice): Promise<PerfilCidade> {
  const { codigo, uf, nome } = c;
  const d = await lerUf(uf);
  const L = (t: TemaUf) => d.linhas[t]?.get(codigo);
  const pop = c.pop;
  const secoes: Record<IdSecao, Indicador[]> = { saude: [], dinheiro: [], ambiente: [], sociedade: [], transporte: [] };
  const add = (s: IdSecao, i: Indicador) => secoes[s].push(i);

  // ---- Saúde ----
  const vac = L("vacinacao");
  if (vac && num(vac.por100) != null) {
    const a = d.arquivos.vacinacao!;
    const v = num(vac.por100)!;
    add("saude", {
      id: "vacinacao",
      tema: "Vacinação",
      href: "/saude/vacinacao/",
      titulo: "Doses de vacina aplicadas por 100 moradores",
      valor: numero(v, 1),
      detalhe: `${numero(num(vac.doses))} doses de ${mes(String(a.de))} a ${mes(String(a.ate))}. ${textoPosicao(posicao(d.linhas.vacinacao, v, (l) => num(l.por100)), "taxa", uf) ?? ""}`.trim(),
      curto: `${numero(v, 0)} doses de vacina por 100 moradores em 12 meses`,
    });
  }
  const ubs = L("ubs");
  if (ubs) {
    const k = (ubs.contagem ?? {}) as Record<string, number>;
    const partes = [
      k.posto ? `${numero(k.posto)} ${k.posto === 1 ? "posto" : "postos"} de saúde` : null,
      k.urgencia ? `${numero(k.urgencia)} de urgência (UPA, pronto-socorro)` : null,
      k.hospital ? `${numero(k.hospital)} ${k.hospital === 1 ? "hospital" : "hospitais"}` : null,
      k.caps ? `${numero(k.caps)} CAPS` : null,
    ].filter(Boolean);
    if (partes.length)
      add("saude", {
        id: "ubs",
        tema: "Unidades de saúde",
        href: "/saude/postos-de-saude/",
        titulo: "Postos de saúde",
        valor: numero(k.posto ?? 0),
        detalhe: partes.join(", "),
        curto: `${numero(k.posto ?? 0)} postos de saúde`,
      });
  }
  const lei = L("leitos");
  if (lei && num(lei.leitos)) {
    const l = num(lei.leitos)!;
    add("saude", {
      id: "leitos",
      tema: "Leitos de hospital",
      href: "/saude/leitos/",
      titulo: "Leitos de internação",
      valor: numero(l),
      // uma informação por linha (os cartões mostram as quebras de linha)
      detalhe: [
        `${numero(num(lei.leitos_sus))} pelo SUS e ${numero(num(lei.uti))} de UTI`,
        pop ? `Por mil moradores: ${numero((1000 * l) / pop, 1)} (${frenteFaixa((1000 * l) / pop, REF_LEITOS_POR_MIL)} de 2,5 a 3)` : null,
        pop && num(lei.uti) != null
          ? `UTI por 10 mil: ${numero((10000 * num(lei.uti)!) / pop, 1)} (${frenteFaixa((10000 * num(lei.uti)!) / pop, REF_UTI_POR_10MIL)} de 1 a 3)`
          : null,
        pop && num(lei.leitos_sus) != null
          ? `Só do SUS: ${numero((1000 * num(lei.leitos_sus)!) / pop, 1)} por mil (${frenteCurta((1000 * num(lei.leitos_sus)!) / pop, REF_LEITOS_POR_MIL)})${
              num(lei.uti_sus) != null
                ? ` e ${numero((10000 * num(lei.uti_sus)!) / pop, 1)} de UTI por 10 mil (${frenteCurta((10000 * num(lei.uti_sus)!) / pop, REF_UTI_POR_10MIL)})`
                : ""
            }`
          : null,
      ]
        .filter(Boolean)
        .join("\n"),
    });
  }
  const far = L("farmacia");
  const nFar = Array.isArray(far?.farmacias) ? (far!.farmacias as unknown[]).length : 0;
  add("saude", {
    id: "farmacia",
    tema: "Farmácia Popular",
    href: "/saude/farmacia-popular/",
    titulo: "Farmácias do Farmácia Popular",
    valor: numero(nFar),
    detalhe: nFar
      ? "Remédios de graça ou com desconto, com receita e documento"
      : "Nenhuma farmácia credenciada na cidade na lista do Ministério da Saúde",
  });

  // ---- Dinheiro e trabalho ----
  const ren = L("desigualdade");
  const rdpc = ren ? num(ren.rdpc) : null;
  if (ren && rdpc != null) {
    const resumo = await ler<{ censo_ano: number; brasil: { censo: Linha }; ufs: Record<string, { censo: Linha }> }>(
      "desigualdade/resumo.json",
    );
    // sem ranking: só a comparação com o estado e o Brasil (mesmo Censo, mesma conta)
    const contra = (ref: unknown, nomeRef: string) => {
      const r = num(ref);
      if (r == null || !r) return null;
      const p = (100 * (rdpc - r)) / r;
      return Math.abs(p) < 1
        ? `perto ${nomeRef} (R$ ${numero(r)})`
        : `${numero(Math.abs(p))}% ${p > 0 ? "acima" : "abaixo"} ${nomeRef} (R$ ${numero(r)})`;
    };
    const quarto = num(ren.quarto);
    add("dinheiro", {
      id: "renda",
      tema: "Renda e desigualdade",
      href: "/sociedade/renda-e-desigualdade/",
      titulo: `Renda por pessoa por mês (Censo ${resumo?.censo_ano ?? 2022})`,
      valor: `R$ ${numero(rdpc)}`,
      detalhe: [
        contra(resumo?.ufs?.[uf]?.censo?.rdpc, `da média de ${NOMES_UF[uf]}`),
        contra(resumo?.brasil?.censo?.rdpc, "da média do Brasil"),
        num(ren.mediana) != null ? `metade dos moradores tem até R$ ${numero(num(ren.mediana))}` : null,
        quarto != null ? `${numero(quarto, 1)}% com até 1/4 de salário mínimo por pessoa` : null,
      ]
        .filter(Boolean)
        .join("; "),
      curto: `R$ ${numero(rdpc)} de renda por pessoa por mês`,
    });
  }
  const pibL = L("pib");
  const pc = pibL ? num(pibL.pc) : null;
  if (pibL && pc != null) {
    const resumo = await ler<{ ano: number; ano_setores: number | null; brasil: Linha; ufs: Record<string, Linha> }>(
      "pib/resumo.json",
    );
    // sem ranking: só a comparação com o estado e o Brasil
    const contra = (ref: unknown, nomeRef: string) => {
      const r = num(ref);
      if (r == null || !r) return null;
      const p = (100 * (pc - r)) / r;
      return Math.abs(p) < 1
        ? `perto ${nomeRef} (R$ ${numero(r)})`
        : `${numero(Math.abs(p))}% ${p > 0 ? "acima" : "abaixo"} ${nomeRef} (R$ ${numero(r)})`;
    };
    const set = pibL.setores as Record<string, number> | undefined;
    const NOMES_SETOR: Record<string, string> = {
      agro: "agropecuária",
      industria: "indústria",
      servicos: "serviços",
      adm: "administração pública",
    };
    const setores = set
      ? Object.entries(set)
          .filter(([k, v]) => NOMES_SETOR[k] && typeof v === "number")
          .sort((x, y) => y[1] - x[1])
          .map(([k, v]) => `${NOMES_SETOR[k]} ${numero(v, 1)}%`)
          .join(", ")
      : "";
    add("dinheiro", {
      id: "pib",
      tema: "Renda e desigualdade",
      href: "/sociedade/renda-e-desigualdade/",
      titulo: `PIB per capita por ano (IBGE, ${resumo?.ano ?? ""})`,
      valor: `R$ ${numero(pc)}`,
      detalhe: [
        "mede o que é produzido na cidade, não o que os moradores ganham",
        contra(resumo?.ufs?.[uf]?.pc, `do PIB per capita de ${NOMES_UF[uf]}`),
        contra(resumo?.brasil?.pc, "do Brasil"),
        setores ? `peso dos setores em ${resumo?.ano_setores}: ${setores}` : null,
      ]
        .filter(Boolean)
        .join("; "),
      curto: `R$ ${numero(pc)} de PIB per capita (não é renda)`,
    });
  }
  const bf = L("bolsa-familia");
  if (bf && num(bf.familias) != null) {
    const v12 = num(bf.variacao12);
    add("dinheiro", {
      id: "bolsa-familia",
      tema: "Bolsa Família",
      href: "/sociedade/bolsa-familia/",
      titulo: `Famílias no Bolsa Família (${mes(String(d.arquivos["bolsa-familia"]!.mes))})`,
      valor: numero(num(bf.familias)),
      detalhe: [
        num(bf.por100) != null ? `${numero(num(bf.por100), 1)} de cada 100 moradores vivem nessas famílias` : null,
        `benefício médio de ${reais(num(bf.medio))}`,
        v12 != null ? `${sinal(v12)}% em 12 meses` : null,
      ]
        .filter(Boolean)
        .join("; "),
      curto: num(bf.por100) != null ? `${numero(num(bf.por100), 0)} de cada 100 moradores no Bolsa Família` : undefined,
    });
  }
  const inss = L("inss");
  if (inss && num(inss.beneficios)) {
    add("dinheiro", {
      id: "inss",
      tema: "Aposentadorias e INSS",
      href: "/sociedade/aposentadorias/",
      titulo: `Pago pelo INSS no mês (${mes(String(d.arquivos.inss!.mes))})`,
      valor: reais(num(inss.valor)),
      detalhe: [
        `${numero(num(inss.beneficios))} benefícios`,
        num(inss.por100) != null ? `${numero(num(inss.por100), 1)} por 100 moradores` : null,
        `${numero(num(inss.aposentadorias))} aposentadorias e ${numero(num(inss.bpc))} BPC`,
        num(inss.medio) != null ? `valor médio de ${reais(num(inss.medio))}` : null,
        fpmTexto(L("fpm"), num(inss.valor)),
      ]
        .filter(Boolean)
        .join("; "),
    });
  }
  const gas = L("gastos");
  if (gas && num(gas.total) && num(gas.pop)) {
    const porMorador = num(gas.total)! / num(gas.pop)!;
    const funcoes = (d.arquivos.gastos?.funcoes ?? {}) as Record<string, string>;
    const top = Object.entries((gas.funcoes ?? {}) as Record<string, number>)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 2)
      .map(([k, v]) => `${funcoes[k] ?? k} (${numero((100 * v) / num(gas.total)!, 0)}%)`);
    add("dinheiro", {
      id: "gastos",
      tema: "Dinheiro público",
      href: "/sociedade/dinheiro-publico/",
      titulo: `Gasto da prefeitura por morador em ${d.arquivos.gastos!.exercicio}`,
      valor: reais(porMorador),
      detalhe: `Total de ${reais(num(gas.total))}${top.length ? `; onde mais gastou: ${top.join(" e ")}` : ""}`,
    });
  }
  const comb = Object.entries(d.combustiveis?.cidades ?? {}).find(([n]) => semAcento(n) === semAcento(nome))?.[1];
  const gasolina = comb?.produtos?.gasolina;
  // mês da pesquisa da ANP: o último ponto da série da própria cidade ("2026-11" -> "nov/2026")
  const mesGasolina = (comb as { serie?: Record<string, [string, number][]> } | undefined)?.serie?.gasolina?.at(-1)?.[0];
  if (gasolina) {
    add("dinheiro", {
      id: "combustiveis",
      tema: "Combustíveis",
      href: "/combustiveis/precos/",
      titulo: mesGasolina ? `Preço médio da gasolina (${mes(mesGasolina)})` : "Preço médio da gasolina",
      valor: `R$ ${numero(gasolina.preco, 2)}`,
      detalhe: [
        comb!.produtos.etanol ? `etanol a R$ ${numero(comb!.produtos.etanol.preco, 2)}` : null,
        comb!.produtos.glp ? `botijão de gás a R$ ${numero(comb!.produtos.glp.preco, 2)}` : null,
        `${gasolina.postos} postos pesquisados pela ANP`,
      ]
        .filter(Boolean)
        .join("; "),
      curto: `gasolina a R$ ${numero(gasolina.preco, 2)}`,
    });
  }
  const sol = L("solar");
  if (sol && num(sol.sistemas) != null) {
    add("dinheiro", {
      id: "solar",
      tema: "Energia solar",
      href: "/meio-ambiente/energia-solar/",
      titulo: "Casas e empresas com energia solar",
      valor: numero(num(sol.sistemas)),
      detalhe: `${numero(num(sol.por_mil), 1)} por mil moradores; ${numero(num(sol.ultimos12))} instalados nos últimos 12 meses`,
    });
  }

  // ---- Meio ambiente ----
  const san = L("saneamento");
  const ind = (san?.total ?? null) as (number | null)[] | null;
  if (ind) {
    const [agua, esgotoRede, esgoto, lixo] = ind;
    add("ambiente", {
      id: "saneamento",
      tema: "Saneamento",
      href: "/saneamento/",
      titulo: "Moradores com esgoto em rede ou fossa séptica",
      valor: `${numero(esgoto, 0)}%`,
      detalhe: `Água da rede: ${numero(agua, 0)}%; lixo coletado: ${numero(lixo, 0)}% (Censo 2022).\nMeta da lei para 2033: água 99% (${faltaParaMeta(agua, META_AGUA_2033)}); esgoto em rede 90% (hoje ${numero(esgotoRede, 0)}%, ${faltaParaMeta(esgotoRede, META_ESGOTO_2033)}).\n${textoPosicao(posicao(d.linhas.saneamento, esgoto, (l) => num((l.total as number[] | undefined)?.[2])), "cobertura", uf) ?? ""}`.trim(),
      curto: `${numero(esgoto, 0)}% com esgoto adequado`,
    });
  }
  const sec = L("secas");
  const iis = (sec?.iis3 ?? []) as (number | null)[];
  if (sec && iis.length) {
    const atual = iis[iis.length - 1];
    const meses = num(sec.meses_seca) ?? 0;
    add("ambiente", {
      id: "secas",
      tema: "Seca agora",
      href: "/meio-ambiente/desastres/",
      titulo: `Situação de seca (${mes(String(d.arquivos.secas!.mes))})`,
      valor: nomeClasse(atual),
      detalhe:
        meses > 0
          ? `${meses} ${meses === 1 ? "mês seguido" : "meses seguidos"} com seca moderada ou pior (Cemaden)`
          : "Sem seca moderada ou pior no momento (Cemaden)",
      curto: atual != null && atual <= 4 ? `${nomeClasse(atual).toLowerCase()} agora` : undefined,
    });
  }
  const estacoes = (d.rios?.estacoes ?? []).filter((e) => semAcento(String(e.municipio ?? "")) === semAcento(nome));
  for (const e of estacoes.slice(0, 2)) {
    const sit = e.situacao === "acima" ? "acima do normal" : e.situacao === "abaixo" ? "abaixo do normal" : "dentro do normal";
    const v7 = num(e.var7);
    add("ambiente", {
      id: `rio-${e.codigo}`,
      tema: "Nível dos rios",
      href: "/meio-ambiente/rios/",
      titulo: `Nível do ${e.rio}, ${sit} para a época`,
      valor: `${numero(num(e.nivel), 2)} m`,
      detalhe: `Medido em ${String(e.data).split("-").reverse().join("/")}${v7 != null ? `; ${v7 === 0 ? "estável" : `${v7 > 0 ? "subiu" : "desceu"} ${numero(Math.abs(v7) * 100, 0)} cm`} em 7 dias` : ""}`,
      curto: `${e.rio} ${sit}`,
    });
  }
  const des = L("desastres");
  if (des) {
    const ult = ((des.ultimos ?? []) as [string, string, ...unknown[]][])[0];
    const arq = d.arquivos.desastres!;
    add("ambiente", {
      id: "desastres",
      tema: "Enchentes e secas",
      href: "/meio-ambiente/desastres/",
      titulo: `Desastres registrados pela Defesa Civil (${arq.ano_inicio} a ${arq.ano_fim})`,
      valor: numero(num(des.total)),
      detalhe: ult ? `O mais recente: ${ult[1].toLowerCase()}, em ${ult[0].split("-").reverse().join("/")}` : undefined,
    });
  }
  const dm = L("desmatamento");
  if (dm && num(dm.ultimo) != null) {
    const u = num(dm.ultimo)!;
    const ant = num(dm.anterior);
    const ano = Number(d.arquivos.desmatamento!.ano);
    add("ambiente", {
      id: "desmatamento",
      tema: "Desmatamento",
      href: "/meio-ambiente/desmatamento/",
      titulo: `Área desmatada em ${ano} (Prodes)`,
      valor: `${numero(u, 1)} km²`,
      detalhe: [ant != null ? `${numero(ant, 1)} km² em ${ano - 1}` : null, mudanca(u, ant, "contra o ano anterior")]
        .filter(Boolean)
        .join("; "),
    });
  }
  const ent = L("entorno");
  if (ent && num(ent.pavimentada) != null) {
    add("ambiente", {
      id: "entorno",
      tema: "Ruas e calçadas",
      href: "/meio-ambiente/ruas-e-calcadas/",
      titulo: "Moradores em rua asfaltada",
      valor: `${numero(num(ent.pavimentada), 0)}%`,
      detalhe: `Com calçada: ${numero(num(ent.calcada), 0)}%; com ao menos uma árvore na quadra: ${numero(num(ent.arvores_1), 0)}%; com iluminação: ${numero(num(ent.iluminacao), 0)}% (Censo 2022)`,
    });
  }

  // ---- Sociedade ----
  const ips = L("ips");
  if (ips && num(ips.ips) != null) {
    const v = num(ips.ips)!;
    add("sociedade", {
      id: "ips",
      tema: "Progresso social (IPS)",
      href: "/sociedade/progresso-social/",
      titulo: `Índice de Progresso Social ${d.arquivos.ips!.edicao} (0 a 100)`,
      valor: numero(v, 1),
      detalhe: textoPosicao(posicao(d.linhas.ips, v, (l) => num(l.ips)), "nota", uf),
      curto: `nota ${numero(v, 1)} em progresso social`,
    });
  }
  const edu = L("educacao");
  if (edu && num(edu.escolas) != null) {
    const ideb = (edu.ideb ?? {}) as Record<string, { ideb: number | null; ano: number } | undefined>;
    const ai = ideb.anos_iniciais;
    add("sociedade", {
      id: "educacao",
      tema: "Escolas",
      href: "/educacao/escolas/",
      titulo: `Escolas (Censo Escolar ${d.arquivos.educacao!.ano_censo})`,
      valor: numero(num(edu.escolas)),
      detalhe: [
        `${numero(num((edu.matriculas as Record<string, number> | undefined)?.total))} matrículas`,
        ai?.ideb != null ? `Ideb do 1º ao 5º ano na rede pública: ${numero(ai.ideb, 1)} (${ai.ano})` : null,
      ]
        .filter(Boolean)
        .join("; "),
    });
  }
  const net = L("internet");
  if (net && num(net.por100) != null) {
    add("sociedade", {
      id: "internet",
      tema: "Internet e celular",
      href: "/sociedade/internet/",
      titulo: "Acessos de internet fixa por 100 moradores",
      valor: numero(num(net.por100), 1),
      detalhe: `${numero(num(net.fibra), 0)}% por fibra óptica; ${numero(num(net.empresas))} empresas atendem a cidade (${mes(String(d.arquivos.internet!.mes))})`,
    });
  }
  const seg = L("seguranca");
  if (seg && num(seg.homicidio) != null) {
    const h = num(seg.homicidio)!;
    add("sociedade", {
      id: "seguranca",
      tema: "Segurança pública",
      href: "/sociedade/seguranca-publica/",
      titulo: "Vítimas de homicídio nos últimos 12 meses",
      valor: numero(h),
      detalhe: [
        num(seg.taxa_homicidio) != null ? `${numero(num(seg.taxa_homicidio), 1)} por 100 mil moradores` : null,
        mudanca(h, num(seg.homicidio_ant), "contra os 12 meses anteriores"),
      ]
        .filter(Boolean)
        .join("; "),
    });
  }
  // assistência social: CRAS, CREAS e Centro POP (Censo SUAS), com a referência para o porte da cidade
  const sua = L("suas");
  if (sua) {
    const k = (sua.contagem ?? {}) as Record<string, number>;
    const ref = sua.ref as { cras: number; creas: number } | undefined;
    const cras = k.cras ?? 0;
    const p100 = (sua.por_100mil ?? {}) as Record<string, number>;
    const ufP100 = d.arquivos.suas?.por_100mil as Record<string, number> | undefined;
    const eqm = sua.equipe_minima as Record<string, [number, number]> | undefined;
    const cap = num(sua.capacidade_cras);
    const bfFam = num(L("bolsa-familia")?.familias);
    add("sociedade", {
      id: "suas",
      tema: "Assistência social (CRAS)",
      href: "/sociedade/assistencia-social/",
      titulo: "CRAS (Centros de Referência de Assistência Social)",
      valor: numero(cras),
      detalhe: [
        `${numero(k.creas ?? 0)} CREAS e ${numero(k.centro_pop ?? 0)} ${k.centro_pop === 1 ? "Centro POP" : "Centros POP"}`,
        cras && p100.cras != null
          ? `${numero(p100.cras, 1)} CRAS por 100 mil moradores${ufP100?.cras != null ? ` (estado: ${numero(ufP100.cras, 1)})` : ""}`
          : null,
        ref && sua.porte
          ? `Referência para cidade de ${String(sua.porte)}: ${numero(ref.cras)} CRAS (${cras >= ref.cras ? "dentro" : "abaixo"})${
              ref.creas ? ` e ${numero(ref.creas)} CREAS (${(k.creas ?? 0) >= ref.creas ? "dentro" : "abaixo"})` : ""
            }`
          : null,
        eqm?.cras ? `Com a equipe mínima da NOB-RH/SUAS: ${numero(eqm.cras[0])} de ${numero(eqm.cras[1])} CRAS` : null,
        cap && bfFam != null
          ? `Capacidade dos CRAS: ${numero(cap)} famílias; só no Bolsa Família são ${numero(bfFam)} (${numero((100 * bfFam) / cap, 0)}%)`
          : cap
            ? `Capacidade dos CRAS: ${numero(cap)} famílias`
            : null,
      ]
        .filter(Boolean)
        .join("\n"),
      curto: `${numero(cras)} CRAS de assistência social`,
    });
  }

  // cinemas (ANCINE) e equipamentos culturais declarados pela prefeitura (MUNIC 2021)
  const cul = L("cultura");
  if (cul) {
    const salas = num(cul.salas) ?? 0;
    const nomes: Record<string, string> = {
      biblioteca: "biblioteca pública",
      museu: "museu",
      teatro: "teatro",
      centro_cultural: "centro cultural",
      estadio: "estádio ou ginásio",
    };
    const tem = Array.isArray(cul.tem) ? (cul.tem as string[]).filter((k) => nomes[k]).map((k) => nomes[k]) : null;
    add("sociedade", {
      id: "cinema",
      tema: "Cultura e lazer",
      href: "/sociedade/cultura-e-lazer/",
      titulo: "Salas de cinema",
      valor: salas ? numero(salas) : "Nenhuma",
      detalhe: [
        salas
          ? `${numero(num(cul.complexos))} ${num(cul.complexos) === 1 ? "cinema" : "cinemas"}, ${numero(num(cul.assentos))} lugares${num(cul.salas_por_100mil) != null ? `; ${numero(num(cul.salas_por_100mil), 1)} salas por 100 mil moradores` : ""}`
          : "Nenhuma sala em funcionamento registrada na ANCINE",
        tem == null
          ? null
          : tem.length
            ? `Tem: ${tem.join(", ")} (IBGE, 2021)`
            : "A prefeitura não declarou museu, teatro, biblioteca nem centro cultural (IBGE, 2021)",
      ]
        .filter(Boolean)
        .join("\n"),
    });
  }
  // cultura e esporte e lazer: funções 13 e 27 das contas anuais da prefeitura (tema Dinheiro público)
  if (gas && num(gas.pop)) {
    const porHab = (l: Linha, f: string) => {
      const p = num(l.pop);
      return p ? (((l.funcoes ?? {}) as Record<string, number>)[f] ?? 0) / p : null;
    };
    const cultura = porHab(gas, "13")!;
    const esporte = porHab(gas, "27")!;
    add("sociedade", {
      id: "cultura",
      tema: "Dinheiro público",
      href: "/sociedade/dinheiro-publico/",
      titulo: `Gasto da prefeitura com cultura por morador em ${d.arquivos.gastos!.exercicio}`,
      valor: reais(cultura),
      detalhe: [
        cultura === 0 ? "A prefeitura não declarou gasto com cultura no ano" : null,
        `com esporte e lazer: ${reais(esporte)} por morador`,
        cultura > 0 ? textoPosicao(posicao(d.linhas.gastos, cultura, (l) => porHab(l, "13")), "gasto", uf, false) : null,
      ]
        .filter(Boolean)
        .join("; ")
        .replace(/^./, (c) => c.toUpperCase()),
    });
  }
  const pcd = L("pcd");
  if (pcd && num(pcd.pct) != null) {
    add("sociedade", {
      id: "pcd",
      tema: "Pessoas com deficiência",
      href: "/sociedade/pessoas-com-deficiencia/",
      titulo: "Moradores com deficiência",
      valor: `${numero(num(pcd.pct), 1)}%`,
      detalhe: `${numero(num(pcd.pcd))} pessoas de 2 anos ou mais (Censo 2022)`,
    });
  }
  const mor = d.moradia?.municipios.find((r) => String(r[0]) === codigo);
  if (mor && d.moradia) {
    const col = (k: string) => num(mor[d.moradia!.colunas.indexOf(k) + 2]);
    const tot = col("particular_2022");
    const vago = col("vago_2022");
    if (tot && vago != null)
      add("sociedade", {
        id: "moradia",
        tema: "Moradia",
        href: "/moradia/",
        titulo: "Casas e apartamentos vazios",
        valor: `${numero((100 * vago) / tot, 1)}%`,
        detalhe: `${numero(vago)} de ${numero(tot)} domicílios estavam vagos no Censo 2022`,
      });
  }

  // ---- Transporte ----
  const fro = L("frota");
  if (fro && num(fro.total) != null) {
    add("transporte", {
      id: "frota",
      tema: "Frota de veículos",
      href: "/transporte/frota/",
      titulo: `Veículos registrados (${mes(String(d.arquivos.frota!.mes))})`,
      valor: numero(num(fro.total)),
      detalhe: [
        `${numero(num(fro.motos))} motos e ${numero(num(fro.automoveis))} carros`,
        num(fro.por_mil) != null ? `${numero(num(fro.por_mil))} veículos por mil moradores` : null,
        mudanca(num(fro.total)!, num(fro.ha_um_ano), "em um ano"),
      ]
        .filter(Boolean)
        .join("; "),
    });
  }

  // ---- Montagem ----
  const lista = (Object.keys(secoes) as IdSecao[])
    .map((id) => ({ id, titulo: TITULOS_SECAO[id], itens: secoes[id] }))
    .filter((s) => s.itens.length);
  const todos = lista.flatMap((s) => s.itens);
  const pega = (id: string) => todos.find((i) => i.id === id || i.id.startsWith(`${id}-`));
  const destaques = ["vacinacao", "saneamento", "ips", "bolsa-familia", "rio", "secas", "combustiveis", "ubs"]
    .map(pega)
    .filter((i): i is Indicador => !!i?.curto)
    .slice(0, 5);

  const parecidas = (d.parecidas?.cidades?.[codigo]?.parecidas ?? []).map(([cod, n, u]) => ({
    codigo: cod,
    nome: n,
    uf: u,
    caminho: caminhoCidade(u, n),
  }));
  const vizinhas = (d.arquivos.saneamento?.municipios ?? [])
    .filter((m) => String(m.codigo) !== codigo)
    .sort((a, b) => (num(b.pop) ?? 0) - (num(a.pop) ?? 0))
    .slice(0, 12)
    .map((m) => ({ nome: String(m.nome), caminho: caminhoCidade(uf, String(m.nome)) }));

  return {
    ...c,
    estado: NOMES_UF[uf],
    capital: CAPITAIS[uf] === codigo,
    caminho: caminhoCidade(uf, nome),
    secoes: lista,
    destaques,
    parecidas,
    vizinhas,
  };
}
