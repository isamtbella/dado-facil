import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { BotaoRelatorio } from "@/components/BotaoRelatorio";
import { ComoCalculamos } from "@/components/ComoCalculamos";
import { PainelComex } from "@/components/portos/PainelComex";
import { PainelPortos } from "@/components/portos/PainelPortos";
import { CALCULOS } from "@/lib/calculos";
import { lerComex, lerPortos } from "@/lib/dados";

export const metadata: Metadata = {
  title: "Portos e transporte pelos rios: quanta carga passa no seu estado",
  description:
    "Quanta carga passa pelos portos e terminais do seu estado a cada mês, quanto vai pelos rios, quais produtos e quais os maiores portos, com os dados do Estatístico Aquaviário da ANTAQ.",
};

export default async function PaginaPortos() {
  const [resumo, comex] = await Promise.all([lerPortos(), lerComex()]);

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      <header className="mb-6">
        <p className="text-sm font-semibold uppercase tracking-wider text-marca-700">
          Transporte
        </p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight">
          Portos e rios
        </h1>
        <p className="mt-3 max-w-3xl text-lg text-suave">
          Quanta carga passa pelos portos e terminais do seu estado a cada mês,
          quanto dela vai pelos rios, que produtos são e quais os maiores
          portos.
        </p>
        <BotaoRelatorio />
      </header>

      {resumo ? (
        <PainelPortos resumo={resumo} />
      ) : (
        <p className="rounded-2xl border border-borda bg-white p-6 text-lg">
          {comex
            ? "A estatística de carga nos portos da ANTAQ está fora do ar desde julho de 2026. Enquanto isso, veja abaixo o comércio com outros países pela água."
            : "Os dados desta página estão sendo preparados."}
        </p>
      )}

      {comex && <PainelComex resumo={comex} />}

      <section className="mt-6 grid gap-6 lg:grid-cols-2">
        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">
            O que estes números mostram
          </h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-base">
            <li>
              A carga é contada no porto onde foi embarcada ou desembarcada. Uma
              carga que sai de um porto e chega a outro entra nos dois.
            </li>
            <li>
              <strong>Pelos rios</strong> é a navegação interior: barcaças e
              balsas em rios e hidrovias. Cabotagem é o transporte pela costa do
              Brasil; longo curso, de e para outros países.
            </li>
            <li>
              A navegação depende do nível da água. Veja como estão os rios hoje
              na página{" "}
              <Link
                href="/meio-ambiente/rios/"
                className="font-semibold text-marca-700 hover:underline"
              >
                Nível dos rios
              </Link>
              .
            </li>
            <li>
              No comércio com outros países, a <strong>via</strong> é a de saída
              ou entrada no Brasil. A soja de Rondônia que desce o Rio Madeira
              de barcaça e sai do país por Itacoatiara (AM) ou Santarém (PA)
              conta como via marítima, nas alfândegas do Porto de Manaus (que
              atende Itacoatiara) e de Santarém.
            </li>
            <li>
              Só entra a carga. O transporte de passageiros em barcos e balsas
              não tem estatística aberta mensal.
            </li>
          </ul>
        </article>

        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">Sobre os dados</h2>
          <div className="mt-4 space-y-3 text-base">
            <p>
              <strong>Estatístico Aquaviário</strong>, da ANTAQ (Agência
              Nacional de Transportes Aquaviários), com o que os portos e
              terminais declaram todo mês.
            </p>
            <p>Os meses mais recentes ainda podem ser corrigidos pela ANTAQ.</p>
            {comex && (
              <p>
                <strong>Comex Stat</strong>, do Ministério do Desenvolvimento,
                Indústria, Comércio e Serviços (MDIC/Secex): exportações e
                importações por estado, via de transporte e alfândega, em dólar
                (FOB) e em quilos. Dados até {comex.ate.slice(5, 7)}/
                {comex.ate.slice(0, 4)}.
              </p>
            )}
          </div>
          <a
            href="https://www.gov.br/antaq/pt-br/central-de-conteudos/publicacoes-da-antaq/estatisticos-aquaviarios"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 inline-flex items-center gap-2 font-semibold text-marca-700 hover:underline"
          >
            Estatístico Aquaviário (ANTAQ){" "}
            <ExternalLink size={18} aria-hidden="true" />
          </a>
          {comex && (
            <a
              href="https://comexstat.mdic.gov.br/pt/geral"
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 flex items-center gap-2 font-semibold text-marca-700 hover:underline"
            >
              Comex Stat (MDIC) <ExternalLink size={18} aria-hidden="true" />
            </a>
          )}
        </article>
      </section>

      <ComoCalculamos {...CALCULOS.portos} />
    </div>
  );
}
