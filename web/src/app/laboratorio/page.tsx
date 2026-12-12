import type { Metadata } from "next";
import Link from "next/link";
import { SaudeModelos } from "@/components/laboratorio/SaudeModelos";
import { lerHistoricoModelos } from "@/lib/dados";
import { EXPERIMENTOS, ehNovo } from "@/lib/laboratorio";
import { ArrowRight, FlaskConical } from "lucide-react";

export const metadata: Metadata = {
  title: "Laboratório",
  description:
    "Experimentos com modelos estatísticos a partir dos dados abertos: dengue, bandeira tarifária, focos de queimada, atraso de voo, cidades parecidas e gravidade dos acidentes, com a conta e o teste à mostra.",
};

export default async function PaginaLaboratorio() {
  const historico = await lerHistoricoModelos();
  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      <header className="mb-6">
        <p className="inline-flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-marca-700">
          <FlaskConical size={18} aria-hidden="true" />
          Laboratório · experimental
        </p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight">Laboratório</h1>
        <p className="mt-3 max-w-3xl text-lg text-suave">
          Experimentos com modelos estatísticos simples a partir dos mesmos
          dados abertos do site. Não são dados oficiais: são estimativas feitas
          aqui, sempre com a conta explicada e o teste de quanto o modelo
          acerta.
        </p>
      </header>

      <ul className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {EXPERIMENTOS.map((e) => (
          <li key={e.href}>
            <Link
              href={e.href}
              className="flex h-full flex-col rounded-2xl border border-borda bg-white p-6 no-underline hover:border-marca-600 hover:bg-marca-50"
            >
              <span className="flex items-center gap-3">
                <e.icone
                  size={24}
                  className="text-marca-700"
                  aria-hidden="true"
                />
                <span className="text-sm font-semibold uppercase tracking-wider text-suave">
                  {e.tecnica}
                </span>
                {ehNovo(e) && (
                  <span className="rounded-full bg-marca-700 px-2 py-0.5 text-xs font-bold uppercase tracking-wider text-white">
                    Novo
                  </span>
                )}
              </span>
              <span className="mt-3 text-xl font-semibold text-marca-800">
                {e.titulo}
              </span>
              <span className="mt-1 text-base text-suave">{e.pergunta}</span>
              <span className="mt-4 inline-flex items-center gap-1 font-semibold text-marca-700">
                Abrir <ArrowRight size={18} aria-hidden="true" />
              </span>
            </Link>
          </li>
        ))}
      </ul>

      {historico && <SaudeModelos historico={historico} />}
    </div>
  );
}
