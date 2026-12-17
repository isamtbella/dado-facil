// Réguas oficiais para dizer se um número está abaixo, dentro ou acima do esperado.
// Leitos: Portaria GM/MS 1.101/2002 (revogada; hoje só referência). UTI: mesma portaria, ainda usada pela AMIB.
// Saneamento: Marco Legal do Saneamento (Lei 14.026/2020), metas para 31/12/2033.
export const REF_LEITOS_POR_MIL = { min: 2.5, max: 3 } as const;
export const REF_UTI_POR_10MIL = { min: 1, max: 3 } as const;
export const META_AGUA_2033 = 99;
export const META_ESGOTO_2033 = 90;

export function frenteFaixa(valor: number | null | undefined, faixa: { min: number; max: number }): string {
  if (valor == null) return "";
  if (valor < faixa.min) return "abaixo da referência";
  if (valor > faixa.max) return "acima da referência";
  return "dentro da referência";
}

/** Versão curta ("acima", "dentro", "abaixo"), para quando a régua já foi dita na mesma linha. */
export function frenteCurta(valor: number | null | undefined, faixa: { min: number; max: number }): string {
  return frenteFaixa(valor, faixa).replace(" da referência", "");
}

export function faltaParaMeta(valor: number | null | undefined, meta: number): string {
  if (valor == null) return "";
  if (valor >= meta) return "já alcança a meta";
  return `faltam ${(meta - valor).toLocaleString("pt-BR", { maximumFractionDigits: 0 })} pontos`;
}
