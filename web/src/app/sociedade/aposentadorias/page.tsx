import type { Metadata } from "next";
import { ExternalLink } from "lucide-react";
import { BotaoRelatorio } from "@/components/BotaoRelatorio";
import { PainelInss } from "@/components/inss/PainelInss";
import { lerInss } from "@/lib/dados";

export const metadata: Metadata = {
  title: "Aposentadorias e INSS: quantos benefícios e quanto o INSS paga no seu município",
  description:
    "Quantas aposentadorias, pensões, auxílios e BPC o INSS paga por mês no seu estado e no seu município, quanto isso soma em dinheiro e o valor médio do benefício, com os dados abertos do INSS.",
};

export default async function PaginaAposentadorias() {
  const resumo = await lerInss();

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      <header className="mb-6">
        <p className="text-sm font-semibold uppercase tracking-wider text-marca-700">Sociedade</p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight">Aposentadorias e INSS</h1>
        <p className="mt-3 max-w-3xl text-lg text-suave">
          Quantos benefícios o INSS paga por mês no seu estado e no seu município (aposentadorias, pensões,
          auxílios e o BPC), quanto isso soma em dinheiro e o valor médio de cada benefício.
        </p>
        <BotaoRelatorio />
      </header>

      {resumo ? (
        <PainelInss resumo={resumo} />
      ) : (
        <p className="rounded-2xl border border-borda bg-white p-6 text-lg">
          Os dados desta página estão sendo preparados.
        </p>
      )}

      <section className="mt-6 grid gap-6 lg:grid-cols-2">
        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">Para quem recebe ou vai pedir</h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-base">
            <li>Pedidos, extrato e situação do benefício: aplicativo ou site Meu INSS.</li>
            <li>Dúvidas: telefone 135, de segunda a sábado.</li>
            <li>
              O BPC (Benefício de Prestação Continuada) não é aposentadoria: é um salário mínimo por mês para pessoas
              idosas a partir de 65 anos ou com deficiência, de famílias de baixa renda, mesmo sem ter contribuído.
            </li>
          </ul>
        </article>
        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">O que os números não mostram</h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-base">
            <li>São totais por município. Não há dados de nenhuma pessoa nesta página.</li>
            <li>
              Uma pessoa pode receber mais de um benefício (por exemplo, aposentadoria e pensão), então o número de
              benefícios é maior que o de pessoas.
            </li>
            <li>O valor é o líquido que o INSS informa para o mês, somado por município.</li>
          </ul>
          <a
            href="https://dadosabertos.inss.gov.br/dataset/beneficios-emitidos-plano-de-dados-abertos-jun-2023-a-dez-2027"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 inline-flex items-center gap-2 font-semibold text-marca-700 hover:underline"
          >
            Dados abertos do INSS <ExternalLink size={18} aria-hidden="true" />
          </a>
        </article>
      </section>
    </div>
  );
}
