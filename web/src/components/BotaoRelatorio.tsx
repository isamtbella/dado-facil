"use client";

import { FileDown } from "lucide-react";

/** Abre a impressão do navegador, onde dá para escolher "Salvar como PDF". */
export function BotaoRelatorio() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-lg bg-marca-700 px-4 py-2 text-base font-semibold text-white hover:bg-marca-800 print:hidden"
    >
      <FileDown size={20} aria-hidden="true" />
      Baixar relatório (PDF)
    </button>
  );
}
