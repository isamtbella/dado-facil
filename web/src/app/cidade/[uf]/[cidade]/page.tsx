import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BotaoRelatorio } from "@/components/BotaoRelatorio";
import { AcoesCidade } from "@/components/cidade/AcoesCidade";
import { BuscaCidade } from "@/components/cidade/BuscaCidade";
import { BlocoSecao, Destaques } from "@/components/cidade/Secoes";
import { acharCidade, listarCidades, perfilCidade, slugCidade } from "@/lib/cidades";
import { numero } from "@/lib/formato";

export const dynamicParams = false;

export async function generateStaticParams() {
  return (await listarCidades()).map((c) => ({ uf: c.uf.toLowerCase(), cidade: slugCidade(c.nome) }));
}

async function carregar(params: Promise<{ uf: string; cidade: string }>) {
  const { uf, cidade } = await params;
  const c = await acharCidade(uf, cidade);
  if (!c) notFound();
  return perfilCidade(c);
}

export async function generateMetadata({ params }: PageProps<"/cidade/[uf]/[cidade]">): Promise<Metadata> {
  const p = await carregar(params);
  const temas = p.secoes.flatMap((s) => s.itens.map((i) => i.tema.toLowerCase())).slice(0, 6);
  return {
    title: `${p.nome} (${p.uf}) em números: ${temas.slice(0, 4).join(", ")} e mais`,
    description: `Tudo o que o Dado Fácil tem sobre ${p.nome}, ${p.estado}, numa página: ${temas.join(", ")} e outros temas, com a fonte oficial de cada número.`,
  };
}

export default async function PaginaCidade({ params }: PageProps<"/cidade/[uf]/[cidade]">) {
  const p = await carregar(params);

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      <header className="mb-6">
        <p className="text-sm font-semibold uppercase tracking-wider text-marca-700">
          <Link href="/cidade/" className="hover:underline">
            Cidades
          </Link>{" "}
          · {p.estado}
        </p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight sm:text-5xl">{p.nome}</h1>
        <p className="mt-3 max-w-3xl text-lg text-suave">
          {p.capital ? `Capital de ${p.estado}` : `${p.estado}`}
          {p.pop ? ` · ${numero(p.pop)} moradores no Censo 2022` : ""}. Tudo o que o site tem sobre a cidade,
          tema por tema, com o link para a página completa de cada um.
        </p>
        <div className="flex flex-wrap gap-x-3">
          <AcoesCidade
            perfil={{
              nome: p.nome,
              uf: p.uf,
              estado: p.estado,
              capital: p.capital,
              pop: p.pop,
              caminho: p.caminho,
              destaques: p.destaques,
              secoes: p.secoes.map((s) => ({ id: s.id, titulo: s.titulo, n: s.itens.length })),
            }}
          />
          <BotaoRelatorio />
        </div>
      </header>

      <Destaques itens={p.destaques} />

      <nav aria-label="Temas desta página" className="mt-6 flex flex-wrap gap-2 print:hidden">
        {p.secoes.map((s) => (
          <a
            key={s.id}
            href={`#${s.id}`}
            className="rounded-full border border-borda bg-white px-4 py-1.5 text-base font-semibold text-marca-800 no-underline hover:border-marca-600"
          >
            {s.titulo}
          </a>
        ))}
      </nav>

      <div className="mt-6 space-y-6">
        {p.secoes.map((s) => (
          <BlocoSecao key={s.id} secao={s} />
        ))}
      </div>

      {(p.parecidas.length > 0 || p.vizinhas.length > 0) && (
        <section className="mt-6 grid gap-6 lg:grid-cols-2 print:hidden">
          {p.parecidas.length > 0 && (
            <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
              <h2 className="text-2xl font-semibold">Cidades parecidas</h2>
              <p className="mt-2 text-base text-suave">
                Pelo tamanho, saneamento e postos de saúde por morador (
                <Link href="/laboratorio/cidades/" className="font-semibold text-marca-700 hover:underline">
                  como calculamos
                </Link>
                ).
              </p>
              <ul className="mt-4 flex flex-wrap gap-2">
                {p.parecidas.map((c) => (
                  <li key={c.codigo}>
                    <Link
                      href={c.caminho}
                      className="inline-block rounded-full border border-borda px-3 py-1 text-base no-underline hover:border-marca-600"
                    >
                      {c.nome} <span className="text-suave">({c.uf})</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </article>
          )}
          {p.vizinhas.length > 0 && (
            <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
              <h2 className="text-2xl font-semibold">Outras cidades de {p.estado}</h2>
              <ul className="mt-4 flex flex-wrap gap-2">
                {p.vizinhas.map((c) => (
                  <li key={c.caminho}>
                    <Link
                      href={c.caminho}
                      className="inline-block rounded-full border border-borda px-3 py-1 text-base no-underline hover:border-marca-600"
                    >
                      {c.nome}
                    </Link>
                  </li>
                ))}
              </ul>
              <div className="mt-5">
                <BuscaCidade titulo="Outra cidade" compacta />
              </div>
            </article>
          )}
        </section>
      )}

      <section className="mt-6 rounded-2xl border border-borda bg-white p-6 sm:p-7">
        <h2 className="text-2xl font-semibold">Como ler</h2>
        <ul className="mt-4 list-disc space-y-2 pl-5 text-base">
          <li>
            Os números são os mesmos das páginas de cada tema, com a mesma fonte oficial e o mesmo período. Cada
            tema tem a sua data: o Censo é de 2022, a vacinação cobre os últimos 12 meses, o nível do rio é de hoje.
          </li>
          <li>
            A posição no estado compara só as cidades de {p.estado}. Ficar em 1º não quer dizer melhor nem pior:
            depende do tema.
          </li>
          <li>
            Os temas que não aparecem aqui não têm dado por município (alguns só existem para o estado ou para a
            capital) ou não têm registro para {p.nome}.
          </li>
          <li>
            Os números desta página também estão em{" "}
            <a href={`${p.caminho}dados.json`} className="font-semibold text-marca-700 hover:underline">
              formato JSON
            </a>
            , para quem quiser reaproveitar.
          </li>
        </ul>
      </section>
    </div>
  );
}
