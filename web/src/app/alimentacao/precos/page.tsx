import type { Metadata } from "next";
import { ExternalLink } from "lucide-react";
import { AvisoAmostra } from "@/components/AvisoAmostra";
import { PainelAlimentos } from "@/components/alimentos/PainelAlimentos";
import { lerItensAlimentos, lerResumoAlimentos, lerSerieAlimentos } from "@/lib/dados";
import { BotaoRelatorio } from "@/components/BotaoRelatorio";
import { ComoCalculamos } from "@/components/ComoCalculamos";
import { CALCULOS } from "@/lib/calculos";

export const metadata: Metadata = {
  title: "Preço dos alimentos",
  description: "Quanto o preço de cada alimento mudou no mês e em 12 meses, com dados do IPCA do IBGE.",
};

export default async function PaginaAlimentos() {
  const [resumo, itens, serie] = await Promise.all([lerResumoAlimentos(), lerItensAlimentos(), lerSerieAlimentos()]);

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      {resumo.amostra && <AvisoAmostra />}
      <header className="mb-6">
        <p className="text-sm font-semibold uppercase tracking-wider text-marca-700">Alimentação</p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight">Preço dos alimentos</h1>
        <p className="mt-3 max-w-3xl text-lg text-suave">
          Quanto ficou mais caro ou mais barato o que vai para a mesa, até {resumo.mes_ref.rotulo}. Veja os itens do
          dia a dia, o que mais subiu e o que mais caiu.
        </p>
        <BotaoRelatorio />
      </header>

      <PainelAlimentos resumo={resumo} itens={itens} serie={serie} />

      <section className="mt-6 grid gap-6 lg:grid-cols-2">
        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">Como ler</h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-base">
            <li>
              Os números mostram quanto o <strong>preço mudou</strong>, não o preço em reais. +10% em 12 meses quer
              dizer que o que custava R$ 10,00 passou a custar cerca de R$ 11,00.
            </li>
            <li>
              Alimentos variam muito com a safra e o clima: tomate, batata e frutas sobem e descem bastante de um
              mês para o outro. Por isso vale olhar os 12 meses.
            </li>
            <li>
              <strong>Comida em casa</strong> é o que se compra no mercado e na feira. A alimentação total inclui
              também refeições e lanches fora de casa.
            </li>
          </ul>
        </article>

        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">Sobre os dados</h2>
          <div className="mt-4 space-y-3 text-base">
            <p>
              Os dados são do <strong>IPCA</strong>, a inflação oficial do país, calculada pelo{" "}
              <strong>IBGE</strong> todo mês a partir de preços coletados em lojas, mercados e feiras.
            </p>
            <p>
              O IPCA é pesquisado em algumas regiões metropolitanas e capitais. Quem mora em outra cidade pode
              usar o número do Brasil ou o do local pesquisado mais próximo.
            </p>
          </div>
          <a
            href="https://sidra.ibge.gov.br/tabela/7060"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 inline-flex items-center gap-2 font-semibold text-marca-700 hover:underline"
          >
            Tabela do IPCA no IBGE <ExternalLink size={18} aria-hidden="true" />
          </a>
        </article>
      </section>

      <ComoCalculamos {...CALCULOS.alimentos} />
    </div>
  );
}
