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
  modulos: { arboviroses: { semana_epidemiologica: number; inicio_semana: string } };
};

export const lerSituacao = () => ler<Situacao>("arboviroses/situacao.json");
export const lerSeries = () => ler<Series>("arboviroses/series.json");
export const lerNiveis = () => ler<Nivel[]>("arboviroses/niveis.json");
export const lerMetadados = () => ler<Metadados>("metadados.json");
