import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ExternalLink, FlaskConical } from "lucide-react";
import { AvisoAmostra } from "@/components/AvisoAmostra";
import { PainelArboviroses } from "@/components/arbo/PainelArboviroses";
import { lerNiveis, lerSeries, lerSituacao } from "@/lib/dados";
import { periodoSemana } from "@/lib/formato";
import { BotaoRelatorio } from "@/components/BotaoRelatorio";
import { ComoCalculamos } from "@/components/ComoCalculamos";
import { CALCULOS } from "@/lib/calculos";

export const metadata: Metadata = {
  title: "Dengue e chikungunya nas capitais",
  description: "Nível de alerta, tendência e casos estimados de dengue e chikungunya nas 27 capitais brasileiras.",
};

export default async function PaginaArboviroses() {
  const [situacao, series, niveis] = await Promise.all([lerSituacao(), lerSeries(), lerNiveis()]);
  const ref = situacao.semana_referencia;

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      {situacao.amostra && <AvisoAmostra />}
      <header className="mb-6">
        <p className="text-sm font-semibold uppercase tracking-wider text-marca-700">Saúde</p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight">Dengue e chikungunya nas capitais</h1>
        <p className="mt-3 max-w-3xl text-lg text-suave">
          Situação na semana epidemiológica {ref.semana} de {ref.ano} ({periodoSemana(ref.inicio)}). Escolha a
          doença, veja o nível de alerta de cada capital e clique em uma delas para ver a evolução semana a semana.
        </p>
        <BotaoRelatorio />
      </header>

      <Link
        href="/laboratorio/dengue/"
        className="mb-6 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border border-dashed border-marca-600 bg-white p-4 no-underline hover:bg-marca-50 print:hidden"
      >
        <FlaskConical size={22} className="text-marca-700" aria-hidden="true" />
        <span className="font-semibold text-marca-800">E nas próximas semanas?</span>
        <span className="text-suave">Veja a previsão de casos do Laboratório para cada capital.</span>
        <ArrowRight size={18} className="ml-auto text-marca-700" aria-hidden="true" />
      </Link>

      <PainelArboviroses situacao={situacao} series={series} niveis={niveis} />

      <section className="mt-6 grid gap-6 lg:grid-cols-2">
        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">Como se proteger</h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-base">
            <li>
              Uma vez por semana, elimine água parada: pratos de plantas, garrafas, pneus, calhas e ralos.
            </li>
            <li>Mantenha caixas d’água, tonéis e baldes bem tampados.</li>
            <li>Use repelente e, se possível, telas em janelas e portas.</li>
            <li>
              Com febre, dor no corpo ou atrás dos olhos, procure um serviço de saúde e evite se automedicar.
            </li>
          </ul>
          <p className="mt-4 text-sm text-suave">
            Orientações gerais de prevenção. Em caso de sintomas, siga a orientação de um profissional de saúde.
          </p>
        </article>

        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">Sobre os dados</h2>
          <div className="mt-4 space-y-3 text-base">
            <p>
              Os dados são do <strong>InfoDengue</strong>, sistema de alerta mantido pela Fiocruz e pela FGV
              com apoio do Ministério da Saúde.
            </p>
            <p>
              <strong>Casos estimados</strong> corrigem o atraso das notificações: as semanas mais recentes ainda
              recebem registros, e a estimativa antecipa esse número. Por isso os valores das últimas semanas
              podem mudar.
            </p>
            <p>
              A <strong>tendência</strong> compara os casos das últimas 4 semanas com as 4 anteriores: alta ou
              queda quando a diferença passa de 15%.
            </p>
          </div>
          <a
            href="https://info.dengue.mat.br"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 inline-flex items-center gap-2 font-semibold text-marca-700 hover:underline"
          >
            Conhecer o InfoDengue <ExternalLink size={18} aria-hidden="true" />
          </a>
        </article>
      </section>

      <ComoCalculamos {...CALCULOS.arboviroses} />
    </div>
  );
}
