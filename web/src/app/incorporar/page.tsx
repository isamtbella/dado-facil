import type { Metadata } from "next";
import { Suspense } from "react";
import { QuadroIncorporado } from "@/components/cidade/QuadroIncorporado";

export const metadata: Metadata = {
  title: "Dado Fácil incorporado",
  robots: { index: false, follow: true },
};

/** Versão enxuta da página da cidade, para colar em outros sites (iframe). Sem menu e sem rodapé. */
export default function PaginaIncorporar() {
  return (
    <div className="modo-incorporar px-3 py-3">
      <Suspense fallback={null}>
        <QuadroIncorporado />
      </Suspense>
    </div>
  );
}
