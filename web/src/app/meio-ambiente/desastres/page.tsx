import type { Metadata } from "next";
import { ExternalLink } from "lucide-react";
import { PainelDesastres } from "@/components/desastres/PainelDesastres";
import { PainelSeca } from "@/components/desastres/PainelSeca";
import { lerResumoDesastres, lerSecas } from "@/lib/dados";
import { BotaoRelatorio } from "@/components/BotaoRelatorio";
import { ComoCalculamos } from "@/components/ComoCalculamos";
import { CALCULOS } from "@/lib/calculos";

export const metadata: Metadata = {
  title: "Enchentes, secas e outros desastres na sua cidade",
  description:
    "Se a sua cidade está em seca agora (Cemaden) e quantos desastres (enchentes, enxurradas, alagamentos, secas, vendavais, deslizamentos) ela registrou, quantas pessoas tiveram de sair de casa e os registros mais recentes, com dados da Defesa Civil.",
};

export default async function PaginaDesastres() {
  const [resumo, secas] = await Promise.all([lerResumoDesastres(), lerSecas()]);

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      <header className="mb-6">
        <p className="text-sm font-semibold uppercase tracking-wider text-marca-700">
          Meio ambiente
        </p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight">
          Enchentes, secas e outros desastres
        </h1>
        <p className="mt-3 max-w-3xl text-lg text-suave">
          Se a sua cidade está em seca agora e quantos desastres ela registrou na
          Defesa Civil: o que mais acontece, quantas pessoas tiveram de sair de
          casa e quando foi o último.
        </p>
        <BotaoRelatorio />
      </header>

      {secas && <PainelSeca resumo={secas} />}

      {resumo ? (
        <PainelDesastres resumo={resumo} />
      ) : (
        <p className="rounded-2xl border border-borda bg-white p-6 text-lg">
          Os dados desta página estão sendo preparados.
        </p>
      )}

      <section className="mt-6 grid gap-6 lg:grid-cols-2">
        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">O que conta em cada número</h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-base">
            <li>
              <strong>Desastre registrado:</strong> a prefeitura informou o
              desastre à Defesa Civil Nacional, com os danos. Nem todo registro
              vira pedido de ajuda federal.
            </li>
            <li>
              <strong>Emergência reconhecida:</strong> o governo federal
              reconheceu situação de emergência ou estado de calamidade pública.
              Com isso, a cidade pode receber recursos para resposta e
              reconstrução.
            </li>
            <li>
              <strong>Fora de casa:</strong> pessoas desabrigadas (precisaram de
              abrigo público) mais desalojadas (ficaram com parentes, amigos ou
              em outro lugar).
            </li>
            <li>
              <strong>Pessoas afetadas:</strong> todas as pessoas atingidas de
              alguma forma, informadas pela prefeitura. Na seca, costuma ser
              grande parte da população.
            </li>
          </ul>
        </article>

        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">Sobre os dados</h2>
          <div className="mt-4 space-y-3 text-base">
            <p>
              Os dados são do{" "}
              <strong>Atlas Digital de Desastres no Brasil</strong>, do
              Ministério da Integração e do Desenvolvimento Regional, que revisa
              os registros feitos pelas prefeituras no S2iD, o sistema da Defesa
              Civil Nacional.
            </p>
            <p>
              A base sai uma vez por ano.{" "}
              {resumo ? `A versão atual vai até ${resumo.ano_fim}.` : ""}{" "}
              Desastres deste ano ainda não aparecem.
            </p>
            <p>
              Uma cidade sem registro não quer dizer que nada aconteceu: a
              prefeitura pode não ter registrado. E o número de registros
              cresceu depois de 2013, quando o S2iD passou a ser obrigatório.
            </p>
          </div>
          <a
            href="https://atlasdigital.mdr.gov.br/"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 inline-flex items-center gap-2 font-semibold text-marca-700 hover:underline"
          >
            Atlas Digital de Desastres no Brasil{" "}
            <ExternalLink size={18} aria-hidden="true" />
          </a>
          <a
            href="https://s2id.mi.gov.br/"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2 flex items-center gap-2 font-semibold text-marca-700 hover:underline"
          >
            S2iD, da Defesa Civil Nacional{" "}
            <ExternalLink size={18} aria-hidden="true" />
          </a>
        </article>
      </section>

      <ComoCalculamos {...CALCULOS.desastres} />
    </div>
  );
}
