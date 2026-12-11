import type { Metadata } from "next";
import { BotaoRelatorio } from "@/components/BotaoRelatorio";
import { ComoCalculamos } from "@/components/ComoCalculamos";
import { PainelCustoVida } from "@/components/custo-vida/PainelCustoVida";
import { CALCULOS } from "@/lib/calculos";
import { lerCustoVida } from "@/lib/dados";

export const metadata: Metadata = {
  title:
    "Custo de vida no seu estado: quanto subiram gasolina, gás, luz, mercado e imóvel",
  description:
    "Quanto subiram em 12 meses a gasolina, o etanol, o gás de cozinha, a luz, a comida de mercado e o imóvel financiado no seu estado, comparado com a inflação oficial e o salário mínimo, e uma calculadora com o seu consumo.",
};

export default async function PaginaCustoVida() {
  const resumo = await lerCustoVida();

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      <header className="mb-6">
        <p className="text-sm font-semibold uppercase tracking-wider text-marca-700">
          Dinheiro e trabalho
        </p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight">
          Custo de vida
        </h1>
        <p className="mt-3 max-w-3xl text-lg text-suave">
          Quanto subiram em 12 meses as contas do dia a dia no seu estado,
          comparado com a inflação oficial e o salário mínimo. No fim, uma
          calculadora com o seu próprio consumo.
        </p>
        <BotaoRelatorio />
      </header>

      {resumo ? (
        <PainelCustoVida resumo={resumo} />
      ) : (
        <p className="rounded-2xl border border-borda bg-white p-6 text-lg">
          Os dados desta página estão sendo preparados.
        </p>
      )}

      <ComoCalculamos {...CALCULOS.custo_vida} />
    </div>
  );
}
