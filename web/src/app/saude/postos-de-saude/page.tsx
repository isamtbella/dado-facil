import type { Metadata } from "next";
import { ExternalLink } from "lucide-react";
import { BotaoRelatorio } from "@/components/BotaoRelatorio";
import { ComoCalculamos } from "@/components/ComoCalculamos";
import { PainelUbs } from "@/components/ubs/PainelUbs";
import { CALCULOS } from "@/lib/calculos";
import { lerResumoUbs } from "@/lib/dados";

export const metadata: Metadata = {
  title: "Postos de saúde, UPAs e hospitais do SUS perto de você",
  description:
    "Endereço, telefone e horário dos postos de saúde, UPAs, hospitais, CAPS, especialistas, hemocentros e vigilância em saúde da sua cidade, e como chegar a cada um pelo SUS.",
};

export default async function PaginaUbs() {
  const resumo = await lerResumoUbs();

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      <header className="mb-6">
        <p className="text-sm font-semibold uppercase tracking-wider text-marca-700">Saúde</p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight">Unidades de saúde perto de você</h1>
        <p className="mt-3 max-w-3xl text-lg text-suave">
          Onde ficam os postos de saúde, as UPAs, os hospitais e os outros serviços do SUS na sua cidade, e como chegar
          a cada um: com ou sem encaminhamento.
        </p>
        <BotaoRelatorio />
      </header>

      {resumo ? (
        <PainelUbs resumo={resumo} />
      ) : (
        <p className="rounded-2xl border border-borda bg-white p-6 text-lg">
          Os dados desta página estão sendo preparados.
        </p>
      )}

      <section className="mt-6 grid gap-6 lg:grid-cols-2">
        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">Atendimento a distância pelo SUS</h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-base">
            <li>
              No SUS, a telessaúde passa pela UBS: a equipe do posto pode falar por vídeo com especialistas, pedir
              laudos de exames a distância e acompanhar o paciente sem que ele precise viajar.
            </li>
            <li>
              Pelo aplicativo <strong>Meu SUS Digital</strong> dá para ver a unidade de referência, o histórico de
              vacinas e de atendimentos e, em parte das cidades, marcar consulta na UBS pelo celular.
            </li>
            <li>A telessaúde não substitui a consulta presencial: ela complementa o atendimento.</li>
          </ul>
          <a
            href="https://www.gov.br/saude/pt-br/composicao/seidigi/sus-digital/telessaude"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 inline-flex items-center gap-2 font-semibold text-marca-700 hover:underline"
          >
            Telessaúde no Ministério da Saúde <ExternalLink size={18} aria-hidden="true" />
          </a>
        </article>

        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">Sobre os dados</h2>
          <div className="mt-4 space-y-3 text-base">
            <p>
              Os endereços vêm do <strong>CNES</strong>, o cadastro oficial de todos os estabelecimentos de saúde do
              país, mantido pelo Ministério da Saúde com o que cada prefeitura informa.
            </p>
            <p>
              Entram os postos de saúde, as Unidades Básicas de Saúde e as unidades fluviais, que atendem comunidades
              ribeirinhas. O cadastro pode ter unidades que mudaram de endereço ou horário: confirme antes de ir.
            </p>
            <p>
              <strong>Quantos postos uma cidade precisa?</strong> Não existe regra federal de &quot;postos por
              morador&quot;. A Política Nacional de Atenção Básica (2017) conta por equipe: cada equipe de Saúde da
              Família cuida de 2.000 a 3.500 pessoas, com até 4 equipes por posto. Na regra anterior (2011), a
              referência era um posto com Saúde da Família para até 12 mil moradores.
            </p>
          </div>
          <a
            href="https://cnes.datasus.gov.br/"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 inline-flex items-center gap-2 font-semibold text-marca-700 hover:underline"
          >
            Consultar no CNES <ExternalLink size={18} aria-hidden="true" />
          </a>
        </article>
      </section>

      <ComoCalculamos {...CALCULOS.ubs} />
    </div>
  );
}
