import type { Metadata } from "next";
import { ExternalLink } from "lucide-react";
import { BotaoRelatorio } from "@/components/BotaoRelatorio";
import { ComoCalculamos } from "@/components/ComoCalculamos";
import { PainelPcd } from "@/components/pcd/PainelPcd";
import { CALCULOS } from "@/lib/calculos";
import { lerPcd } from "@/lib/dados";

export const metadata: Metadata = {
  title:
    "Pessoas com deficiência e com diagnóstico de autismo no seu estado e município (Censo 2022)",
  description:
    "Quantas pessoas com deficiência vivem no seu estado e no seu município, em que idade, com que tipo de dificuldade, e como está o acesso à escola e à alfabetização, com os dados do Censo 2022 do IBGE.",
};

export default async function PaginaPcd() {
  const resumo = await lerPcd();

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      <header className="mb-6">
        <p className="text-sm font-semibold uppercase tracking-wider text-marca-700">
          Sociedade
        </p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight">
          Pessoas com deficiência
        </h1>
        <p className="mt-3 max-w-3xl text-lg text-suave">
          Quantas pessoas com deficiência vivem no seu estado e no seu
          município, em que idade, com que tipo de dificuldade, e como está o
          acesso delas à escola e à alfabetização. E quantas pessoas têm
          diagnóstico de autismo.
        </p>
        <BotaoRelatorio />
      </header>

      {resumo ? (
        <PainelPcd resumo={resumo} />
      ) : (
        <p className="rounded-2xl border border-borda bg-white p-6 text-lg">
          Os dados desta página estão sendo preparados.
        </p>
      )}

      <section className="mt-6 grid gap-6 lg:grid-cols-2">
        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">Como o Censo conta</h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-base">
            <li>
              O Censo pergunta se a pessoa tem dificuldade permanente para
              enxergar, ouvir, andar, usar as mãos ou, por limitação mental ou
              intelectual, se comunicar, cuidar de si, trabalhar ou estudar.
            </li>
            <li>
              É contada como pessoa com deficiência quem responde ter{" "}
              <strong>muita dificuldade</strong> ou{" "}
              <strong>não conseguir de modo algum</strong> em pelo menos uma
              delas.
            </li>
            <li>
              A deficiência é bem mais comum entre idosos. Estados e cidades com
              população mais velha tendem a ter porcentagens maiores.
            </li>
            <li>
              As perguntas mudaram desde 2010: os dois Censos não podem ser
              comparados.
            </li>
          </ul>
        </article>

        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">Sobre os dados</h2>
          <div className="mt-4 space-y-3 text-base">
            <p>
              <strong>Censo Demográfico 2022</strong>, do IBGE, com o
              questionário da amostra (respondido por uma parte dos domicílios e
              expandido para toda a população). Pessoas de 2 anos ou mais.
            </p>
            <p>
              Para municípios pequenos, os números da amostra têm margem de erro
              maior.
            </p>
          </div>
          <a
            href="https://sidra.ibge.gov.br/pesquisa/censo-demografico/demografico-2022/pessoas-com-deficiencia"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 inline-flex items-center gap-2 font-semibold text-marca-700 hover:underline"
          >
            Tabelas do Censo 2022 (IBGE){" "}
            <ExternalLink size={18} aria-hidden="true" />
          </a>
        </article>
      </section>

      <ComoCalculamos {...CALCULOS.pcd} />
    </div>
  );
}
