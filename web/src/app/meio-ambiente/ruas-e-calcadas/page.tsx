import type { Metadata } from "next";
import { ExternalLink } from "lucide-react";
import { BotaoRelatorio } from "@/components/BotaoRelatorio";
import { ComoCalculamos } from "@/components/ComoCalculamos";
import { PainelEntorno } from "@/components/entorno/PainelEntorno";
import { CALCULOS } from "@/lib/calculos";
import { lerEntorno } from "@/lib/dados";

export const metadata: Metadata = {
  title: "Ruas e calçadas: árvores, calçadas, rampas e iluminação no seu município (Censo 2022)",
  description:
    "Quantos moradores vivem em ruas com árvores, calçada, rampa para cadeirante, iluminação, pavimentação, bueiro, ponto de ônibus e ciclovia no seu estado e município, com os dados do Censo 2022 do IBGE.",
};

export default async function PaginaEntorno() {
  const resumo = await lerEntorno();

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      <header className="mb-6">
        <p className="text-sm font-semibold uppercase tracking-wider text-marca-700">
          Meio ambiente
        </p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight">Ruas e calçadas</h1>
        <p className="mt-3 max-w-3xl text-lg text-suave">
          Quantas pessoas moram em ruas com árvores, calçada, rampa para cadeirante, iluminação e
          asfalto no seu estado e no seu município.
        </p>
        <BotaoRelatorio />
      </header>

      {resumo ? (
        <PainelEntorno resumo={resumo} />
      ) : (
        <p className="rounded-2xl border border-borda bg-white p-6 text-lg">
          Os dados desta página estão sendo preparados.
        </p>
      )}

      <section className="mt-6 grid gap-6 lg:grid-cols-2">
        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">Por que isso importa</h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-base">
            <li>Árvores dão sombra e deixam a rua mais fresca nos dias de calor.</li>
            <li>
              Calçada livre e rampa permitem que cadeirantes, idosos e pessoas com carrinho de
              bebê andem com segurança.
            </li>
            <li>Bueiros escoam a água da chuva e ajudam a evitar alagamentos.</li>
          </ul>
        </article>
        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">Quem cuida</h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-base">
            <li>
              Calçadas, plantio e poda de árvores, iluminação e bueiros são responsabilidade da
              prefeitura. Em muitas cidades, a calçada em frente ao imóvel é responsabilidade do
              dono, seguindo as regras da prefeitura.
            </li>
            <li>
              Pedidos de poda, plantio, conserto de iluminação ou calçada vão para a ouvidoria ou
              o aplicativo de serviços da prefeitura.
            </li>
          </ul>
          <a
            href="https://www.ibge.gov.br/geociencias/organizacao-do-territorio/tipologias-do-territorio/24702-caracteristicas-urbanisticas-do-entorno-dos-domicilios.html"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 inline-flex items-center gap-2 font-semibold text-marca-700 hover:underline"
          >
            Pesquisa do IBGE <ExternalLink size={18} aria-hidden="true" />
          </a>
        </article>
      </section>

      <ComoCalculamos {...CALCULOS.entorno} />
    </div>
  );
}
