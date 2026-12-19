// Leitura dos dados publicados pelo pipeline (public/dados/). Roda durante o build (exportação estática).
import { readFile } from "node:fs/promises";
import path from "node:path";

const PASTA = path.join(process.cwd(), "public", "dados");

async function ler<T>(arquivo: string): Promise<T> {
  return JSON.parse(await readFile(path.join(PASTA, arquivo), "utf-8")) as T;
}

export type Tendencia = "alta" | "queda" | "estavel" | "sem_base";

export type SituacaoCapital = {
  geocode: string;
  capital: string;
  uf: string;
  regiao: string;
  nivel: number;
  nivel_rotulo: string;
  tendencia: Tendencia;
  se: number;
  casos_estimados: number | null;
  incidencia_100mil: number | null;
  rt: number | null;
  populacao: number | null;
  casos_4sem: number | null;
  variacao_pct: number | null;
  casos_no_ano: number | null;
};

export type Situacao = {
  amostra?: boolean;
  semana_referencia: { se: number; ano: number; semana: number; inicio: string };
  doencas: Record<string, SituacaoCapital[]>;
};

// [data, casos estimados, incidência por 100 mil, nível]
export type PontoSerie = [string, number | null, number | null, number];
export type Series = Record<string, Record<string, PontoSerie[]>>;

export type Nivel = { nivel: number; rotulo: string; cor: string; descricao: string };

export type Metadados = {
  atualizado_em: string;
  amostra?: boolean;
  modulos: Record<string, { amostra?: boolean }>;
};

// ---- Queimadas ----
export type SituacaoMedia = "acima" | "abaixo" | "proximo" | "sem_base";

export type LocalQueimadas = {
  uf: string; // "BR" para o Brasil
  nome: string;
  regiao: string | null;
  situacao: SituacaoMedia;
  focos_periodo: number;
  focos_ano_anterior: number | null;
  media_historica: number | null;
  focos_mes_andamento: number | null;
  var_ano_anterior_pct: number | null;
  var_media_pct: number | null;
};

export type ResumoQueimadas = {
  amostra?: boolean;
  periodo: { ano: number; mes_fim: number; rotulo: string };
  mes_andamento: { ano: number; mes: number; rotulo: string } | null;
  locais: LocalQueimadas[];
};

// {uf: {ano: [jan..dez]}}, null nos meses sem dado
export type MensalQueimadas = Record<string, Record<string, (number | null)[]>>;

export type MunicipioQueimadas = { municipio: string; uf: string; focos: number; focos_ano_anterior: number | null };
export type MunicipiosQueimadas = Record<string, MunicipioQueimadas[]>;

export const lerSituacao = () => ler<Situacao>("arboviroses/situacao.json");
export const lerSeries = () => ler<Series>("arboviroses/series.json");
export const lerNiveis = () => ler<Nivel[]>("arboviroses/niveis.json");
export const lerMetadados = () => ler<Metadados>("metadados.json");

export const lerResumoQueimadas = () => ler<ResumoQueimadas>("queimadas/resumo.json");
export const lerMensalQueimadas = () => ler<MensalQueimadas>("queimadas/mensal.json");
export const lerMunicipiosQueimadas = () => ler<MunicipiosQueimadas>("queimadas/municipios.json");

// ---- Voos ----
export type LocalVoos = {
  local: string; // "BR" ou código ICAO do aeroporto
  iata: string | null;
  nome: string;
  cidade: string | null;
  uf: string | null;
  voos: number;
  pct_no_horario: number | null;
  pct_atrasados: number | null;
  pct_cancelados: number | null;
  pct_ano_anterior: number | null;
  dif_ano_anterior_pp: number | null;
};

export type ResumoVoos = {
  amostra?: boolean;
  mes_ref: { ano: number; mes: number; rotulo: string };
  tolerancia_min: number;
  locais: LocalVoos[];
};

// {local: [[AAAA-MM, voos, % no horário, % cancelados], ...]}
export type MensalVoos = Record<string, [string, number, number | null, number | null][]>;

export type CompanhiaVoos = {
  empresa: string;
  companhia: string;
  voos: number;
  pct_no_horario: number | null;
  pct_cancelados: number | null;
};
export type CompanhiasVoos = Record<string, CompanhiaVoos[]>;

export const lerResumoVoos = () => ler<ResumoVoos>("voos/resumo.json");
export const lerMensalVoos = () => ler<MensalVoos>("voos/mensal.json");
export const lerCompanhiasVoos = () => ler<CompanhiasVoos>("voos/companhias.json");

// ---- Água e energia ----
export type LocalEnergia = {
  local: string; // SIN, SE, S, NE, N
  nome: string;
  pct: number;
  pct_ano_anterior: number | null;
  media_historica: number | null;
  minimo_historico: number | null;
  anos_historico: number | null;
  participacao_pct: number | null;
  dif_media_pp: number | null;
};

export type ChaveBandeira = "verde" | "amarela" | "vermelha1" | "vermelha2" | "escassez";

export type Bandeira = {
  competencia: string;
  rotulo: string;
  rotulo_curto: string;
  bandeira: ChaveBandeira | null;
  nome: string;
  adicional_100kwh: number | null;
};

export type ResumoEnergia = {
  amostra?: boolean;
  data_ref: string;
  locais: LocalEnergia[];
  bandeira_atual: Bandeira | null;
  bandeira_proxima: Bandeira | null;
  bandeiras: Bandeira[];
};

// {local: {ano: [% a cada 7 dias, 53 posições]}}
export type SerieEnergia = Record<string, Record<string, (number | null)[]>>;

export const lerResumoEnergia = () => ler<ResumoEnergia>("energia/resumo.json");
export const lerSerieEnergia = () => ler<SerieEnergia>("energia/serie.json");

// ---- Emprego formal ----
export type LocalEmprego = {
  local: string; // "BR" ou sigla da UF
  nome: string;
  saldo_mes: number | null;
  admissoes_mes: number | null;
  desligamentos_mes: number | null;
  saldo_12m: number | null;
  admissoes_12m: number | null;
  salario_medio_admissao: number | null;
};

export type ResumoEmprego = {
  amostra?: boolean;
  mes_ref: { ano: number; mes: number; rotulo: string };
  locais: LocalEmprego[];
};

// {local: [[AAAA-MM, admissões, desligamentos, saldo], ...]}
export type MensalEmprego = Record<string, [string, number, number, number][]>;
export type SetorEmprego = { grupamento: string; saldo: number; admissoes: number; salario_medio_admissao: number | null };
export type MunicipioEmprego = { nome: string; uf: string; saldo: number; admissoes: number };

export const lerResumoEmprego = () => ler<ResumoEmprego>("emprego/resumo.json");
export const lerMensalEmprego = () => ler<MensalEmprego>("emprego/mensal.json");
export const lerSetoresEmprego = () => ler<Record<string, SetorEmprego[]>>("emprego/setores.json");
export const lerMunicipiosEmprego = () => ler<Record<string, MunicipioEmprego[]>>("emprego/municipios.json");
export type GrupoEmprego = {
  grupo: string;
  admissoes: number;
  desligamentos: number;
  saldo: number;
  salario_medio_admissao: number | null;
};
export type PerfilEmprego = Record<string, { sexo?: GrupoEmprego[]; raca?: GrupoEmprego[] }>;
/** Sexo e cor ou raça nos últimos 12 meses; vazio enquanto o cache do Caged não tiver o perfil. */
export const lerPerfilEmprego = () => ler<PerfilEmprego>("emprego/perfil.json").catch(() => ({}) as PerfilEmprego);

// ---- Preço dos alimentos ----
export type LocalAlimentos = {
  local: string;
  nome: string;
  geral_12m: number | null;
  alimentos_12m: number | null;
  domicilio_12m: number | null;
  domicilio_mes: number | null;
};
export type ResumoAlimentos = {
  amostra?: boolean;
  mes_ref: { ano: number; mes: number; rotulo: string };
  locais: LocalAlimentos[];
};
// [nome, código, nível, variação 12 meses, variação no mês]
export type ItemAlimento = [string, string, "item" | "subitem", number | null, number | null];
// [AAAA-MM, inflação geral 12m, comida em casa 12m]
export type PontoAlimentos = [string, number | null, number | null];

export const lerResumoAlimentos = () => ler<ResumoAlimentos>("alimentos/resumo.json");
export const lerItensAlimentos = () => ler<Record<string, ItemAlimento[]>>("alimentos/itens.json");
export const lerSerieAlimentos = () => ler<Record<string, PontoAlimentos[]>>("alimentos/serie.json");

