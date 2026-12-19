// Resumo do Laboratório para a página inicial: uma linha curta por experimento, por estado.
// Só entram estimativas de modelos que passaram no próprio teste (os critérios de cada experimento).
import type {
  ModeloBandeira,
  ModeloCalor,
  ModeloDengue,
  ModeloGasolina,
  ModeloQueimadas,
  ModeloRios,
  TendenciaCalor,
} from "@/lib/dados";
import { ESTADOS } from "@/lib/estados";
import { dataBR, numero } from "@/lib/formato";

export type LinhaLab = { href: string; tema: string; texto: string };

const NOME_BANDEIRA: Record<string, string> = {
  verde: "verde",
  amarela: "amarela",
  vermelha1: "vermelha patamar 1",
  vermelha2: "vermelha patamar 2",
};

const redondo = (v: number) =>
  v < 100
    ? Math.round(v)
    : v < 1000
      ? Math.round(v / 10) * 10
      : Math.round(v / 100) * 100;
const diaMes = (iso: string) => dataBR(iso).slice(0, 5);

function bandeira(m: ModeloBandeira | null): LinhaLab | null {
  if (!m) return null;
  const v = m.validacao;
  // só quando as chances do modelo erram menos que repetir a bandeira anterior
  if (v.brier_repetir != null && v.brier_modelo >= v.brier_repetir) return null;
  const [classe, p] =
    Object.entries(m.previsao.probabilidades).sort((a, b) => b[1] - a[1])[0] ??
    [];
  if (!classe) return null;
  return {
    href: "/laboratorio/bandeira/",
    tema: "Bandeira na conta de luz",
    texto: `${m.previsao.rotulo}: ${numero(p * 100)}% de chance de bandeira ${NOME_BANDEIRA[classe] ?? classe}`,
  };
}

function rio(m: ModeloRios | null, uf: string): LinhaLab | null {
  const estacoes = Object.values(m?.estacoes ?? {}).filter(
    (e) => e.uf === uf && e.previsao["7"],
  );
  const e = estacoes.find((x) => x.capital) ?? estacoes[0];
  const p = e?.previsao["7"];
  if (!e || !p) return null;
  const cm = p.variacao_cm;
  const mov =
    Math.abs(cm) < 10
      ? "deve ficar estável"
      : `deve ${cm > 0 ? "subir" : "descer"} ~${numero(Math.abs(cm))} cm`;
  return {
    href: "/laboratorio/rios/",
    tema: "Nível do rio",
    texto: `${e.rio} em ${e.municipio} ${mov} até ${diaMes(p.data)}`,
  };
}

function dengue(m: ModeloDengue | null, uf: string): LinhaLab | null {
  if (!m) return null;
  const h4 = m.validacao.por_horizonte.find((h) => h.h === 4);
  if (!h4 || h4.erro_modelo >= h4.erro_repetir) return null;
  const c = Object.values(m.capitais).find((x) => x.uf === uf);
  const ultima = c?.previsao.at(-1);
  if (!c || !ultima) return null;
  return {
    href: "/laboratorio/dengue/",
    tema: "Dengue",
    texto: `${c.nome}: ~${numero(redondo(ultima[1]))} casos na semana de ${diaMes(ultima[0])}`,
  };
}

function queimadas(m: ModeloQueimadas | null, uf: string): LinhaLab | null {
  if (!m || m.validacao.erro_modelo >= m.validacao.erro_media_historica)
    return null;
  const e = m.estados[uf];
  if (!e) return null;
  const mes = new Date(`${e.previsao.mes}-15T12:00:00Z`).toLocaleDateString(
    "pt-BR",
    { month: "long", timeZone: "UTC" },
  );
  return {
    href: "/laboratorio/queimadas/",
    tema: "Queimadas",
    texto: `${e.nome}: ~${numero(redondo(e.previsao.esperado))} focos em ${mes}`,
  };
}

function calor(m: ModeloCalor | null, uf: string): LinhaLab | null {
  const c = m?.capitais.find((x) => x.uf === uf);
  if (!c) return null;
  const parte = (t: TendenciaCalor | undefined, quem: string) =>
    t?.significativa
      ? `${quem} ${t.por_decada > 0 ? "esquentaram" : "esfriaram"} ${numero(Math.abs(t.por_decada), 2)}\u00a0°C por década`
      : null;
  const partes = [
    parte(c.media_maxima, "os dias"),
    parte(c.media_minima, "as noites"),
  ].filter(Boolean);
  if (!partes.length) return null;
  return {
    href: "/laboratorio/temperatura/",
    tema: "Temperatura",
    texto: `${c.capital}: ${partes.join(" e ")} desde ${c.anos[0]}`,
  };
}

const reais = (v: number) => `R$\u00a0${numero(v, 2)}`;
const FRASE_GASOLINA = { sobe: "tende a subir", estavel: "deve ficar parecida", desce: "tende a cair" };

function gasolina(m: ModeloGasolina | null, uf: string): LinhaLab | null {
  // só quando o modelo erra menos que dizer "fica igual"
  if (!m || m.validacao.erro_modelo_rs >= m.validacao.erro_fica_igual_rs) return null;
  const e = m.estados[uf];
  if (!e) return null;
  const p = e.previsao;
  return {
    href: "/laboratorio/gasolina/",
    tema: "Gasolina",
    texto: `${e.nome}: ${FRASE_GASOLINA[p.tendencia]} até ${diaMes(p.semana)} (${reais(p.baixo)} a ${reais(p.alto)})`,
  };
}

export function montarResumoLab(modelos: {
  bandeira: ModeloBandeira | null;
  rios: ModeloRios | null;
  dengue: ModeloDengue | null;
  queimadas: ModeloQueimadas | null;
  calor: ModeloCalor | null;
  gasolina: ModeloGasolina | null;
}): { brasil: LinhaLab[]; porUf: Record<string, LinhaLab[]> } {
  const nacional = bandeira(modelos.bandeira);
  const porUf: Record<string, LinhaLab[]> = {};
  for (const [uf] of ESTADOS) {
    porUf[uf] = [
      rio(modelos.rios, uf),
      dengue(modelos.dengue, uf),
      queimadas(modelos.queimadas, uf),
      calor(modelos.calor, uf),
      gasolina(modelos.gasolina, uf),
      nacional,
    ].filter((l): l is LinhaLab => l != null);
  }
  const brasil: LinhaLab[] = [nacional].filter((l): l is LinhaLab => l != null);
  if (modelos.calor?.capitais.length) {
    brasil.push({
      href: "/laboratorio/temperatura/",
      tema: "Temperatura",
      texto: `${modelos.calor.capitais_com_alta} de ${modelos.calor.capitais.length} capitais com alta clara da temperatura máxima desde ${modelos.calor.capitais[0].anos[0]}`,
    });
  }
  const g7 = modelos.rios?.validacao["7"];
  if (g7) {
    brasil.push({
      href: "/laboratorio/rios/",
      tema: "Nível dos rios",
      texto: `Previsão de 7 dias para ${g7.publicadas} estações, onde o modelo passou no teste`,
    });
  }
  return { brasil, porUf };
}
