import type { Metadata } from "next";
import { ExternalLink } from "lucide-react";
import { BotaoRelatorio } from "@/components/BotaoRelatorio";
import { ComoCalculamos } from "@/components/ComoCalculamos";
import { PainelDesmatamento } from "@/components/desmatamento/PainelDesmatamento";
import { CALCULOS } from "@/lib/calculos";
import { lerResumoDesmatamento } from "@/lib/dados";

export const metadata: Metadata = {
  title:
    "Desmatamento no seu estado e município: taxa oficial e avisos do INPE",
  description:
    "A taxa anual de desmatamento (PRODES), a área desmatada mapeada em cada bioma e município e os avisos mensais do DETER, do INPE, explicados.",
};

export default async function PaginaDesmatamento() {
  const resumo = await lerResumoDesmatamento();

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      <header className="mb-6">
        <p className="text-sm font-semibold uppercase tracking-wider text-marca-700">
          Meio ambiente
        </p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight">Desmatamento</h1>
        <p className="mt-3 max-w-3xl text-lg text-suave">
          Quanto foi desmatado no seu estado e nos municípios, ano a ano, e o
          que os avisos mais recentes mostram, com os dados do INPE.
        </p>
        <BotaoRelatorio />
      </header>

      {resumo ? (
        <PainelDesmatamento resumo={resumo} />
      ) : (
        <p className="rounded-2xl border border-borda bg-white p-6 text-lg">
          Os dados desta página estão sendo preparados.
        </p>
      )}

      <section className="mt-6 grid gap-6 lg:grid-cols-2">
        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">
            PRODES e DETER: por que os números são diferentes
          </h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-base">
            <li>
              <strong>PRODES</strong> é o mapeamento anual, com imagens de
              satélite mais detalhadas. Dele sai a <strong>taxa oficial</strong>{" "}
              de desmatamento, que considera o ano de agosto a julho. Na
              Amazônia Legal, a taxa corrige as áreas que ficaram cobertas por
              nuvem; por isso é um pouco maior que a área mapeada.
            </li>
            <li>
              <strong>DETER</strong> são <strong>avisos</strong> quase em tempo
              real, feitos para orientar a fiscalização. Usam imagens menos
              detalhadas e não pegam áreas pequenas: servem para ver a tendência
              do ano, não substituem a taxa.
            </li>
            <li>
              O último ano do PRODES é uma <strong>estimativa</strong>{" "}
              divulgada no fim do ano; o número final sai no ano seguinte.
            </li>
          </ul>
        </article>

        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">Sobre os dados</h2>
          <div className="mt-4 space-y-3 text-base">
            <p>
              Os dados são do <strong>INPE</strong> (Instituto Nacional de
              Pesquisas Espaciais), publicados na plataforma TerraBrasilis. A
              taxa anual por estado existe para a Amazônia Legal; para o
              Cerrado, a Caatinga, a Mata Atlântica, o Pampa e o Pantanal
              aparece a área desmatada mapeada.
            </p>
            <p>
              Nos avisos do DETER entram as classes de desmatamento (corte raso,
              com vegetação e mineração). Degradação e cicatriz de queimada
              ficam de fora; as queimadas estão na página de queimadas.
            </p>
          </div>
          <a
            href="https://terrabrasilis.dpi.inpe.br/"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 inline-flex items-center gap-2 font-semibold text-marca-700 hover:underline"
          >
            TerraBrasilis (INPE) <ExternalLink size={18} aria-hidden="true" />
          </a>
        </article>
      </section>

      <ComoCalculamos {...CALCULOS.desmatamento} />
    </div>
  );
}
