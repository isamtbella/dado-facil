import type { Metadata } from "next";
import Link from "next/link";
import { FlaskConical } from "lucide-react";
import { ComoCalculamos } from "@/components/ComoCalculamos";
import { SimuladorBandeira } from "@/components/laboratorio/SimuladorBandeira";
import { lerModeloBandeira } from "@/lib/dados";
import { mesAno, numero } from "@/lib/formato";

export const metadata: Metadata = {
  title: "Laboratório: vem bandeira vermelha na conta de luz?",
  description:
    "Experimento com regressão logística: a chance de cada bandeira tarifária no próximo mês, a partir do nível dos reservatórios, do custo de gerar energia e do histórico da ANEEL.",
};

export default async function PaginaBandeira() {
  const modelo = await lerModeloBandeira();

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
          Vem bandeira vermelha na conta de luz?
        </h1>
        <p className="mt-3 max-w-3xl text-lg text-suave">
          Um modelo estatístico estima a chance de cada bandeira tarifária no
          próximo mês, a partir do nível dos reservatórios das hidrelétricas e
          do custo de gerar energia. Não é a decisão da ANEEL: é uma estimativa
          feita aqui, com a conta e o teste à mostra.
        </p>
      </header>

      {modelo ? (
        <SimuladorBandeira modelo={modelo} />
      ) : (
        <p className="rounded-2xl border border-borda bg-white p-6 text-lg">
          O modelo está sendo treinado com o histórico dos reservatórios e das
          bandeiras. Volte em alguns dias.
        </p>
      )}

      {modelo && (
        <ComoCalculamos
          fonte={`ONS (energia armazenada nos reservatórios, por dia), ${modelo.usa_cmo ? "ONS (custo marginal de operação, CMO, por semana), " : ""}ANEEL (bandeira de cada mês), de ${mesAno(`${modelo.meses_treino[0]}-01`)} a ${mesAno(`${modelo.meses_treino[1]}-01`)} (${numero(modelo.linhas_treino)} meses).`}
          itens={[
            {
              titulo: "O que o modelo prevê",
              texto:
                "A chance de a bandeira do próximo mês ser verde, amarela ou vermelha. Os patamares 1 e 2 da vermelha e a bandeira de escassez hídrica de 2021 contam juntos como vermelha.",
            },
            {
              titulo: "O que ele usa",
              texto:
                "Só o que se sabia no fim do mês anterior, até o dia 20, quando a ANEEL costuma decidir: o nível dos reservatórios do país (a soma de todos os subsistemas, em %), quanto ele mudou em 30 dias, a bandeira do mês anterior, a época do ano e o custo de gerar mais energia (CMO do Sudeste, calculado pelo ONS: média das 4 semanas fechadas, limitada entre R$ 50 e R$ 800 por MWh, perto do piso e do teto do preço de mercado, em log). Foi a variável que mais melhorou o teste: a ANEEL decide a bandeira olhando o custo de gerar energia. O preço de mercado (PLD, da CCEE) deu o mesmo resultado, mas o portal da CCEE não aceita o acesso automático do site. Também testamos a chuva que chega aos rios (ENA) e o nível comparado ao normal da época, e nenhum dos dois ajudou.",
            },
            {
              titulo: "O modelo",
              texto: `${modelo.modelo}. Cada variável é padronizada (menos a média, dividido pelo desvio) e soma ou tira pontos de cada cor. Os pontos viram chances pela função softmax: chance da cor = e^pontos da cor ÷ soma de e^pontos das três cores. O simulador faz essa conta aqui no navegador.`,
            },
            {
              titulo: "Como foi testado",
              texto:
                "Origem móvel: cada um dos 24 meses mais recentes foi previsto por um modelo treinado só com os meses anteriores a ele, como acontece no site, que retreina toda semana. Comparamos com dois atalhos: repetir a bandeira do mês anterior e dizer sempre a cor mais comum. Na cor, repetir é muito difícil de bater, porque a bandeira quase sempre se mantém. O erro de Brier mede se as chances fazem sentido, não só se a cor mais provável acertou. Depois o modelo é treinado com tudo para a previsão publicada.",
            },
            {
              titulo: "O que ele não sabe",
              texto:
                "Previsão de chuva, decisões do governo sobre as térmicas, consumo de energia e mudanças nas regras das bandeiras. Por isso pode errar, principalmente nas viradas de cor.",
            },
          ]}
        />
      )}
    </div>
  );
}
