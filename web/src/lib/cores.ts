/**
 * Cor de texto escrita no próprio elemento (style), que acompanha a tela escura: em vez do hex direto,
 * usa a variável --t-<hex> quando a tela escura define uma versão clara dela (globals.css).
 */
export function corTexto(hex: string | undefined): string | undefined {
  return hex ? `var(--t-${hex.slice(1).toLowerCase()}, ${hex})` : undefined;
}
