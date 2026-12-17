import type { Metadata } from "next";
import { PainelMudancas } from "@/components/cidade/PainelMudancas";
import { lerMetadados } from "@/lib/dados";
import { calcularMudancas } from "@/lib/mudancas";
import { dataBR } from "@/lib/formato";

export const metadata: Metadata = {
  title: "O que mudou: seca, Bolsa Família, homicídios, frota e desmatamento nas cidades",
  description:
    "As cidades onde os números mais mudaram na última atualização: quem entrou ou saiu da seca, onde o Bolsa Família, os homicídios, a frota e o desmatamento mais subiram ou caíram, no Brasil e no seu estado.",
};

export default async function PaginaOQueMudou() {
  const [mudancas, meta] = await Promise.all([calcularMudancas(), lerMetadados()]);

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      <header className="mb-6">
        <p className="text-sm font-semibold uppercase tracking-wider text-marca-700">
          Atualizado em {dataBR(meta.atualizado_em)}
        </p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight">O que mudou</h1>
        <p className="mt-3 max-w-3xl text-lg text-suave">
          As cidades onde os números mais mudaram, comparando o dado mais recente de cada tema com o período anterior
          que a própria fonte oficial publica. Escolha o estado para ver só as cidades dele.
        </p>
      </header>

      <PainelMudancas mudancas={mudancas} />

      <section className="mt-6 rounded-2xl border border-borda bg-white p-6 sm:p-7">
        <h2 className="text-2xl font-semibold">Como ler</h2>
        <ul className="mt-4 list-disc space-y-2 pl-5 text-base">
          <li>
            Cada tema tem o seu ritmo: a seca é mensal, o Bolsa Família e a frota comparam com 12 meses antes, os
            homicídios comparam os últimos 12 meses com os 12 anteriores e o desmatamento compara anos fechados.
          </li>
          <li>
            Em cidades pequenas, poucos casos mudam muito a porcentagem. Por isso algumas listas só mostram cidades
            acima de um tamanho, indicado em cada bloco.
          </li>
          <li>Subir não quer dizer piorar, nem cair quer dizer melhorar: depende do tema.</li>
        </ul>
      </section>
    </div>
  );
}
