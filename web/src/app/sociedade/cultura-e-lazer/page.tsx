import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { BotaoRelatorio } from "@/components/BotaoRelatorio";
import { ComoCalculamos } from "@/components/ComoCalculamos";
import { PainelCultura } from "@/components/cultura/PainelCultura";
import { CALCULOS } from "@/lib/calculos";
import { lerCultura } from "@/lib/dados";

export const metadata: Metadata = {
  title: "Cultura e lazer: cinemas, museus, teatros e bibliotecas no seu município",
  description:
    "Quantas salas de cinema existem no seu estado e município, quantas cidades têm cinema, e se a sua cidade tem museu, teatro, biblioteca pública, centro cultural e estádio, com dados da ANCINE e do IBGE.",
};

export default async function PaginaCultura() {
  const resumo = await lerCultura();

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      <header className="mb-6">
        <p className="text-sm font-semibold uppercase tracking-wider text-marca-700">Sociedade</p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight">Cultura e lazer</h1>
        <p className="mt-3 max-w-3xl text-lg text-suave">
          Onde tem cinema, e se a sua cidade tem museu, teatro, biblioteca pública, centro cultural e estádio.
        </p>
        <BotaoRelatorio />
      </header>

      {resumo ? (
        <PainelCultura resumo={resumo} />
      ) : (
        <p className="rounded-2xl border border-borda bg-white p-6 text-lg">Os dados desta página estão sendo preparados.</p>
      )}

      <section className="mt-6 grid gap-6 lg:grid-cols-2">
        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">O que estes números mostram</h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-base">
            <li>
              Os cinemas vêm do registro da ANCINE e estão atualizados. Contam só as salas em funcionamento.
            </li>
            <li>
              Museu, teatro, biblioteca e os outros lugares são o que a prefeitura declarou ao IBGE em 2021. Algo pode
              ter aberto ou fechado depois.
            </li>
            <li>
              Quanto cada prefeitura gasta com cultura e com esporte e lazer está na página{" "}
              <Link href="/sociedade/dinheiro-publico/" className="font-semibold text-marca-700 hover:underline">
                Dinheiro público
              </Link>
              .
            </li>
          </ul>
        </article>
        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">Sobre os dados</h2>
          <div className="mt-4 space-y-3 text-base">
            <p>
              <strong>ANCINE</strong>, a Agência Nacional do Cinema, registra todas as salas de cinema comerciais do
              país.
            </p>
            <p>
              <strong>MUNIC</strong>, a Pesquisa de Informações Básicas Municipais do IBGE, pergunta a cada prefeitura o
              que existe no município.
            </p>
          </div>
          <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2">
            <a
              href="https://dados.gov.br/dados/busca?termo=salas%20de%20exibi%C3%A7%C3%A3o"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 font-semibold text-marca-700 hover:underline"
            >
              Salas de cinema (ANCINE) <ExternalLink size={18} aria-hidden="true" />
            </a>
            <a
              href="https://www.ibge.gov.br/estatisticas/sociais/saude/10586-pesquisa-de-informacoes-basicas-municipais.html"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 font-semibold text-marca-700 hover:underline"
            >
              MUNIC (IBGE) <ExternalLink size={18} aria-hidden="true" />
            </a>
          </div>
        </article>
      </section>

      <ComoCalculamos {...CALCULOS.cultura} />
    </div>
  );
}
