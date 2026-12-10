import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { BotaoRelatorio } from "@/components/BotaoRelatorio";
import { ComoCalculamos } from "@/components/ComoCalculamos";
import { PainelTemperatura } from "@/components/temperatura/PainelTemperatura";
import { CALCULOS } from "@/lib/calculos";
import { lerCalor } from "@/lib/dados";
import { dataBR } from "@/lib/formato";

export const metadata: Metadata = {
  title:
    "Temperatura nas capitais: calor e frio dos próximos dias contra o normal",
  description:
    "As temperaturas máxima e mínima e a sensação térmica dos próximos 7 dias em cada capital, comparadas com o normal da época, e quantos dias muito quentes e noites muito frias houve em cada ano desde 1981.",
};

export default async function PaginaTemperatura() {
  const dados = await lerCalor();

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      <header className="mb-6">
        <p className="text-sm font-semibold uppercase tracking-wider text-marca-700">
          Meio ambiente
        </p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight">Temperatura</h1>
        <p className="mt-3 max-w-3xl text-lg text-suave">
          O calor e o frio dos próximos dias na sua capital, comparados com o
          que é normal para esta época do ano, e se os dias muito quentes e as
          noites muito frias estão ficando mais ou menos comuns.
          {dados && ` Previsão a partir de ${dataBR(dados.data_ref)}.`}
        </p>
        <BotaoRelatorio />
      </header>

      {dados ? (
        <PainelTemperatura dados={dados} />
      ) : (
        <p className="rounded-2xl border border-borda bg-white p-6 text-lg">
          Os dados desta página estão sendo preparados.
        </p>
      )}

      <section className="mt-6 grid gap-6 lg:grid-cols-2">
        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">Como ler</h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-base">
            <li>
              <strong>Máxima:</strong> a temperatura mais alta do dia, à sombra,
              a 2 metros do chão.
            </li>
            <li>
              <strong>Sensação térmica:</strong> o calor que o corpo sente,
              juntando temperatura, umidade e vento. Com o ar úmido, o suor
              evapora menos e a sensação passa da temperatura.
            </li>
            <li>
              <strong>Mínima:</strong> a temperatura mais baixa do dia, em geral
              de madrugada.
            </li>
            <li>
              <strong>Normal para a época:</strong> a máxima e a mínima mais
              comuns nesta data nos 30 anos anteriores.
            </li>
          </ul>
          <p className="mt-4 text-base">
            Em dias de calor forte, beba água ao longo do dia, evite sol entre
            10h e 16h e fique de olho em crianças pequenas e idosos. No frio, o
            cuidado maior é com bebês, idosos e quem dorme na rua. Para alertas
            oficiais, siga o INMET e a Defesa Civil.
          </p>
          <p className="mt-3 text-base">
            A temperatura da sua cidade está mudando com os anos? Veja o
            experimento{" "}
            <Link
              href="/laboratorio/temperatura/"
              className="font-semibold text-marca-700 hover:underline"
            >
              A temperatura da sua cidade está mudando?
            </Link>
            , no Laboratório.
          </p>
        </article>

        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">Sobre os dados</h2>
          <div className="mt-4 space-y-3 text-base">
            <p>
              O histórico vem do <strong>ERA5</strong>, a reanálise do clima do
              programa Copernicus (União Europeia): uma reconstrução de cada dia
              desde 1940, feita com estações, satélites e balões, numa grade de
              cerca de 25 km. A previsão vem dos modelos de previsão do tempo.
              Os dois chegam pela API aberta do Open-Meteo.
            </p>
            <p>
              Por ser uma média de uma área, o ERA5 costuma ficar um pouco
              abaixo do termômetro de uma rua no sol. Serve para comparar dias e
              anos entre si, não para dizer a temperatura exata de um bairro.
            </p>
          </div>
          <a
            href="https://portal.inmet.gov.br/"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 inline-flex items-center gap-2 font-semibold text-marca-700 hover:underline"
          >
            Alertas e medições do INMET{" "}
            <ExternalLink size={18} aria-hidden="true" />
          </a>
        </article>
      </section>

      <ComoCalculamos {...CALCULOS.temperatura} />
    </div>
  );
}
