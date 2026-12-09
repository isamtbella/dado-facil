import type { Metadata } from "next";
import Link from "next/link";
import { FlaskConical } from "lucide-react";
import { ComoCalculamos } from "@/components/ComoCalculamos";
import { ComparacaoModelos } from "@/components/laboratorio/ComparacaoModelos";
import { SimuladorAtraso } from "@/components/laboratorio/SimuladorAtraso";
import { lerModeloAtraso } from "@/lib/dados";
import { numero } from "@/lib/formato";

export const metadata: Metadata = {
  title: "Laboratório: chance de atraso de voo",
  description:
    "Experimento com regressão logística: a chance de um voo doméstico atrasar, por aeroporto, companhia, horário, dia e mês, com o teste de quanto o modelo acerta.",
};

export default async function PaginaAtrasoVoos() {
  const modelo = await lerModeloAtraso();

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      <header className="mb-6">
        <Link
          href="/laboratorio/"
          className="inline-flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-marca-700 no-underline hover:underline"
        >
          <FlaskConical size={18} aria-hidden="true" />
          Laboratório · experimental
        </Link>
        <h1 className="mt-2 text-4xl font-bold tracking-tight">Chance de atraso de voo</h1>
        <p className="mt-3 max-w-3xl text-lg text-suave">
          Um teste de como um modelo estatístico simples pode responder a uma pergunta do dia a dia. Não é um dado
          oficial: é uma estimativa feita aqui, a partir do histórico de voos da ANAC, com a conta e o teste à mostra.
        </p>
      </header>

      {modelo ? (
        <>
          <SimuladorAtraso modelo={modelo} />
          {modelo.comparacao && <ComparacaoModelos dados={modelo.comparacao} />}
        </>
      ) : (
        <p className="rounded-2xl border border-borda bg-white p-6 text-lg">
          O modelo está sendo treinado com os dados da ANAC. Volte em alguns dias.
        </p>
      )}

      {modelo && (
        <ComoCalculamos
          fonte={`VRA (Voo Regular Ativo) da ANAC, ${numero(modelo.voos_treino)} voos domésticos realizados entre ${modelo.meses[0]} e ${modelo.meses[1]}.`}
          itens={[
            {
              titulo: "O que o modelo prevê",
              texto: `Se o voo decola mais de ${modelo.tolerancia_min} minutos depois do horário previsto, o mesmo critério da página de Voos. Voos cancelados ficam de fora.`,
            },
            {
              titulo: "O modelo",
              texto: `${modelo.modelo}. Cada fator (aeroporto, companhia, horário, dia e mês) soma ou tira pontos de uma conta, e a soma vira probabilidade pela função logística: chance = 1 ÷ (1 + e^(−soma)). Aeroportos com pouco movimento entram juntos como "outros aeroportos".`,
            },
            {
              titulo: "Como foi testado",
              texto:
                "O modelo foi treinado sem os dois meses mais recentes e testado neles, como se estivesse prevendo o futuro. Depois foi treinado de novo com todos os meses, e é essa versão que aparece no simulador.",
            },
            {
              titulo: "O que ele não sabe",
              texto:
                "Clima do dia, tráfego aéreo, greves e problemas no aeroporto não entram. O modelo mostra padrões do histórico, não o que vai acontecer com um voo específico.",
            },
          ]}
        />
      )}
    </div>
  );
}
