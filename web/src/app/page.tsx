import Link from "next/link";
import { ArrowRight, Bug, Briefcase, Flame, Plane, ShoppingBasket, Zap } from "lucide-react";
import { AvisoAmostra } from "@/components/AvisoAmostra";
import { SeletorEstado } from "@/components/SeletorEstado";
import {
  lerResumoAlimentos,
  lerResumoEmprego,
  lerResumoEnergia,
  lerResumoQueimadas,
  lerResumoVoos,
  lerSituacao,
} from "@/lib/dados";
import { dataBR, numero, periodoSemana } from "@/lib/formato";

const CATEGORIAS = [
  {
    categoria: "Saúde",
    titulo: "Dengue e chikungunya",
    texto: "Nível de alerta, tendência e casos estimados nas 27 capitais, semana a semana.",
    icone: Bug,
    href: "/saude/arboviroses/",
  },
  {
    categoria: "Meio ambiente",
    titulo: "Queimadas",
    texto: "Focos por estado e município, comparados com o ano anterior e com a média histórica.",
    icone: Flame,
    href: "/meio-ambiente/queimadas/",
  },
  {
    categoria: "Transporte",
    titulo: "Voos e atrasos",
    texto: "Pontualidade e cancelamentos por aeroporto e companhia aérea.",
    icone: Plane,
    href: "/transporte/voos/",
  },
  {
    categoria: "Água e energia",
    titulo: "Reservatórios e conta de luz",
    texto: "Nível das hidrelétricas e a bandeira tarifária do mês, que pesa na conta de luz.",
    icone: Zap,
    href: "/energia/reservatorios/",
  },
  {
    categoria: "Trabalho",
    titulo: "Emprego formal",
    texto: "Vagas com carteira assinada abertas e fechadas, por estado, setor e cidade.",
    icone: Briefcase,
    href: "/trabalho/emprego/",
  },
  {
    categoria: "Alimentação",
    titulo: "Preço dos alimentos",
    texto: "Quanto arroz, feijão, café e outros itens subiram ou caíram no mês e em 12 meses.",
    icone: ShoppingBasket,
    href: "/alimentacao/precos/",
  },
];

