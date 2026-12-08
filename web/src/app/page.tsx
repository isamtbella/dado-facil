import Link from "next/link";
import { ArrowRight, Bug, Briefcase, Flame, Plane, Zap } from "lucide-react";
import { lerSituacao } from "@/lib/dados";
import { numero, periodoSemana } from "@/lib/formato";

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
    texto: "Focos de calor por estado e município, e como mudam ao longo do ano.",
    icone: Flame,
  },
  {
    categoria: "Transporte",
    titulo: "Voos e atrasos",
    texto: "Pontualidade e cancelamentos por aeroporto e companhia aérea.",
    icone: Plane,
  },
  {
    categoria: "Trabalho",
    titulo: "Emprego formal",
    texto: "Vagas com carteira assinada criadas e fechadas, por setor e região.",
    icone: Briefcase,
  },
  {
    categoria: "Energia",
    titulo: "Energia elétrica",
    texto: "Crescimento da energia solar e qualidade do fornecimento por região.",
    icone: Zap,
  },
];

export default async function Inicio() {
  const situacao = await lerSituacao();
  const dengue = situacao.doencas["dengue"] ?? [];
  const emAlerta = dengue.filter((c) => c.nivel >= 3);
  const emAlta = dengue.filter((c) => c.tendencia === "alta");
  const ref = situacao.semana_referencia;

  return (
    <div className="mx-auto max-w-6xl px-5">
      <section className="py-12 sm:py-16">
        <p className="mb-3 text-sm font-semibold uppercase tracking-wider text-marca-700">Dados abertos, sem jargão</p>
        <h1 className="max-w-3xl text-4xl font-bold leading-tight tracking-tight text-texto sm:text-5xl">
          Informação pública do dia a dia, explicada para qualquer pessoa
        </h1>
        <p className="mt-5 max-w-2xl text-lg text-suave">
          O Monitora Cidadão reúne dados oficiais e abertos, organiza por tema e explica o que cada número
          significa. Os dados são atualizados automaticamente.
        </p>
      </section>

      <section aria-labelledby="destaque" className="mb-14">
        <h2 id="destaque" className="mb-4 text-sm font-semibold uppercase tracking-wider text-suave">
          Destaque da semana
        </h2>
        <Link
          href="/saude/arboviroses/"
          className="group block rounded-2xl border border-borda bg-white p-6 shadow-sm transition hover:border-marca-600 hover:shadow-md sm:p-8"
        >
          <p className="text-base text-suave">
            Dengue nas capitais · semana {ref.semana} de {ref.ano} ({periodoSemana(ref.inicio)})
          </p>
          <p className="mt-3 text-2xl font-semibold leading-snug sm:text-3xl">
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
