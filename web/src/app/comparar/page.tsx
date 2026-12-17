import type { Metadata } from "next";
import Link from "next/link";
import { PainelComparar } from "@/components/comparar/PainelComparar";
import { lerComparacao } from "@/lib/dados";

export const metadata: Metadata = {
  title: "Compare estados: gasolina, dengue, desmatamento, emprego e mais",
  description:
    "Escolha dois estados e compare, tema por tema, a posição de cada um entre os 27: preço da gasolina, conta de luz, dengue, desmatamento, saneamento, mortes nas rodovias e mais.",
};

export default async function PaginaComparar() {
  const dados = await lerComparacao();

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      <header className="mb-6">
        <h1 className="text-4xl font-bold tracking-tight">Compare estados</h1>
        <p className="mt-3 max-w-3xl text-lg text-suave">
          Escolha dois estados e veja, tema por tema, onde cada um fica entre os
          27. Os dados são os mesmos das páginas de cada tema.
        </p>
        <Link
          href="/comparar/cidades/"
          className="mt-4 inline-flex items-center gap-2 rounded-lg border border-marca-700 bg-white px-4 py-2 text-base font-semibold text-marca-800 no-underline hover:bg-marca-50"
        >
          Comparar duas cidades →
        </Link>
      </header>

      {dados ? (
        <PainelComparar dados={dados} />
      ) : (
        <p className="rounded-2xl border border-borda bg-white p-6 text-lg">
          A comparação está sendo preparada.
        </p>
      )}

      <section className="mt-6 rounded-2xl border border-borda bg-white p-6 sm:p-7">
        <h2 className="text-2xl font-semibold">Como ler</h2>
        <ul className="mt-4 list-disc space-y-2 pl-5 text-base">
          <li>
            A posição diz em que lugar o estado fica no tema, do 1º ao último,
            sempre no sentido escrito ao lado (por exemplo, &ldquo;mais
            cara&rdquo;). Ficar em 1º não quer dizer melhor nem pior: depende do
            tema.
          </li>
          <li>
            Dengue, qualidade do ar, temperatura e voos usam só a capital de
            cada estado, porque é onde há dado para todos.
          </li>
          <li>
            Moradores são os do Censo 2022, do IBGE. A área de cada estado é a
            oficial do IBGE.
          </li>
        </ul>
      </section>
    </div>
  );
}
