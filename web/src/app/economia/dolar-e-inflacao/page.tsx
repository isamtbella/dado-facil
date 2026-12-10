import type { Metadata } from "next";
import { ExternalLink } from "lucide-react";
import { AvisoAmostra } from "@/components/AvisoAmostra";
import { BotaoRelatorio } from "@/components/BotaoRelatorio";
import { ComoCalculamos } from "@/components/ComoCalculamos";
import { PainelEconomia } from "@/components/economia/PainelEconomia";
import { CALCULOS } from "@/lib/calculos";
import { lerDolarInflacao } from "@/lib/dados";

export const metadata: Metadata = {
  title: "Dólar e inflação",
  description:
    "Cotação oficial do dólar (Banco Central) e inflação (IPCA do IBGE): quanto subiu, o que mais subiu e quanto vale o seu dinheiro hoje.",
};

export default async function PaginaDolarInflacao() {
  const dados = await lerDolarInflacao();

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      {dados.amostra && <AvisoAmostra />}
      <header className="mb-6">
        <p className="text-sm font-semibold uppercase tracking-wider text-marca-700">
          Dinheiro
        </p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight">
          Dólar e inflação
        </h1>
        <p className="mt-3 max-w-3xl text-lg text-suave">
          Por que tudo está mais caro? Veja a cotação oficial do dólar, quanto
          os preços subiram em 12 meses, o que mais pesou e quanto o seu
          dinheiro vale hoje.
        </p>
        <BotaoRelatorio />
      </header>

      <PainelEconomia dados={dados} />

      <section className="mt-6 grid gap-6 lg:grid-cols-2">
        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">
            Como o dólar chega ao seu bolso
          </h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-base">
            <li>
              <strong>Combustíveis:</strong> o petróleo é cotado em dólar, então
              o dólar mais alto tende a encarecer a gasolina e o diesel, e com
              eles o frete de tudo.
            </li>
            <li>
              <strong>Comida:</strong> trigo, milho e soja também têm preço em
              dólar. Pão, massas, óleo e até carne sentem a alta, às vezes com
              alguns meses de atraso.
            </li>
            <li>
              <strong>Eletrônicos e remédios:</strong> muitos são importados ou
              usam peças importadas.
            </li>
          </ul>
        </article>
        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">Sobre os dados</h2>
          <div className="mt-4 space-y-3 text-base">
            <p>
              O <strong>dólar PTAX</strong> é a cotação de referência calculada
              todo dia útil pelo Banco Central, com a média de quatro consultas
              ao mercado entre 10h e 13h. Por isso pode ser diferente do dólar
              &ldquo;agora&rdquo; que aparece no Google ou no banco, que muda a
              cada minuto. O dólar do cartão e das casas de câmbio costuma ser
              mais caro.
            </p>
            <p>
              O <strong>IPCA</strong> é a inflação oficial do país, medida pelo
              IBGE todo mês com preços coletados em lojas, mercados e serviços.
            </p>
          </div>
          <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2">
            <a
              href="https://www.bcb.gov.br/estabilidadefinanceira/historicocotacoes"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 font-semibold text-marca-700 hover:underline"
            >
              Cotações no Banco Central{" "}
              <ExternalLink size={18} aria-hidden="true" />
            </a>
            <a
              href="https://sidra.ibge.gov.br/tabela/1737"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 font-semibold text-marca-700 hover:underline"
            >
              IPCA no IBGE <ExternalLink size={18} aria-hidden="true" />
            </a>
          </div>
        </article>
      </section>

      <ComoCalculamos {...CALCULOS.economia} />
    </div>
  );
}
