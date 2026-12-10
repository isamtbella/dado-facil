"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, FlaskConical } from "lucide-react";
import { useUfPreferida } from "@/lib/estado";
import type { LinhaLab } from "@/lib/resumoLab";

/** Estimativas do Laboratório para o estado escolhido, separadas dos dados oficiais (borda tracejada). */
export function ResumoLaboratorio({
  brasil,
  porUf,
  nomesUf,
}: {
  brasil: LinhaLab[];
  porUf: Record<string, LinhaLab[]>;
  nomesUf: Record<string, string>;
}) {
  const [uf, setUf] = useState<string | null>(null);
  useUfPreferida((u) => setUf(u || null));
  const linhas = (uf && porUf[uf]?.length ? porUf[uf] : brasil).slice(0, 4);
  if (!linhas.length) return null;

  return (
    <section
      aria-labelledby="lab-resumo"
      className="mt-8 rounded-2xl border-2 border-dashed border-marca-600 bg-white p-6"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2
          id="lab-resumo"
          className="flex flex-wrap items-center gap-x-2 gap-y-1 text-lg font-semibold text-marca-800"
        >
          <FlaskConical size={20} aria-hidden="true" />
          Laboratório{uf && nomesUf[uf] ? ` para ${nomesUf[uf]}` : ""}
          <span className="rounded-full bg-marca-50 px-2 py-0.5 text-xs font-bold uppercase tracking-wider text-marca-700">
            experimental
          </span>
        </h2>
        <span className="text-sm text-suave">
          Estimativas feitas aqui, não dados oficiais
        </span>
      </div>
      <ul className="mt-4 divide-y divide-borda">
        {linhas.map((l) => (
          <li key={l.href}>
            <Link
              href={l.href}
              className="group flex items-center gap-3 py-3 no-underline"
            >
              <span className="flex min-w-0 flex-col sm:flex-row sm:items-center sm:gap-3">
                <span className="shrink-0 text-sm font-medium text-suave sm:w-44">
                  {l.tema}
                </span>
                <span className="text-base text-texto">{l.texto}</span>
              </span>
              <ArrowRight
                size={18}
                className="ml-auto shrink-0 text-marca-700 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
