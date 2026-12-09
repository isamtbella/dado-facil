import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ExternalLink, FlaskConical } from "lucide-react";
import { AvisoAmostra } from "@/components/AvisoAmostra";
import { PainelVoos } from "@/components/voos/PainelVoos";
import { lerCompanhiasVoos, lerMensalVoos, lerResumoVoos } from "@/lib/dados";
import { BotaoRelatorio } from "@/components/BotaoRelatorio";
import { ComoCalculamos } from "@/components/ComoCalculamos";
import { CALCULOS } from "@/lib/calculos";

export const metadata: Metadata = {
  title: "Atrasos e cancelamentos de voos",
  description: "Pontualidade dos voos domésticos por aeroporto e companhia aérea, com dados da ANAC.",
};

export default async function PaginaVoos() {
  const [resumo, mensal, companhias] = await Promise.all([lerResumoVoos(), lerMensalVoos(), lerCompanhiasVoos()]);
  const { mes_ref, tolerancia_min } = resumo;

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      {resumo.amostra && <AvisoAmostra />}
      <header className="mb-6">
        <p className="text-sm font-semibold uppercase tracking-wider text-marca-700">Transporte</p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight">Atrasos e cancelamentos de voos</h1>
        <p className="mt-3 max-w-3xl text-lg text-suave">
          Quantos voos domésticos saíram no horário em {mes_ref.rotulo}, o mês mais recente publicado pela ANAC.
          Escolha o aeroporto de onde você costuma partir e compare as companhias.
        </p>
        <BotaoRelatorio />
      </header>

      <Link
        href="/laboratorio/atraso-de-voos/"
        className="mb-6 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border border-dashed border-marca-600 bg-white p-4 no-underline hover:bg-marca-50 print:hidden"
      >
        <FlaskConical size={22} className="text-marca-700" aria-hidden="true" />
        <span className="font-semibold text-marca-800">Qual a chance do seu voo atrasar?</span>
        <span className="text-suave">Teste o simulador do Laboratório.</span>
        <ArrowRight size={18} className="ml-auto text-marca-700" aria-hidden="true" />
      </Link>

      <PainelVoos resumo={resumo} mensal={mensal} companhias={companhias} />

      <section className="mt-6 grid gap-6 lg:grid-cols-2">
        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">Seus direitos se o voo atrasar</h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-base">
            <li>A partir de 2 horas de espera: alimentação, por voucher, refeição ou solução equivalente.</li>
            <li>A partir de 4 horas: hospedagem e transporte até o hotel, quando houver pernoite.</li>
            <li>
              Atraso de mais de 4 horas ou cancelamento: você escolhe entre ser reacomodado em outro voo, receber
              o reembolso integral ou seguir viagem por outro meio de transporte.
            </li>
            <li>Peça à companhia, por escrito, o motivo do atraso ou do cancelamento.</li>
          </ul>
          <p className="mt-4 text-sm text-suave">
            Resumo das regras da Resolução 400 da ANAC, com as mudanças em vigor desde 26 de outubro de 2026. Há
            exceções; confira as condições completas antes de reclamar.
          </p>
          <a
            href="https://agenciagov.ebc.com.br/noticias/202609/anac-atualiza-regras-sobre-atrasos-e-cancelamentos-e-amplia-deveres-de-informacao-aos-passageiros"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 inline-flex items-center gap-2 font-semibold text-marca-700 hover:underline"
          >
            O que mudou nas regras <ExternalLink size={18} aria-hidden="true" />
          </a>
        </article>

        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">Sobre os dados</h2>
          <div className="mt-4 space-y-3 text-base">
            <p>
              Os dados são do <strong>VRA (Voo Regular Ativo)</strong>, base da ANAC com o horário previsto e o
              horário real de cada voo regular. A ANAC publica um arquivo por mês, com cerca de dois meses de
              atraso, em Voos e operações aéreas → Voo Regular Ativo (VRA).
            </p>
            <p>
              <strong>No horário</strong> quer dizer que o voo decolou até {tolerancia_min} minutos depois do
              previsto. Entram só voos domésticos regulares de passageiros.
            </p>
            <p>
              Os percentuais são das <strong>decolagens</strong> de cada aeroporto: o atraso pode ter vindo de
              outra cidade, de uma conexão ou do clima.
            </p>
          </div>
          <a
            href="https://sistemas.anac.gov.br/dadosabertos/"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 inline-flex items-center gap-2 font-semibold text-marca-700 hover:underline"
          >
            Portal de dados abertos da ANAC <ExternalLink size={18} aria-hidden="true" />
          </a>
        </article>
      </section>

      <ComoCalculamos {...CALCULOS.voos} />
    </div>
  );
}
