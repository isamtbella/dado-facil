import type { Metadata } from "next";
import { ExternalLink } from "lucide-react";
import { AvisoAmostra } from "@/components/AvisoAmostra";
import { PainelEmprego } from "@/components/emprego/PainelEmprego";
import {
  lerMensalEmprego,
  lerMunicipiosEmprego,
  lerPerfilEmprego,
  lerResumoEmprego,
  lerSetoresEmprego,
} from "@/lib/dados";
import { BotaoRelatorio } from "@/components/BotaoRelatorio";
import { ComoCalculamos } from "@/components/ComoCalculamos";
import { CALCULOS } from "@/lib/calculos";

export const metadata: Metadata = {
  title: "Emprego com carteira assinada",
  description: "Vagas formais abertas e fechadas por estado, setor e cidade, com dados do Novo Caged.",
};

export default async function PaginaEmprego() {
  const [resumo, mensal, setores, municipios, perfil] = await Promise.all([
    lerResumoEmprego(),
    lerMensalEmprego(),
    lerSetoresEmprego(),
    lerMunicipiosEmprego(),
    lerPerfilEmprego(),
  ]);

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      {resumo.amostra && <AvisoAmostra />}
      <header className="mb-6">
        <p className="text-sm font-semibold uppercase tracking-wider text-marca-700">Trabalho</p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight">Emprego com carteira assinada</h1>
        <p className="mt-3 max-w-3xl text-lg text-suave">
          Quantas vagas formais foram abertas e fechadas em {resumo.mes_ref.rotulo}, o mês mais recente
          publicado. Veja os setores e as cidades que mais contrataram no seu estado.
        </p>
        <BotaoRelatorio />
      </header>

      <PainelEmprego resumo={resumo} mensal={mensal} setores={setores} municipios={municipios} perfil={perfil} />

      <section className="mt-6 grid gap-6 lg:grid-cols-2">
        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">Como ler</h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-base">
            <li>
              <strong>Saldo</strong> é a diferença entre contratações e demissões. Saldo positivo quer dizer que o
              número de pessoas com carteira assinada aumentou.
            </li>
            <li>
              O emprego tem épocas: dezembro costuma ter saldo negativo, com o fim de contratos temporários, e o
              começo do ano costuma ter mais contratações.
            </li>
            <li>
              Ficam de fora trabalho informal, autônomos, MEIs e servidores públicos estatutários. Os números
              mostram só o emprego com carteira assinada.
            </li>
          </ul>
          <p className="mt-4 text-base">
            Procurando emprego? As vagas do Sine aparecem no aplicativo Carteira de Trabalho Digital e nas
            unidades do Sine da sua cidade.
          </p>
        </article>

        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">Sobre os dados</h2>
          <div className="mt-4 space-y-3 text-base">
            <p>
              Os dados são do <strong>Novo Caged</strong>, do Ministério do Trabalho e Emprego, a partir das
              informações que as empresas enviam pelo eSocial.
            </p>
            <p>
              Os números incluem as declarações feitas fora do prazo e descontam as canceladas, como no dado
              oficial, mas podem ter pequenas diferenças em relação aos números divulgados pelo ministério.
            </p>
            <p>
              O <strong>salário médio de admissão</strong> considera só contratações com salário entre R$ 500 e R$
              50 mil, para evitar distorções por erros de preenchimento.
            </p>
          </div>
          <a
            href="https://www.gov.br/trabalho-e-emprego/pt-br/acesso-a-informacao/acoes-e-programas/programas-projetos-acoes-obras-e-atividades/estatisticas-trabalho/novo-caged"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 inline-flex items-center gap-2 font-semibold text-marca-700 hover:underline"
          >
            Novo Caged no site do ministério <ExternalLink size={18} aria-hidden="true" />
          </a>
        </article>
      </section>

      <ComoCalculamos {...CALCULOS.emprego} />
    </div>
  );
}
