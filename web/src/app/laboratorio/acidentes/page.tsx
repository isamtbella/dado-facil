import type { Metadata } from "next";
import Link from "next/link";
import { FlaskConical } from "lucide-react";
import { ComoCalculamos } from "@/components/ComoCalculamos";
import { SimuladorGravidade } from "@/components/laboratorio/SimuladorGravidade";
import { lerModeloGravidade } from "@/lib/dados";
import { numero } from "@/lib/formato";

export const metadata: Metadata = {
  title: "Laboratório: gravidade dos acidentes nas rodovias",
  description:
    "Experimento com regressão logística: se acontecer um acidente numa rodovia federal, qual a chance de ser grave, pelo horário, dia, rodovia e estado.",
};

const mesAnoLongo = (aaaamm: string) =>
  new Date(`${aaaamm}-15T12:00:00`).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });

export default async function PaginaGravidade() {
  const modelo = await lerModeloGravidade();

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
        <h1 className="mt-2 text-4xl font-bold tracking-tight">Quando o acidente na estrada é mais grave?</h1>
        <p className="mt-3 max-w-3xl text-lg text-suave">
          Um modelo estatístico estima, a partir dos registros da PRF, a chance de um acidente numa rodovia federal
          ter morte ou ferido grave, conforme o horário, o dia, a rodovia e o estado. Não é um dado oficial: é uma
          estimativa feita aqui, com a conta e o teste à mostra.
        </p>
      </header>

      {modelo ? (
        <SimuladorGravidade modelo={modelo} />
      ) : (
        <p className="rounded-2xl border border-borda bg-white p-6 text-lg">
          O modelo está sendo treinado com os acidentes da PRF. Volte em alguns dias.
        </p>
      )}

      {modelo && (
        <ComoCalculamos
          fonte={`Polícia Rodoviária Federal, dados abertos de acidentes (agrupados por ocorrência), de ${mesAnoLongo(modelo.meses[0])} a ${mesAnoLongo(modelo.meses[1])} (${numero(modelo.acidentes_treino)} acidentes).`}
          itens={[
            {
              titulo: "Por que gravidade e não quantidade",
              texto:
                "A PRF não publica quantos veículos passam em cada trecho e horário. Contar acidentes mostraria só onde e quando há mais trânsito. A gravidade de um acidente que já aconteceu não depende do volume, então a comparação entre horários e rodovias é justa.",
            },
            {
              titulo: "O que o modelo prevê",
              texto:
                "A chance de um acidente ter pelo menos uma morte ou um ferido grave, conforme a PRF registrou na ocorrência.",
            },
            {
              titulo: "O modelo",
              texto: `${modelo.modelo}. Cada escolha (estado, rodovia, horário e dia) soma ou tira pontos de uma conta, e a soma vira chance pela função logística: chance = 1 ÷ (1 + e^(−soma)). As ${modelo.opcoes.rodovia.length - 1} rodovias com mais acidentes entram uma a uma; as demais entram juntas como "outras rodovias".`,
            },
            {
              titulo: "Como foi testado",
              texto:
                "Treinado sem os 3 meses mais recentes e testado neles. Medimos se ele separa graves de não graves (AUC), se erra menos que chutar a média (erro de Brier) e se as chances batem com o que aconteceu (calibração). Depois é treinado com tudo, e essa versão vai para o simulador.",
            },
            {
              titulo: "O que ele não sabe",
              texto:
                "Velocidade, álcool, uso de cinto e capacete, tipo de veículo, chuva, iluminação e condição da pista. São fatores que pesam muito na gravidade e não entram aqui.",
            },
          ]}
        />
      )}
    </div>
  );
}
