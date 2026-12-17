import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { PainelRios } from "@/components/rios/PainelRios";
import { lerResumoRios } from "@/lib/dados";
import { BotaoRelatorio } from "@/components/BotaoRelatorio";
import { ComoCalculamos } from "@/components/ComoCalculamos";
import { CALCULOS } from "@/lib/calculos";
import { dataBR } from "@/lib/formato";

export const metadata: Metadata = {
  title: "Nível dos rios: cheia e seca perto de você",
  description:
    "O nível dos principais rios de cada estado, medido pela ANA: se está subindo ou descendo e se está acima ou abaixo do normal para a época.",
};

export default async function PaginaRios() {
  const resumo = await lerResumoRios();

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      <header className="mb-6">
        <p className="text-sm font-semibold uppercase tracking-wider text-marca-700">
          Meio ambiente
        </p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight">
          Nível dos rios
        </h1>
        <p className="mt-3 max-w-3xl text-lg text-suave">
          Como estão os principais rios do seu estado agora: se estão subindo ou
          descendo e se estão acima ou abaixo do normal para esta época do ano.
          {resumo && ` Medições até ${dataBR(resumo.data_ref)}.`}
        </p>
        <BotaoRelatorio />
      </header>

      {resumo ? (
        <PainelRios resumo={resumo} />
      ) : (
        <p className="rounded-2xl border border-borda bg-white p-6 text-lg">
          Os dados desta página estão sendo preparados.
        </p>
      )}

      <section className="mt-6 grid gap-6 lg:grid-cols-2">
        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">Como ler</h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-base">
            <li>
              <strong>Nível:</strong> a altura da água na régua da estação, em
              metros. Não é a profundidade do rio, e não dá para comparar
              estações diferentes entre si.
            </li>
            <li>
              <strong>Normal para a época:</strong> onde o rio costuma estar
              nesta data, pelos anos anteriores. Acima do normal é sinal de
              cheia; abaixo, de seca.
            </li>
            <li>
              <strong>Subiu ou desceu:</strong> a diferença para o nível de 7
              dias atrás.
            </li>
          </ul>
          <p className="mt-4 text-base">
            Para alertas de enchente na sua cidade, siga a Defesa Civil. Esta
            página mostra os dados, não emite alerta.
          </p>
          <p className="mt-3 text-base">
            Quer saber onde o rio deve estar daqui a 7 e 14 dias? Veja o
            experimento{" "}
            <Link
              href="/laboratorio/rios/"
              className="font-semibold text-marca-700 hover:underline"
            >
              Quanto o rio vai subir?
            </Link>
            , no Laboratório.
          </p>
        </article>

        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">Sobre os dados</h2>
          <div className="mt-4 space-y-3 text-base">
            <p>
              Os dados são da <strong>ANA</strong> (Agência Nacional de Águas e
              Saneamento Básico), das estações que medem o rio sozinhas, a cada
              15 minutos, e mandam os dados pela internet.
            </p>
            <p>
              Em cada estado aparecem até 6 estações: a da capital primeiro e
              depois as das cidades com mais moradores, uma por cidade. O normal
              vem dos últimos 10 anos de medição da mesma estação.
            </p>
          </div>
          <a
            href="https://www.snirh.gov.br/hidrotelemetria/"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 inline-flex items-center gap-2 font-semibold text-marca-700 hover:underline"
          >
            Hidrotelemetria da ANA <ExternalLink size={18} aria-hidden="true" />
          </a>
        </article>
      </section>

      <ComoCalculamos {...CALCULOS.rios} />
    </div>
  );
}
