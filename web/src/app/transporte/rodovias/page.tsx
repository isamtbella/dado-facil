import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ExternalLink, FlaskConical } from "lucide-react";
import { AvisoAmostra } from "@/components/AvisoAmostra";
import { PainelRodovias } from "@/components/rodovias/PainelRodovias";
import { lerResumoRodovias } from "@/lib/dados";
import { BotaoRelatorio } from "@/components/BotaoRelatorio";
import { ComoCalculamos } from "@/components/ComoCalculamos";
import { CALCULOS } from "@/lib/calculos";

export const metadata: Metadata = {
  title: "Acidentes nas rodovias federais",
  description: "Mortes e acidentes nas BRs por estado, trechos mais perigosos e principais causas, com dados da PRF.",
};

export default async function PaginaRodovias() {
  const resumo = await lerResumoRodovias();

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      {resumo.amostra && <AvisoAmostra />}
      <header className="mb-6">
        <p className="text-sm font-semibold uppercase tracking-wider text-marca-700">Transporte</p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight">Acidentes nas rodovias federais</h1>
        <p className="mt-3 max-w-3xl text-lg text-suave">
          Quantas pessoas morreram nas BRs do seu estado neste ano, onde ficam os trechos mais perigosos e o que mais
          causa acidentes.
        </p>
        <BotaoRelatorio />
      </header>

      <Link
        href="/laboratorio/acidentes/"
        className="mb-6 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border border-dashed border-marca-600 bg-white p-4 no-underline hover:bg-marca-50 print:hidden"
      >
        <FlaskConical size={22} className="text-marca-700" aria-hidden="true" />
        <span className="font-semibold text-marca-800">Quando o acidente é mais grave?</span>
        <span className="text-suave">Veja a chance por horário, dia e rodovia no Laboratório.</span>
        <ArrowRight size={18} className="ml-auto text-marca-700" aria-hidden="true" />
      </Link>

      <PainelRodovias resumo={resumo} />

      <section className="mt-6 grid gap-6 lg:grid-cols-2">
        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">Antes de pegar a estrada</h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-base">
            <li>Em emergência nas rodovias federais, ligue 191 (PRF). Para socorro médico, 192 (SAMU).</li>
            <li>Evite dirigir cansado: a madrugada e a noite concentram boa parte das mortes.</li>
            <li>Mantenha distância do veículo da frente e só ultrapasse com visibilidade.</li>
            <li>Condições da via, obras e interdições: consulte o site da PRF ou do DNIT antes de sair.</li>
          </ul>
        </article>

        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">Sobre os dados</h2>
          <div className="mt-4 space-y-3 text-base">
            <p>
              Os dados são dos <strong>boletins de acidente da Polícia Rodoviária Federal (PRF)</strong>, um registro
              por acidente, com local (rodovia e km), causa e número de vítimas.
            </p>
            <p>
              A causa é a que o policial considerou principal no local. Os números do ano corrente são parciais e podem
              mudar, porque a PRF atualiza os registros.
            </p>
          </div>
          <a
            href="https://www.gov.br/prf/pt-br/acesso-a-informacao/dados-abertos/dados-abertos-da-prf"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 inline-flex items-center gap-2 font-semibold text-marca-700 hover:underline"
          >
            Dados abertos da PRF <ExternalLink size={18} aria-hidden="true" />
          </a>
        </article>
      </section>

      <ComoCalculamos {...CALCULOS.rodovias} />
    </div>
  );
}
