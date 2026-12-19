import Link from "next/link";
import { EXPERIMENTOS, ehNovo, recentes } from "@/lib/laboratorio";
import { ArrowRight, FlaskConical, TrendingUp } from "lucide-react";
import { AvisoAmostra } from "@/components/AvisoAmostra";
import { type CardTema, CardsTemas, type Resumo } from "@/components/CardsTemas";
import { SeletorEstado } from "@/components/SeletorEstado";
import { BuscaCidade } from "@/components/cidade/BuscaCidade";
import {
  lerResumoAlimentos,
  lerDolarInflacao,
  lerResumoCombustiveis,
  lerResumoRodovias,
  lerResumoEmprego,
  lerResumoEnergia,
  lerResumoQueimadas,
  lerResumoFarmacia,
  lerResumoUbs,
  lerResumoDesastres,
  lerResumoRios,
  lerCalor,
  lerResumoDesmatamento,
  lerResumoMoradia,
  lerCustoVida,
  lerPrisoes,
  lerGastos,
  lerPcd,
  lerPortos,
  lerLeitos,
  lerEducacao,
  lerSeguranca,
  lerEntorno,
  lerSolar,
  lerInternet,
  lerBolsaFamilia,
  lerFrota,
  lerVacinacao,
  lerIps,
  lerRenda,
  lerMundo,
  lerTransportePublico,
  lerSecas,
  lerResumoSuas,
  lerModeloBandeira,
  lerModeloCalor,
  lerModeloDengue,
  lerModeloQueimadas,
  lerModeloGasolina,
  lerModeloRios,
  lerResumoSaneamento,
  lerResumoVoos,
  lerSituacao,
  lerTarifas,
} from "@/lib/dados";
import { ESTADOS } from "@/lib/estados";
import type {
  BlocoRodovias,
  BlocoSaneamento,
  NumerosDesastres,
  Produtos,
  ResumoEstacaoRio,
  ResumoRios,
  CapitalCalor,
  ResumoDesmatamento,
  ResumoMoradia,
  ResumoCustoVida,
  ResumoPrisoes,
  ResumoGastos,
  ResumoPcd,
  ResumoPortos,
  ResumoLeitos,
  ResumoSeguranca,
  ResumoEntorno,
  ResumoSolar,
  ResumoInternet,
  ResumoBolsaFamilia,
  ResumoFrota,
  ResumoVacinacao,
  ResumoIps,
  ResumoRenda,
  ResumoMundo,
  ResumoTransportePublico,
  ResumoEducacao,
} from "@/lib/dados";
import { ICMS_CONFERIDO, ICMS_GERAL, IPVA } from "@/lib/impostos";
import { valorMundo } from "@/lib/mundo";
import { mesSidra, variacao } from "@/lib/transporte";
import { emSecaModerada, mesSeca, totalMunicipios } from "@/lib/secas";
import { rotuloListaFarmacia } from "@/lib/farmacia";
import { dataBR, numero } from "@/lib/formato";
import { posicaoTema } from "@/lib/temas";
import { montarResumoLab } from "@/lib/resumoLab";
import { ResumoLaboratorio } from "@/components/ResumoLaboratorio";

const pct = (v: number | null | undefined, casas = 1) =>
  v == null ? "—" : `${v > 0 ? "+" : ""}${numero(v, casas)}%`;
const saldo = (v: number | null | undefined) => (v == null ? "—" : `${v > 0 ? "+" : ""}${numero(v)}`);
const SITUACAO_MEDIA = {
  acima: "acima da média histórica",
  abaixo: "abaixo da média histórica",
  proximo: "perto da média histórica",
  sem_base: "",
} as const;
const TENDENCIA = { alta: "casos em alta", queda: "casos em queda", estavel: "casos estáveis", sem_base: "" } as const;

function resumoCombustivel(onde: string, p: Produtos): Resumo {
  const g = p.gasolina?.preco;
  const e = p.etanol?.preco;
  return {
    onde,
    destaque: g ? `Gasolina a R$ ${numero(g, 2)}` : "—",
    detalhe:
      g && e
        ? `Etanol a R$ ${numero(e, 2)}: ${e / g <= 0.7 ? "compensa" : "não compensa"} · gás R$ ${numero(p.glp?.preco, 0)}`
        : undefined,
  };
}

function resumoRodovias(onde: string, r: Pick<BlocoRodovias, "ano" | "ano_anterior">): Resumo {
  const ant = r.ano_anterior.mortos;
  const v = ant ? Math.round((100 * (r.ano.mortos - ant)) / ant) : null;
  return {
    onde,
    destaque: `${numero(r.ano.mortos)} mortes no ano`,
    detalhe: v == null ? undefined : v === 0 ? "igual ao ano passado" : `${v > 0 ? "+" : ""}${v}% contra o ano passado`,
  };
}

const pct0 = (v: number | null | undefined) => (v == null ? "—" : `${numero(v, 0)}%`);

const SITUACAO_RIO = { acima: "acima do normal", abaixo: "abaixo do normal", normal: "dentro do normal" } as const;

function resumoRio(onde: string, e: ResumoEstacaoRio): Resumo {
  const cm = e.var7 === null ? null : Math.round(e.var7 * 100);
  const tendencia =
    cm === null ? "" : Math.abs(cm) < 5 ? "estável" : `${cm > 0 ? "subiu" : "desceu"} ${Math.abs(cm)} cm em 7 dias`;
  return {
    onde,
    destaque: `${e.rio}: ${numero(e.nivel, 2)} m`,
    detalhe: [tendencia, e.situacao ? SITUACAO_RIO[e.situacao] : ""].filter(Boolean).join(" · "),
  };
}

function resumoCalor(c: CapitalCalor): Resumo | null {
  const hoje = c.proximos[0];
  if (!hoje) return null;
  const aviso =
    hoje.calor === "muito_acima"
      ? "muito quente para a época"
      : hoje.frio === "muito_abaixo"
        ? "muito frio para a época"
        : hoje.calor === "acima"
          ? "mais quente que o normal"
          : hoje.frio === "abaixo"
            ? "mais frio que o normal"
            : hoje.calor || hoje.frio
              ? "normal para a época"
              : "";
  return {
    onde: c.capital,
    destaque: `${numero(hoje.tmax)} °C de máxima${hoje.tmin != null ? `, ${numero(hoje.tmin)} °C de mínima` : ""}`,
    detalhe: [hoje.sensacao != null ? `sensação de ${numero(hoje.sensacao)} °C` : "", aviso].filter(Boolean).join(" · "),
  };
}

