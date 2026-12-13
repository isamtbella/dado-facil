import type { Metadata } from "next";
import { ExternalLink } from "lucide-react";
import { BotaoRelatorio } from "@/components/BotaoRelatorio";
import { ComoCalculamos } from "@/components/ComoCalculamos";
import { PainelSeguranca } from "@/components/seguranca/PainelSeguranca";
import { CALCULOS } from "@/lib/calculos";
import { lerSeguranca } from "@/lib/dados";

export const metadata: Metadata = {
  title: "Segurança pública: homicídios, trânsito e roubos no seu estado e município",
  description:
    "Quantas vítimas de homicídio, feminicídio, latrocínio e mortes no trânsito, e quantos estupros, roubos e furtos de veículo e pessoas desaparecidas foram registrados no seu estado e município, com os dados do Sinesp (Ministério da Justiça).",
};

export default async function PaginaSeguranca() {
  const resumo = await lerSeguranca();

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      <header className="mb-6">
        <p className="text-sm font-semibold uppercase tracking-wider text-marca-700">
          Sociedade
        </p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight">
          Segurança pública
        </h1>
        <p className="mt-3 max-w-3xl text-lg text-suave">
          Homicídios, mortes no trânsito, roubos de veículo e outros casos
          registrados pelas polícias no seu estado e no seu município, e como
          isso mudou ano a ano.
        </p>
        <BotaoRelatorio />
      </header>

      {resumo ? (
        <PainelSeguranca resumo={resumo} />
      ) : (
        <p className="rounded-2xl border border-borda bg-white p-6 text-lg">
          Os dados desta página estão sendo preparados.
        </p>
      )}

      <section className="mt-6 grid gap-6 lg:grid-cols-2">
        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">
            O que estes números mostram
          </h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-base">
            <li>
              São os casos que chegaram às polícias e foram registrados. Muitos
              crimes, como o estupro, são pouco denunciados, então o número
              real é maior.
            </li>
            <li>
              Cada estado lança os próprios números e pode corrigi-los depois.
              Mudanças grandes de um ano para outro podem vir de mudança na
              forma de registrar.
            </li>
            <li>
              O caso conta no município onde foi registrado, que nem sempre é
              onde a pessoa mora.
            </li>
          </ul>
        </article>

        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">Onde buscar ajuda</h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-base">
            <li>
              Em perigo agora, ligue <strong>190</strong> (Polícia Militar).
            </li>
            <li>
              <strong>Ligue 180</strong>: violência contra a mulher, gratuito,
              24 horas.
            </li>
            <li>
              <strong>Disque 100</strong>: violência contra crianças, idosos,
              pessoas com deficiência e outros grupos. Pode ser anônimo.
            </li>
            <li>
              Pessoa desaparecida: faça o boletim de ocorrência na hora, não é
              preciso esperar 24 horas.
            </li>
          </ul>
          <div className="mt-5 flex flex-col gap-2">
            <a
              href="https://www.gov.br/mj/pt-br/assuntos/sua-seguranca/seguranca-publica/estatistica/download/dnsp-base-de-dados"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 font-semibold text-marca-700 hover:underline"
            >
              Base de dados do Sinesp (Ministério da Justiça){" "}
              <ExternalLink size={18} aria-hidden="true" />
            </a>
          </div>
        </article>
      </section>

      <ComoCalculamos {...CALCULOS.seguranca} />
    </div>
  );
}
