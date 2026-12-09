import type { Metadata } from "next";
import { ExternalLink } from "lucide-react";
import { BotaoRelatorio } from "@/components/BotaoRelatorio";
import { ComoCalculamos } from "@/components/ComoCalculamos";
import { PainelFarmacia } from "@/components/farmacia/PainelFarmacia";
import { CALCULOS } from "@/lib/calculos";
import { lerResumoFarmacia } from "@/lib/dados";

export const metadata: Metadata = {
  title: "Farmácia Popular perto de você",
  description:
    "Endereços das farmácias credenciadas no Programa Farmácia Popular na sua cidade, e o que levar para retirar os remédios de graça.",
};

export default async function PaginaFarmacia() {
  const resumo = await lerResumoFarmacia();

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      <header className="mb-6">
        <p className="text-sm font-semibold uppercase tracking-wider text-marca-700">Saúde</p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight">Farmácia Popular perto de você</h1>
        <p className="mt-3 max-w-3xl text-lg text-suave">
          Onde ficam as farmácias credenciadas no programa na sua cidade e o que levar para retirar os remédios de
          graça.
        </p>
        <BotaoRelatorio />
      </header>

      {resumo && (
        <p className="mb-6 rounded-xl border border-amber-300 bg-amber-50 p-4 text-left text-base text-amber-950">
          <strong>Atenção:</strong> a lista vem do Ministério da Saúde, que não informa de quando ela é. Ela tem{" "}
          {resumo.total.toLocaleString("pt-BR")} farmácias, menos que as mais de 31 mil que o governo já divulgou, então
          pode estar desatualizada.
          {resumo.fora_receita
            ? ` Já tiramos ${resumo.fora_receita.toLocaleString("pt-BR")} farmácias cujo CNPJ está baixado, inapto ou suspenso na Receita Federal.`
            : ""}{" "}
          Antes de ir, confirme com a farmácia ou pelo Disque Saúde 136.
        </p>
      )}

      {resumo ? (
        <PainelFarmacia resumo={resumo} />
      ) : (
        <p className="rounded-2xl border border-borda bg-white p-6 text-lg">
          Os dados desta página estão sendo preparados.
        </p>
      )}

      <section className="mt-6 grid gap-6 lg:grid-cols-2">
        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">Como retirar</h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-base">
            <li>
              Procure uma farmácia com o selo <strong>Aqui Tem Farmácia Popular</strong>.
            </li>
            <li>
              Leve a <strong>receita</strong> dentro da validade (vale do SUS ou de médico particular), um{" "}
              <strong>documento oficial com foto</strong> e o <strong>CPF</strong>.
            </li>
            <li>Vale para qualquer pessoa, sem cadastro e sem precisar ser de baixa renda.</li>
            <li>
              Os 41 itens do programa são gratuitos desde fevereiro de 2025: remédios para pressão alta, diabetes, asma,
              rinite, colesterol, osteoporose e outros, além de anticoncepcionais, fraldas geriátricas e absorventes.
            </li>
            <li>
              Outra pessoa pode retirar por você levando a receita e os documentos do paciente. Fraldas e absorventes
              têm regras próprias: confira no site do programa.
            </li>
          </ul>
        </article>

        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">Sobre os dados</h2>
          <div className="mt-4 space-y-3 text-base">
            <p>
              A lista de farmácias é a que o <strong>Ministério da Saúde</strong> publica com as farmácias e drogarias
              participantes do programa. O nome da fachada, o endereço completo e a situação da empresa vêm dos dados
              abertos do CNPJ, da <strong>Receita Federal</strong>.
            </p>
            <p>
              Farmácias entram e saem do programa ao longo do ano. Antes de ir, confirme na farmácia ou pelo{" "}
              <strong>Disque Saúde 136</strong>.
            </p>
          </div>
          <a
            href="https://www.gov.br/saude/pt-br/composicao/sectics/farmacia-popular"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 inline-flex items-center gap-2 font-semibold text-marca-700 hover:underline"
          >
            Programa Farmácia Popular no Ministério da Saúde <ExternalLink size={18} aria-hidden="true" />
          </a>
        </article>
      </section>

      <ComoCalculamos {...CALCULOS.farmacia} />
    </div>
  );
}
