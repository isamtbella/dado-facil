import type { Metadata } from "next";
import { ExternalLink } from "lucide-react";
import { PainelImpostos } from "@/components/impostos/PainelImpostos";
import { ReformaTributaria } from "@/components/impostos/ReformaTributaria";
import { ICMS_CONFERIDO } from "@/lib/impostos";
import { BotaoRelatorio } from "@/components/BotaoRelatorio";
import { ComoCalculamos } from "@/components/ComoCalculamos";
import { CALCULOS } from "@/lib/calculos";

export const metadata: Metadata = {
  title: "Impostos do seu estado",
  description:
    "ICMS geral e IPVA de cada estado, o ICMS dos combustíveis, quem cobra cada imposto e o que muda com a reforma tributária (CBS, IBS, cashback e Imposto Seletivo).",
};

const ESFERAS = [
  {
    nome: "União (governo federal)",
    impostos: [
      "Imposto de Renda (IR), sobre salários e lucros",
      "PIS/Cofins, sobre o faturamento das empresas",
      "IPI, sobre produtos industrializados",
      "CIDE, sobre combustíveis",
      "Contribuição ao INSS, sobre salários",
    ],
  },
  {
    nome: "Estado",
    impostos: [
      "ICMS, sobre mercadorias, energia, combustíveis e telefonia",
      "IPVA, sobre a propriedade de veículos",
      "ITCMD, sobre heranças e doações",
    ],
  },
  {
    nome: "Município (prefeitura)",
    impostos: [
      "IPTU, sobre imóveis urbanos",
      "ISS, sobre serviços",
      "ITBI, sobre a compra e venda de imóveis",
      "Contribuição de iluminação pública, na conta de luz",
    ],
  },
];

export default function PaginaImpostos() {
  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      <header className="mb-6">
        <p className="text-sm font-semibold uppercase tracking-wider text-marca-700">Impostos</p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight">Impostos do seu estado</h1>
        <p className="mt-3 max-w-3xl text-lg text-suave">
          Quanto o seu estado cobra de ICMS e de IPVA, comparado com os outros, quem cobra cada imposto e o que muda com
          a reforma tributária.
        </p>
        <BotaoRelatorio />
      </header>

      <section aria-labelledby="quem-cobra" className="mb-6 rounded-2xl border border-borda bg-white p-6 sm:p-8">
        <h2 id="quem-cobra" className="text-2xl font-semibold">
          Quem cobra o quê
        </h2>
        <p className="mt-1 text-base text-suave">
          Cada nível de governo cobra os seus impostos e define os próprios percentuais.
        </p>
        <div className="mt-5 grid gap-4 md:grid-cols-3">
          {ESFERAS.map((e) => (
            <article key={e.nome} className="rounded-xl bg-slate-50 p-5 text-left">
              <h3 className="text-lg font-semibold">{e.nome}</h3>
              <ul className="mt-3 list-disc space-y-1.5 pl-5 text-base">
                {e.impostos.map((i) => (
                  <li key={i}>{i}</li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </section>

      <PainelImpostos />

      <ReformaTributaria />

      <section className="mt-6 grid gap-6 lg:grid-cols-2">
        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">E o IPTU?</h2>
          <div className="mt-4 space-y-3 text-base">
            <p>
              O IPTU é definido por cada prefeitura, na lei do próprio município, com percentuais que mudam conforme o
              tipo de imóvel, o valor e às vezes o bairro. Não existe uma base nacional com essas regras.
            </p>
            <p>O valor do seu imóvel e o percentual aplicado aparecem no carnê do IPTU ou no site da prefeitura.</p>
          </div>
        </article>

        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">Sobre os dados</h2>
          <div className="mt-4 space-y-3 text-base">
            <p>
              O <strong>ICMS geral</strong> e o <strong>IPVA</strong> vêm das leis e secretarias de Fazenda de cada
              estado, reunidos e conferidos em {ICMS_CONFERIDO}. Alguns estados cobram ainda um adicional de até 2% para
              fundos de combate à pobreza em produtos específicos.
            </p>
            <p>
              O <strong>ICMS dos combustíveis</strong> é um valor fixo por litro definido pelo Confaz, igual em todos os
              estados.
            </p>
            <p>
              A <strong>reforma tributária</strong> vai substituir aos poucos o ICMS, o ISS e o PIS/Cofins por dois
              novos tributos (IBS e CBS), numa transição que vai até 2033 (veja acima). O ICMS e o IPVA desta página valem
              para as regras atuais.
            </p>
          </div>
          <div className="mt-5 flex flex-col gap-2">
            <a
              href="https://buscadorncm.com.br/icms"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 font-semibold text-marca-700 hover:underline"
            >
              ICMS de cada estado, com a lei <ExternalLink size={18} aria-hidden="true" />
            </a>
            <a
              href="https://valorfinal.com.br/tabela-fipe/ipva"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 font-semibold text-marca-700 hover:underline"
            >
              IPVA de cada estado, com as faixas <ExternalLink size={18} aria-hidden="true" />
            </a>
          </div>
        </article>
      </section>

      <ComoCalculamos {...CALCULOS.impostos} />
    </div>
  );
}
