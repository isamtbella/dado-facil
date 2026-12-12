import type { Metadata } from "next";
import { ExternalLink } from "lucide-react";
import { BotaoRelatorio } from "@/components/BotaoRelatorio";
import { ComoCalculamos } from "@/components/ComoCalculamos";
import { PainelMoradia } from "@/components/moradia/PainelMoradia";
import { SecaoAluguel } from "@/components/moradia/SecaoAluguel";
import { CALCULOS } from "@/lib/calculos";
import {
  lerDolarInflacao,
  lerResumoDomicilios,
  lerResumoMoradia,
} from "@/lib/dados";

export const metadata: Metadata = {
  title:
    "Moradia no seu estado: valor dos imóveis, crédito, custo de construção e casas vazias",
  description:
    "Quanto custam os imóveis financiados, quanto crédito imobiliário foi contratado, quanto custa construir o m² e quantas casas estão vazias no seu estado e município, com dados do Banco Central e do IBGE.",
};

export default async function PaginaMoradia() {
  const [resumo, domicilios, economia] = await Promise.all([
    lerResumoMoradia(),
    lerResumoDomicilios(),
    lerDolarInflacao().catch(() => null),
  ]);
  const aluguel = economia?.aluguel;

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      <header className="mb-6">
        <p className="text-sm font-semibold uppercase tracking-wider text-marca-700">
          Dinheiro e trabalho
        </p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight">Moradia</h1>
        <p className="mt-3 max-w-3xl text-lg text-suave">
          Quanto custam os imóveis comprados com financiamento, quanto crédito
          foi contratado, quanto custa construir e quantas casas estão vazias no
          seu estado e no seu município.
        </p>
        <BotaoRelatorio />
      </header>

      {resumo || domicilios ? (
        <PainelMoradia resumo={resumo} domicilios={domicilios} />
      ) : (
        <p className="rounded-2xl border border-borda bg-white p-6 text-lg">
          Os dados desta página estão sendo preparados.
        </p>
      )}

      {aluguel &&
        (aluguel.igpm.length >= 12 ||
          aluguel.ipca.length >= 12 ||
          aluguel.regioes.length > 0) && (
          <div className="mt-6">
            <SecaoAluguel dados={aluguel} />
          </div>
        )}

      <section className="mt-6 grid gap-6 lg:grid-cols-2">
        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">
            O que estes números mostram
          </h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-base">
            <li>
              O <strong>valor típico</strong> é o dos imóveis comprados com
              financiamento bancário. Não é o preço dos anúncios nem o de todas
              as vendas.
            </li>
            <li>
              Os valores estão em <strong>reais da época</strong>: parte da alta
              acompanha a inflação. A inflação está na página{" "}
              <a
                href="/economia/dolar-e-inflacao/"
                className="font-semibold text-marca-700 hover:underline"
              >
                Dólar e inflação
              </a>
              .
            </li>
            <li>
              <strong>Casas vazias</strong> do Censo incluem as que estão à
              venda, para alugar, em reforma ou em inventário. O Censo não diz o
              motivo de cada uma.
            </li>
          </ul>
        </article>

        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">Sobre os dados</h2>
          <div className="mt-4 space-y-3 text-base">
            <p>
              Imóveis financiados e crédito: <strong>Banco Central</strong>,
              mensal, com cerca de 2 meses de atraso. Custo de construção:{" "}
              <strong>SINAPI</strong>, do IBGE com a Caixa, mensal. Casas
              vazias: <strong>Censos 2010 e 2022</strong>, do IBGE.
            </p>
            <p>
              Aluguel: IGP-M (FGV) e IPCA (IBGE), pelo Banco Central e pelo
              IBGE. Não há dado aberto do valor dos aluguéis ou dos anúncios por
              cidade ou bairro; por isso esses valores não aparecem aqui.
            </p>
          </div>
          <a
            href="https://www.bcb.gov.br/estatisticas/mercadoimobiliario"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 inline-flex items-center gap-2 font-semibold text-marca-700 hover:underline"
          >
            Mercado imobiliário (Banco Central){" "}
            <ExternalLink size={18} aria-hidden="true" />
          </a>
        </article>
      </section>

      <ComoCalculamos {...CALCULOS.moradia} />
    </div>
  );
}
