import type { ChaveBandeira } from "@/lib/dados";

export const COR_BANDEIRA: Record<ChaveBandeira, string> = {
  verde: "#16a34a",
  amarela: "#ca8a04",
  vermelha1: "#dc2626",
  vermelha2: "#991b1b",
  escassez: "#581c87",
};

export const SIGNIFICADO: Record<ChaveBandeira, string> = {
  verde: "Condições favoráveis de geração. A conta não tem acréscimo.",
  amarela: "Geração menos favorável. A conta tem um pequeno acréscimo.",
  vermelha1: "Geração mais cara, com mais termelétricas ligadas. O acréscimo na conta é maior.",
  vermelha2: "Geração ainda mais cara. É o maior acréscimo entre as bandeiras regulares.",
  escassez: "Bandeira extraordinária, criada para períodos de crise hídrica grave.",
};

export function Bandeirinha({ chave, tamanho = 14 }: { chave: ChaveBandeira | null; tamanho?: number }) {
  return (
    <span
      className="inline-block shrink-0 rounded-sm"
      style={{ width: tamanho, height: tamanho, background: chave ? COR_BANDEIRA[chave] : "#cbd5e1" }}
      aria-hidden="true"
    />
  );
}