// ---- Tarifas por distribuidora ----
export type Distribuidora = {
  sigla: string;
  uf: string | null;
  concessionaria: boolean;
  inicio: string;
  tarifa_kwh: number;
  reajuste_pct: number | null;
};
export type Tarifas = {
  amostra?: boolean;
  data_ref: string;
  media_concessionarias_kwh: number | null;
  distribuidoras: Distribuidora[];
};
export const lerTarifas = () => ler<Tarifas>("energia/tarifas.json");

// ---- Combustíveis e gás ----
export type ChaveCombustivel = "gasolina" | "etanol" | "diesel" | "glp";
export type PrecoCombustivel = { preco: number; postos: number; var_mes: number | null; var_12m: number | null };
export type Produtos = Partial<Record<ChaveCombustivel, PrecoCombustivel>>;
export type SerieCombustiveis = Partial<Record<ChaveCombustivel, [string, number][]>>;
export type Posto = { revenda: string; bandeira: string; endereco: string; bairro: string; data: string; preco: number };
export type ResumoCombustiveis = {
  amostra?: boolean;
  mes_ref: { ano: number; mes: number; rotulo: string };
  brasil: Produtos;
  serie_brasil: SerieCombustiveis;
  ufs: Record<string, Produtos>;
};
export type CombustiveisUf = {
  serie_uf: SerieCombustiveis;
  cidades: Record<
    string,
    {
      produtos: Produtos;
      serie: SerieCombustiveis;
      postos: Partial<Record<ChaveCombustivel, Posto[]>>;
      // postos com preço bem acima do normal da cidade, com a mediana da cidade para comparar
      acima?: Partial<Record<ChaveCombustivel, (Posto & { mediana: number })[]>>;
    }
  >;
};
export const lerResumoCombustiveis = () => ler<ResumoCombustiveis>("combustiveis/resumo.json");

// ---- Qualidade do ar (fumaça) ----
export type CapitalAr = {
  geocode: string;
  capital: string;
  uf: string;
  media_7d: number | null;
  max_7d: number | null;
  dias_acima_30d: number;
  dias_acima_12m: number;
  meses: [string, number, number, number][]; // [AAAA-MM, dias acima do limite, dias com dado, média]
};
export type QualidadeAr = { amostra?: boolean; data_ref: string; limite: number; capitais: CapitalAr[] };
export const lerQualidadeAr = () => ler<QualidadeAr>("queimadas/ar.json");

// ---- Rodovias federais (PRF) ----
export type KpiRodovias = { acidentes: number; mortos: number; feridos_graves: number };
export type TrechoRodovia = {
  uf: string;
  br: string;
  km_inicio: number;
  km_fim: number;
  municipio: string;
  acidentes: number;
  mortos: number;
  feridos_graves: number;
};
export type BlocoRodovias = {
  ano: KpiRodovias;
  ano_anterior: KpiRodovias;
  doze_meses: KpiRodovias;
  serie: [string, number, number][]; // [AAAA-MM, acidentes, mortos]
  trechos: TrechoRodovia[];
  causas: { causa: string; acidentes: number; pct: number; mortos: number }[];
  tipos: { tipo: string; acidentes: number; mortos: number }[];
  periodos: { periodo: string; acidentes: number; mortos: number }[];
};
export type ResumoRodovias = {
  amostra?: boolean;
  data_ref: string;
  brasil: BlocoRodovias;
  ufs: Record<string, Pick<BlocoRodovias, "ano" | "ano_anterior" | "doze_meses">>;
};
export type RodoviasUf = BlocoRodovias & { data_ref: string; uf: string };
export const lerResumoRodovias = () => ler<ResumoRodovias>("rodovias/resumo.json");

// ---- Água, esgoto e lixo (Censo 2022) ----
export type CorRaca = "total" | "branca" | "preta" | "parda" | "indigena" | "amarela";
// [água da rede geral, esgoto em rede, esgoto em rede ou fossa séptica, lixo coletado], em %
export type IndicadoresSaneamento = [number | null, number | null, number | null, number | null];
export type BlocoSaneamento = {
  pop: number | null;
  pop_cor?: Partial<Record<CorRaca, number>>;
  // De onde vem a água, em %: [rede, poço profundo, poço raso, nascente, rio, chuva, carro-pipa, outra]
  fontes?: (number | null)[];
} & Partial<Record<CorRaca, IndicadoresSaneamento>>;
export type ResumoSaneamento = {
  fonte: string;
  ano: number;
  brasil: BlocoSaneamento;
  ufs: Record<string, BlocoSaneamento>;
};
export type MunicipioSaneamento = BlocoSaneamento & { codigo: string; nome: string };
export type ColetaSeletiva = { fonte: string; ano: number; municipios: Record<string, number> };
export type SaneamentoUf = { uf: string; capital: string | null; municipios: MunicipioSaneamento[] };
/** Volta null enquanto os dados do Censo ainda não foram gerados (o coletor roda uma vez, à mão). */
export const lerResumoSaneamento = () => ler<ResumoSaneamento>("saneamento/resumo.json").catch(() => null);

// ---- Nível dos rios (ANA) ----
export type SituacaoRio = "acima" | "abaixo" | "normal" | null;
export type ResumoEstacaoRio = {
  codigo: string;
  rio: string;
  municipio: string;
  capital: boolean;
  nivel: number; // metros
  data: string;
  var7: number | null; // metros em 7 dias
  situacao: SituacaoRio;
};
export type EstacaoRio = ResumoEstacaoRio & {
  anos_historico: number;
  referencia_diferente: boolean;
  recorde: { max: { nivel: number; data: string }; min: { nivel: number; data: string } } | null;
  desde?: number | null; // primeiro ano da série usada nos recordes
  // maiores cheias (maior nível do ano) e secas (menor nível do ano): [metros, data]
  eventos?: { cheias: [number, string][]; secas: [number, string][]; anos: number } | null;
  ano: [number, number][]; // [dia do ano, metros]
  ano_passado: [number, number][];
  normal: [number, number, number, number][]; // [dia do ano, p10, p50, p90]
};
export type ResumoRios = { data_ref: string; fonte: string; amostra?: boolean; ufs: Record<string, ResumoEstacaoRio[]> };
export type RiosUf = { uf: string; data_ref: string; estacoes: EstacaoRio[] };
export const lerResumoRios = () => ler<ResumoRios>("rios/resumo.json").catch(() => null);

// ---- Temperatura (Open-Meteo: ERA5 e previsão) ----
export type SituacaoCalor = "muito_acima" | "acima" | "normal" | null;
export type SituacaoFrio = "muito_abaixo" | "abaixo" | "normal" | null;
export type DiaTemperatura = {
  data: string;
  tmax: number;
  tmin: number | null;
  sensacao: number | null;
  normal_max: number | null;
  normal_min: number | null;
  calor: SituacaoCalor;
  frio: SituacaoFrio;
};
export type CapitalCalor = {
  geocode: string;
  capital: string;
  uf: string;
  desde: number;
  normal_periodo: [number, number] | null;
  ajuste_previsao: number | null;
  proximos: DiaTemperatura[];
  recentes: [string, number, number | null, number | null, number | null][]; // [data, máx, normal máx, mín, normal mín]
  // [ano, média da máxima, dias >= limiar, dias muito quentes, média da mínima, noites muito frias]
  anos: [number, number, number, number | null, number | null, number | null][];
  mais_quentes: [number, string][]; // [máxima, data]
  mais_frias: [number, string][]; // [mínima, data]
};
export type CalorCapitais = { data_ref: string; fonte: string; limiar: number; amostra?: boolean; capitais: CapitalCalor[] };
export const lerCalor = () => ler<CalorCapitais>("calor/capitais.json").catch(() => null);

// ---- Laboratório: a temperatura da sua cidade está mudando? ----
export type TendenciaCalor = {
  por_decada: number;
  intervalo: [number, number];
  intercepto: number;
  inclinacao_ano: number;
  mann_kendall_p: number;
  tau: number;
  significativa: boolean;
  serie: [number, number][];
  diferenca_recente?: { referencia: [number, number]; recentes: [number, number]; graus: number };
};
export type CapitalTendencia = {
  geocode: string;
  capital: string;
  uf: string;
  anos: [number, number];
  media_maxima: TendenciaCalor;
  dias_quentes?: TendenciaCalor;
  media_minima?: TendenciaCalor;
  noites_frias?: TendenciaCalor;
};
export type ModeloCalor = {
  data_ref: string;
  modelo: string;
  min_anos: number;
  capitais_com_alta: number;
  capitais_com_alta_minima?: number;
  capitais: CapitalTendencia[];
};
/** Volta null enquanto o histórico ainda não tem anos suficientes. */
export const lerModeloCalor = () => ler<ModeloCalor>("laboratorio/calor.json").catch(() => null);

