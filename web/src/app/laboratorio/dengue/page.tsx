import type { Metadata } from "next";
import Link from "next/link";
import { FlaskConical } from "lucide-react";
import { ComoCalculamos } from "@/components/ComoCalculamos";
import { PrevisaoDengue } from "@/components/laboratorio/PrevisaoDengue";
import { lerModeloDengue } from "@/lib/dados";
import { dataBR, numero } from "@/lib/formato";

export const metadata: Metadata = {
  title: "Laboratório: dengue nas próximas semanas",
  description:
    "Experimento com regressão de Poisson: quantos casos de dengue esperar nas próximas 4 semanas em cada capital, a partir do InfoDengue, com o teste de quanto o modelo acerta.",
};

export default async function PaginaPrevisaoDengue() {
  const modelo = await lerModeloDengue();
  const h1 = modelo?.coef["1"];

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
        <h1 className="mt-2 text-4xl font-bold tracking-tight">
          Dengue nas próximas semanas
        </h1>
        <p className="mt-3 max-w-3xl text-lg text-suave">
          Um modelo estatístico estima quantos casos de dengue esperar nas
          próximas 4 semanas em cada capital, a partir da tendência recente. Não
          é um alerta oficial: é uma estimativa feita aqui, com a conta e o
          teste à mostra. Para a situação oficial, veja a página de dengue.
        </p>
      </header>

      {modelo && Object.keys(modelo.capitais).length > 0 ? (
        <PrevisaoDengue modelo={modelo} />
      ) : (
        <p className="rounded-2xl border border-borda bg-white p-6 text-lg">
          O modelo está sendo treinado com a série do InfoDengue. Volte em
          alguns dias.
        </p>
      )}

      {modelo && h1 && (
        <ComoCalculamos
          fonte={`InfoDengue (Fiocruz e FGV): casos estimados de dengue por semana nas ${modelo.capitais_treino} capitais, de ${dataBR(modelo.semanas[0])} a ${dataBR(modelo.semanas[1])}.`}
          itens={[
            {
              titulo: "O que o modelo prevê",
              texto:
                "Os casos de dengue de cada uma das próximas 4 semanas em cada capital. Usa os casos estimados do InfoDengue, que corrigem o atraso das notificações mais recentes.",
            },
            {
              titulo: "O modelo",
              texto: `Regressão de Poisson, feita para contagens, com um modelo para cada antecedência (1, 2, 3 e 4 semanas), treinado com todas as capitais juntas. Para 1 semana: casos esperados = e^(${numero(h1.intercepto, 2)} + ${numero(h1.nivel, 2)} × ln(1 + casos da última semana) + ${numero(h1.tendencia, 2)} × tendência + época do ano). A tendência é quanto os casos cresceram ou caíram nas 2 semanas anteriores, em log.`,
            },
            {
              titulo: "A faixa provável",
              texto:
                "Vem dos erros reais do modelo no treino: cobre do 10º ao 90º percentil desses erros, e deveria acertar cerca de 8 em cada 10 previsões. Quanto mais longe a semana, mais larga a faixa.",
            },
            {
              titulo: "Como foi testado",
              texto:
                "Treinado sem as 26 semanas mais recentes e testado nelas, como se estivesse prevendo o futuro. Comparamos com o atalho de repetir o número da última semana. Depois o modelo é treinado com tudo para a previsão publicada.",
            },
            {
              titulo: "O que ele não sabe",
              texto:
                "Chuva e calor das próximas semanas, ações contra o mosquito, mudança de sorotipo do vírus e problemas nas notificações. Por seguir a tendência recente, demora a perceber o começo ou o fim de uma epidemia.",
            },
          ]}
        />
      )}
    </div>
  );
}
