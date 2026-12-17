import type { Metadata } from "next";
import Link from "next/link";
import { BuscaCidade } from "@/components/cidade/BuscaCidade";
import { caminhoCidade, listarCidades } from "@/lib/cidades";
import { CAPITAIS, ESTADOS } from "@/lib/estados";
import { numero } from "@/lib/formato";

export const metadata: Metadata = {
  title: "Sua cidade em números: vacinação, saneamento, Bolsa Família, seca e mais",
  description:
    "Escolha qualquer um dos 5.570 municípios do Brasil e veja numa página só o que os dados públicos dizem sobre ele: vacinação, saneamento, Bolsa Família, escolas, seca, nível do rio, frota e mais.",
};

export default async function PaginaCidades() {
  const cidades = await listarCidades();
  const porUf: Record<string, typeof cidades> = {};
  for (const c of cidades) (porUf[c.uf] ??= []).push(c);

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      <header className="mb-6">
        <h1 className="text-4xl font-bold tracking-tight">Sua cidade em números</h1>
        <p className="mt-3 max-w-3xl text-lg text-suave">
          Escolha um dos {numero(cidades.length)} municípios do Brasil e veja numa página só o que o Dado Fácil
          tem sobre ele: saúde, dinheiro, meio ambiente, escolas, transporte e mais.
        </p>
      </header>

      <BuscaCidade />

      <section className="mt-6 rounded-2xl border border-borda bg-white p-6 sm:p-7">
        <h2 className="text-2xl font-semibold">Maiores cidades de cada estado</h2>
        <div className="mt-4 grid gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
          {ESTADOS.map(([uf, nome]) => {
            const lista = [...(porUf[uf] ?? [])].sort((a, b) => (b.pop ?? 0) - (a.pop ?? 0)).slice(0, 5);
            return (
              <div key={uf} className="min-w-0">
                <h3 className="text-lg font-semibold">{nome}</h3>
                <ul className="mt-1 space-y-0.5">
                  {lista.map((c) => (
                    <li key={c.codigo}>
                      <Link
                        href={caminhoCidade(c.uf, c.nome)}
                        className="text-base text-marca-700 hover:underline"
                      >
                        {c.nome}
                      </Link>
                      {CAPITAIS[uf] === c.codigo && <span className="text-sm text-suave"> · capital</span>}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
