import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { BotaoRelatorio } from "@/components/BotaoRelatorio";
import { ComoCalculamos } from "@/components/ComoCalculamos";
import { PainelLeitos } from "@/components/leitos/PainelLeitos";
import { CALCULOS } from "@/lib/calculos";
import { lerLeitos } from "@/lib/dados";

export const metadata: Metadata = {
  title: "Leitos de hospital e de UTI no seu estado e município",
  description:
    "Quantos leitos de internação e de UTI existem no seu estado e no seu município, quantos são do SUS, quantos por morador e como isso mudou mês a mês, com o cadastro de hospitais do Ministério da Saúde (CNES).",
};

export default async function PaginaLeitos() {
  const resumo = await lerLeitos();

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      <header className="mb-6">
        <p className="text-sm font-semibold uppercase tracking-wider text-marca-700">
          Saúde
        </p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight">
          Leitos de hospital
        </h1>
        <p className="mt-3 max-w-3xl text-lg text-suave">
          Quantos leitos de internação e de UTI existem no seu estado e no seu
          município, quantos são do SUS e como isso mudou mês a mês.
        </p>
        <BotaoRelatorio />
      </header>

      {resumo ? (
        <PainelLeitos resumo={resumo} />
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
              São os leitos que existem no cadastro dos hospitais, não os
              ocupados ou livres hoje.
            </li>
            <li>
              <strong>Do SUS</strong> são os leitos que atendem pelo SUS, em
              hospitais públicos ou conveniados. Os outros são particulares ou
              de planos de saúde.
            </li>
            <li>
              <strong>Referência:</strong> o Ministério da Saúde usava como
              régua 2,5 a 3 leitos de internação por mil moradores (Portaria
              1.101/2002). Hoje a regra calcula a necessidade de cada lugar pelas
              internações esperadas, então a régua serve para comparar, não
              como meta oficial. A OMS costuma ser citada com 3 a 5 por mil.
              Para UTI, a mesma portaria previa 1 a 3 leitos por 10 mil
              moradores, régua ainda usada pela Associação de Medicina
              Intensiva Brasileira (AMIB). No cartão Do SUS, a mesma régua é
              aplicada só aos leitos do SUS, que é o que atende quem não tem
              plano de saúde.
            </li>
            <li>
              Muita gente se interna em outra cidade: hospitais maiores costumam
              ficar nas cidades-polo e atendem a região.
            </li>
            <li>
              Para saber onde ir agora, veja a página{" "}
              <Link
                href="/saude/postos-de-saude/"
                className="font-semibold text-marca-700 hover:underline"
              >
                Unidades de saúde
              </Link>
              .
            </li>
          </ul>
        </article>

        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">Sobre os dados</h2>
          <div className="mt-4 space-y-3 text-base">
            <p>
              <strong>
                Cadastro Nacional de Estabelecimentos de Saúde (CNES)
              </strong>
              , do Ministério da Saúde, com o que cada hospital informa todo
              mês.
            </p>
            <p>Por morador, usamos a população do Censo 2022 (IBGE).</p>
          </div>
          <a
            href="https://dadosabertos.saude.gov.br/dataset/hospitais-e-leitos"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 inline-flex items-center gap-2 font-semibold text-marca-700 hover:underline"
          >
            Hospitais e Leitos (Ministério da Saúde){" "}
            <ExternalLink size={18} aria-hidden="true" />
          </a>
        </article>
      </section>

      <ComoCalculamos {...CALCULOS.leitos} />
    </div>
  );
}