// ---- Comparar estados ----
export type IndicadorComparacao = {
  id: string;
  grupo: string;
  tema: string;
  rotulo: string;
  unidade: string;
  casas: number;
  posicao: string; // completa "Xº ... de N" para o 1º do ranking, ex.: "mais cara"
  href: string;
  referencia: string;
  nota: string | null;
  valores: Record<string, number>;
  ranking: string[]; // siglas, do 1º ao último
  // referência oficial (max null = meta mínima): o site diz abaixo, dentro ou acima
  regua?: { min: number; max: number | null; texto: string } | null;
};
export type ComparacaoEstados = { estados: Record<string, string>; indicadores: IndicadorComparacao[] };
export const lerComparacao = () => ler<ComparacaoEstados>("comparar/estados.json").catch(() => null);

// ---- Prisões (SISDEPEN) ----
export type BlocoPrisoes = {
  presos: number;
  domiciliar: number;
  vagas: number;
  provisorios: number;
  por_vaga: number | null;
  deficit: number;
  pct_provisorios: number | null;
  por_100mil: number | null;
  presos_ano_antes: number | null;
  serie: [string, number, number, number][]; // [semestre "2025/2", presos, vagas, provisórios]
  perfil?: PerfilPrisoes | null; // só no semestre mais recente
};
export type PerfilPrisoes = {
  sexo: { homens: number; mulheres: number };
  idade: [string, number][];
  raca: [string, number][];
  instrucao: [string, number][];
  grupos_crime: [string, number][];
  crimes: [string, number][];
  incidencias: number;
  trabalho: number;
  estudo: number;
  trabalha_e_estuda: number;
  mulheres: { gestantes: number; lactantes: number; filhos: number };
  obitos: { naturais: number; criminais: number; suicidios: number; acidentais: number; sem_causa: number; total: number };
  obitos_por_mil: number | null;
};
export type ResumoPrisoes = {
  fonte: string;
  referencia: string;
  ciclos: string[];
  brasil: BlocoPrisoes;
  ufs: Record<string, BlocoPrisoes>;
};
export const lerPrisoes = () => ler<ResumoPrisoes>("prisoes/resumo.json").catch(() => null);

// ---- Pessoas com deficiência (Censo 2022) ----
export type LinhaPcd = {
  pop?: number;
  pcd?: number;
  pct?: number;
  pct_homens?: number;
  pct_mulheres?: number;
  pct_2_14?: number;
  pct_15_59?: number;
  pct_60?: number;
  enxergar?: number;
  ouvir?: number;
  andar?: number;
  maos?: number;
  comunicar?: number;
  analf_pcd?: number;
  analf_sem?: number;
  escol_pcd?: number;
  escol_sem?: number;
  // diagnóstico de autismo (TEA) declarado, toda a população
  tea?: number;
  tea_pct?: number;
  tea_pct_homens?: number;
  tea_pct_mulheres?: number;
  tea_escol?: number;
  escol_total?: number;
  tea_idades?: Record<string, number>; // "0_9", "10_19", "20_39", "40_59", "60" -> %
  codigo?: string;
  nome?: string;
};
export type ResumoPcd = { fonte: string; ano: number; brasil: LinhaPcd; ufs: Record<string, LinhaPcd> };
export type PcdUf = { uf: string; municipios: LinhaPcd[] };
export const lerPcd = () => ler<ResumoPcd>("pcd/resumo.json").catch(() => null);

// ---- Dinheiro público (SICONFI, Declaração de Contas Anuais) ----
export type GastoGoverno = {
  nome: string;
  pop: number | null;
  total: number;
  total_antes: number | null;
  funcoes: Record<string, number>; // código da função -> R$ (despesas liquidadas)
  pessoal: number | null;
  investimentos: number | null;
  divida: number | null;
  capital?: boolean;
  codigo?: number;
};
export type ResumoGastos = {
  fonte: string;
  exercicio: number;
  funcoes: Record<string, string>;
  estados: Record<string, GastoGoverno>;
  capitais: Record<string, GastoGoverno>;
  municipios_por_uf: Record<string, number>;
};
export type GastosUf = { exercicio: number; uf: string; municipios: GastoGoverno[] };
export const lerGastos = () => ler<ResumoGastos>("gastos/resumo.json").catch(() => null);

// ---- Custo de vida (junta os outros temas) ----
export type ItemCustoVida = {
  id: "gasolina" | "etanol" | "glp" | "luz" | "mercado" | "imovel";
  nome: string;
  unidade: string | null;
  preco: number | null;
  var_12m: number | null;
  href: string;
  nota?: string;
  periodo?: string; // quando ainda não há 12 meses de preços guardados (ex.: "desde jan/2026")
};
export type BlocoCustoVida = {
  itens: ItemCustoVida[];
  ipca?: { regiao: string; proprio: boolean; geral_12m: number | null };
};
export type ResumoCustoVida = {
  data_ref: string;
  referencias: { combustiveis: string | null; tarifas: string | null; ipca: string | null; imoveis: string | null };
  inflacao_brasil: { var_12m: number | null; mes: string | null };
  salario_minimo: { valor: number; desde: string; mes: string; valor_12m: number; var_12m: number | null } | null;
  brasil: BlocoCustoVida;
  ufs: Record<string, BlocoCustoVida>;
};
export const lerCustoVida = () => ler<ResumoCustoVida>("custo_vida/resumo.json").catch(() => null);

// ---- Moradia (Banco Central e SINAPI; casas vazias do Censo) ----
export type MoradiaLocal = {
  imoveis?: {
    ate: string;
    valor: number | null;
    valor_antes: number | null;
    variacao: number | null;
    financiados: number | null;
    financiados_antes: number | null;
    apartamentos_pct: number | null;
    area: number | null;
    serie: [string, number | null, number | null][]; // [mês, valor típico, imóveis financiados]
  };
  credito?: {
    ate: string;
    total: number | null;
    total_antes: number | null;
    variacao: number | null;
    juros_sfh: number | null;
    juros_fgts: number | null;
  };
  construcao?: {
    mes: string;
    valor: number | null;
    valor_antes: number | null;
    variacao: number | null;
    serie: [string, number | null][];
  };
};
export type ResumoMoradia = {
  fonte: string;
  data_ref: string | null;
  referencias: { imoveis: string | null; credito: string | null; construcao: string | null };
  brasil: MoradiaLocal;
  ufs: Record<string, MoradiaLocal>;
};
// [particulares, ocupados, vagos, uso ocasional] de 2010 e de 2022
export type LinhaDomicilios = (number | null)[];
export type ResumoDomicilios = { fonte: string; brasil: LinhaDomicilios; ufs: Record<string, LinhaDomicilios> };
// [código, nome, ...LinhaDomicilios]
export type DomiciliosUf = { uf: string; municipios: [string, string, ...(number | null)[]][] };
export const lerResumoMoradia = () => ler<ResumoMoradia>("moradia/resumo.json").catch(() => null);
export const lerResumoDomicilios = () => ler<ResumoDomicilios>("moradia/domicilios/resumo.json").catch(() => null);

// ---- Laboratório: o que anda junto e estados parecidos ----
export type ParRelacao = { a: string; b: string; rho: number; p: number; q: number; n: number; clara: boolean };
export type EstadoParecido = { uf: string; distancia: number; parecidos_em: string[]; diferentes_em: string[]; temas: number };
export type ModeloEstados = {
  modelo: string;
  criterio: { q: number; min_estados: number; permutacoes: number };
  pares: ParRelacao[];
  pares_claros: number;
  parecidos: Record<string, EstadoParecido[]>;
};
export const lerModeloEstados = () => ler<ModeloEstados>("laboratorio/estados.json").catch(() => null);

