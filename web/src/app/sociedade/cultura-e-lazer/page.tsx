import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { lerCultura } from "@/lib/dados";
import { ESTADOS } from "@/lib/estados";
import { dataBR, numero } from "@/lib/formato";

export const metadata: Metadata = {
  title:
    "Cultura e lazer: cinemas, bibliotecas e equipamentos culturais no seu município",
  description:
    "Quantas salas de cinema funcionam em cada cidade (Ancine), quais bibliotecas estão no cadastro nacional (SNBP) e o que cada prefeitura informou sobre museus, teatros, centros culturais, ginásios e gestão da cultura (IBGE, MUNIC 2021).",
};

const pct = (parte: number, total: number) =>
  total ? `${numero((100 * parte) / total)}%` : "—";

function Cartao({
  titulo,
  valor,
  detalhe,
}: {
  titulo: string;
  valor: string;
  detalhe: string;
}) {
  return (
    <div className="min-w-0 rounded-xl border border-borda p-4">
      <p className="text-left text-sm text-suave">{titulo}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums text-marca-800 sm:text-3xl">
        {valor}
      </p>
      <p className="mt-1 text-left text-sm">{detalhe}</p>
    </div>
  );
}

const FONTES = [
  [
    "Salas de exibição e complexos registrados (Ancine)",
    "https://dados.gov.br/dados/organizacoes/visualizar/agencia-nacional-do-cinema-ancine",
  ],
  [
    "Cadastro de bibliotecas 2025-2026 (SNBP, Ministério da Cultura)",
    "https://dados.cultura.gov.br/dataset/7d493fc6-e9b0-42d2-862b-161a9a0dd78d",
  ],
  [
    "Pesquisa de Informações Básicas Municipais, MUNIC 2021 (IBGE)",
    "https://www.ibge.gov.br/estatisticas/sociais/educacao/10586",
  ],
] as const;

export default async function PaginaCultura() {
  const r = await lerCultura();
  const b = r?.brasil;

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      <header className="mb-6">
        <p className="text-sm font-semibold uppercase tracking-wider text-marca-700">
          Sociedade
        </p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight">
          Cultura e lazer
        </h1>
        <p className="mt-3 max-w-3xl text-lg text-suave">
          Quantas salas de cinema funcionam em cada cidade, quais bibliotecas
          estão no cadastro nacional e o que cada prefeitura informou sobre
          museus, teatros, centros culturais, ginásios e a gestão da cultura. Os
          números de cada município estão na página da{" "}
          <Link
            href="/cidade/"
            className="font-semibold text-marca-700 hover:underline"
          >
            sua cidade
          </Link>
          .
        </p>
      </header>

      {r && b ? (
        <>
          <section className="rounded-2xl border border-borda bg-white p-6 sm:p-8">
            <h2 className="text-2xl font-semibold">No Brasil</h2>
            <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Cartao
                titulo="Salas de cinema em funcionamento"
                valor={numero(b.salas)}
                detalhe={`${numero(b.lugares)} lugares, em ${numero(b.com_cinema)} municípios`}
              />
              <Cartao
                titulo="Municípios com sala de cinema"
                valor={pct(b.com_cinema, b.municipios)}
                detalhe={`${numero(b.com_cinema)} de ${numero(b.municipios)}`}
              />
              <Cartao
                titulo="Prefeituras que informaram ter biblioteca pública"
                valor={pct(b.com_biblioteca_munic, b.municipios)}
                detalhe="MUNIC 2021, resposta da prefeitura"
              />
              <Cartao
                titulo="Bibliotecas no cadastro nacional"
                valor={numero(b.bib_publicas + b.bib_comunitarias)}
                detalhe={`${numero(b.bib_publicas)} públicas e ${numero(b.bib_comunitarias)} comunitárias (SNBP)`}
              />
            </div>

            <h3 className="mt-8 text-xl font-semibold">Por estado</h3>
            <p className="mt-1 text-sm text-suave">Em ordem alfabética.</p>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[40rem] text-left text-base">
                <thead>
                  <tr className="border-b border-borda text-sm text-suave">
                    <th scope="col" className="py-2 pr-3 font-medium">
                      Estado
                    </th>
                    <th
                      scope="col"
                      className="py-2 pr-3 text-right font-medium"
                    >
                      Salas de cinema
                    </th>
                    <th
                      scope="col"
                      className="py-2 pr-3 text-right font-medium"
                    >
                      Municípios com cinema
                    </th>
                    <th
                      scope="col"
                      className="py-2 pr-3 text-right font-medium"
                    >
                      Com biblioteca pública (MUNIC)
                    </th>
                    <th scope="col" className="py-2 text-right font-medium">
                      Bibliotecas no SNBP
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {ESTADOS.filter(([s]) => r.ufs[s]).map(([s, nome]) => {
                    const u = r.ufs[s];
                    return (
                      <tr key={s} className="border-b border-borda">
                        <td className="py-2 pr-3">{nome}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">
                          {numero(u.salas)}
                        </td>
                        <td className="py-2 pr-3 text-right tabular-nums">
                          {numero(u.com_cinema)} de {numero(u.municipios)}
                        </td>
                        <td className="py-2 pr-3 text-right tabular-nums">
                          {pct(u.com_biblioteca_munic, u.municipios)}
                        </td>
                        <td className="py-2 text-right tabular-nums">
                          {numero(u.bib_publicas + u.bib_comunitarias)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : (
        <p className="rounded-2xl border border-borda bg-white p-6 text-lg">
          Os dados desta página estão sendo preparados.
        </p>
      )}

      <section className="mt-6 grid gap-6 lg:grid-cols-2">
        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">
            O que estes números mostram
          </h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-base">
            <li>
              <strong>Cinemas:</strong> salas registradas na Ancine com situação
              &quot;em funcionamento&quot;. Salas fechadas, inclusive as
              fechadas por um tempo, não entram.
            </li>
            <li>
              <strong>Bibliotecas no cadastro nacional:</strong> o cadastro do
              Sistema Nacional de Bibliotecas Públicas é novo e depende de cada
              biblioteca se inscrever. Uma cidade sem biblioteca na lista pode
              ter uma que ainda não se cadastrou.
            </li>
            <li>
              <strong>MUNIC 2021:</strong> o que cada prefeitura respondeu ao
              IBGE em 2021 sobre equipamentos que existem na cidade (biblioteca
              pública, museu, teatro, centro cultural, estádio ou ginásio,
              livraria, galeria de arte, clube) e sobre plano, conselho e fundo
              de cultura e a Lei Aldir Blanc. Pode ter mudado desde então.
            </li>
          </ul>
        </article>

        <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 className="text-2xl font-semibold">Sobre os dados</h2>
          {r && (
            <p className="mt-4 text-base">
              Arquivos da Ancine e do SNBP baixados em{" "}
              {dataBR(r.arquivos_em.ancine)} e {dataBR(r.arquivos_em.snbp)}. Os
              municípios são ligados pelo nome e pela UF.
            </p>
          )}
          <ul className="mt-4 space-y-3">
            {FONTES.map(([nome, url]) => (
              <li key={url}>
                <a
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 font-semibold text-marca-700 hover:underline"
                >
                  {nome} <ExternalLink size={18} aria-hidden="true" />
                </a>
              </li>
            ))}
          </ul>
        </article>
      </section>
    </div>
  );
}
