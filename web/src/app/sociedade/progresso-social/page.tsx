import type { Metadata } from "next";
import { ExternalLink } from "lucide-react";
import { BotaoRelatorio } from "@/components/BotaoRelatorio";
import { ComoCalculamos } from "@/components/ComoCalculamos";
import { PainelIps } from "@/components/ips/PainelIps";
import { CALCULOS } from "@/lib/calculos";
import { lerIps } from "@/lib/dados";

export const metadata: Metadata = {
  title: "Índice de Progresso Social (IPS) do seu município",
  description:
    "A nota do seu município e do seu estado no Índice de Progresso Social (IPS Brasil): saúde, saneamento, moradia, segurança, educação, internet, meio ambiente, direitos e inclusão, de 0 a 100, comparada com a média do estado e do Brasil.",
};

export default async function PaginaIps() {
  const resumo = await lerIps();

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      <header className="mb-6">
        <p className="text-sm font-semibold uppercase tracking-wider text-marca-700">Sociedade</p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight">Progresso social (IPS)</h1>
        <p className="mt-3 max-w-3xl text-lg text-suave">
          Como vai a qualidade de vida no seu município, em notas de 0 a 100: saúde, água e esgoto,
          moradia, segurança, escola, internet, meio ambiente, direitos e inclusão. Cada lugar é
          comparado com a média do estado e do Brasil.
        </p>
        <BotaoRelatorio />
      </header>

      {resumo ? (
        <PainelIps resumo={resumo} />
      ) : (
        <p className="rounded-2xl border border-borda bg-white p-6 text-lg">
          Os dados desta página estão sendo preparados.
        </p>
      )}

      <section className="mt-6 grid gap-6 lg:grid-cols-2">
        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">O que é o IPS</h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-base">
            <li>
              Mede resultados na vida das pessoas (por exemplo, quantas casas têm esgoto adequado ou
              quantos jovens abandonam a escola), e não quanto dinheiro foi gasto.
            </li>
            <li>
              Junta 57 indicadores públicos em 12 componentes, que formam 3 dimensões: Necessidades
              Humanas Básicas, Fundamentos do Bem-estar e Oportunidades.
            </li>
            <li>Não usa renda nem PIB: a ideia é olhar o que o crescimento econômico entrega.</li>
          </ul>
          <a
            href="https://ipsbrasil.org.br/conheca/metodologia"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 inline-flex items-center gap-2 font-semibold text-marca-700 hover:underline"
          >
            Metodologia do IPS Brasil <ExternalLink size={18} aria-hidden="true" />
          </a>
        </article>
        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">O que os números não mostram</h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-base">
            <li>
              Os indicadores são de anos diferentes (os mais recentes publicados para todos os
              municípios), então a nota não é uma foto de um único ano.
            </li>
            <li>
              As edições de 2024, 2025 e 2026 mudaram indicadores e contas e não são estritamente
              comparáveis. Por isso mostramos só a edição mais recente.
            </li>
            <li>
              Aqui não há ranking: cada município aparece comparado com a média do seu estado e do
              Brasil. A média do estado é a média simples dos municípios, não a nota oficial do
              estado no relatório do IPS.
            </li>
          </ul>
          <a
            href="https://ipsbrasil.org.br/explore/data"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 inline-flex items-center gap-2 font-semibold text-marca-700 hover:underline"
          >
            Indicadores de cada município no site do IPS <ExternalLink size={18} aria-hidden="true" />
          </a>
        </article>
      </section>

      <ComoCalculamos {...CALCULOS.ips} />
    </div>
  );
}
