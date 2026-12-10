import type { Metadata } from "next";
import Link from "next/link";
import { FlaskConical } from "lucide-react";
import { ComoCalculamos } from "@/components/ComoCalculamos";
import { PrevisaoRios } from "@/components/laboratorio/PrevisaoRios";
import { lerModeloRios } from "@/lib/dados";
import { dataBR } from "@/lib/formato";

export const metadata: Metadata = {
  title: "Laboratório: quanto o rio vai subir",
  description:
    "Experimento com regressão linear: o nível esperado dos rios de cada estado daqui a 7 e 14 dias, a partir das estações da ANA, com o teste de quanto o modelo acerta.",
};

export default async function PaginaPrevisaoRios() {
  const modelo = await lerModeloRios();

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
          Quanto o rio vai subir?
        </h1>
        <p className="mt-3 max-w-3xl text-lg text-suave">
          Um modelo estatístico estima o nível dos rios daqui a 7 e 14 dias, a
          partir do que o rio costuma fazer nesta época, do ritmo em que está
          subindo ou descendo e, em Porto Velho, dos rios acima. Não é alerta
          oficial: é uma estimativa feita aqui, com a conta e o teste à mostra.
          Para o nível medido agora, veja a página{" "}
          <Link
            href="/meio-ambiente/rios/"
            className="font-semibold text-marca-700 hover:underline"
          >
            Nível dos rios
          </Link>
          .
        </p>
      </header>

      {modelo && Object.keys(modelo.estacoes).length > 0 ? (
        <PrevisaoRios modelo={modelo} />
      ) : (
        <p className="rounded-2xl border border-borda bg-white p-6 text-lg">
          O modelo está sendo treinado com as séries da ANA. Volte em alguns
          dias.
        </p>
      )}

      {modelo && (
        <ComoCalculamos
          fonte={`ANA (Agência Nacional de Águas e Saneamento Básico), HidroWebService: histórico diário de cotas dos últimos anos e medições automáticas dos últimos 30 dias, até ${dataBR(modelo.data_ref)}.`}
          itens={[
            {
              titulo: "O que o modelo prevê",
              texto:
                "Quanto o nível vai subir ou descer em 7 e em 14 dias, em cada estação da página Nível dos rios que tenha pelo menos 4 anos de medição.",
            },
            {
              titulo: "O modelo",
              texto:
                "Regressão linear com regularização (ridge), uma para cada estação e antecedência. Usa só o que se sabe no dia: quanto o rio subiu ou desceu em 1, 3, 7 e 14 dias; quanto ele costuma subir ou descer nesta época (mediana dos anos anteriores); onde o nível está em relação ao normal da época; e a época do ano. Em Porto Velho, também quanto subiram, em 3 e 7 dias, o Madeira em Nova Mamoré, o Mamoré em Guajará-Mirim e o Guaporé em Costa Marques, porque a água deles chega à capital dias depois.",
            },
            {
              titulo: "A faixa provável",
              texto:
                "Vem dos erros reais do modelo no treino, do percentil 5 ao 95. Foi feita para acertar cerca de 9 em cada 10 vezes; a tabela mostra quanto ela acertou de fato nos anos de teste.",
            },
            {
              titulo: "Como foi testado",
              texto:
                "Ano a ano: para cada um dos últimos anos com dados, o modelo é treinado só com os anos anteriores e prevê todos os dias daquele ano. O erro médio é comparado com três atalhos: o nível fica igual, segue a tendência da última semana, ou faz o que costuma fazer nesta época. A previsão só é publicada onde o modelo erra pelo menos 10% menos que os dois primeiros, não erra mais que o terceiro, e foi testado em pelo menos 3 anos.",
            },
            {
              titulo: "O que ele não sabe",
              texto:
                "A chuva dos próximos dias, a operação das hidrelétricas (como Jirau e Santo Antônio, no Madeira) e mudanças na régua da estação. Depois de uma subida muito rápida, ele costuma prever que o ritmo diminui, porque foi isso que aconteceu na maioria das vezes nos anos anteriores.",
            },
          ]}
        />
      )}
    </div>
  );
}
