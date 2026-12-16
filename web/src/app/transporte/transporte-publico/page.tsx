import type { Metadata } from "next";
import { ExternalLink } from "lucide-react";
import { BotaoRelatorio } from "@/components/BotaoRelatorio";
import { ComoCalculamos } from "@/components/ComoCalculamos";
import { PainelTransportePublico } from "@/components/transporte/PainelTransportePublico";
import { CALCULOS } from "@/lib/calculos";
import { lerTransportePublico } from "@/lib/dados";
import { mesSidra } from "@/lib/transporte";

export const metadata: Metadata = {
  title: "Transporte público: quanto subiu a passagem de ônibus e cidades com tarifa zero",
  description:
    "Quanto subiu a passagem de ônibus urbano, metrô e trem desde 2020 no Brasil e nas capitais, comparado com a inflação (IPCA do IBGE), e a lista de cidades com tarifa zero no transporte coletivo.",
};

export default async function PaginaTransportePublico() {
  const resumo = await lerTransportePublico();

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      <header className="mb-6">
        <p className="text-sm font-semibold uppercase tracking-wider text-marca-700">Transporte</p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight">Transporte público</h1>
        <p className="mt-3 max-w-3xl text-lg text-suave">
          Quanto subiu a passagem de ônibus, metrô e trem desde 2020, comparado com a inflação, e quais
          cidades têm tarifa zero no transporte coletivo.
        </p>
        {resumo && (
          <p className="mt-2 text-sm text-suave">Preços do IBGE até {mesSidra(resumo.passagem.fim)}.</p>
        )}
        <BotaoRelatorio />
      </header>

      {resumo ? (
        <PainelTransportePublico resumo={resumo} />
      ) : (
        <p className="rounded-2xl border border-borda bg-white p-6 text-lg">
          Os dados desta página estão sendo preparados.
        </p>
      )}

      <section className="mt-6 grid gap-6 lg:grid-cols-2">
        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">De onde vêm os números</h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-base">
            <li>
              Passagem: IPCA, a inflação oficial do IBGE. Todo mês o IBGE confere o preço das tarifas nas
              regiões metropolitanas e capitais pesquisadas.
            </li>
            <li>
              Tarifa zero: não há uma lista oficial do governo. Usamos um mapeamento colaborativo e público,
              organizado pelo pesquisador Daniel Santini, que diz o município, o ano de início e o tipo de
              transporte gratuito.
            </li>
          </ul>
          <div className="mt-5 flex flex-col gap-2">
            <a
              href="https://sidra.ibge.gov.br/tabela/7060"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 font-semibold text-marca-700 hover:underline"
            >
              IPCA no SIDRA (IBGE) <ExternalLink size={18} aria-hidden="true" />
            </a>
            {resumo && (
              <a
                href={resumo.tarifa_zero.link}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 font-semibold text-marca-700 hover:underline"
              >
                Planilha das cidades com tarifa zero <ExternalLink size={18} aria-hidden="true" />
              </a>
            )}
          </div>
        </article>
        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">O que os números não mostram</h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-base">
            <li>
              O IPCA mede o preço, não a qualidade: tempo de espera, lotação e conforto não entram nesta
              página.
            </li>
            <li>
              O preço do ônibus no IPCA é uma média da área pesquisada, que pode juntar várias cidades com
              tarifas diferentes. Não mostra o valor da passagem em reais.
            </li>
            <li>
              Levantamentos diferentes contam números diferentes de cidades com tarifa zero, e algumas
              cidades já começaram e depois voltaram a cobrar. Confira com a prefeitura antes de contar com
              a gratuidade.
            </li>
          </ul>
        </article>
      </section>

      <ComoCalculamos {...CALCULOS.transportePublico} />
    </div>
  );
}