function resumoPcd(onde: string, d: ResumoPcd, uf: string | null): Resumo | null {
  const l = uf ? d.ufs[uf] : d.brasil;
  if (l?.pct == null) return null;
  return {
    onde,
    destaque: `${numero(l.pct, 1)}% dos moradores${l.pcd != null ? ` (${numero(l.pcd)} pessoas)` : ""}`,
    detalhe: l.pct_60 != null ? `${numero(l.pct_60, 1)}% entre quem tem 60 anos ou mais` : "Censo 2022",
  };
}

function resumoPortos(onde: string, d: ResumoPortos, uf: string | null): Resumo | null {
  const b = uf ? d.ufs[uf] : d.brasil;
  if (!b?.total) return null;
  const t = (v: number) => (v >= 1e6 ? `${numero(v / 1e6, v >= 1e8 ? 0 : 1)} milhões de toneladas` : `${numero(v / 1e3)} mil toneladas`);
  return {
    onde,
    destaque: `${t(b.total)} de carga em 12 meses`,
    detalhe: b.navegacao.interior ? `${numero((100 * b.navegacao.interior) / b.total)}% pelos rios` : "nenhuma carga pelos rios",
  };
}

function resumoLeitos(onde: string, d: ResumoLeitos, uf: string | null): Resumo | null {
  const b = uf ? d.ufs[uf] : d.brasil;
  if (!b?.leitos) return null;
  return {
    onde,
    destaque: `${numero(b.leitos)} leitos de internação${b.por_mil != null ? ` (${numero(b.por_mil, 1)} por mil moradores)` : ""}`,
    detalhe: `${numero(b.uti)} de UTI; ${numero((100 * b.leitos_sus) / b.leitos)}% dos leitos são do SUS`,
  };
}

function resumoInternet(onde: string, d: ResumoInternet, uf: string | null): Resumo | null {
  const b = uf ? d.ufs[uf] : d.brasil;
  if (!b?.acessos) return null;
  return {
    onde,
    destaque: `${numero(b.acessos)} acessos de internet fixa${b.por100 != null ? ` (${numero(b.por100, 1)} por 100 moradores)` : ""}`,
    detalhe: `fibra óptica: ${numero(b.fibra ?? 0, 1)}%`,
  };
}

function resumoBolsaFamilia(onde: string, d: ResumoBolsaFamilia, uf: string | null): Resumo | null {
  const b = uf ? d.ufs[uf] : d.brasil;
  if (!b?.familias) return null;
  return {
    onde,
    destaque: `${numero(b.familias)} famílias no Bolsa Família${b.por100 != null ? ` (${numero(b.por100, 1)} pessoas por 100 moradores)` : ""}`,
    detalhe: `benefício médio: R$ ${numero(b.medio ?? 0, 2)}`,
  };
}

function resumoVacinacao(onde: string, d: ResumoVacinacao, uf: string | null): Resumo | null {
  const b = uf ? d.ufs[uf] : d.brasil;
  if (!b?.doses) return null;
  const [maisAplicada] = b.vacinas;
  return {
    onde,
    destaque: `${numero(b.doses)} doses de vacina em 12 meses${b.por100 != null ? ` (${numero(b.por100, 1)} por 100 moradores)` : ""}`,
    detalhe: maisAplicada ? `mais aplicada: ${maisAplicada[0]}` : undefined,
  };
}

function resumoIps(onde: string, d: ResumoIps, uf: string | null): Resumo | null {
  const b = uf ? d.ufs[uf] : d.brasil;
  if (b?.ips == null) return null;
  return {
    onde,
    destaque: `${numero(b.ips, 1)} de 100 no Índice de Progresso Social (média dos municípios)`,
    detalhe: uf && d.brasil.ips != null ? `Brasil: ${numero(d.brasil.ips, 1)}` : "quanto maior, melhor",
  };
}

function resumoRenda(onde: string, d: ResumoRenda, uf: string | null): Resumo | null {
  const b = uf ? d.ufs[uf] : d.brasil;
  const c = b?.censo;
  if (c?.rdpc == null) return null;
  return {
    onde,
    destaque: `R$ ${numero(c.rdpc)} de renda por pessoa por mês (Censo ${d.censo_ano})`,
    detalhe:
      uf && d.brasil.censo.rdpc != null
        ? `Brasil: R$ ${numero(d.brasil.censo.rdpc)}${c.gini != null ? `; Gini ${numero(c.gini, 3)} (Brasil: ${numero(d.brasil.censo.gini ?? 0, 3)})` : ""}`
        : c.quarto != null
          ? `${numero(c.quarto, 1)}% dos moradores com até 1/4 de salário mínimo por pessoa`
          : undefined,
  };
}

function resumoMundo(d: ResumoMundo): Resumo | null {
  const ind = (k: string) => d.indicadores.find((i) => i.chave === k);
  const pop = ind("populacao");
  const vida = ind("expectativa");
  const br = d.brasil;
  if (!pop || !br.populacao) return null;
  const parte = d.mundo.populacao ? ` (${numero((100 * br.populacao[1]) / d.mundo.populacao[1], 1)}% do mundo)` : "";
  return {
    onde: "Brasil",
    destaque: `${valorMundo(pop, br.populacao[1])}${parte}`,
    detalhe:
      vida && br.expectativa
        ? `Expectativa de vida: ${valorMundo(vida, br.expectativa[1])}${d.mundo.expectativa ? `; mundo: ${valorMundo(vida, d.mundo.expectativa[1])}` : ""}`
        : `Compare com ${d.paises.length} países`,
  };
}

function resumoTransporte(d: ResumoTransportePublico, uf: string | null): Resumo | null {
  const tz = d.tarifa_zero.cidades.filter((c) => !uf || c.uf === uf).length;
  const local = uf ? d.passagem.locais.find((l) => l.uf === uf) : d.passagem.locais.find((l) => l.id === "BR");
  const on = local?.itens.onibus;
  const textoTz = `${numero(tz)} ${tz === 1 ? "cidade" : "cidades"} com tarifa zero${uf ? " no estado" : ""}`;
  if (on?.m12 != null && local)
    return { onde: local.nome, destaque: `Ônibus urbano: ${variacao(on.m12)} em 12 meses`, detalhe: textoTz };
  if (!tz) return null;
  return { onde: ESTADOS.find(([s]) => s === uf)?.[1] ?? uf ?? "Brasil", destaque: textoTz };
}

