import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ExternalLink, FlaskConical } from "lucide-react";
import { AvisoAmostra } from "@/components/AvisoAmostra";
import { PainelEnergia } from "@/components/energia/PainelEnergia";
import { PainelTarifas } from "@/components/energia/PainelTarifas";
import { lerResumoEnergia, lerSerieEnergia, lerTarifas } from "@/lib/dados";
import { BotaoRelatorio } from "@/components/BotaoRelatorio";
import { ComoCalculamos } from "@/components/ComoCalculamos";
import { CALCULOS } from "@/lib/calculos";

export const metadata: Metadata = {
  title: "Conta de luz e reservatórios",
  description: "Nível dos reservatórios das hidrelétricas e a bandeira tarifária da conta de luz, com dados do ONS e da ANEEL.",
};

export default async function PaginaEnergia() {
  const [resumo, serie, tarifas] = await Promise.all([lerResumoEnergia(), lerSerieEnergia(), lerTarifas()]);

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      {(resumo.amostra || tarifas.amostra) && <AvisoAmostra />}
      <header className="mb-6">
        <p className="text-sm font-semibold uppercase tracking-wider text-marca-700">Água e energia</p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight">Conta de luz e reservatórios</h1>
        <p className="mt-3 max-w-3xl text-lg text-suave">
          Quanto custa o kWh na sua distribuidora, qual é a bandeira do mês e como está a água guardada nas
          hidrelétricas, de onde vem a maior parte da energia do país.
        </p>
        <BotaoRelatorio />
      </header>

      <Link
        href="/laboratorio/bandeira/"
        className="mb-6 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border border-dashed border-marca-600 bg-white p-4 no-underline hover:bg-marca-50 print:hidden"
      >
        <FlaskConical size={22} className="text-marca-700" aria-hidden="true" />
        <span className="font-semibold text-marca-800">Vem bandeira vermelha no próximo mês?</span>
        <span className="text-suave">Veja a chance de cada cor no Laboratório.</span>
        <ArrowRight size={18} className="ml-auto text-marca-700" aria-hidden="true" />
      </Link>

      <PainelTarifas tarifas={tarifas} bandeira={resumo.bandeira_atual} />

      <div className="mt-6">
        <PainelEnergia resumo={resumo} serie={serie} />
      </div>

      <section className="mt-6 grid gap-6 lg:grid-cols-2">
        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">Como economizar</h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-base">
            <li>Chuveiro elétrico costuma ser o maior gasto da casa: banhos mais curtos fazem diferença.</li>
            <li>Ar-condicionado em 23 °C a 24 °C, com portas e janelas fechadas e filtros limpos.</li>
            <li>Geladeira longe do fogão e do sol, com a borracha da porta vedando bem.</li>
            <li>Desligue da tomada aparelhos que ficam em modo de espera e prefira lâmpadas de LED.</li>
          </ul>
          <p className="mt-4 text-sm text-suave">
            Em meses de bandeira vermelha, cada kWh economizado pesa mais no valor da conta.
          </p>
        </article>

        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">Sobre os dados</h2>
          <div className="mt-4 space-y-3 text-base">
            <p>
              O nível dos reservatórios é a <strong>energia armazenada</strong> publicada pelo{" "}
              <strong>ONS</strong> (Operador Nacional do Sistema Elétrico): quanta energia daria para gerar
              com a água guardada, em relação ao máximo possível.
            </p>
            <p>
              O país é dividido em quatro regiões elétricas interligadas. A média para esta época considera
              o mesmo dia do ano nos anos anteriores.
            </p>
            <p>
              A <strong>bandeira tarifária</strong> é definida todo mês pela <strong>ANEEL</strong> e vale
              para quem é atendido pelo sistema interligado, ou seja, quase todo o país. O acréscimo aparece na
              conta junto com os impostos da sua distribuidora.
            </p>
            <p>
              A <strong>tarifa de cada distribuidora</strong> é a residencial comum (sem tarifa social), homologada
              pela ANEEL. Ela muda pelo menos uma vez por ano, no reajuste de cada empresa, e às vezes em revisões extraordinárias.
            </p>
          </div>
          <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2">
            <a
              href="https://dados.ons.org.br/dataset/ear-diario-por-subsistema"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 font-semibold text-marca-700 hover:underline"
            >
              Dados do ONS <ExternalLink size={18} aria-hidden="true" />
            </a>
            <a
              href="https://dadosabertos.aneel.gov.br/dataset/tarifas-distribuidoras-energia-eletrica"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 font-semibold text-marca-700 hover:underline"
            >
              Bandeiras e tarifas na ANEEL <ExternalLink size={18} aria-hidden="true" />
            </a>
          </div>
        </article>
      </section>

      <ComoCalculamos {...CALCULOS.energia} />
    </div>
  );
}