// ---- Desmatamento (INPE: PRODES e DETER) ----
export type AvisosDesmatamento = {
  ano: number; // ano de monitoramento (agosto a julho), pelo ano em que termina
  meses: [string, number | null, number][]; // [mês, km² neste ano, km² no mesmo mês do ano anterior]
  ate: string;
  acumulado: number;
  acumulado_anterior: number;
  variacao: number | null;
};
export type UfDesmatamento = {
  taxa: [number, number][] | null; // PRODES Amazônia Legal: [ano, km²]
  biomas: Record<string, [number, number][]>; // área mapeada por bioma: [ano, km²]
  avisos: AvisosDesmatamento | null;
};
export type ResumoDesmatamento = {
  data_ref: string;
  referencias: { taxa: number | null; mapeamento: number; avisos: string | null };
  fonte: string;
  amostra?: boolean;
  biomas: Record<string, string>;
  brasil: { taxa_amazonia: [number, number][]; avisos: Record<string, AvisosDesmatamento | null> };
  ufs: Record<string, UfDesmatamento>;
};
export type MunicipioDesmatamento = {
  codigo: string;
  nome: string;
  ultimo: number;
  anterior: number;
  biomas: Record<string, number>;
  serie: [number, number][];
  avisos_12m: number | null;
};
export type DesmatamentoUf = { uf: string; ano: number; municipios: MunicipioDesmatamento[]; total_municipios: number };
/** Volta null antes da primeira coleta. */
export const lerResumoDesmatamento = () => ler<ResumoDesmatamento>("desmatamento/resumo.json").catch(() => null);

// ---- Desastres (Atlas Digital de Desastres no Brasil) ----
export type NumerosDesastres = {
  eventos: number;
  reconhecidos: number; // com situação de emergência ou calamidade reconhecida pelo governo federal
  fora_de_casa: number; // desabrigados + desalojados
  mortos: number;
  por_tipo?: [string, number][];
};
/** [data, tipo, reconhecido (0/1), pessoas afetadas, fora de casa, mortes] */
export type RegistroDesastre = [string, string, number, number, number, number];
export type MunicipioDesastres = NumerosDesastres & {
  codigo: string;
  nome: string;
  total: number; // desde o início da base
  ultimos: RegistroDesastre[];
};
type PeriodoDesastres = {
  fonte: string;
  versao: string;
  ano_inicio: number;
  ano_fim: number;
  anos_recentes: [number, number];
};
export type ResumoDesastres = PeriodoDesastres & {
  brasil: NumerosDesastres & { serie: [number, number][] };
  ufs: Record<string, NumerosDesastres & { tipo_mais_comum: string | null }>;
};
export type DesastresUf = PeriodoDesastres & {
  uf: string;
  estado: NumerosDesastres & { serie: [number, number][] };
  municipios: MunicipioDesastres[];
};
/** Volta null enquanto a base do Atlas ainda não foi gerada (o coletor roda uma vez por ano, à mão). */
// ---- Seca agora (Cemaden, Índice Integrado de Seca) ----
/** classe ("1" = seca excepcional ... "6" = normal) -> número de municípios */
export type ContagemSeca = Record<string, number>;
export type BlocoSeca = { atual: ContagemSeca; serie: [string, ContagemSeca][] };
export type ResumoSecas = {
  fonte: string;
  /** AAAA-MM do último mês */
  mes: string;
  baixado_em: string;
  classes: Record<string, string>;
  brasil: BlocoSeca;
  ufs: Record<string, BlocoSeca>;
};
export type MunicipioSeca = {
  codigo: string;
  nome: string;
  /** classe do IIS3 em cada mês de `meses` (1 a 6; null = sem dado) */
  iis3: (number | null)[];
  iis6: number | null;
  /** meses seguidos, até o último, com seca moderada ou pior */
  meses_seca: number;
};
export type SecasUf = { uf: string; mes: string; meses: string[]; municipios: MunicipioSeca[] };
export const lerSecas = () => ler<ResumoSecas>("secas/resumo.json").catch(() => null);

export const lerResumoDesastres = () => ler<ResumoDesastres>("desastres/resumo.json").catch(() => null);

// ---- Farmácia Popular ----
export type Farmacia = {
  nome: string;
  razao?: string; // razão social, quando diferente do nome da fachada
  endereco: string;
  bairro: string;
  cep: string | null;
  cnpj: string | null;
};
export type MunicipioFarmacia = { codigo: string; nome: string; farmacias: Farmacia[] };
export type FarmaciaUf = { uf: string; data_lista: string | null; baixada_em: string; municipios: MunicipioFarmacia[] };
export type ResumoFarmacia = {
  fonte: string;
  data_lista: string | null; // data do arquivo no site do ministério, quando informada
  baixada_em: string;
  receita?: string | null; // de onde vieram nome fantasia e endereço (dados abertos do CNPJ)
  fora_receita?: number; // tiradas por CNPJ baixado, inapto ou suspenso
  total: number;
  ufs: Record<string, { farmacias: number; municipios_com: number; municipios: number }>;
};
/** Volta null enquanto a lista do ministério ainda não foi baixada (o coletor roda à mão). */
export const lerResumoFarmacia = () => ler<ResumoFarmacia>("farmacia/resumo.json").catch(() => null);

// ---- Postos de saúde (CNES) ----
export type CategoriaUbs = "posto" | "urgencia" | "hospital" | "caps" | "especializado" | "sangue" | "vigilancia";
export type Unidade = {
  nome: string;
  categoria: CategoriaUbs;
  tipo: string; // tipo no CNES
  endereco: string;
  bairro: string;
  cep: string | null;
  telefone: string | null;
  turno: string | null;
  lat: number | null;
  lon: number | null;
};
/** Arquivo do estado: só as cidades e quantas unidades de cada categoria. */
export type MunicipioUbs = { codigo: string; nome: string; contagem: Partial<Record<CategoriaUbs, number>> };
export type UbsUf = { uf: string; baixado_em: string; municipios: MunicipioUbs[] };
/** Arquivo da cidade, com as unidades. */
export type CidadeUbs = { codigo: string; nome: string; uf: string; baixado_em: string; unidades: Unidade[] };
export type ResumoUbs = {
  fonte: string;
  baixado_em: string;
  total: number; // postos de saúde e UBS
  categorias?: Record<CategoriaUbs, number>;
  ufs: Record<
    string,
    {
      unidades: number;
      especializados?: number;
      por_categoria?: Record<CategoriaUbs, number>;
      municipios_com: number;
      municipios: number;
    }
  >;
};
/** Volta null enquanto o CNES ainda não foi baixado (o coletor roda à mão). */
export const lerResumoUbs = () => ler<ResumoUbs>("ubs/resumo.json").catch(() => null);

// ---- Laboratório: chance de atraso de voo ----
export type OpcaoModelo = { valor: string; rotulo?: string; voos: number; coef: number };
export type VariavelModelo = "aeroporto" | "companhia" | "faixa" | "dia" | "mes_ano";
export type ModeloAtraso = {
  data_ref: string;
  tolerancia_min: number;
  modelo: string;
  intercepto: number;
  opcoes: Record<VariavelModelo, OpcaoModelo[]>;
  voos_treino: number;
  taxa_media: number;
  meses: [string, string];
  validacao: {
    meses_treino: [string, string];
    meses_teste: [string, string];
    voos_teste: number;
    auc: number;
    brier: number;
    brier_sem_modelo: number;
    taxa_teste: number;
    calibracao: [number, number][]; // [previsto %, aconteceu %] em 10 faixas
  };
  comparacao?: ComparacaoModelos | null;
};
export type ComparacaoModelos = {
  modelos: { nome: string; auc: number; brier: number; segundos: number; explicavel: boolean }[];
  // queda do AUC (em pontos) ao embaralhar cada fator nos dados de teste
  importancia: { variavel: string; rotulo: string; logistica: number; arvores: number }[];
};
/** Volta null enquanto o modelo ainda não foi treinado (precisa dos meses do VRA com as contagens). */
export const lerModeloAtraso = () => ler<ModeloAtraso>("laboratorio/atraso_voos.json").catch(() => null);

export type PrevisaoQueimadasUf = {
  nome: string;
  ultimo: { mes: string; focos: number; normal: number };
  previsao: { mes: string; normal: number; anomalia_anterior: number; esperado: number; baixo: number; alto: number };
  focos_12m: number;
  serie: [string, number, number, number, number][]; // [mês, focos, previsto, faixa baixa, faixa alta]
};
export type ModeloQueimadas = {
  data_ref: string;
  modelo: string;
  satelite: string;
  coef: { intercepto: number; normal: number; anomalia: number };
  faixa_log: [number, number];
  meses: [string, string];
  focos_treino: number;
  linhas_treino: number;
  estados: Record<string, PrevisaoQueimadasUf>;
  validacao: {
    meses_treino: [string, string];
    meses_teste: [string, string];
    previsoes_teste: number;
    focos_teste: number;
    erro_modelo: number;
    erro_media_historica: number;
    erro_mes_anterior: number;
    cobertura_faixa: number;
  };
};
/** Volta null enquanto o modelo ainda não foi treinado. */
export const lerModeloQueimadas = () => ler<ModeloQueimadas>("laboratorio/queimadas.json").catch(() => null);

