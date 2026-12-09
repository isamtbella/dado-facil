import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ExternalLink, FlaskConical } from "lucide-react";
import { AvisoAmostra } from "@/components/AvisoAmostra";
import { PainelAr } from "@/components/queimadas/PainelAr";
import { PainelQueimadas } from "@/components/queimadas/PainelQueimadas";
import { lerMensalQueimadas, lerMunicipiosQueimadas, lerQualidadeAr, lerResumoQueimadas } from "@/lib/dados";
import { BotaoRelatorio } from "@/components/BotaoRelatorio";
import { ComoCalculamos } from "@/components/ComoCalculamos";
import { CALCULOS } from "@/lib/calculos";

export const metadata: Metadata = {
  title: "Queimadas e fumaça",
  description: "Fumaça e qualidade do ar nas capitais e focos de queimadas por estado e município, comparados com o ano anterior e a média.",
};

export default async function PaginaQueimadas() {
  const [resumo, mensal, municipios, ar] = await Promise.all([
    lerResumoQueimadas(),
    lerMensalQueimadas(),
    lerMunicipiosQueimadas(),
    lerQualidadeAr(),
  ]);

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      {(resumo.amostra || ar.amostra) && <AvisoAmostra />}
      <header className="mb-6">
        <p className="text-sm font-semibold uppercase tracking-wider text-marca-700">Meio ambiente</p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight">Queimadas e fumaça</h1>
        <p className="mt-3 max-w-3xl text-lg text-suave">
          Como está o ar na sua capital e quantos dias a fumaça passou do limite. Mais abaixo, os focos de
          queimadas detectados por satélite de {resumo.periodo.rotulo}, contra o ano anterior e a média.
        </p>
        <BotaoRelatorio />
      </header>

      <Link
        href="/laboratorio/queimadas/"
        className="mb-6 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border border-dashed border-marca-600 bg-white p-4 no-underline hover:bg-marca-50 print:hidden"
      >
        <FlaskConical size={22} className="text-marca-700" aria-hidden="true" />
        <span className="font-semibold text-marca-800">Quantos focos esperar neste mês?</span>
        <span className="text-suave">Veja a previsão do Laboratório para o seu estado.</span>
        <ArrowRight size={18} className="ml-auto text-marca-700" aria-hidden="true" />
      </Link>

      <PainelAr ar={ar} />

      <div className="mt-6">
        <PainelQueimadas resumo={resumo} mensal={mensal} municipios={municipios} />
      </div>

      <section className="mt-6 grid gap-6 lg:grid-cols-2">
        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">Como agir</h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-base">
            <li>Não queime lixo, folhas ou restos de vegetação: no tempo seco, o fogo foge do controle.</li>
            <li>Viu fogo em mata, pasto ou terreno? Ligue 193 (Corpo de Bombeiros).</li>
            <li>
              Em dias de muita fumaça, evite exercícios ao ar livre, beba bastante água e mantenha a casa
              fechada nos horários mais críticos.
            </li>
            <li>Crianças, idosos e pessoas com asma ou outras doenças respiratórias merecem atenção redobrada.</li>
          </ul>
          <p className="mt-4 text-sm text-suave">
            Orientações gerais. Com falta de ar ou piora de sintomas, procure um serviço de saúde.
          </p>
        </article>

        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">Sobre os dados</h2>
          <div className="mt-4 space-y-3 text-base">
            <p>
              Os dados são do <strong>Programa Queimadas do INPE</strong> (Instituto Nacional de Pesquisas
              Espaciais).
            </p>
            <p>
              Um <strong>foco</strong> é um ponto de calor detectado por satélite. Não é o mesmo que um incêndio:
              um incêndio grande gera vários focos, e fogo pequeno, sob nuvens ou sob a copa das árvores pode
              não ser detectado.
            </p>
            <p>
              A contagem usa só o <strong>satélite de referência</strong> do INPE, que passa sempre no mesmo
              horário. Por isso os totais são menores do que somando todos os satélites, mas dá para comparar
              um ano com outro.
            </p>
            <p>
              A <strong>média histórica</strong> é a dos últimos anos no mesmo período. Acima ou abaixo da média
              quer dizer uma diferença de mais de 20%.
            </p>
          </div>
          <a
            href="https://data.inpe.br/queimadas/situacao-atual"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 inline-flex items-center gap-2 font-semibold text-marca-700 hover:underline"
          >
            Ver no site do INPE <ExternalLink size={18} aria-hidden="true" />
          </a>
        </article>
      </section>

      <ComoCalculamos {...CALCULOS.queimadas} />
    </div>
  );
}
