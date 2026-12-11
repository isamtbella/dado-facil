import type { Metadata } from "next";
import Link from "next/link";
import { FlaskConical } from "lucide-react";
import { ComoCalculamos } from "@/components/ComoCalculamos";
import { EstadosParecidos } from "@/components/laboratorio/EstadosParecidos";
import { lerComparacao, lerModeloEstados } from "@/lib/dados";

export const metadata: Metadata = {
  title: "Laboratório: estados parecidos com o seu",
  description:
    "Experimento: quais estados têm o perfil mais parecido com o seu nos temas do Dado Fácil (preços, saúde, meio ambiente, transporte), e em que eles se parecem e diferem.",
};

export default async function PaginaEstadosParecidos() {
  const [modelo, comparacao] = await Promise.all([
    lerModeloEstados(),
    lerComparacao(),
  ]);

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      <header className="mb-6">
        <Link
          href="/laboratorio/"
          className="inline-flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-marca-700 no-underline hover:underline"
        >
          <FlaskConical size={18} aria-hidden="true" />
          Laboratório · experimental
        </Link>
        <h1 className="mt-2 text-4xl font-bold tracking-tight">
          Estados parecidos com o seu
        </h1>
        <p className="mt-3 max-w-3xl text-lg text-suave">
          Juntando todos os temas, quais estados têm o perfil mais parecido com
          o seu, e em que eles se parecem e diferem. Para ver dois estados lado
          a lado, use{" "}
          <Link
            href="/comparar/"
            className="font-semibold text-marca-700 hover:underline"
          >
            Compare estados
          </Link>
          .
        </p>
      </header>

      {modelo && comparacao ? (
        <EstadosParecidos modelo={modelo} comparacao={comparacao} />
      ) : (
        <p className="rounded-2xl border border-borda bg-white p-6 text-lg">
          O experimento aparece depois da próxima atualização dos dados.
        </p>
      )}

      <ComoCalculamos
        fonte="Os indicadores da página Compare estados (um valor por estado em cada tema, em proporção)."
        itens={[
          {
            titulo: "Cada tema na mesma escala",
            texto:
              "Em cada tema, os estados são postos em ordem e ganham uma nota de 0 (o menor valor) a 100 (o maior). Assim, preço em reais e casos por 100 mil pesam igual.",
          },
          {
            titulo: "A distância",
            texto:
              "Entre dois estados, a diferença média dessa nota nos temas que os dois têm (pelo menos 8). Os 3 com a menor diferença são os mais parecidos. Os temas em que mais se parecem e mais diferem vêm da mesma conta, tema a tema.",
          },
          {
            titulo: "O que ele não sabe",
            texto:
              "Só olha os temas do site, que não são tudo sobre um estado. E todos os temas pesam igual: dois estados podem ser parecidos aqui e muito diferentes em coisas que o site não mede.",
          },
        ]}
      />
    </div>
  );
}
