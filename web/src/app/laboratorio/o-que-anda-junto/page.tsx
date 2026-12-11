import type { Metadata } from "next";
import Link from "next/link";
import { FlaskConical } from "lucide-react";
import { ComoCalculamos } from "@/components/ComoCalculamos";
import { AndaJunto } from "@/components/laboratorio/AndaJunto";
import { lerComparacao, lerModeloEstados } from "@/lib/dados";

export const metadata: Metadata = {
  title: "Laboratório: o que anda junto entre os estados",
  description:
    "Experimento com correlação e teste de permutação: estados com mais desmatamento têm mais queimadas? Mais esgoto, menos dengue? O que os dados dos 27 estados mostram, e o que é só acaso.",
};

export default async function PaginaAndaJunto() {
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
          O que anda junto?
        </h1>
        <p className="mt-3 max-w-3xl text-lg text-suave">
          Escolha dois temas e veja se os estados que ficam no alto de um também
          ficam no alto do outro, com um teste para separar relação de acaso.
          Andar junto não quer dizer que um causa o outro. Os dados são os da
          página{" "}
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
        <AndaJunto modelo={modelo} comparacao={comparacao} />
      ) : (
        <p className="rounded-2xl border border-borda bg-white p-6 text-lg">
          O experimento aparece depois da próxima atualização dos dados.
        </p>
      )}

      <ComoCalculamos
        fonte="Os indicadores da página Compare estados (um valor por estado em cada tema, em proporção)."
        itens={[
          {
            titulo: "A relação",
            texto:
              "Correlação de Spearman: compara a ordem dos estados nos dois temas, de -1 (ordem oposta) a +1 (mesma ordem). Por usar só a ordem, um estado muito fora da curva não domina a conta.",
          },
          {
            titulo: "Relação ou acaso",
            texto:
              "Teste de permutação: embaralhamos 5.000 vezes os valores de um dos temas entre os estados e vemos em quantas vezes aparece, por acaso, uma relação tão forte quanto a real. Como testamos muitos pares ao mesmo tempo, alguns passariam por sorte; a correção de Benjamini-Hochberg ajusta isso. Um par só é chamado de relação clara com o valor corrigido abaixo de 10% e pelo menos 20 estados com os dois dados.",
          },
          {
            titulo: "O que ele não sabe",
            texto:
              "Andar junto não é causa: dois temas podem subir juntos porque os dois dependem de uma terceira coisa (o tamanho da zona rural, a região, o clima). E 27 estados são poucos: relações fracas de verdade podem não aparecer.",
          },
        ]}
      />
    </div>
  );
}
