import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { BotaoRelatorio } from "@/components/BotaoRelatorio";
import { ComoCalculamos } from "@/components/ComoCalculamos";
import { PainelBolsaFamilia } from "@/components/bolsa-familia/PainelBolsaFamilia";
import { CALCULOS } from "@/lib/calculos";
import { lerBolsaFamilia } from "@/lib/dados";

export const metadata: Metadata = {
  title: "Bolsa Família: famílias atendidas e valor pago no seu município",
  description:
    "Quantas famílias e pessoas recebem o Bolsa Família no seu estado e no seu município, quanto foi pago no mês, o benefício médio e como o número mudou em 12 meses, com os dados do Ministério do Desenvolvimento e Assistência Social.",
};

export default async function PaginaBolsaFamilia() {
  const resumo = await lerBolsaFamilia();

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      <header className="mb-6">
        <p className="text-sm font-semibold uppercase tracking-wider text-marca-700">Sociedade</p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight">Bolsa Família</h1>
        <p className="mt-3 max-w-3xl text-lg text-suave">
          Quantas famílias recebem o Bolsa Família no seu estado e no seu município, quanto foi
          pago no mês, o benefício médio e como esse número mudou no último ano.
        </p>
        <BotaoRelatorio />
      </header>

      {resumo ? (
        <PainelBolsaFamilia resumo={resumo} />
      ) : (
        <p className="rounded-2xl border border-borda bg-white p-6 text-lg">
          Os dados desta página estão sendo preparados.
        </p>
      )}

      <section className="mt-6 grid gap-6 lg:grid-cols-2">
        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">Para quem recebe ou quer saber se pode receber</h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-base">
            <li>
              A entrada é pelo Cadastro Único, feito no{" "}
              <Link href="/sociedade/assistencia-social/" className="font-semibold text-marca-700 hover:underline">
                CRAS
              </Link>{" "}
              ou no posto de cadastro da prefeitura.
              Mantenha o cadastro atualizado sempre que mudar renda, endereço ou quem mora na casa.
            </li>
            <li>
              Datas de pagamento, situação do benefício e mensagens: aplicativo Bolsa Família ou
              Caixa Tem.
            </li>
            <li>Dúvidas: telefone 121 (Ministério do Desenvolvimento e Assistência Social).</li>
          </ul>
        </article>
        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">O que os números não mostram</h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-base">
            <li>
              São totais por município. Não há dados de nenhuma pessoa ou família nesta página.
            </li>
            <li>
              O benefício médio é uma média: cada família recebe conforme o tamanho e a renda.
            </li>
            <li>O ministério pode corrigir os números dos meses mais recentes.</li>
          </ul>
          <a
            href="https://aplicacoes.cidadania.gov.br/vis/data3/data-explorer.php"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 inline-flex items-center gap-2 font-semibold text-marca-700 hover:underline"
          >
            Dados do MDS (VIS DATA) <ExternalLink size={18} aria-hidden="true" />
          </a>
        </article>
      </section>

      <ComoCalculamos {...CALCULOS.bolsaFamilia} />
    </div>
  );
}
