import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ExternalLink, FlaskConical } from "lucide-react";
import { AvisoAmostra } from "@/components/AvisoAmostra";
import { PainelCombustiveis } from "@/components/combustiveis/PainelCombustiveis";
import { lerResumoCombustiveis } from "@/lib/dados";
import { BotaoRelatorio } from "@/components/BotaoRelatorio";
import { ComoCalculamos } from "@/components/ComoCalculamos";
import { CALCULOS } from "@/lib/calculos";

export const metadata: Metadata = {
  title: "Preço dos combustíveis e do gás",
  description: "Preço médio da gasolina, etanol, diesel e gás de cozinha por cidade, com dados da ANP.",
};

export default async function PaginaCombustiveis() {
  const resumo = await lerResumoCombustiveis();

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      {resumo.amostra && <AvisoAmostra />}
      <header className="mb-6">
        <p className="text-sm font-semibold uppercase tracking-wider text-marca-700">Combustíveis e gás</p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight">Preço dos combustíveis e do gás</h1>
        <p className="mt-3 max-w-3xl text-lg text-suave">
          Quanto custam gasolina, etanol, diesel e o botijão de gás na sua cidade, se estão subindo ou caindo, e
          se compensa abastecer com etanol.
        </p>
        <BotaoRelatorio />
      </header>

      <Link
        href="/laboratorio/gasolina/"
        className="mb-6 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border border-dashed border-marca-600 bg-white p-4 no-underline hover:bg-marca-50 print:hidden"
      >
        <FlaskConical size={22} className="text-marca-700" aria-hidden="true" />
        <span className="font-semibold text-marca-800">A gasolina vai subir?</span>
        <span className="text-suave">Veja a tendência das próximas 4 semanas no Laboratório.</span>
        <ArrowRight size={18} className="ml-auto text-marca-700" aria-hidden="true" />
      </Link>

      <PainelCombustiveis resumo={resumo} />

      <section className="mt-6 grid gap-6 lg:grid-cols-2">
        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">Dicas</h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-base">
            <li>O preço muda de um posto para outro na mesma cidade: vale comparar antes de abastecer.</li>
            <li>Desconfie de preço muito abaixo da média e peça sempre a nota fiscal.</li>
            <li>
              Problemas com combustível ou com o botijão de gás podem ser denunciados à ANP pelo telefone 0800 970
              0267 (ligação gratuita), pelo aplicativo ANP com Vc – Postos ou no Procon da sua cidade.
            </li>
          </ul>
        </article>

        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">Sobre os dados</h2>
          <div className="mt-4 space-y-3 text-base">
            <p>
              Os dados são do <strong>Levantamento de Preços de Combustíveis da ANP</strong> (Agência Nacional do
              Petróleo), que pesquisa toda semana postos e revendas de gás em centenas de cidades.
            </p>
            <p>
              O preço da cidade é a média do que foi pesquisado no mês. Estado e Brasil são médias das cidades,
              pesando mais as que tiveram mais postos pesquisados.
            </p>
            <p>A ANP publica os dados de cada mês algumas semanas depois do fim dele.</p>
          </div>
          <a
            href="https://www.gov.br/anp/pt-br/centrais-de-conteudo/dados-abertos/serie-historica-de-precos-de-combustiveis"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 inline-flex items-center gap-2 font-semibold text-marca-700 hover:underline"
          >
            Dados da ANP <ExternalLink size={18} aria-hidden="true" />
          </a>
        </article>
      </section>

      <ComoCalculamos {...CALCULOS.combustiveis} />
    </div>
  );
}
