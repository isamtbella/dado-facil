import type { Metadata } from "next";
import { ExternalLink } from "lucide-react";
import { BotaoRelatorio } from "@/components/BotaoRelatorio";
import { ComoCalculamos } from "@/components/ComoCalculamos";
import { PainelGastos } from "@/components/gastos/PainelGastos";
import { CALCULOS } from "@/lib/calculos";
import { lerGastos } from "@/lib/dados";

export const metadata: Metadata = {
  title: "Dinheiro público: em que o seu estado e a sua prefeitura gastaram",
  description:
    "Quanto o governo do seu estado e a prefeitura da sua cidade gastaram no ano, quanto foi para saúde, educação, administração e cada área, quanto foi investimento e quanto foi salário, com os dados oficiais do Tesouro Nacional.",
};

export default async function PaginaDinheiroPublico() {
  const resumo = await lerGastos();

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      <header className="mb-6">
        <p className="text-sm font-semibold uppercase tracking-wider text-marca-700">
          Sociedade
        </p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight">
          Dinheiro público
        </h1>
        <p className="mt-3 max-w-3xl text-lg text-suave">
          Em que o governo do seu estado e a prefeitura da sua cidade gastaram
          no ano: quanto foi para cada área, quanto foi investimento em obras e
          equipamentos e quanto foi salário.
        </p>
        <BotaoRelatorio />
      </header>

      {resumo ? (
        <PainelGastos resumo={resumo} />
      ) : (
        <p className="rounded-2xl border border-borda bg-white p-6 text-lg">
          Os dados desta página estão sendo preparados.
        </p>
      )}

      <section className="mt-6 grid gap-6 lg:grid-cols-2">
        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">Como ler estes números</h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-base">
            <li>
              É o dinheiro <strong>gasto de fato</strong> no ano (despesa
              liquidada: o serviço foi entregue ou a compra recebida), não o que
              estava previsto no orçamento.
            </li>
            <li>
              Estado e prefeitura têm tarefas diferentes: o estado cuida mais de
              segurança, ensino médio e hospitais; a prefeitura, de creches,
              ensino fundamental, postos de saúde e ruas.
            </li>
            <li>
              Os mínimos para saúde e educação previstos em lei são calculados
              sobre a arrecadação de impostos, não sobre o total gasto. Por
              isso, não dá para conferir aqui se foram cumpridos.
            </li>
            <li>
              &ldquo;Dívidas e outros encargos&rdquo; inclui juros, parcelas de
              empréstimos e repasses obrigatórios.
            </li>
          </ul>
        </article>

        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">Sobre os dados</h2>
          <div className="mt-4 space-y-3 text-base">
            <p>
              <strong>SICONFI</strong>, do Tesouro Nacional. Cada governo
              entrega, até abril, a Declaração de Contas Anuais do ano anterior.
              Os números são os informados pelo próprio governo.
            </p>
            <p>
              Para ver cada compra, contrato ou pagamento, use o portal da
              transparência do seu estado ou da sua prefeitura.
            </p>
          </div>
          <a
            href="https://siconfi.tesouro.gov.br/"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 inline-flex items-center gap-2 font-semibold text-marca-700 hover:underline"
          >
            SICONFI (Tesouro Nacional){" "}
            <ExternalLink size={18} aria-hidden="true" />
          </a>
        </article>
      </section>

      <ComoCalculamos {...CALCULOS.gastos} />
    </div>
  );
}
