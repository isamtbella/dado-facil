import type { Metadata } from "next";
import { ExternalLink } from "lucide-react";
import { BotaoRelatorio } from "@/components/BotaoRelatorio";
import { ComoCalculamos } from "@/components/ComoCalculamos";
import { PainelEducacao } from "@/components/educacao/PainelEducacao";
import { CALCULOS } from "@/lib/calculos";
import { lerEducacao } from "@/lib/dados";

export const metadata: Metadata = {
  title: "Escolas no seu estado e município: alunos, IDEB e estrutura",
  description:
    "Quantas escolas e alunos existem no seu estado e no seu município, o IDEB da rede pública e o que as escolas públicas têm: internet, biblioteca, quadra, água, esgoto e acessibilidade. Dados do Inep.",
};

export default async function PaginaEducacao() {
  const resumo = await lerEducacao();

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      <header className="mb-6">
        <p className="text-sm font-semibold uppercase tracking-wider text-marca-700">
          Educação
        </p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight">Escolas</h1>
        <p className="mt-3 max-w-3xl text-lg text-suave">
          Quantas escolas e alunos existem no seu estado e no seu município, o
          IDEB da rede pública e o que as escolas públicas têm.
        </p>
        <BotaoRelatorio />
      </header>

      {resumo ? (
        <PainelEducacao resumo={resumo} />
      ) : (
        <p className="rounded-2xl border border-borda bg-white p-6 text-lg">
          Os dados desta página estão sendo preparados.
        </p>
      )}

      <section className="mt-6 grid gap-6 lg:grid-cols-2">
        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">
            O que estes números mostram
          </h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-base">
            <li>
              O <strong>IDEB</strong> sai a cada dois anos e vai de 0 a 10. Ele
              junta o desempenho nas provas do Saeb (português e matemática) com
              a taxa de aprovação.
            </li>
            <li>
              Municípios pequenos podem não ter IDEB em alguma etapa, quando
              poucos alunos fizeram a prova.
            </li>
            <li>
              A estrutura é o que a escola declara ao Censo Escolar: ter
              internet ou biblioteca não diz como ela é usada.
            </li>
            <li>Os alunos são contados onde estudam, não onde moram.</li>
          </ul>
        </article>

        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">Sobre os dados</h2>
          <div className="mt-4 space-y-3 text-base">
            <p>
              <strong>Censo Escolar</strong> e <strong>IDEB</strong>, do Inep
              (Instituto Nacional de Estudos e Pesquisas Educacionais Anísio
              Teixeira), do Ministério da Educação.
            </p>
          </div>
          <div className="mt-5 flex flex-col gap-2">
            <a
              href="https://www.gov.br/inep/pt-br/acesso-a-informacao/dados-abertos/microdados/censo-escolar"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 font-semibold text-marca-700 hover:underline"
            >
              Microdados do Censo Escolar (Inep){" "}
              <ExternalLink size={18} aria-hidden="true" />
            </a>
            <a
              href="https://www.gov.br/inep/pt-br/areas-de-atuacao/pesquisas-estatisticas-e-indicadores/ideb/resultados"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 font-semibold text-marca-700 hover:underline"
            >
              Resultados do IDEB (Inep){" "}
              <ExternalLink size={18} aria-hidden="true" />
            </a>
          </div>
        </article>
      </section>

      <ComoCalculamos {...CALCULOS.educacao} />
    </div>
  );
}
