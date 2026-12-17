import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CompararCidades } from "@/components/cidade/CompararCidades";

export const metadata: Metadata = {
  title: "Compare cidades: vacinação, saneamento, Bolsa Família, escolas e mais, lado a lado",
  description:
    "Escolha duas cidades do Brasil e veja os números de cada uma lado a lado, tema por tema: vacinação, saneamento, Bolsa Família, gasto da prefeitura, escolas, frota, seca e mais.",
};

export default function PaginaCompararCidades() {
  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      <header className="mb-6">
        <p className="text-sm font-semibold uppercase tracking-wider text-marca-700">
          <Link href="/comparar/" className="hover:underline">
            Comparar
          </Link>
        </p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight">Compare cidades</h1>
        <p className="mt-3 max-w-3xl text-lg text-suave">
          Escolha duas cidades e veja os números de cada uma lado a lado, tema por tema. O endereço da página guarda
          a escolha: dá para mandar a comparação para alguém.
        </p>
      </header>

      <Suspense fallback={null}>
        <CompararCidades />
      </Suspense>

      <section className="mt-6 rounded-2xl border border-borda bg-white p-6 sm:p-7">
        <h2 className="text-2xl font-semibold">Como ler</h2>
        <ul className="mt-4 list-disc space-y-2 pl-5 text-base">
          <li>
            Os números são os mesmos das páginas de cada cidade e de cada tema, com a mesma fonte e o mesmo período.
          </li>
          <li>
            Para comparar cidades de tamanhos diferentes, prefira as taxas (por 100 ou por mil moradores, ou em %)
            aos totais.
          </li>
          <li>Quando uma cidade não tem dado num tema, a linha mostra um traço.</li>
        </ul>
      </section>
    </div>
  );
}