function resumoFrota(onde: string, d: ResumoFrota, uf: string | null): Resumo | null {
  const b = uf ? d.ufs[uf] : d.brasil;
  if (!b?.total) return null;
  return {
    onde,
    destaque: `${numero(b.total)} veículos registrados${b.por_mil != null ? ` (${numero(b.por_mil)} por mil moradores)` : ""}`,
    detalhe: `${numero(b.automoveis)} carros e ${numero(b.motos)} motos`,
  };
}

function resumoSolar(onde: string, d: ResumoSolar, uf: string | null): Resumo | null {
  const b = uf ? d.ufs[uf] : d.brasil;
  if (!b?.sistemas) return null;
  return {
    onde,
    destaque: `${numero(b.sistemas)} sistemas de energia solar${b.por_mil != null ? ` (${numero(b.por_mil, 1)} por mil moradores)` : ""}`,
    detalhe: `${numero(b.ultimos12)} novos em 12 meses`,
  };
}

function resumoEntorno(onde: string, d: ResumoEntorno, uf: string | null): Resumo | null {
  const l = uf ? d.ufs[uf] : d.brasil;
  if (l?.arvores_1 == null) return null;
  return {
    onde,
    destaque: `${numero(l.arvores_1, 1)}% moram em ruas com árvores`,
    detalhe: `calçada: ${numero(l.calcada ?? 0, 1)}% · rampa para cadeirante: ${numero(l.rampa ?? 0, 1)}%`,
  };
}

function resumoSeguranca(onde: string, d: ResumoSeguranca, uf: string | null): Resumo | null {
  const b = uf ? d.ufs[uf] : d.brasil;
  const hom = b?.ultimos12.homicidio;
  if (hom == null) return null;
  return {
    onde,
    destaque: `${numero(hom)} vítimas de homicídio em 12 meses${b.taxa.homicidio != null ? ` (${numero(b.taxa.homicidio, 1)} por 100 mil)` : ""}`,
    detalhe: `${numero(b.ultimos12.transito ?? 0)} mortes no trânsito; ${numero(b.ultimos12.roubo_veiculo ?? 0)} roubos de veículo`,
  };
}

function resumoEducacao(onde: string, d: ResumoEducacao, uf: string | null): Resumo | null {
  const b = uf ? d.ufs[uf] : d.brasil;
  if (!b?.escolas) return null;
  const ideb = b.ideb.anos_iniciais?.publica ?? b.ideb.anos_iniciais?.total;
  return {
    onde,
    destaque: `${numero(b.escolas)} escolas e ${numero(b.matriculas.total ?? 0)} alunos`,
    detalhe: ideb != null ? `IDEB dos anos iniciais (rede pública): ${numero(ideb, 1)}` : `Censo Escolar ${d.ano_censo}`,
  };
}

function resumoGastos(onde: string, d: ResumoGastos, uf: string | null): Resumo | null {
  const g = uf ? d.estados[uf] : null;
  if (!g) return null;
  const [f, v] = Object.entries(g.funcoes).sort((a, b) => b[1] - a[1])[0] ?? [];
  return {
    onde: `Governo de ${onde}`,
    destaque: g.pop ? `R$ ${numero(g.total / g.pop)} por morador em ${d.exercicio}` : `${d.exercicio}`,
    detalhe: f ? `maior área: ${(d.funcoes[f] ?? f).toLowerCase()} (${numero((100 * v) / g.total)}%)` : "",
  };
}

function resumoPrisoes(onde: string, d: ResumoPrisoes, uf: string | null): Resumo | null {
  const b = uf ? d.ufs[uf] : d.brasil;
  if (!b?.presos) return null;
  return {
    onde,
    destaque: `${numero(b.presos)} pessoas presas`,
    detalhe: b.por_vaga != null ? `${numero(b.por_vaga, 2)} por vaga` : "",
  };
}

