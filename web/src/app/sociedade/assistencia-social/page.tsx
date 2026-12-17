import type { Metadata } from "next";
import { ExternalLink } from "lucide-react";
import { BotaoRelatorio } from "@/components/BotaoRelatorio";
import { ComoCalculamos } from "@/components/ComoCalculamos";
import { PainelSuas } from "@/components/suas/PainelSuas";
import { CALCULOS } from "@/lib/calculos";
import { lerResumoSuas } from "@/lib/dados";

export const metadata: Metadata = {
  title: "CRAS, CREAS e Centro POP perto de você: endereço e telefone",
  description:
    "Onde ficam os CRAS, CREAS e Centros POP da sua cidade, com endereço, telefone e horário, o que cada um faz e quantos existem por estado, por cidade e por 100 mil moradores.",
};

export default async function PaginaSuas() {
  const resumo = await lerResumoSuas();

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      <header className="mb-6">
        <p className="text-sm font-semibold uppercase tracking-wider text-marca-700">Sociedade</p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight">Assistência social perto de você</h1>
        <p className="mt-3 max-w-3xl text-lg text-suave">
          Onde ficam os CRAS, os CREAS e os Centros POP da sua cidade, o que cada um faz e quantos existem para o
          tamanho da população.
        </p>
        <BotaoRelatorio />
      </header>

      {resumo ? (
        <PainelSuas resumo={resumo} />
      ) : (
        <p className="rounded-2xl border border-borda bg-white p-6 text-lg">Os dados desta página estão sendo preparados.</p>
      )}

      <section className="mt-6 grid gap-6 lg:grid-cols-2">
        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">Qual procurar?</h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-base">
            <li>
              <strong>Precisa de um benefício, do Cadastro Único ou de orientação?</strong> CRAS. Leve documento com foto
              e CPF de todos da casa, e comprovante de endereço.
            </li>
            <li>
              <strong>Alguém sofreu violência, abandono ou exploração?</strong> CREAS. Em caso de criança ou
              adolescente, o Conselho Tutelar também deve ser avisado; em emergência, ligue 190.
            </li>
            <li>
              <strong>Está na rua ou conhece alguém que está?</strong> Centro POP, onde houver. Onde não há, o CRAS ou
              o CREAS faz o atendimento e a abordagem social.
            </li>
            <li>
              Denúncias de violação de direitos: <strong>Disque 100</strong>. Violência contra a mulher:{" "}
              <strong>Ligue 180</strong>. Dúvidas sobre Bolsa Família e Cadastro Único: <strong>Disque Social 121</strong>.
            </li>
          </ul>
          <a
            href="https://www.gov.br/mds/pt-br/acoes-e-programas/assistencia-social"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 inline-flex items-center gap-2 font-semibold text-marca-700 hover:underline"
          >
            Assistência social no MDS <ExternalLink size={18} aria-hidden="true" />
          </a>
        </article>

        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">Sobre os dados</h2>
          <div className="mt-4 space-y-3 text-base">
            <p>
              Os endereços e a contagem vêm do <strong>Censo SUAS</strong>, o levantamento anual do Ministério do
              Desenvolvimento e Assistência Social que cada unidade responde. A identificação (nome, endereço,
              telefone) é a do <strong>CadSUAS</strong>, o cadastro oficial das unidades.
            </p>
            <p>
              O &quot;diz oferecer&quot; é o que a própria unidade informou no Censo. Benefícios da prefeitura têm
              regras locais: pergunte antes de ir.
            </p>
            <p>
              <strong>Quantos uma cidade precisa?</strong> As normas do SUAS usam o porte da cidade: pelo menos 1 CRAS
              até 50 mil moradores, 2 até 100 mil, 4 até 900 mil e 8 acima disso (Resolução CIT 4/2005); CREAS nas
              cidades com mais de 20 mil moradores e 1 a cada 200 mil nas grandes (Resolução CIT 9/2011). São
              referências mínimas, não um teto: a necessidade depende de quantas famílias vulneráveis há.
            </p>
          </div>
          <a
            href="https://aplicacoes.mds.gov.br/snas/vigilancia/index2.php"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 inline-flex items-center gap-2 font-semibold text-marca-700 hover:underline"
          >
            Censo SUAS na Vigilância Socioassistencial <ExternalLink size={18} aria-hidden="true" />
          </a>
        </article>
      </section>

      <ComoCalculamos {...CALCULOS.suas} />
    </div>
  );
}