export type TendenciaGasolina = "desce" | "estavel" | "sobe";
export type ContagemGasolina = { n: number } & Record<TendenciaGasolina, number | null>;
export type PrevisaoGasolinaUf = {
  nome: string;
  atual: { semana: string; preco: number };
  previsao: {
    semana: string;
    variacao_pct: number;
    preco: number;
    baixo: number;
    alto: number;
    tendencia: TendenciaGasolina;
  };
  sinais: { var4_pct: number; var12_pct: number; relativo_pct: number };
  // [semana, preço real, previsto 4 semanas antes, faixa baixa, faixa alta]
  serie: [string, number | null, number | null, number | null, number | null][];
};
export type ModeloGasolina = {
  data_ref: string;
  modelo: string;
  horizonte_semanas: number;
  usa_petroleo: boolean;
  variaveis: string[];
  importancia: Record<string, number>;
  semanas: [string, string];
  linhas_treino: number;
  faixa_pct: [number, number];
  sinais_brasil: {
    media4_pct: number;
    brent4_pct?: number;
    brent12_pct?: number;
    dolar4_pct?: number;
    defasagem_pct?: number;
  };
  estados: Record<string, PrevisaoGasolinaUf>;
  validacao: {
    semanas_teste: [string, string];
    previsoes_teste: number;
    erro_modelo_rs: number;
    erro_fica_igual_rs: number;
    erro_modelo_pct: number;
    erro_fica_igual_pct: number;
    acerto_direcao: number;
    semanas_com_mudanca: number;
    cobertura_faixa: number;
    quando_disse: Record<TendenciaGasolina, ContagemGasolina>;
    geral: ContagemGasolina;
  };
};
/** Volta null enquanto o modelo ainda não foi treinado (precisa da série semanal da ANP). */
export const lerModeloGasolina = () => ler<ModeloGasolina>("laboratorio/gasolina.json").catch(() => null);

// ---- Dólar e inflação ----
export type DolarInflacao = {
  data_ref: string;
  amostra?: boolean;
  dolar: {
    data: string;
    valor: number;
    var_30d: number | null;
    var_12m: number | null;
    min_12m: number;
    max_12m: number;
    serie_diaria: [string, number][];
    serie_mensal: [string, number][];
  };
  ipca: {
    mes_ref: { ano: number; mes: number; rotulo: string };
    var_mes: number | null;
    var_12m: number | null;
    serie: [string, number | null, number | null][]; // [mês, 12 meses, no mês]
    meta: { centro: number; tolerancia: number; desde: string };
    grupos_mes: { ano: number; mes: number; rotulo: string } | null;
    grupos: Record<string, { nome: string; geral_12m: number | null; grupos: [string, string, number, number | null][] }>;
  };
  aluguel?: DadosAluguel | null;
};
// índices de reajuste mês a mês ([mês "2026-10", variação %]) e aluguel residencial no IPCA de cada região
export type DadosAluguel = {
  igpm: [string, number][];
  ipca: [string, number][];
  regioes: { local: string; nome: string; mes: string; var_12m: number }[];
};
export const lerDolarInflacao = () => ler<DolarInflacao>("economia/dolar_inflacao.json");

// ---- Laboratório: bandeira tarifária ----
export type ModeloBandeira = {
  data_ref: string;
  modelo: string;
  usa_cmo?: boolean;
  classes: string[];
  variaveis: string[];
  media: number[];
  desvio: number[];
  coef: number[][];
  intercepto: number[];
  meses_treino: [string, string];
  linhas_treino: number;
  previsao: {
    mes: string;
    rotulo: string;
    ear: number;
    ear_data: string;
    ear_var30: number;
    ear_normal: number | null;
    bandeira_atual: string;
    bandeira_atual_mes: string;
    probabilidades: Record<string, number>;
    cmo?: number; // custo marginal de operação (ONS), R$/MWh, média das 4 semanas fechadas antes da decisão
  };
  validacao: {
    meses_treino: [string, string];
    meses_teste: [string, string];
    acerto_modelo: number;
    acerto_repetir: number;
    acerto_mais_comum: number;
    mais_comum: string;
    brier_modelo: number;
    brier_repetir?: number;
    brier_frequencia: number;
    mudancas_pct?: number;
    meses: [string, string, string, number[]][];
  };
};
/** Volta null enquanto o modelo ainda não foi treinado. */
export const lerModeloBandeira = () => ler<ModeloBandeira>("laboratorio/bandeira.json").catch(() => null);

// ---- Laboratório: dengue nas próximas semanas ----
export type ModeloDengue = {
  data_ref: string;
  modelo: string;
  variaveis: string[];
  semanas: [string, string];
  capitais_treino: number;
  coef: Record<string, { intercepto: number; nivel: number; tendencia: number; faixa_log: [number, number] }>;
  capitais: Record<
    string,
    {
      nome: string;
      uf: string;
      populacao: number | null;
      historico: [string, number][];
      previsao: [string, number, number, number][]; // [semana, esperado, baixo, alto]
      teste: [string, number, number][];
    }
  >;
  validacao: {
    semanas_teste: [string, string];
    por_horizonte: { h: number; erro_modelo: number; erro_repetir: number; cobertura: number; previsoes: number }[];
  };
};
/** Volta null enquanto o modelo ainda não foi treinado. */
export const lerModeloDengue = () => ler<ModeloDengue>("laboratorio/dengue.json").catch(() => null);

// ---- Laboratório: nível dos rios em 7 e 14 dias ----
export type ErrosRio = { modelo: number; fica_igual: number; tendencia: number; epoca: number };
export type PrevisaoRio = {
  data: string;
  nivel: number;
  baixo: number;
  alto: number;
  variacao_cm: number;
  com_rios_acima: boolean;
};
export type ValidacaoRio = {
  anos: [number, number];
  anos_teste: number;
  dias: number;
  erro_cm: ErrosRio;
  cobertura: number;
  publica: boolean;
};
export type EstacaoModeloRio = {
  uf: string;
  rio: string;
  municipio: string;
  capital: boolean;
  ultimo: { data: string; nivel: number };
  recentes: [string, number][];
  rios_acima: string[] | null;
  previsao: Record<string, PrevisaoRio | null>;
  validacao: Record<string, ValidacaoRio | null>;
};
export type ModeloRios = {
  data_ref: string;
  modelo: string;
  horizontes: number[];
  criterio: { ganho_minimo: number; min_anos_teste: number; percentis_faixa: [number, number] };
  validacao: Record<
    string,
    // erro_tipico_cm: mediana entre as estações; erro_medio_cm: média (arquivos até 11/12/2026)
    { estacoes: number; publicadas: number; erro_tipico_cm?: ErrosRio; erro_medio_cm?: ErrosRio; cobertura: number }
  >;
  estacoes: Record<string, EstacaoModeloRio>;
};
/** Volta null enquanto o modelo ainda não foi treinado. */
export const lerModeloRios = () => ler<ModeloRios>("laboratorio/rios.json").catch(() => null);

// ---- Laboratório: cidades parecidas ----
// valores: [moradores, água da rede %, esgoto adequado %, lixo coletado %, postos de saúde por 10 mil]
export type ValoresCidade = [number, number, number, number, number];
export type ResumoCidades = {
  data_ref: string;
  modelo: string;
  variaveis: string[];
  rotulos: string[];
  cidades: number;
  k: number;
  silhueta_por_k: [number, number][];
  silhueta: number;
  estabilidade: number;
  mediana_brasil: ValoresCidade;
  grupos: { id: number; nome: string; cidades: number; mediana: ValoresCidade; exemplos: string[] }[];
  ufs: string[];
};
export type CidadesUf = {
  uf: string;
  cidades: Record<
    string,
    {
      nome: string;
      grupo: number;
      valores: ValoresCidade;
      // [código, nome, UF, distância relativa, ...valores]
      parecidas: [string, string, string, number, ...ValoresCidade][];
    }
  >;
};
/** Volta null enquanto o agrupamento ainda não foi feito. */
export const lerResumoCidades = () => ler<ResumoCidades>("laboratorio/cidades/resumo.json").catch(() => null);

// ---- Laboratório: gravidade dos acidentes ----
export type VariavelGravidade = "uf" | "rodovia" | "faixa" | "dia";
export type ModeloGravidade = {
  data_ref: string;
  modelo: string;
  intercepto: number;
  opcoes: Record<
    VariavelGravidade,
    { valor: string; rotulo: string; acidentes: number; graves_pct: number; coef: number }[]
  >;
  rodovias_uf: Record<string, string[]>;
  acidentes_treino: number;
  taxa_media: number;
  meses: [string, string];
  validacao: {
    meses_treino: [string, string];
    meses_teste: [string, string];
    acidentes_teste: number;
    auc: number;
    brier: number;
    brier_sem_modelo: number;
    taxa_teste: number;
    calibracao: [number, number][];
  };
};
/** Volta null enquanto o modelo ainda não foi treinado. */
export const lerModeloGravidade = () => ler<ModeloGravidade>("laboratorio/gravidade_acidentes.json").catch(() => null);

