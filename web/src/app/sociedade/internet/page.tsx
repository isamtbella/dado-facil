import type { Metadata } from "next";
import { ExternalLink } from "lucide-react";
import { BotaoRelatorio } from "@/components/BotaoRelatorio";
import { ComoCalculamos } from "@/components/ComoCalculamos";
import { PainelInternet } from "@/components/internet/PainelInternet";
import { UsoInternet, lerUsoInternet } from "@/components/internet/UsoInternet";
import { CALCULOS } from "@/lib/calculos";
import { lerInternet } from "@/lib/dados";

export const metadata: Metadata = {
  title: "Internet e celular: acessos, fibra óptica e empresas no seu município",
  description:
    "Quantas assinaturas de internet fixa existem no seu estado e município, quantas são de fibra óptica e de alta velocidade, quais empresas atendem e quantas linhas de celular há por habitante, com os dados da Anatel.",
};

export default async function PaginaInternet() {
  const [resumo, uso] = await Promise.all([lerInternet(), lerUsoInternet()]);

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      <header className="mb-6">
        <p className="text-sm font-semibold uppercase tracking-wider text-marca-700">Sociedade</p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight">Internet e celular</h1>
        <p className="mt-3 max-w-3xl text-lg text-suave">
          Quantas casas e empresas têm internet fixa no seu estado e no seu município, quanto é por
          fibra óptica, quais empresas atendem e como cresceu o uso de internet e celular.
        </p>
        <BotaoRelatorio />
      </header>

      {resumo ? (
        <PainelInternet resumo={resumo} />
      ) : (
        <p className="rounded-2xl border border-borda bg-white p-6 text-lg">
          Os dados desta página estão sendo preparados.
        </p>
      )}

      {uso && <UsoInternet uso={uso} />}

      <section className="mt-6 grid gap-6 lg:grid-cols-2">
        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">Seus direitos</h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-base">
            <li>
              A empresa deve entregar, em média, pelo menos 80% da velocidade contratada. Dá para
              medir no site Brasil Banda Larga, da Anatel.
            </li>
            <li>
              Reclamações: primeiro com a empresa (anote o protocolo). Sem solução, registre na
              Anatel pelo telefone 1331 ou pelo site Consumidor.gov.br.
            </li>
          </ul>
        </article>
        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">O que os números não mostram</h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-base">
            <li>Quem usa internet só pelo celular não aparece nos acessos de internet fixa (mas entra em “Quem usa a internet”).</li>
            <li>Uma assinatura pode atender uma casa inteira, com várias pessoas.</li>
          </ul>
          <a
            href="https://www.anatel.gov.br/dadosabertos/paineis_de_dados/acessos/"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 inline-flex items-center gap-2 font-semibold text-marca-700 hover:underline"
          >
            Dados da Anatel <ExternalLink size={18} aria-hidden="true" />
          </a>
        </article>
      </section>

      <ComoCalculamos {...CALCULOS.internet} />
    </div>
  );
}