function resumoCusto(onde: string, d: ResumoCustoVida, uf: string | null): Resumo | null {
  const b = uf ? d.ufs[uf] : d.brasil;
  const pegar = (id: string) => b?.itens.find((i) => i.id === id)?.var_12m;
  const partes = [
    ["gasolina", pegar("gasolina")],
    ["luz", pegar("luz")],
    ["gás", pegar("glp")],
  ].filter(([, v]) => v != null) as [string, number][];
  if (!partes.length) return null;
  const inflacao = (uf ? b?.ipca?.geral_12m : null) ?? d.inflacao_brasil.var_12m;
  const sinal = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${numero(Math.abs(v), 1)}%`;
  return {
    onde,
    destaque: partes.map(([n, v]) => `${n} ${sinal(v)}`).join(", ").replace(/^./, (c) => c.toUpperCase()),
    detalhe: `em 12 meses${inflacao != null ? ` · inflação oficial ${sinal(inflacao)}` : ""}`,
  };
}

function resumoMoradia(onde: string, d: ResumoMoradia, uf: string | null): Resumo | null {
  const im = (uf ? d.ufs[uf] : d.brasil)?.imoveis;
  if (!im?.valor) return null;
  const mil = numero(im.valor / 1000);
  return {
    onde,
    destaque: `R$ ${mil} mil, valor típico do imóvel financiado`,
    detalhe:
      im.variacao != null
        ? `${im.variacao > 0 ? "+" : "−"}${numero(Math.abs(im.variacao), 1)}% contra os 12 meses anteriores`
        : "12 meses",
  };
}

function resumoDesmatamento(onde: string, d: ResumoDesmatamento, uf: string | null): Resumo | null {
  const u = uf ? d.ufs[uf] : null;
  const taxa = uf ? u?.taxa : d.brasil.taxa_amazonia;
  const av = uf ? u?.avisos : d.brasil.avisos["amazonia"];
  const ult = taxa?.at(-1);
  const bioma = !ult && u ? Object.entries(u.biomas).find(([, s]) => s.length) : undefined;
  if (!ult && !bioma) return null;
  const destaque = ult
    ? `${numero(ult[1])} km² desmatados em ${ult[0]}`
    : `${numero(bioma![1].at(-1)![1])} km² mapeados em ${bioma![1].at(-1)![0]}`;
  const detalhe =
    av?.variacao != null
      ? `avisos desde agosto: ${av.variacao > 0 ? "+" : "−"}${numero(Math.abs(av.variacao))}% contra o ano anterior`
      : ult
        ? "taxa oficial do PRODES"
        : `área mapeada pelo PRODES (${d.biomas[bioma![0]] ?? bioma![0]})`;
  return { onde, destaque, detalhe };
}

function resumoRiosBrasil(r: ResumoRios): Resumo {
  const todas = Object.values(r.ufs).flat();
  const acima = todas.filter((e) => e.situacao === "acima").length;
  const abaixo = todas.filter((e) => e.situacao === "abaixo").length;
  return {
    onde: "Brasil",
    destaque: `${acima} acima e ${abaixo} abaixo do normal`,
    detalhe: `de ${todas.length} estações acompanhadas`,
  };
}

function resumoDesastres(onde: string, n: NumerosDesastres & { tipo_mais_comum?: string | null }): Resumo {
  const tipo = n.tipo_mais_comum ?? n.por_tipo?.[0]?.[0];
  return {
    onde,
    destaque: `${numero(n.eventos)} desastres registrados`,
    detalhe: `${tipo ? `mais comum: ${tipo.toLowerCase()} · ` : ""}${numero(n.fora_de_casa)} pessoas fora de casa`,
  };
}

/** Troca o detalhe do card de desastres pela seca de agora, quando há municípios com seca moderada ou pior. */
function comSeca(r: Resumo, atual: Record<string, number> | undefined, mes: string | undefined): Resumo {
  const n = emSecaModerada(atual);
  if (!atual || !mes || !n) return r;
  return { ...r, detalhe: `seca agora (${mesSeca(mes)}): ${numero(n)} de ${numero(totalMunicipios(atual))} municípios` };
}

function resumoSaneamento(onde: string, b: BlocoSaneamento): Resumo {
  const [agua, esgoto, , lixo] = b.total ?? [null, null, null, null];
  return {
    onde,
    destaque: `${pct0(esgoto)} com rede de esgoto`,
    detalhe: `água da rede: ${pct0(agua)} · lixo coletado: ${pct0(lixo)}`,
  };
}

export default async function Inicio() {
  const lab = recentes();
  const temNovo = lab.some((e) => ehNovo(e));
  const nomesLab = lab.map((e) => e.curto).join(", ").replace(/, ([^,]*)$/, " e $1");
  const [situacao, queimadas, voos, energia, emprego, alimentos, tarifas, combustiveis, rodovias, saneamento, farmacia, ubs, economia, desastres, rios, calor, labBandeira, labRios, labDengue, labQueimadas, labCalor, desmat, moradia, custo, prisoes, gastos, pcd, portos, leitos, educacao, seguranca, entorno, solar, internet, bolsaFamilia, frota, vacinacao, ips, mundo, transporte, secas, suas, renda, labGasolina] =
    await Promise.all([
      lerSituacao(),
      lerResumoQueimadas(),
      lerResumoVoos(),
      lerResumoEnergia(),
      lerResumoEmprego(),
      lerResumoAlimentos(),
      lerTarifas(),
      lerResumoCombustiveis(),
      lerResumoRodovias(),
      lerResumoSaneamento(),
      lerResumoFarmacia(),
      lerResumoUbs(),
      lerDolarInflacao(),
      lerResumoDesastres(),
      lerResumoRios(),
      lerCalor(),
      lerModeloBandeira(),
      lerModeloRios(),
      lerModeloDengue(),
      lerModeloQueimadas(),
      lerModeloCalor(),
      lerResumoDesmatamento(),
      lerResumoMoradia(),
      lerCustoVida(),
      lerPrisoes(),
      lerGastos(),
      lerPcd(),
      lerPortos(),
      lerLeitos(),
      lerEducacao(),
      lerSeguranca(),
      lerEntorno(),
      lerSolar(),
      lerInternet(),
      lerBolsaFamilia(),
      lerFrota(),
      lerVacinacao(),
      lerIps(),
      lerMundo(),
      lerTransportePublico(),
      lerSecas(),
      lerResumoSuas(),
      lerRenda(),
      lerModeloGasolina(),
    ]);
  const resumoLab = montarResumoLab({
    bandeira: labBandeira,
    rios: labRios,
    dengue: labDengue,
    queimadas: labQueimadas,
    calor: labCalor,
    gasolina: labGasolina,
  });
  const ufs = ESTADOS.map(([sigla]) => sigla);
  const porUf = (f: (uf: string) => Resumo | null) =>
    Object.fromEntries(ufs.map((uf) => [uf, f(uf)]).filter(([, r]) => r)) as Record<string, Resumo>;

  // Dengue: capitais
  const dengue = situacao.doencas["dengue"] ?? [];
  const emAlerta = dengue.filter((c) => c.nivel >= 3).length;
  const chik = situacao.doencas["chikungunya"] ?? [];
  const chikEmAlerta = chik.filter((c) => c.nivel >= 3).length;
  // Voos: Brasil e maior aeroporto de cada estado
  const voosBR = voos.locais.find((l) => l.local === "BR");
  // Emprego, queimadas e energia
  const empregoBR = emprego.locais.find((l) => l.local === "BR");
  const queimadasBR = queimadas.locais.find((l) => l.uf === "BR");
  const bandeira = energia.bandeira_atual;
  const textoBandeira = bandeira ? `Bandeira ${bandeira.nome.toLowerCase()} em ${bandeira.rotulo.split(" de ")[0]}` : "—";
  // Alimentos: só algumas áreas têm IPCA
  const alimentosBR = alimentos.locais.find((l) => l.local === "BR");

  const aliquotas = Object.values(ICMS_GERAL).map((v) => v.aliquota);
  const faixaIcms = `${numero(Math.min(...aliquotas))}% a ${numero(Math.max(...aliquotas))}%`;
  const cards: CardTema[] = [
    {
      href: "/saude/arboviroses/",
      categoria: "Saúde",
      titulo: "Dengue e chikungunya",
      icone: "dengue",
      dataDados: `semana ${situacao.semana_referencia.semana} de ${situacao.semana_referencia.ano}`,
      brasil: {
        onde: "Capitais do Brasil",
        destaque:
          emAlerta === 0
            ? "Dengue: nenhuma capital em alerta alto"
            : `Dengue: ${emAlerta} ${emAlerta === 1 ? "capital" : "capitais"} em alerta alto`,
        detalhe:
          chikEmAlerta === 0
            ? "Chikungunya: nenhuma em alerta alto"
            : `Chikungunya: ${chikEmAlerta} em alerta alto`,
      },
      porUf: porUf((uf) => {
        const c = dengue.find((x) => x.uf === uf);
        const k = chik.find((x) => x.uf === uf);
        return c
          ? {
              onde: c.capital,
              destaque: `Dengue: alerta ${c.nivel_rotulo.toLowerCase()}`,
              detalhe: [TENDENCIA[c.tendencia], k ? `chikungunya: alerta ${k.nivel_rotulo.toLowerCase()}` : ""]
                .filter(Boolean)
                .join(" · "),
            }
          : null;
      }),
    },
    {
      href: "/meio-ambiente/queimadas/",
      categoria: "Meio ambiente",
      titulo: "Queimadas e fumaça",
      icone: "queimadas",
      dataDados: queimadas.periodo.rotulo,
      brasil: {
        onde: "Brasil",
        destaque: `${numero(queimadasBR?.focos_periodo)} focos no ano`,
        detalhe: queimadasBR ? SITUACAO_MEDIA[queimadasBR.situacao] : undefined,
      },
      porUf: porUf((uf) => {
        const e = queimadas.locais.find((l) => l.uf === uf);
        return e ? { onde: e.nome, destaque: `${numero(e.focos_periodo)} focos no ano`, detalhe: SITUACAO_MEDIA[e.situacao] } : null;
      }),
    },
    {
      href: "/transporte/voos/",
      categoria: "Transporte",
      titulo: "Voos",
      icone: "voos",
      dataDados: voos.mes_ref.rotulo,
      brasil: {
        onde: "Voos domésticos no Brasil",
        destaque: `${numero(voosBR?.pct_no_horario, 0)}% decolaram em até 15 min`,
        detalhe: `${numero(voosBR?.pct_cancelados, 1)}% cancelados`,
      },
      porUf: porUf((uf) => {
        const a = voos.locais.filter((l) => l.uf === uf).sort((x, y) => y.voos - x.voos)[0];
        return a
          ? {
              onde: `${a.cidade ?? a.nome} (${a.iata ?? a.local})`,
              destaque: `${numero(a.pct_no_horario, 0)}% decolaram em até 15 min`,
              detalhe: `${numero(a.pct_cancelados, 1)}% cancelados`,
            }
          : null;
      }),
    },
    {
      href: "/energia/reservatorios/",
      categoria: "Água e energia",
      titulo: "Conta de luz",
      icone: "energia",
      dataDados: dataBR(energia.data_ref),
      brasil: {
        onde: "Brasil",
        destaque: textoBandeira,
        detalhe: tarifas.media_concessionarias_kwh
          ? `kWh médio: R$ ${numero(tarifas.media_concessionarias_kwh, 2)} sem impostos`
          : undefined,
      },
      porUf: porUf((uf) => {
        const d =
          tarifas.distribuidoras.find((x) => x.uf === uf && x.concessionaria) ??
          tarifas.distribuidoras.find((x) => x.uf === uf);
        return d
          ? { onde: d.sigla, destaque: textoBandeira, detalhe: `kWh a R$ ${numero(d.tarifa_kwh, 2)} sem impostos` }
          : null;
      }),
    },
    {
      href: "/trabalho/emprego/",
      categoria: "Trabalho",
      titulo: "Emprego com carteira",
      icone: "emprego",
      dataDados: emprego.mes_ref.rotulo,
      brasil: {
        onde: "Brasil",
        destaque: `${saldo(empregoBR?.saldo_mes)} vagas em ${emprego.mes_ref.rotulo.split(" de ")[0]}`,
        detalhe: `${saldo(empregoBR?.saldo_12m)} em 12 meses`,
      },
      porUf: porUf((uf) => {
        const e = emprego.locais.find((l) => l.local === uf);
        return e
          ? {
              onde: e.nome,
              destaque: `${saldo(e.saldo_mes)} vagas em ${emprego.mes_ref.rotulo.split(" de ")[0]}`,
              detalhe: `${saldo(e.saldo_12m)} em 12 meses`,
            }
          : null;
      }),
    },
    {
      href: "/combustiveis/precos/",
      categoria: "Combustíveis e gás",
      titulo: "Gasolina, etanol e gás",
      icone: "combustiveis",
      dataDados: combustiveis.mes_ref.rotulo,
      brasil: resumoCombustivel("Brasil", combustiveis.brasil),
      porUf: porUf((uf) =>
        combustiveis.ufs[uf] ? resumoCombustivel(ESTADOS.find(([s]) => s === uf)?.[1] ?? uf, combustiveis.ufs[uf]) : null,
      ),
    },
    {
      href: "/transporte/rodovias/",
      categoria: "Transporte",
      titulo: "Acidentes nas BRs",
      icone: "rodovias",
      dataDados: `até ${dataBR(rodovias.data_ref)}`,
      brasil: resumoRodovias("Brasil", rodovias.brasil),
      porUf: porUf((uf) =>
        rodovias.ufs[uf] ? resumoRodovias(ESTADOS.find(([s]) => s === uf)?.[1] ?? uf, rodovias.ufs[uf]) : null,
      ),
    },
    ...(calor
      ? [
          {
            href: "/meio-ambiente/temperatura/",
            categoria: "Meio ambiente",
            titulo: "Temperatura",
            icone: "calor" as const,
            dataDados: `previsão de ${dataBR(calor.data_ref)}`,
            brasil: {
              onde: "Capitais",
              destaque: ((n) => `${n} ${n === 1 ? "capital muito quente" : "capitais muito quentes"} para a época hoje`)(
                calor.capitais.filter((c) => c.proximos[0]?.calor === "muito_acima").length,
              ),
              detalhe: ((n) => `${n} ${n === 1 ? "muito fria" : "muito frias"}, de ${calor.capitais.length} acompanhadas`)(
                calor.capitais.filter((c) => c.proximos[0]?.frio === "muito_abaixo").length,
              ),
            },
            porUf: porUf((uf) => {
              const c = calor.capitais.find((x) => x.uf === uf);
              return c ? resumoCalor(c) : null;
            }),
          },
        ]
      : []),
    ...(educacao
      ? [
          {
            href: "/educacao/escolas/",
            categoria: "Educação",
            titulo: "Escolas",
            icone: "educacao" as const,
            dataDados: `Censo Escolar ${educacao.ano_censo}`,
            brasil: resumoEducacao("Brasil", educacao, null)!,
            porUf: porUf((uf) => resumoEducacao(ESTADOS.find(([s]) => s === uf)?.[1] ?? uf, educacao, uf)),
          },
        ]
      : []),
    ...(leitos
      ? [
          {
            href: "/saude/leitos/",
            categoria: "Saúde",
            titulo: "Leitos de hospital",
            icone: "leitos" as const,
            dataDados: `cadastro de ${leitos.ref.slice(5)}/${leitos.ref.slice(0, 4)}`,
            brasil: resumoLeitos("Brasil", leitos, null)!,
            porUf: porUf((uf) => resumoLeitos(ESTADOS.find(([s]) => s === uf)?.[1] ?? uf, leitos, uf)),
          },
        ]
      : []),
    ...(portos
      ? [
          {
            href: "/transporte/portos-e-rios/",
            categoria: "Transporte",
            titulo: "Portos e rios",
            icone: "portos" as const,
            dataDados: `até ${portos.ate.slice(5)}/${portos.ate.slice(0, 4)}`,
            brasil: resumoPortos("Brasil", portos, null)!,
            porUf: porUf((uf) => resumoPortos(ESTADOS.find(([s]) => s === uf)?.[1] ?? uf, portos, uf)),
          },
        ]
      : []),
    ...(internet
      ? [
          {
            href: "/sociedade/internet/",
            categoria: "Sociedade",
            titulo: "Internet e celular",
            icone: "internet" as const,
            dataDados: `${internet.mes.slice(5)}/${internet.mes.slice(0, 4)}`,
            brasil: resumoInternet("Brasil", internet, null)!,
            porUf: porUf((uf) => resumoInternet(ESTADOS.find(([s]) => s === uf)?.[1] ?? uf, internet, uf)),
          },
        ]
      : []),
    ...(frota
      ? [
          {
            href: "/transporte/frota/",
            categoria: "Transporte",
            titulo: "Frota de veículos",
            icone: "frota" as const,
            dataDados: `${frota.mes.slice(5)}/${frota.mes.slice(0, 4)}`,
            brasil: resumoFrota("Brasil", frota, null)!,
            porUf: porUf((uf) => resumoFrota(ESTADOS.find(([s]) => s === uf)?.[1] ?? uf, frota, uf)),
          },
        ]
      : []),
    ...(transporte && resumoTransporte(transporte, null)
      ? [
          {
            href: "/transporte/transporte-publico/",
            categoria: "Transporte",
            titulo: "Transporte público",
            icone: "onibus" as const,
            dataDados: mesSidra(transporte.passagem.fim),
            brasil: resumoTransporte(transporte, null)!,
            porUf: porUf((uf) => resumoTransporte(transporte, uf)),
          },
        ]
      : []),
    ...(mundo && resumoMundo(mundo)
      ? [
          {
            href: "/sociedade/brasil-no-mundo/",
            categoria: "Sociedade",
            titulo: "Brasil no mundo",
            icone: "mundo" as const,
            dataDados: `Banco Mundial, dados até ${Math.max(...Object.values(mundo.brasil).map(([a]) => a))}`,
            brasil: resumoMundo(mundo)!,
            porUf: {},
          },
        ]
      : []),
    ...(ips
      ? [
          {
            href: "/sociedade/progresso-social/",
            categoria: "Sociedade",
            titulo: "Progresso social (IPS)",
            icone: "ips" as const,
            dataDados: `edição ${ips.edicao}`,
            brasil: resumoIps("Brasil", ips, null)!,
            porUf: porUf((uf) => resumoIps(ESTADOS.find(([s]) => s === uf)?.[1] ?? uf, ips, uf)),
          },
        ]
      : []),
    ...(vacinacao
      ? [
          {
            href: "/saude/vacinacao/",
            categoria: "Saúde",
            titulo: "Vacinação",
            icone: "vacinacao" as const,
            dataDados: `até ${vacinacao.ate.slice(5)}/${vacinacao.ate.slice(0, 4)}`,
            brasil: resumoVacinacao("Brasil", vacinacao, null)!,
            porUf: porUf((uf) => resumoVacinacao(ESTADOS.find(([s]) => s === uf)?.[1] ?? uf, vacinacao, uf)),
          },
        ]
      : []),
    ...(bolsaFamilia
      ? [
          {
            href: "/sociedade/bolsa-familia/",
            categoria: "Sociedade",
            titulo: "Bolsa Família",
            icone: "bolsaFamilia" as const,
            dataDados: `${bolsaFamilia.mes.slice(5)}/${bolsaFamilia.mes.slice(0, 4)}`,
            brasil: resumoBolsaFamilia("Brasil", bolsaFamilia, null)!,
            porUf: porUf((uf) => resumoBolsaFamilia(ESTADOS.find(([s]) => s === uf)?.[1] ?? uf, bolsaFamilia, uf)),
          },
        ]
      : []),
    ...(renda
      ? [
          {
            href: "/sociedade/renda-e-desigualdade/",
            categoria: "Sociedade",
            titulo: "Renda e desigualdade",
            icone: "renda" as const,
            dataDados: `Censo ${renda.censo_ano} e PNAD ${renda.pnad_ano}`,
            brasil: resumoRenda("Brasil", renda, null)!,
            porUf: porUf((uf) => resumoRenda(ESTADOS.find(([s]) => s === uf)?.[1] ?? uf, renda, uf)),
          },
        ]
      : []),
    ...(suas
      ? [
          {
            href: "/sociedade/assistencia-social/",
            categoria: "Sociedade",
            titulo: "Assistência social",
            icone: "suas" as const,
            dataDados: `Censo SUAS ${suas.ano}`,
            brasil: {
              onde: "Brasil",
              destaque: `${numero(suas.brasil.cras)} CRAS e ${numero(suas.brasil.creas)} CREAS`,
              detalhe: "endereço, telefone e o que cada um faz",
            },
            porUf: porUf((uf) => {
              const e = suas.ufs[uf];
              return e
                ? {
                    onde: ESTADOS.find(([s]) => s === uf)?.[1] ?? uf,
                    destaque: `${numero(e.cras)} CRAS e ${numero(e.creas)} CREAS`,
                    detalhe: `${numero(e.por_100mil?.cras ?? 0, 1)} CRAS por 100 mil moradores (Brasil: ${numero(suas.brasil.por_100mil?.cras ?? 0, 1)})`,
                  }
                : null;
            }),
          },
        ]
      : []),
    ...(solar
      ? [
          {
            href: "/meio-ambiente/energia-solar/",
            categoria: "Meio ambiente",
            titulo: "Energia solar",
            icone: "solar" as const,
            dataDados: solar.ref.split("-").reverse().join("/"),
            brasil: resumoSolar("Brasil", solar, null)!,
            porUf: porUf((uf) => resumoSolar(ESTADOS.find(([s]) => s === uf)?.[1] ?? uf, solar, uf)),
          },
        ]
      : []),
    ...(entorno
      ? [
          {
            href: "/meio-ambiente/ruas-e-calcadas/",
            categoria: "Meio ambiente",
            titulo: "Ruas e calçadas",
            icone: "entorno" as const,
            dataDados: "Censo 2022",
            brasil: resumoEntorno("Brasil", entorno, null)!,
            porUf: porUf((uf) => resumoEntorno(ESTADOS.find(([s]) => s === uf)?.[1] ?? uf, entorno, uf)),
          },
        ]
      : []),
    ...(pcd
      ? [
          {
            href: "/sociedade/pessoas-com-deficiencia/",
            categoria: "Sociedade",
            titulo: "Pessoas com deficiência",
            icone: "pcd" as const,
            dataDados: "Censo 2022",
            brasil: resumoPcd("Brasil", pcd, null)!,
            porUf: porUf((uf) => resumoPcd(ESTADOS.find(([s]) => s === uf)?.[1] ?? uf, pcd, uf)),
          },
        ]
      : []),
    ...(gastos
      ? [
          {
            href: "/sociedade/dinheiro-publico/",
            categoria: "Sociedade",
            titulo: "Dinheiro público",
            icone: "gastos" as const,
            dataDados: `contas de ${gastos.exercicio}`,
            brasil: {
              onde: "Estados e prefeituras",
              destaque: "Em que cada governo gastou",
              detalhe: `contas de ${gastos.exercicio}`,
            },
            porUf: porUf((uf) => resumoGastos(ESTADOS.find(([s]) => s === uf)?.[1] ?? uf, gastos, uf)),
          },
        ]
      : []),
    ...(seguranca
      ? [
          {
            href: "/sociedade/seguranca-publica/",
            categoria: "Sociedade",
            titulo: "Segurança pública",
            icone: "seguranca" as const,
            dataDados: `até ${seguranca.ate.slice(5)}/${seguranca.ate.slice(0, 4)}`,
            brasil: resumoSeguranca("Brasil", seguranca, null)!,
            porUf: porUf((uf) => resumoSeguranca(ESTADOS.find(([s]) => s === uf)?.[1] ?? uf, seguranca, uf)),
          },
        ]
      : []),
    ...(prisoes
      ? [
          {
            href: "/sociedade/prisoes/",
            categoria: "Sociedade",
            titulo: "Pessoas privadas de liberdade",
            icone: "prisoes" as const,
            dataDados: `${prisoes.referencia.slice(-1)}º semestre de ${prisoes.referencia.slice(0, 4)}`,
            brasil: resumoPrisoes("Brasil", prisoes, null)!,
            porUf: porUf((uf) => resumoPrisoes(ESTADOS.find(([s]) => s === uf)?.[1] ?? uf, prisoes, uf)),
          },
        ]
      : []),
    ...(custo
      ? [
          {
            href: "/custo-de-vida/",
            categoria: "Dinheiro e trabalho",
            titulo: "Custo de vida",
            icone: "custo" as const,
            dataDados: custo.referencias.combustiveis ?? custo.data_ref,
            brasil: resumoCusto("Brasil", custo, null) ?? { onde: "Brasil", destaque: "Quanto subiram as contas", detalhe: "" },
            porUf: porUf((uf) => resumoCusto(ESTADOS.find(([s]) => s === uf)?.[1] ?? uf, custo, uf)),
          },
        ]
      : []),
    ...(moradia?.brasil.imoveis
      ? [
          {
            href: "/moradia/",
            categoria: "Dinheiro e trabalho",
            titulo: "Moradia",
            icone: "moradia" as const,
            dataDados: `12 meses até ${moradia.referencias.imoveis?.slice(5, 7)}/${moradia.referencias.imoveis?.slice(0, 4)}`,
            brasil: resumoMoradia("Brasil", moradia, null)!,
            porUf: porUf((uf) => resumoMoradia(ESTADOS.find(([s]) => s === uf)?.[1] ?? uf, moradia, uf)),
          },
        ]
      : []),
    ...(desmat
      ? [
          {
            href: "/meio-ambiente/desmatamento/",
            categoria: "Meio ambiente",
            titulo: "Desmatamento",
            icone: "desmatamento" as const,
            dataDados: `PRODES ${desmat.referencias.taxa ?? desmat.referencias.mapeamento}`,
            brasil: resumoDesmatamento("Amazônia Legal", desmat, null) ?? {
              onde: "Brasil",
              destaque: "Taxa e avisos do INPE",
              detalhe: "",
            },
            porUf: porUf((uf) =>
              resumoDesmatamento(ESTADOS.find(([s]) => s === uf)?.[1] ?? uf, desmat, uf),
            ),
          },
        ]
      : []),
    ...(rios
      ? [
          {
            href: "/meio-ambiente/rios/",
            categoria: "Meio ambiente",
            titulo: "Nível dos rios",
            icone: "rios" as const,
            dataDados: dataBR(rios.data_ref),
            brasil: resumoRiosBrasil(rios),
            porUf: porUf((uf) =>
              rios.ufs[uf]?.[0] ? resumoRio(ESTADOS.find(([s]) => s === uf)?.[1] ?? uf, rios.ufs[uf][0]) : null,
            ),
          },
        ]
      : []),
    ...(desastres
      ? [
          {
            href: "/meio-ambiente/desastres/",
            categoria: "Meio ambiente",
            titulo: "Enchentes e secas",
            icone: "desastres" as const,
            dataDados: `${desastres.anos_recentes[0]} a ${desastres.anos_recentes[1]}`,
            brasil: comSeca(resumoDesastres("Brasil", desastres.brasil), secas?.brasil.atual, secas?.mes),
            porUf: porUf((uf) =>
              desastres.ufs[uf]
                ? comSeca(
                    resumoDesastres(ESTADOS.find(([s]) => s === uf)?.[1] ?? uf, desastres.ufs[uf]),
                    secas?.ufs[uf]?.atual,
                    secas?.mes,
                  )
                : null,
            ),
          },
        ]
      : []),
    ...(saneamento
      ? [
          {
            href: "/saneamento/",
            categoria: "Saneamento",
            titulo: "Água, esgoto e lixo",
            icone: "saneamento" as const,
            dataDados: `Censo ${saneamento.ano}`,
            brasil: resumoSaneamento("Brasil", saneamento.brasil),
            porUf: porUf((uf) =>
              saneamento.ufs[uf]
                ? resumoSaneamento(ESTADOS.find(([s]) => s === uf)?.[1] ?? uf, saneamento.ufs[uf])
                : null,
            ),
          },
        ]
      : []),
    ...(farmacia
      ? [
          {
            href: "/saude/farmacia-popular/",
            categoria: "Saúde",
            titulo: "Farmácia Popular",
            icone: "farmacia" as const,
            dataDados: rotuloListaFarmacia(farmacia),
            brasil: {
              onde: "Brasil",
              destaque: `${numero(farmacia.total)} farmácias credenciadas`,
              detalhe: "remédios de graça com receita, documento e CPF",
            },
            porUf: porUf((uf) => {
              const e = farmacia.ufs[uf];
              return e
                ? {
                    onde: ESTADOS.find(([s]) => s === uf)?.[1] ?? uf,
                    destaque: `${numero(e.farmacias)} farmácias credenciadas`,
                    detalhe: `${numero(e.municipios_com)} de ${numero(e.municipios)} cidades têm pelo menos uma`,
                  }
                : null;
            }),
          },
        ]
      : []),
    ...(ubs
      ? [
          {
            href: "/saude/postos-de-saude/",
            categoria: "Saúde",
            titulo: "Postos de saúde",
            icone: "ubs" as const,
            dataDados: `CNES de ${dataBR(ubs.baixado_em)}`,
            brasil: {
              onde: "Brasil",
              destaque: `${numero(ubs.total)} UBS e postos de saúde`,
              detalhe: "endereço, telefone e turno de cada unidade",
            },
            porUf: porUf((uf) => {
              const e = ubs.ufs[uf];
              return e
                ? {
                    onde: ESTADOS.find(([s]) => s === uf)?.[1] ?? uf,
                    destaque: `${numero(e.unidades)} UBS e postos de saúde`,
                    detalhe: `em ${numero(e.municipios_com)} de ${numero(e.municipios)} cidades`,
                  }
                : null;
            }),
          },
        ]
      : []),
    {
      href: "/impostos/",
      categoria: "Impostos",
      titulo: "Impostos do seu estado",
      icone: "impostos",
      dataDados: `conferido em ${ICMS_CONFERIDO}`,
      brasil: {
        onde: "Brasil",
        destaque: `ICMS geral de ${faixaIcms}`,
        detalhe: "conforme o estado; veja quem cobra o quê",
      },
      porUf: porUf((uf) =>
        ICMS_GERAL[uf]
          ? {
              onde: ESTADOS.find(([s]) => s === uf)?.[1] ?? uf,
              destaque: `ICMS geral de ${numero(ICMS_GERAL[uf].aliquota, ICMS_GERAL[uf].aliquota % 1 ? 1 : 0)}%`,
              detalhe: `IPVA do carro: ${IPVA[uf].carro}`,
            }
          : null,
      ),
    },
    {
      href: "/economia/dolar-e-inflacao/",
      categoria: "Dinheiro",
      titulo: "Dólar e inflação",
      icone: "economia",
      dataDados: `PTAX do Banco Central de ${dataBR(economia.dolar.data)}`,
      brasil: {
        onde: "Brasil",
        destaque: `Dólar oficial: R$ ${numero(economia.dolar.valor, 2)}`,
        detalhe: `Inflação em 12 meses: ${pct(economia.ipca.var_12m)}`,
      },
      porUf: {},
    },
    {
      href: "/alimentacao/precos/",
      categoria: "Alimentação",
      titulo: "Preço dos alimentos",
      icone: "alimentos",
      dataDados: `até ${alimentos.mes_ref.rotulo}`,
      brasil: {
        onde: "Brasil",
        destaque: `Comida em casa: ${pct(alimentosBR?.domicilio_12m)} em 12 meses`,
        detalhe: `Inflação geral: ${pct(alimentosBR?.geral_12m)}`,
      },
      porUf: porUf((uf) => {
        const a = alimentos.locais.find((l) => l.nome.endsWith(`- ${uf}`));
        return a
          ? {
              onde: a.nome,
              destaque: `Comida em casa: ${pct(a.domicilio_12m)} em 12 meses`,
              detalhe: `Inflação geral: ${pct(a.geral_12m)}`,
            }
          : {
              onde: "Brasil (seu estado não entra na pesquisa do IBGE)",
              destaque: `Comida em casa: ${pct(alimentosBR?.domicilio_12m)} em 12 meses`,
              detalhe: `Inflação geral: ${pct(alimentosBR?.geral_12m)}`,
            };
      }),
    },
  ];

  const algumaAmostra = [situacao, queimadas, voos, energia, emprego, alimentos, tarifas, combustiveis, rodovias].some(
    (r) => r.amostra,
  );

  return (
    <div className="mx-auto max-w-6xl px-5">
      {algumaAmostra && (
        <div className="pt-6">
          <AvisoAmostra />
        </div>
      )}
      <section className="pb-5 pt-6 sm:pb-6 sm:pt-8">
        <p className="mb-2 text-sm font-semibold uppercase tracking-wider text-marca-700">
          Dados oficiais, fáceis de entender
        </p>
        <h1 className="max-w-3xl text-4xl font-bold leading-tight tracking-tight text-texto sm:text-5xl">
          Informação pública do dia a dia, em linguagem simples
        </h1>
        <p className="mt-4 max-w-2xl text-lg text-suave">
          O Dado Fácil reúne informações públicas, organiza por tema e explica o que cada número significa.
          Tudo é atualizado automaticamente.
        </p>
        <div className="mt-5 space-y-3">
          <BuscaCidade />
          <SeletorEstado />
        </div>
      </section>

      <Link
        href="/laboratorio/"
        className="mb-6 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border border-marca-600 bg-marca-50 p-5 no-underline hover:bg-white"
      >
        <FlaskConical size={24} className="text-marca-700" aria-hidden="true" />
        {temNovo && (
          <span className="rounded-full bg-marca-700 px-2 py-0.5 text-xs font-bold uppercase tracking-wider text-white">
            Novo
          </span>
        )}
        <span className="text-lg font-semibold text-marca-800">Laboratório</span>
        <span className="text-left text-base text-suave">
          {EXPERIMENTOS.length} experimentos com modelos estatísticos, com a conta e o teste à mostra: {nomesLab}.
        </span>
        <ArrowRight size={20} className="ml-auto text-marca-700" aria-hidden="true" />
      </Link>

      <Link
        href="/o-que-mudou/"
        className="mb-6 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border border-borda bg-white p-5 no-underline hover:border-marca-600"
      >
        <TrendingUp size={24} className="text-marca-700" aria-hidden="true" />
        <span className="text-lg font-semibold text-marca-800">O que mudou</span>
        <span className="text-left text-base text-suave">
          As cidades onde a seca, o Bolsa Família, os homicídios, a frota e o desmatamento mais mudaram.
        </span>
        <ArrowRight size={20} className="ml-auto text-marca-700" aria-hidden="true" />
      </Link>

      <CardsTemas cards={[...cards].sort((a, b) => posicaoTema(a.href) - posicaoTema(b.href))} nomesUf={Object.fromEntries(ESTADOS)} />

      <ResumoLaboratorio brasil={resumoLab.brasil} porUf={resumoLab.porUf} nomesUf={Object.fromEntries(ESTADOS)} />

    </div>
  );
}