// ---- Laboratório: histórico das medidas dos modelos (MLOps) ----
export type HistoricoModelos = {
  modelos: Record<
    string,
    {
      titulo: string;
      metrica: string;
      rotulo: string;
      maior_melhor: boolean;
      margem: number;
      href: string;
      escala: number;
      sufixo: string;
      situacao: "primeira" | "estavel" | "melhorou" | "piorou";
      ultima: number | null;
      medidas: number;
    }
  >;
  registros: Record<string, ({ data: string } & Record<string, number | string>)[]>;
};
/** Volta null enquanto nenhum modelo foi medido. */
export const lerHistoricoModelos = () => ler<HistoricoModelos>("laboratorio/historico.json").catch(() => null);

// ---- Portos e transporte pelos rios (ANTAQ) ----
export type NavegacaoPortos = { interior: number; cabotagem: number; longo_curso: number; outros: number };
export type PortoAntaq = {
  nome: string;
  municipio: string | null;
  total: number; // toneladas em 12 meses
  anterior: number | null;
  interior: number;
  mercadorias: [string, number][];
  serie: [string, number][]; // [mês "2026-10", toneladas]
};
export type BlocoPortos = {
  de: string;
  ate: string;
  total: number;
  anterior: number | null;
  navegacao: NavegacaoPortos;
  embarque: number;
  desembarque: number;
  mercadorias: [string, number][];
  serie: [string, number, number][]; // [mês, total, pelos rios]
  portos: PortoAntaq[];
};
export type PortosUf = BlocoPortos & { uf: string };
export type ResumoPortos = {
  fonte: string;
  ano_inicio: number;
  ate: string;
  brasil: BlocoPortos;
  ufs: Record<string, { total: number; anterior: number | null; navegacao: NavegacaoPortos; portos: number }>;
};
export const lerPortos = () => ler<ResumoPortos>("portos/resumo.json").catch(() => null);

// ---- Comércio exterior por porto e por via (Comex Stat) ----
export type FluxoComex = { usd: number; t: number };
export type ParComex = { exp: FluxoComex; imp: FluxoComex };
export type AlfandegaComex = {
  urf: string;
  nome: string;
  exp_usd: number;
  imp_usd: number;
  exp_t: number;
  imp_t: number;
  fluvial_pct: number | null;
};
export type BlocoComex = {
  de: string;
  ate: string;
  agua: ParComex;
  por_via: { maritima: ParComex; fluvial: ParComex; outras: ParComex };
  serie: [string, number, number, number, number][]; // [mês, exp marítima t, exp fluvial t, imp marítima t, imp fluvial t]
  alfandegas: AlfandegaComex[]; // em ordem alfabética
};
export type ComexUf = BlocoComex & { uf: string };
export type ResumoComex = {
  fonte: string;
  baixado_em: string;
  ano_inicio: number;
  ate: string;
  brasil: BlocoComex;
  ufs: Record<string, { agua: ParComex; alfandegas: number }>;
};
export const lerComex = () => ler<ResumoComex>("comex/resumo.json").catch(() => null);

// ---- Leitos de hospital (CNES) ----
export type BlocoLeitos = {
  leitos: number; // internação (gerais)
  leitos_sus: number;
  uti: number;
  uti_sus: number;
  uti_adulto: number;
  uti_pediatrico: number;
  uti_neonatal: number;
  pop: number | null;
  por_mil: number | null;
  uti_por_10mil: number | null;
  sus_por_mil?: number | null;
  uti_sus_por_10mil?: number | null;
  hospitais?: number;
  por_tipo?: Record<string, { leitos: number; uti: number; hospitais: number }>;
  municipios?: { total: number; com_leito: number; com_uti: number };
};
export type HospitalLeitos = [string, number, number, number, number, string | null]; // nome, leitos, SUS, UTI, UTI SUS, tipo
export type MunicipioLeitos = Omit<BlocoLeitos, "hospitais"> & { codigo: string; nome: string; hospitais: HospitalLeitos[] };
export type LeitosUf = { uf: string; ref: string; municipios: MunicipioLeitos[] };
export type SerieLeitos = [string, number, number, number, number][]; // [mês, leitos, leitos SUS, UTI, UTI SUS]
export type ResumoLeitos = {
  fonte: string;
  ref: string;
  brasil: BlocoLeitos & { serie: SerieLeitos };
  ufs: Record<string, BlocoLeitos & { serie: SerieLeitos }>;
};
export const lerLeitos = () => ler<ResumoLeitos>("leitos/resumo.json").catch(() => null);

// ---- Pessoas LGBTQIA+: denúncias ao Disque 100 ----
export type BlocoLgbt = {
  denuncias_12m: number;
  por_100mil: number | null;
  serie: [string, number][]; // [mês, denúncias]
  orientacao: [string, number][];
  cenario: [string, number][];
  relacao: [string, number][];
};
export type ResumoLgbt = { fonte: string; de: string; ate: string; meses?: number; brasil: BlocoLgbt; ufs: Record<string, BlocoLgbt> };
export const lerLgbt = () => ler<ResumoLgbt>("lgbt/resumo.json").catch(() => null);

// ---- Educação: Censo Escolar e IDEB (Inep) ----
export type IdebLugar = { ano: number; ano_anterior: number | null; total?: number | null; publica?: number | null; anterior_total?: number | null; anterior_publica?: number | null };
export type IdebMunicipio = { ano: number; ideb: number; anterior: number | null; ano_anterior: number | null; rede: string };
export type EtapaIdeb = "anos_iniciais" | "anos_finais" | "ensino_medio";
export type BlocoEducacao = {
  escolas: number;
  por_rede: { federal: number; estadual: number; municipal: number; privada: number };
  rurais: number;
  publicas: number;
  matriculas: Partial<Record<"total" | "infantil" | "fundamental" | "medio" | "eja" | "profissional" | "especial" | "integral", number>>;
  matriculas_publicas: number | null;
  estrutura_publicas: Record<string, number>;
};
export type EducacaoLugar = BlocoEducacao & { ideb: Record<EtapaIdeb, IdebLugar | null> };
export type EducacaoMunicipio = BlocoEducacao & { codigo: string; nome: string; pop: number | null; ideb: Record<EtapaIdeb, IdebMunicipio | null> };
export type EducacaoUf = { uf: string; ano_censo: number; municipios: EducacaoMunicipio[] };
export type ResumoEducacao = { fonte: string; ano_censo: number; ano_ideb: number | null; brasil: EducacaoLugar; ufs: Record<string, EducacaoLugar> };
export const lerEducacao = () => ler<ResumoEducacao>("educacao/resumo.json").catch(() => null);

// ---- Segurança pública: Sinesp VDE (Ministério da Justiça) ----
export type ChaveSeguranca =
  | "homicidio"
  | "feminicidio"
  | "latrocinio"
  | "lesao_morte"
  | "tentativa_homicidio"
  | "transito"
  | "estupro"
  | "estupro_vulneravel"
  | "roubo_veiculo"
  | "furto_veiculo"
  | "desaparecidos"
  | "localizados";
export type BlocoSeguranca = {
  pop: number | null;
  ultimos12: Partial<Record<ChaveSeguranca, number>>;
  anteriores12: Partial<Record<ChaveSeguranca, number>>;
  anual: Partial<Record<ChaveSeguranca, [number, number][]>>; // [ano, total]
  taxa: Partial<Record<"homicidio" | "feminicidio" | "latrocinio" | "transito", number | null>>;
};
export type ResumoSeguranca = {
  fonte: string;
  ate: string;
  de: string;
  ano_fechado: number;
  brasil: BlocoSeguranca;
  ufs: Record<string, BlocoSeguranca>;
};
export type MunicipioSeguranca = {
  codigo: string;
  nome: string;
  pop: number | null;
  homicidio: number;
  feminicidio: number;
  latrocinio: number;
  lesao_morte: number;
  tentativa_homicidio: number;
  transito: number;
  homicidio_ant: number;
  taxa_homicidio: number | null;
  anual: [number, number][];
};
export type SegurancaUf = { uf: string; ate: string; municipios: MunicipioSeguranca[] };
export const lerSeguranca = () => ler<ResumoSeguranca>("seguranca/resumo.json").catch(() => null);

