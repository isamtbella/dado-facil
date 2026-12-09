import type { Metadata } from "next";
import { ExternalLink } from "lucide-react";
import { PainelSaneamento } from "@/components/saneamento/PainelSaneamento";
import { lerResumoSaneamento } from "@/lib/dados";
import { BotaoRelatorio } from "@/components/BotaoRelatorio";
import { ComoCalculamos } from "@/components/ComoCalculamos";
import { CALCULOS } from "@/lib/calculos";

export const metadata: Metadata = {
  title: "Água, esgoto e lixo na sua cidade",
  description:
    "Quanto da população tem água da rede, esgoto e coleta de lixo em cada cidade e estado, também por cor ou raça, com dados do Censo 2022.",
};

export default async function PaginaSaneamento() {
  const resumo = await lerResumoSaneamento();

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      <header className="mb-6">
        <p className="text-sm font-semibold uppercase tracking-wider text-marca-700">Saneamento</p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight">Água, esgoto e lixo na sua cidade</h1>
        <p className="mt-3 max-w-3xl text-lg text-suave">
          Quantas pessoas têm água da rede, esgoto e lixo recolhido na sua cidade, comparado com o estado e o Brasil. E
          se isso muda conforme a cor ou raça dos moradores.
        </p>
        <BotaoRelatorio />
      </header>

      {resumo ? (
        <PainelSaneamento resumo={resumo} />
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
              <strong>Água da rede:</strong> a principal fonte de água da casa é a rede geral de distribuição. Poço,
              nascente, rio, carro-pipa e água da chuva não entram.
            </li>
            <li>
              <strong>Rede de esgoto:</strong> o esgoto vai para a rede geral ou pluvial. Com a fossa séptica, que
              também é considerada adequada pelo plano nacional de saneamento, aparece o segundo número.
            </li>
            <li>
              <strong>Lixo coletado:</strong> o serviço de limpeza recolhe na porta ou em caçamba. Lixo queimado,
              enterrado ou jogado em terreno não entra.
            </li>
            <li>
              <strong>Coleta seletiva:</strong> parte da população atendida pela coleta de recicláveis separados,
              segundo o que a prefeitura informou ao SINISA, do Ministério das Cidades. Prefeituras que não responderam
              aparecem como “não informou”.
            </li>
          </ul>
        </article>

        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">Sobre os dados</h2>
          <div className="mt-4 space-y-3 text-base">
            <p>
              Os dados são do <strong>Censo Demográfico 2022 do IBGE</strong>, que visitou todos os domicílios do país.
              Os percentuais contam pessoas, não casas.
            </p>
            <p>É uma foto de 2022: obras feitas depois disso não aparecem.</p>
            <p>
              A coleta seletiva vem do <strong>SINISA</strong>, o sistema de informações de saneamento do Ministério das
              Cidades, com dados que cada prefeitura informa uma vez por ano.
            </p>
          </div>
          <a
            href="https://sidra.ibge.gov.br/pesquisa/censo-demografico/demografico-2022/universo-caracteristicas-dos-domicilios"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 inline-flex items-center gap-2 font-semibold text-marca-700 hover:underline"
          >
            Tabelas do Censo 2022 no IBGE <ExternalLink size={18} aria-hidden="true" />
          </a>
          <a
            href="https://www.gov.br/cidades/pt-br/acesso-a-informacao/acoes-e-programas/saneamento/sinisa/resultados-sinisa/resultados-sinisa-2025"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2 flex items-center gap-2 font-semibold text-marca-700 hover:underline"
          >
            Resultados do SINISA <ExternalLink size={18} aria-hidden="true" />
          </a>
        </article>
      </section>

      <ComoCalculamos {...CALCULOS.saneamento} />
    </div>
  );
}
