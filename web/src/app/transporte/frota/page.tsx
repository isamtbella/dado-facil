import type { Metadata } from "next";
import { ExternalLink } from "lucide-react";
import { BotaoRelatorio } from "@/components/BotaoRelatorio";
import { ComoCalculamos } from "@/components/ComoCalculamos";
import { PainelFrota } from "@/components/frota/PainelFrota";
import { CALCULOS } from "@/lib/calculos";
import { lerFrota } from "@/lib/dados";

export const metadata: Metadata = {
  title: "Frota de veículos: carros, motos e elétricos no seu município",
  description:
    "Quantos veículos estão registrados no seu estado e município, quantos são carros, motos, caminhões e ônibus, quantos são elétricos ou híbridos e como a frota cresceu, com os dados da Senatran.",
};

export default async function PaginaFrota() {
  const resumo = await lerFrota();

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      <header className="mb-6">
        <p className="text-sm font-semibold uppercase tracking-wider text-marca-700">Transporte</p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight">Frota de veículos</h1>
        <p className="mt-3 max-w-3xl text-lg text-suave">
          Quantos carros, motos, caminhões e ônibus estão registrados no seu estado e no seu
          município, quantos são elétricos ou híbridos e como a frota cresceu.
        </p>
        <BotaoRelatorio />
      </header>

      {resumo ? (
        <PainelFrota resumo={resumo} />
      ) : (
        <p className="rounded-2xl border border-borda bg-white p-6 text-lg">
          Os dados desta página estão sendo preparados.
        </p>
      )}

      <section className="mt-6 grid gap-6 lg:grid-cols-2">
        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">Para o dono do veículo</h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-base">
            <li>
              Licenciamento, IPVA e multas são consultados no site ou aplicativo do Detran do seu
              estado. A Carteira Digital de Trânsito (CDT) também mostra o documento do veículo.
            </li>
            <li>
              Vendeu o veículo? Comunique a venda ao Detran para não responder por multas e impostos
              do novo dono.
            </li>
          </ul>
        </article>
        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">O que os números não mostram</h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-base">
            <li>Quantos veículos realmente rodam: a frota inclui os parados e os que não foram baixados.</li>
            <li>Onde o veículo circula: ele conta no município do endereço do dono.</li>
          </ul>
          <a
            href="https://www.gov.br/transportes/pt-br/assuntos/transito/conteudo-Senatran/frota-de-veiculos-2026"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 inline-flex items-center gap-2 font-semibold text-marca-700 hover:underline"
          >
            Dados da Senatran <ExternalLink size={18} aria-hidden="true" />
          </a>
        </article>
      </section>

      <ComoCalculamos {...CALCULOS.frota} />
    </div>
  );
}
