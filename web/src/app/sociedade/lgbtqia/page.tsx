import type { Metadata } from "next";
import { ExternalLink } from "lucide-react";
import { BotaoRelatorio } from "@/components/BotaoRelatorio";
import { ComoCalculamos } from "@/components/ComoCalculamos";
import { PainelLgbt } from "@/components/lgbt/PainelLgbt";
import { CALCULOS } from "@/lib/calculos";
import { lerLgbt } from "@/lib/dados";

export const metadata: Metadata = {
  title: "Pessoas LGBTQIA+: o que os dados oficiais mostram",
  description:
    "O que as pesquisas oficiais sabem sobre a população LGBTQIA+ no Brasil, as denúncias de violência ao Disque 100 no seu estado e onde buscar ajuda.",
};

const PNS: [string, number][] = [
  ["Homossexual (gay ou lésbica)", 1.2],
  ["Bissexual", 0.7],
  ["Outra orientação", 0.1],
  ["Não sabe", 1.1],
  ["Não quis responder", 2.3],
];

export default async function PaginaLgbt() {
  const resumo = await lerLgbt();

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      <header className="mb-6">
        <p className="text-sm font-semibold uppercase tracking-wider text-marca-700">
          Sociedade
        </p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight">
          Pessoas LGBTQIA+
        </h1>
        <p className="mt-3 max-w-3xl text-lg text-suave">
          O que os dados oficiais sabem sobre lésbicas, gays, bissexuais,
          pessoas trans e outras identidades no Brasil, as denúncias de
          violência no seu estado e o que ainda não é medido.
        </p>
        <BotaoRelatorio />
      </header>

      <section
        aria-labelledby="quantas"
        className="mb-6 rounded-2xl border border-borda bg-white p-6 sm:p-8"
      >
        <h2 id="quantas" className="text-2xl font-semibold">
          Quantas pessoas: o que se sabe
        </h2>
        <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-2">
          <div className="min-w-0 space-y-3 text-base">
            <p>
              O <strong>Censo 2022</strong> não perguntou orientação sexual nem
              identidade de gênero. A única pesquisa oficial nacional que
              perguntou foi a{" "}
              <strong>Pesquisa Nacional de Saúde de 2019</strong>, do IBGE, só
              sobre orientação sexual e só para adultos.
            </p>
            <p>
              Nela, <strong>2,9 milhões de adultos</strong> (1,8%) se declararam
              homossexuais ou bissexuais, e 3,6 milhões preferiram não
              responder. O próprio IBGE avisa que o número deve estar abaixo da
              realidade: é quem se sentiu à vontade para responder.
            </p>
            <p>
              <strong>Pessoas trans e não binárias</strong> não foram contadas
              por nenhuma pesquisa oficial nacional até hoje.
            </p>
          </div>
          <div className="min-w-0">
            <h3 className="text-lg font-semibold">
              Adultos, por orientação sexual declarada (PNS 2019)
            </h3>
            <p className="text-sm text-suave">
              94,8% se declararam heterossexuais. Os demais:
            </p>
            <ul className="mt-3 space-y-2.5">
              {PNS.map(([nome, v]) => (
                <li key={nome}>
                  <div className="flex justify-between gap-3 text-base">
                    <span>{nome}</span>
                    <span className="tabular-nums text-suave">
                      {v.toLocaleString("pt-BR")}%
                    </span>
                  </div>
                  <div className="mt-1 h-2 rounded-full bg-slate-100">
                    <div
                      className="h-2 rounded-full bg-marca-700"
                      style={{ width: `${(100 * v) / 2.3}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {resumo ? (
        <PainelLgbt resumo={resumo} />
      ) : (
        <p className="rounded-2xl border border-borda bg-white p-6 text-lg">
          Os dados de denúncias estão sendo preparados.
        </p>
      )}

      <section className="mt-6 grid gap-6 lg:grid-cols-2">
        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">Onde buscar ajuda</h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-base">
            <li>
              <strong>Disque 100</strong>: denúncias de violação de direitos
              humanos, ligação gratuita, 24 horas, todos os dias. Também pelo
              WhatsApp (61) 99611-0100. Pode ser anônimo.
            </li>
            <li>
              Em perigo agora, ligue <strong>190</strong> (Polícia Militar).
            </li>
            <li>
              No SUS, o uso do <strong>nome social</strong> é um direito: peça
              que ele seja registrado no seu cadastro.
            </li>
            <li>
              Discriminação por orientação sexual ou identidade de gênero é
              crime no Brasil, equiparado ao racismo por decisão do Supremo
              Tribunal Federal (2019).
            </li>
          </ul>
        </article>

        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">Sobre os dados</h2>
          <div className="mt-4 space-y-3 text-base">
            <p>
              <strong>Disque 100</strong>: microdados das denúncias publicados
              pelo Ministério dos Direitos Humanos e da Cidadania. Mostramos só
              estados, nunca cidades, para não expor ninguém.
            </p>
            <p>
              <strong>PNS 2019</strong>: Pesquisa Nacional de Saúde, do IBGE.
            </p>
          </div>
          <div className="mt-5 flex flex-col gap-2">
            <a
              href="https://www.gov.br/mdh/pt-br/acesso-a-informacao/dados-abertos/disque100"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 font-semibold text-marca-700 hover:underline"
            >
              Dados abertos do Disque 100{" "}
              <ExternalLink size={18} aria-hidden="true" />
            </a>
            <a
              href="https://agenciadenoticias.ibge.gov.br/agencia-noticias/2012-agencia-de-noticias/noticias/33785-em-pesquisa-inedita-do-ibge-2-9-milhoes-de-adultos-se-declararam-homossexuais-ou-bissexuais-em-2019"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 font-semibold text-marca-700 hover:underline"
            >
              PNS 2019: orientação sexual (IBGE){" "}
              <ExternalLink size={18} aria-hidden="true" />
            </a>
          </div>
        </article>
      </section>

      <ComoCalculamos {...CALCULOS.lgbt} />
    </div>
  );
}
