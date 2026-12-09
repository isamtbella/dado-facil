// Funções da Farmácia Popular que rodam também no navegador (sem ler arquivos do disco)
import { dataBR } from "@/lib/formato";

/** "lista de 30/11/2026" ou, sem a data do ministério, "lista baixada em 08/12/2026" */
export const rotuloListaFarmacia = (r: { data_lista: string | null; baixada_em: string }) =>
  r.data_lista ? `lista de ${dataBR(r.data_lista)}` : `lista baixada em ${dataBR(r.baixada_em)}`;
