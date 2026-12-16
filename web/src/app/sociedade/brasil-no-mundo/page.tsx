import type { Metadata } from "next";
import { ExternalLink } from "lucide-react";
import { BotaoRelatorio } from "@/components/BotaoRelatorio";
import { ComoCalculamos } from "@/components/ComoCalculamos";
import { PainelMundo } from "@/components/mundo/PainelMundo";
import { CALCULOS } from "@/lib/calculos";
import { lerMundo } from "@/lib/dados";
import { dataBR } from "@/lib/formato";

export const metadata: Metadata = {
  title: "Brasil no mundo: PIB, população e qualidade de vida comparados com outros países",
  description:
    "Compare o Brasil com qualquer país e com a média do mundo: população, PIB, PIB por pessoa, inflação, desemprego, expectativa de vida, internet, florestas e energia renovável, com dados do Banco Mundial.",
};

export default async function PaginaMundo() {
  const resumo = await lerMundo();

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      <header className="mb-6">
        <p className="text-sm font-semibold uppercase tracking-wider text-marca-700">Sociedade</p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight">Brasil no mundo</h1>
        <p className="mt-3 max-w-3xl text-lg text-suave">
          Como o Brasil se compara com outros países e com o mundo em números: quantas pessoas, o
          tamanho da economia, preços, emprego, saúde, internet e meio ambiente. Escolha um país para
          ver lado a lado.
        </p>
        {resumo?.atualizado && (
          <p className="mt-2 text-sm text-suave">Dados do Banco Mundial atualizados em {dataBR(resumo.atualizado)}.</p>
        )}
        <BotaoRelatorio />
      </header>

      {resumo ? (
        <PainelMundo resumo={resumo} />
      ) : (
        <p className="rounded-2xl border border-borda bg-white p-6 text-lg">
          Os dados desta página estão sendo preparados.
        </p>
      )}

      <section className="mt-6 grid gap-6 lg:grid-cols-2">
        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">De onde vêm os números</h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-base">
            <li>
              Dos Indicadores de Desenvolvimento Mundial do Banco Mundial, que reúnem dados dos
              institutos de estatística de cada país (no Brasil, o IBGE) e de órgãos internacionais
              como a ONU, a OIT e a Organização Mundial da Saúde.
            </li>
            <li>
              Usamos as mesmas contas para todos os países, por isso alguns números podem ser um pouco
              diferentes dos oficiais do Brasil (o desemprego, por exemplo, é estimado pela OIT).
            </li>
          </ul>
          <a
            href="https://data.worldbank.org"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 inline-flex items-center gap-2 font-semibold text-marca-700 hover:underline"
          >
            Dados do Banco Mundial <ExternalLink size={18} aria-hidden="true" />
          </a>
        </article>
        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">O que os números não mostram</h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-base">
            <li>
              Cada país publica num ritmo: o dado mais recente de um pode ser de um ano e o de outro,
              de dois ou três anos antes. O ano aparece ao lado de cada número.
            </li>
            <li>
              Médias de país inteiro escondem diferenças dentro dele: entre estados, cidades e
              pessoas. PIB por pessoa não é salário nem renda de cada um.
            </li>
            <li>
              Aqui não há ranking nem classificação de países: cada país aparece em ordem alfabética,
              comparado com o Brasil e com o mundo, só em números.
            </li>
          </ul>
        </article>
      </section>

      <ComoCalculamos {...CALCULOS.mundo} />
    </div>
  );
}
