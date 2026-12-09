"use client";

import { Download } from "lucide-react";
import { baixarCsv, type Coluna, montarCsv, nomeArquivo } from "@/lib/csv";

/** Botão "Baixar dados (CSV)": monta o arquivo na hora, a partir dos dados que a página já tem. */
export function BotaoBaixar<T>({
  arquivo,
  colunas,
  linhas,
  fonte,
  rotulo = "Baixar dados (CSV)",
}: {
  arquivo: string[];
  colunas: Coluna<T>[];
  linhas: T[];
  fonte: string;
  rotulo?: string;
}) {
  if (!linhas.length) return null;
  return (
    <button
      type="button"
      onClick={() =>
        baixarCsv(
          nomeArquivo("dado-facil", ...arquivo),
          montarCsv(colunas, linhas, [
            `Fonte: ${fonte}`,
            `Baixado de dado-facil.vercel.app em ${new Date().toLocaleDateString("pt-BR")}`,
          ]),
        )
      }
      className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-borda bg-white px-3 py-2 text-base font-semibold text-marca-700 hover:bg-marca-50"
    >
      <Download size={18} aria-hidden="true" />
      {rotulo}
    </button>
  );
}
