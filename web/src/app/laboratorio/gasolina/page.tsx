import type { Metadata } from "next";
import Link from "next/link";
import { FlaskConical } from "lucide-react";
import { ComoCalculamos } from "@/components/ComoCalculamos";
import { PrevisaoGasolina } from "@/components/laboratorio/PrevisaoGasolina";
import { lerModeloGasolina } from "@/lib/dados";
import { dataBR, numero } from "@/lib/formato";

export const metadata: Metadata = {
  title: "Laboratório: a gasolina vai subir?",
  description:
    "Experimento com árvores de decisão: para onde tende o preço médio da gasolina em cada estado nas próximas 4 semanas, a partir da série da ANP e do petróleo, com o teste de quanto o modelo acerta.",
};

export default async function PaginaPrevisaoGasolina() {
  const modelo = await lerModeloGasolina();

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
          A gasolina vai subir?
        </h1>
        <p className="mt-3 max-w-3xl text-lg text-suave">
          Um modelo estatístico estima para onde tende o preço médio da gasolina
          no seu estado nas próximas 4 semanas, olhando o histórico da ANP e o
          preço do petróleo. Não é um dado oficial nem uma promessa: é uma
          estimativa feita aqui, com a conta e o teste à mostra.
        </p>
      </header>

      {modelo && Object.keys(modelo.estados).length > 0 ? (
        <PrevisaoGasolina modelo={modelo} />
      ) : (
        <p className="rounded-2xl border border-borda bg-white p-6 text-lg">
          O modelo está sendo treinado com o histórico da ANP. Volte em alguns
          dias.
        </p>
      )}

      {modelo && (
        <ComoCalculamos
          fonte={`Levantamento de Preços de Combustíveis da ANP, série histórica semanal por estado (gasolina comum), de ${dataBR(modelo.semanas[0])} a ${dataBR(modelo.semanas[1])}${modelo.usa_petroleo ? "; petróleo Brent da EIA (agência de energia dos EUA) e dólar PTAX do Banco Central" : ""}. ${numero(modelo.linhas_treino)} semanas-estado usadas no treino.`}
          itens={[
            {
              titulo: "O que o modelo prevê",
              texto:
                "O preço médio da gasolina comum no estado daqui a 4 semanas, na pesquisa semanal da ANP. É a média dos postos pesquisados: o posto da sua rua pode cobrar mais ou menos.",
            },
            {
              titulo: "O que ele olha",
              texto: `Quanto o preço do estado mudou nas últimas 1, 4 e 12 semanas; quanto a média dos estados mudou em 4 semanas; se o estado está mais caro ou mais barato que o normal dele em relação aos outros${modelo.usa_petroleo ? '; quanto o petróleo Brent em reais mudou em 4 e 12 semanas; o dólar; e a "defasagem", que compara o petróleo em reais com o preço na bomba. Quando o petróleo encarece e a bomba não acompanha, a pressão é de alta' : ""}.`,
            },
            {
              titulo: "O modelo",
              texto: `${modelo.modelo}. Ele monta centenas de árvores pequenas, cada uma corrigindo um pouco o erro das anteriores, e prevê o valor do meio (a mediana) da variação em 4 semanas. As árvores são rasas e cada folha precisa de pelo menos 100 casos, para o modelo não decorar o passado. Todos os estados são treinados juntos.`,
            },
            {
              titulo: "A tendência e a faixa provável",
              texto: `"Tende a subir" quando a previsão passa de +1%, "tende a cair" abaixo de −1% e "deve ficar parecida" no meio. A faixa vem dos erros reais do modelo nas 52 semanas de teste mais recentes: hoje ela vai de ${numero(modelo.faixa_pct[0], 1)}% a +${numero(modelo.faixa_pct[1], 1)}% em volta da previsão, e deveria acertar cerca de 8 em cada 10 vezes. Também testamos dar chances em % de subir, ficar parecida e cair: elas não foram melhores do que usar a frequência de cada caso no passado, então ficaram de fora.`,
            },
            {
              titulo: "Como foi testado",
              texto:
                'O histórico foi percorrido de 4 em 4 semanas. Cada bloco foi previsto por um modelo treinado só com o que já se sabia antes dele, como acontece na prática. O resultado foi comparado com o atalho "fica igual" (dizer que o preço daqui a 4 semanas é o de hoje), que é difícil de bater. Depois o modelo foi treinado de novo com tudo, e é essa versão que faz a previsão publicada.',
            },
            {
              titulo: "O que ele não sabe",
              texto:
                "Reajustes anunciados pela Petrobras, mudanças de ICMS e de impostos federais, mudança na mistura de etanol, greves e guerras. São decisões e eventos que chegam sem aviso nos números, e explicam a maior parte das viradas de preço. O modelo mostra o que o histórico sugere, não o que vai acontecer.",
            },
          ]}
        />
      )}
    </div>
  );
}