export default async function Inicio() {
  const [situacao, queimadas, voos, energia, emprego, alimentos] = await Promise.all([
    lerSituacao(),
    lerResumoQueimadas(),
    lerResumoVoos(),
    lerResumoEnergia(),
    lerResumoEmprego(),
    lerResumoAlimentos(),
  ]);
  // Até quando vai o dado de cada tema (cada fonte tem o seu ritmo)
  const DATA_TEMA: Record<string, string> = {
    "/saude/arboviroses/": `semana ${situacao.semana_referencia.semana} de ${situacao.semana_referencia.ano}`,
    "/meio-ambiente/queimadas/": queimadas.periodo.rotulo,
    "/transporte/voos/": voos.mes_ref.rotulo,
    "/energia/reservatorios/": dataBR(energia.data_ref),
    "/trabalho/emprego/": emprego.mes_ref.rotulo,
    "/alimentacao/precos/": `até ${alimentos.mes_ref.rotulo}`,
  };
  const algumaAmostra = [situacao, queimadas, voos, energia, emprego, alimentos].some((r) => r.amostra);
  const voosBrasil = voos.locais.find((l) => l.local === "BR");
  const brasil = queimadas.locais.find((l) => l.uf === "BR");
  const SITUACAO_TEXTO = {
    acima: "acima da média histórica",
    abaixo: "abaixo da média histórica",
    proximo: "próximo da média histórica",
    sem_base: "",
  } as const;
  const dengue = situacao.doencas["dengue"] ?? [];
  const emAlerta = dengue.filter((c) => c.nivel >= 3);
  const emAlta = dengue.filter((c) => c.tendencia === "alta");
  const ref = situacao.semana_referencia;

  return (
    <div className="mx-auto max-w-6xl px-5">
      {algumaAmostra && (
        <div className="pt-6">
          <AvisoAmostra />
        </div>
      )}
      <section className="pb-8 pt-6 sm:pb-10 sm:pt-8">
        <p className="mb-2 text-sm font-semibold uppercase tracking-wider text-marca-700">Dados oficiais, fáceis de entender</p>
        <h1 className="max-w-3xl text-4xl font-bold leading-tight tracking-tight text-texto sm:text-5xl">
          Informação pública do dia a dia, explicada para qualquer pessoa
        </h1>
        <p className="mt-4 max-w-2xl text-lg text-suave">
          O Dado Fácil reúne informações públicas, organiza por tema e explica o que cada número significa.
          Tudo é atualizado automaticamente.
        </p>
        <div className="mt-6">
          <SeletorEstado />
        </div>
      </section>

      <section aria-labelledby="destaque" className="mb-10">
        <h2 id="destaque" className="mb-4 text-sm font-semibold uppercase tracking-wider text-suave">
          Destaques
        </h2>
        <div className="grid gap-5 lg:grid-cols-3">
        <Link
          href="/saude/arboviroses/"
          className="group block h-full rounded-2xl border border-borda bg-white p-6 shadow-sm transition hover:border-marca-600 hover:shadow-md"
        >
          <p className="text-base text-suave">
            Dengue nas capitais · semana {ref.semana} de {ref.ano} ({periodoSemana(ref.inicio)})
          </p>
          <p className="mt-3 text-xl font-semibold leading-snug">
            {emAlerta.length === 0
              ? "Nenhuma capital em alerta laranja ou vermelho"
              : `${emAlerta.length} ${emAlerta.length === 1 ? "capital está" : "capitais estão"} em alerta laranja ou vermelho`}
            {emAlta.length > 0 && (
              <span className="text-suave">
                {" "}
                · casos em alta em {numero(emAlta.length)} {emAlta.length === 1 ? "capital" : "capitais"}
              </span>
            )}
          </p>
          <span className="mt-5 inline-flex items-center gap-2 font-semibold text-marca-700 group-hover:gap-3">
            Ver a situação da sua capital <ArrowRight size={20} aria-hidden="true" />
          </span>
        </Link>
        {brasil && (
          <Link
            href="/meio-ambiente/queimadas/"
            className="group block h-full rounded-2xl border border-borda bg-white p-6 shadow-sm transition hover:border-marca-600 hover:shadow-md"
          >
            <p className="text-base text-suave">Queimadas no Brasil · {queimadas.periodo.rotulo}</p>
            <p className="mt-3 text-xl font-semibold leading-snug">
              {numero(brasil.focos_periodo)} focos detectados
              {brasil.situacao !== "sem_base" && (
                <span className="text-suave"> · {SITUACAO_TEXTO[brasil.situacao]}</span>
              )}
            </p>
            <span className="mt-5 inline-flex items-center gap-2 font-semibold text-marca-700 group-hover:gap-3">
              Ver a situação do seu estado <ArrowRight size={20} aria-hidden="true" />
            </span>
          </Link>
        )}
        {voosBrasil && (
          <Link
            href="/transporte/voos/"
            className="group block h-full rounded-2xl border border-borda bg-white p-6 shadow-sm transition hover:border-marca-600 hover:shadow-md"
          >
            <p className="text-base text-suave">Voos domésticos · {voos.mes_ref.rotulo}</p>
            <p className="mt-3 text-xl font-semibold leading-snug">
              {numero(voosBrasil.pct_no_horario, 0)}% decolaram no horário
              <span className="text-suave"> · {numero(voosBrasil.pct_cancelados, 1)}% cancelados</span>
            </p>
            <span className="mt-5 inline-flex items-center gap-2 font-semibold text-marca-700 group-hover:gap-3">
              Ver o seu aeroporto <ArrowRight size={20} aria-hidden="true" />
            </span>
          </Link>
        )}
        </div>
      </section>

      <section aria-labelledby="temas">
        <h2 id="temas" className="mb-4 text-sm font-semibold uppercase tracking-wider text-suave">
          Temas
        </h2>
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {CATEGORIAS.map(({ categoria, titulo, texto, icone: Icone, href }) => {
            const conteudo = (
              <>
                <div className="mb-4 flex items-center justify-between">
                  <span className="inline-flex size-11 items-center justify-center rounded-xl bg-marca-50 text-marca-700">
                    <Icone size={22} aria-hidden="true" />
                  </span>
                  {href ? (
                    <span className="rounded-full bg-marca-50 px-3 py-1 text-sm font-medium text-marca-800">
                      Disponível
                    </span>
                  ) : (
                    <span className="rounded-full bg-slate-100 px-3 py-1 text-sm font-medium text-suave">Em breve</span>
                  )}
                </div>
                <p className="text-sm font-medium text-suave">{categoria}</p>
                <h3 className="mt-1 text-xl font-semibold">{titulo}</h3>
                <p className="mt-2 text-base text-suave">{texto}</p>
                {href && DATA_TEMA[href] && (
                  <p className="mt-3 text-sm font-medium text-marca-800">Dados: {DATA_TEMA[href]}</p>
                )}
              </>
            );
            return (
              <li key={titulo}>
                {href ? (
                  <Link
                    href={href}
                    className="block h-full rounded-2xl border border-borda bg-white p-6 shadow-sm transition hover:border-marca-600 hover:shadow-md"
                  >
                    {conteudo}
                  </Link>
                ) : (
                  <div className="h-full rounded-2xl border border-dashed border-borda bg-white/60 p-6">{conteudo}</div>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
