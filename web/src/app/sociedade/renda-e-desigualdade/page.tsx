import type { Metadata } from "next";
import { ExternalLink } from "lucide-react";
import { BotaoRelatorio } from "@/components/BotaoRelatorio";
import { ComoCalculamos } from "@/components/ComoCalculamos";
import { PainelRenda } from "@/components/desigualdade/PainelRenda";
import { CALCULOS } from "@/lib/calculos";
import { lerPib, lerRenda } from "@/lib/dados";

export const metadata: Metadata = {
  title: "Renda e desigualdade no seu município e no seu estado",
  description:
    "Renda por pessoa (média e mediana), moradores com até 1/4 de salário mínimo, renda por cor ou raça e índice de Gini, por município (Censo 2022), a série da PNAD Contínua desde 2012 e a economia da cidade (PIB per capita e peso de cada setor), comparados com o estado e o Brasil.",
};

export default async function PaginaRenda() {
  const [resumo, pib] = await Promise.all([lerRenda(), lerPib()]);

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      <header className="mb-6">
        <p className="text-sm font-semibold uppercase tracking-wider text-marca-700">Sociedade</p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight">Renda e desigualdade</h1>
        <p className="mt-3 max-w-3xl text-lg text-suave">
          Quanto entra por pessoa nas casas do seu município, quantos moradores vivem com muito pouco e como a renda se
          divide, comparado com o estado e o Brasil. Os números são do IBGE.
        </p>
        <BotaoRelatorio />
      </header>

      {resumo ? (
        <PainelRenda resumo={resumo} pib={pib} />
      ) : (
        <p className="rounded-2xl border border-borda bg-white p-6 text-lg">Os dados desta página estão sendo preparados.</p>
      )}

      <section className="mt-6 grid gap-6 lg:grid-cols-2">
        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">Como ler</h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-base">
            <li>
              <strong>Renda por pessoa</strong>: tudo o que os moradores da casa recebem no mês (trabalho, aposentadoria,
              pensão, aluguel, programas sociais), dividido pelo número de moradores.
            </li>
            <li>
              <strong>Mediana</strong>: metade dos moradores tem renda por pessoa até esse valor e metade, acima. Quando
              fica bem abaixo da média, é sinal de que poucas rendas altas puxam a média.
            </li>
            <li>
              <strong>Índice de Gini</strong>: vai de 0 (todos com a mesma renda) a 1 (uma pessoa com toda a renda).
            </li>
            <li>
              <strong>10% com mais ÷ 40% com menos renda</strong>: quantas vezes a renda média de um grupo é a do outro.
            </li>
          </ul>
          <a
            href="https://www.ibge.gov.br/estatisticas/sociais/populacao/22827-censo-demografico-2022.html"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 inline-flex items-center gap-2 font-semibold text-marca-700 hover:underline"
          >
            Censo 2022 no site do IBGE <ExternalLink size={18} aria-hidden="true" />
          </a>
        </article>
        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">O que os números não mostram</h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-base">
            <li>
              Renda não é custo de vida: R$ 1.000 compram coisas diferentes em cada cidade. Também não entram patrimônio
              (casa, terra, carro) nem o que a família produz para comer.
            </li>
            <li>
              Os números do Censo são resultados preliminares da amostra (outubro de 2025) e de julho de 2022. Em cidades
              pequenas, a margem de erro é maior.
            </li>
            <li>
              Censo e PNAD perguntam a renda de jeitos diferentes. Por isso os valores não batem e aparecem separados.
            </li>
            <li>
              PIB per capita não é renda: mede o que é produzido no lugar (inclusive por empresas de fora), não o que
              os moradores recebem. Por isso aparece ao lado da renda, sem entrar na mesma conta.
            </li>
            <li>
              Aqui não há ranking: cada lugar aparece comparado com o seu estado e com o Brasil, e as listas seguem a
              ordem alfabética.
            </li>
          </ul>
          <a
            href="https://sidra.ibge.gov.br/tabela/7435"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 inline-flex items-center gap-2 font-semibold text-marca-700 hover:underline"
          >
            Gini da PNAD Contínua no SIDRA <ExternalLink size={18} aria-hidden="true" />
          </a>
        </article>
      </section>

      <ComoCalculamos {...CALCULOS.renda} />
    </div>
  );
}
