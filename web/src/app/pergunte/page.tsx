import type { Metadata } from "next";
import { ChatDadoFacil } from "@/components/pergunte/ChatDadoFacil";

export const metadata: Metadata = {
  title: "Pergunte ao Dado Fácil",
  description:
    "Faça uma pergunta em palavras simples e receba a resposta com os números do Dado Fácil: dengue, combustíveis, conta de luz, enchentes, dólar e mais.",
};

export default function PaginaPergunte() {
  return (
    <div className="mx-auto max-w-4xl px-5 py-8">
      <header className="mb-6">
        <p className="text-sm font-semibold uppercase tracking-wider text-marca-700">
          Experimental
        </p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight">
          Pergunte ao Dado Fácil
        </h1>
        <p className="mt-3 max-w-3xl text-lg text-suave">
          Pergunte do seu jeito, e a resposta vem com os números do site e o
          link da página para conferir.
        </p>
      </header>

      <ChatDadoFacil />

      <section className="mt-6 rounded-2xl border border-borda bg-white p-6 sm:p-7">
        <h2 className="text-2xl font-semibold">Como funciona</h2>
        <ol className="mt-4 list-decimal space-y-2 pl-5 text-base">
          <li>
            O site entende o lugar (estado ou capital) e o assunto da pergunta.
          </li>
          <li>Busca só esses números nos dados que o Dado Fácil já publica.</li>
          <li>
            Uma IA (Gemini, do Google) escreve a resposta usando apenas esses
            números, com a data e o link da página. Se o site não tiver o dado,
            ela diz isso em vez de inventar.
          </li>
        </ol>
        <p className="mt-4 text-base">
          O chat reconhece estados, capitais e as outras cidades. Enchentes e
          secas têm dados de cada cidade; combustíveis, das principais; dengue,
          voos e qualidade do ar, das capitais. Quando o tema só tem o estado, a
          resposta avisa. Há um limite de perguntas por dia, para o serviço
          continuar gratuito.
        </p>
      </section>
    </div>
  );
}