// ---- Ruas e calçadas: entorno dos domicílios (Censo 2022) ----
export type LinhaEntorno = {
  codigo?: string;
  nome?: string;
  moradores?: number;
  pavimentada?: number;
  bueiro?: number;
  iluminacao?: number;
  onibus?: number;
  bicicleta?: number;
  calcada?: number;
  sem_obstaculo?: number;
  rampa?: number;
  arvores_0?: number;
  arvores_1_2?: number;
  arvores_3_4?: number;
  arvores_5?: number;
  arvores_1?: number;
};
export type ResumoEntorno = { fonte: string; ano: number; brasil: LinhaEntorno; ufs: Record<string, LinhaEntorno> };
export type EntornoUf = { uf: string; municipios: LinhaEntorno[] };
export const lerEntorno = () => ler<ResumoEntorno>("entorno/resumo.json").catch(() => null);

// ---- Energia solar: micro e minigeração distribuída (ANEEL) ----
export type BlocoSolar = {
  sistemas: number;
  mw: number;
  ucs: number;
  por_mil: number | null;
  kw_medio: number | null;
  classes: Record<string, [number, number]>; // classe -> [sistemas, MW]
  por_ano: [number, number, number][]; // [ano, novos sistemas, MW]
  ultimos12: number;
};
export type ResumoSolar = {
  fonte: string;
  ref: string;
  ultimos12_de: string;
  ultimos12_ate: string;
  ano_fechado: number;
  brasil: BlocoSolar;
  ufs: Record<string, BlocoSolar>;
};
export type MunicipioSolar = {
  codigo: string;
  nome: string;
  sistemas: number;
  kw: number;
  ucs: number;
  por_mil: number | null;
  residencial: number;
  ultimos12: number;
  por_ano: [number, number][];
};
export type SolarUf = { uf: string; ref: string; municipios: MunicipioSolar[] };
export const lerSolar = () => ler<ResumoSolar>("solar/resumo.json").catch(() => null);

// ---- Cultura e lazer: cinemas (ANCINE) e equipamentos (IBGE, MUNIC 2021) ----
export type BlocoCultura = {
  municipios: number;
  salas: number;
  complexos: number;
  assentos: number;
  salas_por_100mil: number | null;
  com_cinema: number;
  pop_com_cinema_pct: number | null;
  equipamentos_pct: Record<string, number | null>;
};
export type ResumoCultura = {
  fonte: string;
  equipamentos: Record<string, string>;
  brasil: BlocoCultura;
  ufs: Record<string, BlocoCultura>;
};
export type MunicipioCultura = {
  codigo: string;
  nome: string;
  salas: number;
  complexos: number;
  assentos: number;
  salas_por_100mil: number | null;
  tem: string[] | null; // equipamentos que a prefeitura declarou ter (null = não respondeu)
};
export type CulturaUf = { uf: string; municipios: MunicipioCultura[] };
export const lerCultura = () => ler<ResumoCultura>("cultura/resumo.json").catch(() => null);

// ---- Internet e celular (Anatel) ----
export type LinhaInternet = {
  codigo?: string;
  nome?: string;
  acessos: number;
  por100: number | null;
  fibra: number | null;
  rapida: number | null;
  empresas: number;
  principais: [string, number][];
};
export type BlocoInternet = LinhaInternet & {
  /** null = mês sem dado (ou com valor errado) no arquivo da Anatel */
  densidade_fixa: [string, number | null][];
  densidade_movel: [string, number | null][];
  celular_por100: number | null;
};
export type ResumoInternet = { fonte: string; mes: string; brasil: BlocoInternet; ufs: Record<string, BlocoInternet> };
export type InternetUf = { uf: string; mes: string; municipios: LinhaInternet[] };
export const lerInternet = () => ler<ResumoInternet>("internet/resumo.json").catch(() => null);

// ---- Bolsa Família (MDS, MI Social) ----
export type LinhaBolsaFamilia = {
  codigo?: string;
  nome?: string;
  familias: number;
  pessoas: number;
  valor: number;
  medio: number | null;
  por100: number | null;
  variacao12: number | null;
};
/** Série mensal: [mês AAAA-MM, famílias, valor repassado em R$] */
export type BlocoBolsaFamilia = LinhaBolsaFamilia & { serie: [string, number, number][] };
export type ResumoBolsaFamilia = {
  fonte: string;
  mes: string;
  brasil: BlocoBolsaFamilia;
  ufs: Record<string, BlocoBolsaFamilia>;
};
export type BolsaFamiliaUf = { uf: string; mes: string; municipios: LinhaBolsaFamilia[] };
export const lerBolsaFamilia = () => ler<ResumoBolsaFamilia>("bolsa-familia/resumo.json").catch(() => null);

// ---- Vacinação (Ministério da Saúde, SI-PNI) ----
export type LinhaVacinacao = {
  codigo?: string;
  nome?: string;
  /** doses aplicadas nos 12 meses, pelo município onde a pessoa mora */
  doses: number;
  por100: number | null;
  /** doses por faixa de idade, na ordem de ResumoVacinacao.faixas */
  idades: number[];
  /** [grupo de vacina, doses], da mais aplicada para a menos ("Outras vacinas" no fim) */
  vacinas: [string, number][];
};
/** Série mensal: [mês AAAA-MM, doses] */
export type BlocoVacinacao = LinhaVacinacao & { serie: [string, number][] };
export type ResumoVacinacao = {
  fonte: string;
  de: string;
  ate: string;
  meses: number;
  faixas: string[];
  brasil: BlocoVacinacao;
  ufs: Record<string, BlocoVacinacao>;
};
export type VacinacaoUf = { uf: string; de: string; ate: string; municipios: LinhaVacinacao[] };
export const lerVacinacao = () => ler<ResumoVacinacao>("vacinacao/resumo.json").catch(() => null);

// ---- Índice de Progresso Social (IPS Brasil) ----
export type ComponenteIps = { chave: string; nome: string; indicadores: string[] };
export type DimensaoIps = { chave: string; nome: string; componentes: ComponenteIps[] };
/** Notas de 0 a 100 (maior = melhor). d = 3 dimensões e c = 12 componentes, na ordem de ResumoIps.estrutura. */
export type LinhaIps = { codigo?: string; nome?: string; ips: number | null; d: (number | null)[]; c: (number | null)[] };
/** Estado e Brasil: média simples das notas dos municípios */
export type BlocoIps = LinhaIps & { municipios: number };
export type ResumoIps = {
  fonte: string;
  edicao: number;
  estrutura: DimensaoIps[];
  brasil: BlocoIps;
  ufs: Record<string, BlocoIps>;
};
/** Municípios em ordem alfabética (nunca pela nota) */
export type IpsUf = { uf: string; edicao: number; municipios: LinhaIps[] };
export const lerIps = () => ler<ResumoIps>("ips/resumo.json").catch(() => null);

// ---- Transporte público (IPCA + tarifa zero) ----
/** Variação (%) de um item do IPCA: desde jan/2020, em 12 meses, no ano e no último mês */
export type VariacaoPassagem = { desde_2020: number | null; m12: number | null; ano: number | null; mes: number | null };
export type LocalPassagem = {
  /** "BR" ou código do IBGE da área pesquisada */
  id: string;
  nome: string;
  uf: string | null;
  itens: Record<string, VariacaoPassagem>;
  /** [AAAAMM, índice do ônibus urbano, índice da inflação geral], dez/2019 = 100 */
  indice: [string, number | null, number | null][];
  /** meses em que o ônibus urbano subiu 3% ou mais: [AAAAMM, %] */
  altas: [string, number][];
};
export type CidadeTarifaZero = {
  codigo: string;
  nome: string;
  uf: string;
  populacao: number | null;
  inicio: number | null;
  tipo: string | null;
};
export type ResumoTransportePublico = {
  baixado_em: string;
  passagem: {
    fonte: string;
    inicio: string;
    fim: string;
    itens: { chave: string; nome: string }[];
    locais: LocalPassagem[];
  };
  tarifa_zero: { fonte: string; link: string; cidades: CidadeTarifaZero[] };
};
export const lerTransportePublico = () =>
  ler<ResumoTransportePublico>("transporte-publico/resumo.json").catch(() => null);

