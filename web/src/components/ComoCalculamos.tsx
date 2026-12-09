import type { ReactNode } from "react";
import { Calculator } from "lucide-react";

export type Calculo = { titulo: string; texto: ReactNode };

/** Bloco que abre e fecha no fim de cada página: de onde vem cada número e qual é a conta. */
export function ComoCalculamos({ itens, fonte }: { itens: Calculo[]; fonte: ReactNode }) {
  return (
    <details id="como-calculamos" data-imprimir className="mt-6 scroll-mt-6 rounded-2xl border border-borda bg-white p-6 sm:p-7">
      <summary className="flex cursor-pointer items-center gap-2 text-xl font-semibold text-marca-700">
        <Calculator size={22} aria-hidden="true" />
        Como calculamos
      </summary>
      <p className="mt-4 text-base">
        <strong>Fonte:</strong> {fonte}
      </p>
      <dl className="mt-4 space-y-4 text-base">
        {itens.map((i) => (
          <div key={i.titulo}>
            <dt className="font-semibold">{i.titulo}</dt>
            <dd className="mt-1">{i.texto}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-5 text-left text-sm text-suave">
        As contas são feitas por programa, a partir dos arquivos oficiais. Nenhum número é digitado à mão, exceto onde
        estiver indicado.
      </p>
    </details>
  );
}
