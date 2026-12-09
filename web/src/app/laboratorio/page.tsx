import type { Metadata } from "next";
import Link from "next/link";
import { SaudeModelos } from "@/components/laboratorio/SaudeModelos";
import { lerHistoricoModelos } from "@/lib/dados";
import { ArrowRight, Bug, Car, Flame, FlaskConical, MapPinned, Plane, Zap } from "lucide-react";

export const metadata: Metadata = {
  title: "Laboratório",
  description:
    "Experimentos com modelos estatísticos a partir dos dados abertos: dengue, bandeira tarifária, focos de queimada, atraso de voo, cidades parecidas e gravidade dos acidentes, com a conta e o teste à mostra.",
};

const EXPERIMENTOS = [
  {
    href: "/laboratorio/dengue/",
    icone: Bug,
    titulo: "Dengue nas próximas semanas",
    pergunta: "Quantos casos de dengue esperar nas próximas 4 semanas em cada capital, pela tendência recente.",
    tecnica: "Regressão de Poisson",
    novo: true,
  },
  {
    href: "/laboratorio/bandeira/",
    icone: Zap,
    titulo: "Vem bandeira vermelha na conta de luz?",
    pergunta: "A chance de cada bandeira tarifária no próximo mês, pelo nível dos reservatórios e o preço da energia no mercado.",
    tecnica: "Regressão logística multinomial",
    novo: true,
  },
  {
    href: "/laboratorio/queimadas/",
    icone: Flame,
    titulo: "Focos de queimada no próximo mês",
    pergunta:
      "Quantos focos esperar no seu estado neste mês, e se o ano está mais seco que o normal.",
    tecnica: "Regressão de Poisson",
    novo: false,
  },
  {
    href: "/laboratorio/atraso-de-voos/",
    icone: Plane,
    titulo: "Chance de atraso de voo",
    pergunta:
      "Qual a chance de um voo decolar atrasado, pelo aeroporto, companhia, horário, dia e mês.",
    tecnica: "Regressão logística",
    novo: false,
  },
  {
    href: "/laboratorio/cidades/",
    icone: MapPinned,
    titulo: "Cidades parecidas com a sua",
    pergunta: "Grupos de cidades com perfil parecido e as 5 mais parecidas com a sua, para comparar com quem tem o mesmo tamanho.",
    tecnica: "Agrupamento k-means",
    novo: true,
  },
  {
    href: "/laboratorio/acidentes/",
    icone: Car,
    titulo: "Quando o acidente na estrada é mais grave?",
    pergunta: "A chance de um acidente numa rodovia federal ter morte ou ferido grave, pelo horário, dia, rodovia e estado.",
    tecnica: "Regressão logística",
    novo: true,
  },
];

export default async function PaginaLaboratorio() {
  const historico = await lerHistoricoModelos();
  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      <header className="mb-6">
        <p className="inline-flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-marca-700">
          <FlaskConical size={18} aria-hidden="true" />
          Laboratório · experimental
        </p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight">Laboratório</h1>
        <p className="mt-3 max-w-3xl text-lg text-suave">
          Experimentos com modelos estatísticos simples a partir dos mesmos
          dados abertos do site. Não são dados oficiais: são estimativas feitas
          aqui, sempre com a conta explicada e o teste de quanto o modelo
          acerta.
        </p>
      </header>

      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {EXPERIMENTOS.map((e) => (
          <li key={e.href}>
            <Link
              href={e.href}
              className="flex h-full flex-col rounded-2xl border border-borda bg-white p-6 no-underline hover:border-marca-600 hover:bg-marca-50"
            >
              <span className="flex items-center gap-3">
                <e.icone
                  size={24}
                  className="text-marca-700"
                  aria-hidden="true"
                />
                <span className="text-sm font-semibold uppercase tracking-wider text-suave">
                  {e.tecnica}
                </span>
                {e.novo && (
                  <span className="rounded-full bg-marca-700 px-2 py-0.5 text-xs font-bold uppercase tracking-wider text-white">
                    Novo
                  </span>
                )}
              </span>
              <span className="mt-3 text-xl font-semibold text-marca-800">
                {e.titulo}
              </span>
              <span className="mt-1 text-base text-suave">{e.pergunta}</span>
              <span className="mt-4 inline-flex items-center gap-1 font-semibold text-marca-700">
                Abrir <ArrowRight size={18} aria-hidden="true" />
              </span>
            </Link>
          </li>
        ))}
      </ul>

      {historico && <SaudeModelos historico={historico} />}
    </div>
  );
}