// ---- Brasil no mundo (Banco Mundial) ----
export type IndicadorMundo = {
  chave: string;
  codigo: string;
  nome: string;
  /** pessoas, pct, anos, por_mil, filhos, usd, usd_ppc, t, km2 */
  unidade: string;
  rotulo: string;
  casas: number;
  grupo: string;
  /** razao: compara dividindo pelo Brasil; diferenca: subtrai */
  tipo: "razao" | "diferenca";
  explica: string;
};
/** [ano, valor] do dado mais recente de cada indicador */
export type ValoresMundo = Record<string, [number, number]>;
/** Países em ordem alfabética (nunca pelo valor), sem o Brasil */
export type PaisMundo = { iso3: string; nome: string; v: ValoresMundo };
export type ResumoMundo = {
  fonte: string;
  atualizado: string | null;
  baixado_em: string;
  ano_inicio: number;
  padrao: string;
  indicadores: IndicadorMundo[];
  brasil: ValoresMundo;
  mundo: ValoresMundo;
  america_latina: ValoresMundo;
  paises: PaisMundo[];
};
/** Série anual de cada indicador: s[chave] = [[ano, valor], ...] */
export type SerieMundo = { iso3: string; nome: string; s: Record<string, [number, number][]> };
export const lerMundo = () => ler<ResumoMundo>("mundo/resumo.json").catch(() => null);

// ---- Frota de veículos (Senatran) ----
export type LinhaFrota = {
  codigo?: string;
  nome?: string;
  total: number;
  automoveis: number;
  motos: number;
  caminhonetes: number;
  caminhoes: number;
  onibus: number;
  eletricos: number | null;
  por_mil: number | null;
  carros_por_mil: number | null;
  ha_um_ano: number | null;
  /** [ano, veículos em dezembro] */
  anual: [number, number][];
};
export type ResumoFrota = { fonte: string; mes: string; brasil: LinhaFrota; ufs: Record<string, LinhaFrota> };
export type FrotaUf = { uf: string; mes: string; municipios: LinhaFrota[] };
export const lerFrota = () => ler<ResumoFrota>("frota/resumo.json").catch(() => null);

// ---- Aposentadorias e INSS (benefícios emitidos no mês) ----
// grupos: [nome, quantidade, valor no mês em R$]
export type LinhaInss = {
  codigo?: string;
  nome?: string;
  beneficios: number;
  valor: number;
  por100: number | null;
  valor_por_morador: number | null;
  medio: number | null;
  aposentadorias: number;
  bpc: number;
  grupos: [string, number, number][];
};
export type ResumoInss = {
  fonte: string;
  mes: string;
  base: "residencia" | "pagamento";
  grupos: string[];
  brasil: LinhaInss;
  ufs: Record<string, LinhaInss>;
};
export type InssUf = { uf: string; mes: string; municipios: LinhaInss[] };
export const lerInss = () => ler<ResumoInss>("inss/resumo.json").catch(() => null);

// ---- Assistência social: CRAS, CREAS e Centros POP (Censo SUAS / CadSUAS) ----
export type TipoSuas = "cras" | "creas" | "centro_pop";
export type UnidadeSuas = {
  nome: string;
  tipo: TipoSuas;
  endereco: string;
  bairro: string;
  referencia: string | null; // ponto de referência
  cep: string | null;
  telefone: string | null;
  email: string | null;
  horario: string | null; // "5 dias por semana, 8 horas por dia"
  lat: number | null;
  lon: number | null;
  // CRAS
  cadunico?: boolean; // encaminha para o Cadastro Único
  beneficios?: string[]; // benefícios eventuais que diz conceder ou entregar
  familias?: number | null; // capacidade: famílias referenciadas
  // CREAS
  regional?: boolean;
  medidas_socioeducativas?: boolean;
  // Centro POP
  refeicao?: boolean;
  banho?: boolean;
  /** Equipe informada no Censo SUAS (CRAS e CREAS) e se tem a equipe mínima de nível superior da NOB-RH/SUAS. */
  equipe?: EquipeSuas | null;
};
export type EquipeSuas = {
  pessoas: number;
  coordenador: boolean;
  superior: number; // técnicos de nível superior (sem contar a coordenação)
  assistentes_sociais: number;
  psicologos: number;
  advogados?: number; // CREAS
  ref: { superior?: number; assistentes_sociais: number; psicologos: number; advogados?: number };
  minima: boolean;
};
/** Referência de quantidade para o porte da cidade (CRAS: Res. CIT 4/2005; CREAS: Res. CIT 9/2011). */
export type RefSuas = { cras: number; creas: number };
export type MunicipioSuas = {
  codigo: string;
  nome: string;
  pop: number | null;
  contagem: Partial<Record<TipoSuas, number>>;
  por_100mil?: Partial<Record<TipoSuas, number>>;
  porte?: string;
  ref?: RefSuas;
  capacidade_cras?: number; // famílias que os CRAS da cidade dizem poder referenciar
  equipe_minima?: Partial<Record<"cras" | "creas", [number, number]>>; // [com a equipe mínima, com equipe informada]
};
export type SuasUf = { uf: string; ano: number; baixado_em: string; municipios: MunicipioSuas[] };
export type CidadeSuas = {
  codigo: string;
  nome: string;
  uf: string;
  ano: number;
  pop?: number | null;
  porte?: string;
  ref?: RefSuas;
  capacidade_cras?: number;
  unidades: UnidadeSuas[];
};
export type BlocoSuas = Record<TipoSuas, number> & {
  pop: number | null;
  por_100mil: Record<TipoSuas, number> | null;
  municipios: number;
  municipios_com: Record<TipoSuas, number>;
  cras_no_minimo_pct: number | null; // % das cidades com o mínimo de CRAS para o porte
  creas_acima_20mil_pct: number | null; // % das cidades com mais de 20 mil moradores que têm CREAS
  cras_equipe_pct?: number | null; // % dos CRAS com a equipe mínima da NOB-RH/SUAS
  creas_equipe_pct?: number | null; // % dos CREAS com a equipe mínima da NOB-RH/SUAS
};
export type ResumoSuas = { fonte: string; ano: number; baixado_em: string; brasil: BlocoSuas; ufs: Record<string, BlocoSuas> };
/** Volta null enquanto o Censo SUAS ainda não foi baixado (o coletor roda à mão, uma vez por ano). */
export const lerResumoSuas = () => ler<ResumoSuas>("suas/resumo.json").catch(() => null);

// ---- Renda e desigualdade (Censo 2022 por município + PNAD Contínua anual) ----
export type CorRenda = "branca" | "preta" | "parda" | "amarela" | "indigena";
/** Censo 2022 (R$ de jul/2022): renda por pessoa média e mediana, % até 1/4 de salário mínimo (com quem não tem
 * renda), Gini (só Brasil e estados) e renda média por cor ou raça. */
export type LinhaRenda = {
  codigo?: string;
  nome?: string;
  pop?: number;
  rdpc?: number;
  mediana?: number;
  quarto?: number;
  gini?: number;
  cor?: Partial<Record<CorRenda, number>>;
};
/** PNAD Contínua: [ano, Gini, renda por pessoa (R$ do último ano), razão 10% com mais / 40% com menos renda] */
export type PontoPnad = [number, number | null, number | null, number | null];
export type BlocoRenda = {
  censo: LinhaRenda;
  pnad?: { ano: number; gini: number | null; rdpc: number | null; razao: number | null };
  serie?: PontoPnad[];
};
export type ResumoRenda = {
  fonte_censo: string;
  fonte_pnad: string;
  censo_ano: number;
  salario_minimo: number;
  pnad_inicio: number;
  pnad_ano: number;
  brasil: BlocoRenda;
  ufs: Record<string, BlocoRenda>;
};
/** Municípios em ordem alfabética (nunca pela renda) */
export type RendaUf = { uf: string; ano: number; municipios: LinhaRenda[] };
/** Volta null enquanto o coletor (manual) não rodou. */
export const lerRenda = () => ler<ResumoRenda>("desigualdade/resumo.json").catch(() => null);

// ---- Economia da cidade (PIB dos Municípios, IBGE; bloco da página Renda e desigualdade) ----
export type SetorPib = "agro" | "industria" | "servicos" | "adm";
/** pib em mil reais; pc = PIB per capita em reais por ano; setores = % do valor adicionado (ano_setores) */
export type LinhaPib = {
  codigo?: string;
  nome?: string;
  pib?: number;
  pop?: number;
  pc?: number;
  setores?: Record<SetorPib, number>;
};
export type ResumoPib = {
  fonte: string;
  ano: number;
  ano_setores: number | null;
  pop_fonte: string;
  brasil: LinhaPib;
  ufs: Record<string, LinhaPib>;
};
/** Municípios em ordem alfabética (nunca pelo PIB) */
export type PibUf = { uf: string; ano: number; ano_setores: number | null; municipios: LinhaPib[] };
/** Volta null enquanto o coletor (manual) não rodou. */
export const lerPib = () => ler<ResumoPib>("pib/resumo.json").catch(() => null);
