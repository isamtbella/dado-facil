import type { Metadata } from "next";
import Link from "next/link";
import { FlaskConical } from "lucide-react";
import { ComoCalculamos } from "@/components/ComoCalculamos";
import { CidadesParecidas } from "@/components/laboratorio/CidadesParecidas";
import { lerResumoCidades } from "@/lib/dados";
import { numero } from "@/lib/formato";

export const metadata: Metadata = {
  title: "Laboratório: cidades parecidas com a sua",
  description:
    "Experimento com agrupamento k-means: as cidades do Brasil em grupos de perfil parecido (tamanho, saneamento e postos de saúde) e as 5 mais parecidas com cada uma.",
};

export default async function PaginaCidadesParecidas() {
  const resumo = await lerResumoCidades();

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
          Cidades parecidas com a sua
        </h1>
        <p className="mt-3 max-w-3xl text-lg text-suave">
          Comparar uma cidade pequena com a capital não ajuda muito. Aqui, um
          algoritmo organiza as cidades do Brasil em grupos de perfil parecido e
          acha, para cada uma, as mais parecidas do país. Assim dá para ver
          quem, com tamanho e jeito parecidos, conseguiu ir melhor.
        </p>
      </header>

      {resumo ? (
        <CidadesParecidas resumo={resumo} />
      ) : (
        <p className="rounded-2xl border border-borda bg-white p-6 text-lg">
          O agrupamento está sendo feito com os dados de saneamento e postos de
          saúde. Volte em alguns dias.
        </p>
      )}

      {resumo && (
        <ComoCalculamos
          fonte={`IBGE, Censo Demográfico 2022 (moradores, água, esgoto e lixo) e Ministério da Saúde, CNES (postos de saúde da atenção primária). ${numero(resumo.cidades)} cidades com todos os dados.`}
          itens={[
            {
              titulo: "O perfil de cada cidade",
              texto:
                "Cinco números: o tamanho (logaritmo da população, para uma cidade de 10 mil e outra de 20 mil ficarem tão distantes quanto uma de 1 milhão e outra de 2 milhões), a água da rede, o esgoto adequado e o lixo coletado (em % dos moradores) e os postos de saúde por 10 mil moradores. Cada número é padronizado (menos a média, dividido pelo desvio), para nenhum pesar mais só por estar numa escala maior.",
            },
            {
              titulo: "Os grupos (k-means)",
              texto: `${resumo.modelo}. O k-means coloca cada cidade no grupo cujo centro está mais perto e recalcula os centros até nada mudar. O número de grupos foi escolhido entre 4 e 8 pela silhueta. O nome de cada grupo é gerado pelo programa: o tamanho típico e as duas características que mais fogem da média do país.`,
            },
            {
              titulo: "As cidades mais parecidas",
              texto:
                "São as 5 mais próximas no mesmo espaço padronizado (distância euclidiana), de qualquer estado e de qualquer grupo. Por isso uma cidade na fronteira entre dois grupos pode ter parecidas dos dois.",
            },
            {
              titulo: "O que fica de fora",
              texto:
                "Renda, emprego, escolaridade, clima e geografia. Os dados de saneamento são do Censo 2022; os postos de saúde, do cadastro mais recente do CNES.",
            },
          ]}
        />
      )}
    </div>
  );
}
