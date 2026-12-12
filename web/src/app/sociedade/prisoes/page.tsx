import type { Metadata } from "next";
import { ExternalLink } from "lucide-react";
import { BotaoRelatorio } from "@/components/BotaoRelatorio";
import { ComoCalculamos } from "@/components/ComoCalculamos";
import { PainelPrisoes } from "@/components/prisoes/PainelPrisoes";
import { CALCULOS } from "@/lib/calculos";
import { lerPrisoes } from "@/lib/dados";

export const metadata: Metadata = {
  title:
    "Pessoas privadas de liberdade no seu estado: presos, vagas e presos sem condenação",
  description:
    "Quantas pessoas estão presas no seu estado, quantas vagas existem, quantos presos ainda aguardam julgamento e como isso mudou a cada semestre, com os dados oficiais do SISDEPEN.",
};

export default async function PaginaPrisoes() {
  const resumo = await lerPrisoes();

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      <header className="mb-6">
        <p className="text-sm font-semibold uppercase tracking-wider text-marca-700">
          Sociedade
        </p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight">
          Pessoas privadas de liberdade
        </h1>
        <p className="mt-3 max-w-3xl text-lg text-suave">
          Quantas pessoas estão presas no seu estado, quantas vagas existem e
          quantos presos ainda aguardam julgamento, a cada semestre.
        </p>
        <BotaoRelatorio />
      </header>

      {resumo ? (
        <PainelPrisoes resumo={resumo} />
      ) : (
        <p className="rounded-2xl border border-borda bg-white p-6 text-lg">
          Os dados desta página estão sendo preparados.
        </p>
      )}

      <section className="mt-6 grid gap-6 lg:grid-cols-2">
        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">Como ler estes números</h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-base">
            <li>
              <strong>Presos por vaga</strong> acima de 1 quer dizer mais
              pessoas do que lugares previstos nas unidades.
            </li>
            <li>
              <strong>Provisórios</strong> são pessoas presas que ainda não
              foram julgadas. Podem ser condenadas ou soltas depois.
            </li>
            <li>
              <strong>Prisão domiciliar</strong> (com ou sem tornozeleira) é
              contada à parte: essas pessoas não ocupam vaga em cela.
            </li>
            <li>
              Os números dizem quantas pessoas estão presas, não por quê nem se
              isso é muito ou pouco: dependem de leis, polícia, Justiça e do
              tamanho e perfil da população de cada estado.
            </li>
          </ul>
        </article>

        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">Sobre os dados</h2>
          <div className="mt-4 space-y-3 text-base">
            <p>
              <strong>SISDEPEN</strong>, da Secretaria Nacional de Políticas
              Penais (Senappen). Cada unidade prisional informa seus números a
              cada semestre, e os estados revisam antes da publicação.
            </p>
            <p>
              Mostramos o sistema estadual. As penitenciárias federais entram só
              no total do Brasil.
            </p>
          </div>
          <a
            href="https://www.gov.br/senappen/pt-br/servicos/sisdepen"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 inline-flex items-center gap-2 font-semibold text-marca-700 hover:underline"
          >
            SISDEPEN (Senappen) <ExternalLink size={18} aria-hidden="true" />
          </a>
        </article>
      </section>

      <ComoCalculamos {...CALCULOS.prisoes} />
    </div>
  );
}
