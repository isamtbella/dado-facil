import type { Metadata } from "next";
import Link from "next/link";
import { FlaskConical } from "lucide-react";
import { ComoCalculamos } from "@/components/ComoCalculamos";
import { PrevisaoQueimadas } from "@/components/laboratorio/PrevisaoQueimadas";
import { lerModeloQueimadas } from "@/lib/dados";
import { numero } from "@/lib/formato";

export const metadata: Metadata = {
  title: "Laboratório: focos de queimada no próximo mês",
  description:
    "Experimento com regressão de Poisson: quantos focos de queimada esperar no mês em cada estado, a partir do histórico do INPE, com o teste de quanto o modelo acerta.",
};

export default async function PaginaPrevisaoQueimadas() {
  const modelo = await lerModeloQueimadas();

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
          Focos de queimada no próximo mês
        </h1>
        <p className="mt-3 max-w-3xl text-lg text-suave">
          Um modelo estatístico simples estima quantos focos de queimada esperar
          no mês em cada estado, a partir do histórico do INPE. Não é um dado
          oficial nem um alerta: é uma estimativa feita aqui, com a conta e o
          teste à mostra.
        </p>
      </header>

      {modelo && Object.keys(modelo.estados).length > 0 ? (
        <PrevisaoQueimadas modelo={modelo} />
      ) : (
        <p className="rounded-2xl border border-borda bg-white p-6 text-lg">
          O modelo está sendo treinado com o histórico do INPE. Volte em alguns
          dias.
        </p>
      )}

      {modelo && (
        <ComoCalculamos
          fonte={`Programa Queimadas do INPE, focos detectados pelo satélite de referência (${modelo.satelite}), por mês e estado, de ${modelo.meses[0]} a ${modelo.meses[1]} (${numero(modelo.focos_treino)} focos usados no treino).`}
          itens={[
            {
              titulo: "O que o modelo prevê",
              texto:
                "O número de focos de queimada que o satélite de referência deve detectar no mês, em cada estado. O mesmo satélite é usado em todo o histórico, para a comparação entre meses ser justa.",
            },
            {
              titulo: "O normal do mês",
              texto:
                "É a média de focos daquele mês nos anos anteriores, no mesmo estado. Ele carrega a estação seca (na Amazônia, de julho a outubro) e o tamanho de cada estado. O ano que está sendo previsto nunca entra na própria média.",
            },
            {
              titulo: "O modelo",
              texto: `${modelo.modelo}, feita para prever contagens. A conta tem três números: focos esperados = e^(${numero(modelo.coef.intercepto, 2)} + ${numero(modelo.coef.normal, 2)} × ln(1 + normal do mês) + ${numero(modelo.coef.anomalia, 2)} × anomalia do mês anterior). A anomalia mede quanto o mês anterior ficou acima ou abaixo do normal dele: ln((1 + focos) ÷ (1 + normal)). Um coeficiente de ${numero(modelo.coef.anomalia, 2)} quer dizer que parte do "ano mais seco" passa para o mês seguinte.`,
            },
            {
              titulo: "A faixa provável",
              texto:
                "Os focos variam mais do que uma conta simples supõe. Por isso a faixa vem dos erros reais do modelo nos meses de treino: ela cobre do 10º ao 90º percentil desses erros, e deveria acertar cerca de 8 em cada 10 meses.",
            },
            {
              titulo: "Como foi testado",
              texto:
                "O modelo foi treinado sem os 24 meses mais recentes e previu cada um deles usando só o mês anterior real, como faria na prática. O erro foi comparado com dois atalhos: usar a média histórica do mês e repetir o mês anterior. Depois o modelo foi treinado de novo com tudo, e é essa versão que faz a previsão publicada.",
            },
            {
              titulo: "O que ele não sabe",
              texto:
                "Chuva prevista, El Niño, seca extrema anunciada, fiscalização e mudanças na lei não entram. O modelo mostra o padrão do histórico, não o que vai acontecer.",
            },
          ]}
        />
      )}
    </div>
  );
}
