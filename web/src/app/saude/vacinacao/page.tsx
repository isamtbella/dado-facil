import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { BotaoRelatorio } from "@/components/BotaoRelatorio";
import { ComoCalculamos } from "@/components/ComoCalculamos";
import { PainelVacinacao } from "@/components/vacinacao/PainelVacinacao";
import { CALCULOS } from "@/lib/calculos";
import { lerVacinacao } from "@/lib/dados";

export const metadata: Metadata = {
  title: "Vacinação: doses aplicadas no seu município",
  description:
    "Quantas doses de vacina foram aplicadas nos moradores do seu estado e do seu município nos últimos 12 meses, de quais vacinas e em que idades, com os dados do Ministério da Saúde (SI-PNI).",
};

export default async function PaginaVacinacao() {
  const resumo = await lerVacinacao();

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      <header className="mb-6">
        <p className="text-sm font-semibold uppercase tracking-wider text-marca-700">Saúde</p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight">Vacinação</h1>
        <p className="mt-3 max-w-3xl text-lg text-suave">
          Quantas doses de vacina os moradores do seu estado e do seu município tomaram nos últimos
          12 meses, de quais vacinas e em que idades.
        </p>
        <BotaoRelatorio />
      </header>

      {resumo ? (
        <PainelVacinacao resumo={resumo} />
      ) : (
        <p className="rounded-2xl border border-borda bg-white p-6 text-lg">
          Os dados desta página estão sendo preparados.
        </p>
      )}

      <section className="mt-6 grid gap-6 lg:grid-cols-2">
        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">Para se vacinar</h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-base">
            <li>
              As vacinas do Calendário Nacional são de graça nos postos de saúde do SUS. Veja os
              endereços em{" "}
              <Link href="/saude/postos-de-saude/" className="font-semibold text-marca-700 hover:underline">
                Unidades de saúde
              </Link>
              .
            </li>
            <li>Leve a caderneta de vacinação (se tiver) e um documento com foto ou o cartão do SUS.</li>
            <li>
              As vacinas que você já tomou e foram registradas aparecem no aplicativo Meu SUS Digital.
            </li>
            <li>Dúvidas sobre qual vacina tomar: converse com a equipe do posto.</li>
          </ul>
          <a
            href="https://www.gov.br/saude/pt-br/vacinacao"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 inline-flex items-center gap-2 font-semibold text-marca-700 hover:underline"
          >
            Calendário de vacinação (Ministério da Saúde) <ExternalLink size={18} aria-hidden="true" />
          </a>
        </article>
        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">O que os números não mostram</h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-base">
            <li>
              Não é cobertura vacinal: doses por 100 moradores não diz quantas pessoas estão com a
              vacinação em dia. A cobertura oficial está nos painéis do Ministério da Saúde.
            </li>
            <li>
              Entram as doses registradas na Rede Nacional de Dados em Saúde. Doses não registradas
              ou com registro atrasado não aparecem.
            </li>
            <li>São totais por município. Não há dados de nenhuma pessoa nesta página.</li>
          </ul>
          <a
            href="https://www.gov.br/saude/pt-br/vacinacao/paineis-de-vacinacao"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 inline-flex items-center gap-2 font-semibold text-marca-700 hover:underline"
          >
            Painéis de vacinação e cobertura <ExternalLink size={18} aria-hidden="true" />
          </a>
        </article>
      </section>

      <ComoCalculamos {...CALCULOS.vacinacao} />
    </div>
  );
}
