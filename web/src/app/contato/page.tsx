import type { Metadata } from "next";
import Script from "next/script";
import { ExternalLink } from "lucide-react";

const FORMULARIO = "zEqd10";

export const metadata: Metadata = {
  title: "Fale com a gente",
  description: "Encontrou algum problema ou tem uma sugestão de tema para o Dado Fácil? Mande sua mensagem.",
};

export default function PaginaContato() {
  return (
    <div className="mx-auto max-w-3xl px-5 py-8">
      <header className="mb-6">
        <p className="text-sm font-semibold uppercase tracking-wider text-marca-700">Contato</p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight">Fale com a gente</h1>
        <p className="mt-3 text-lg text-suave">
          Encontrou um número estranho, algo difícil de entender ou tem uma ideia de tema? Conte aqui. Toda mensagem
          é lida.
        </p>
      </header>

      <section className="rounded-2xl border border-borda bg-white p-6 sm:p-8">
        <iframe
          data-tally-src={`https://tally.so/embed/${FORMULARIO}?alignLeft=1&hideTitle=1&transparentBackground=1&dynamicHeight=1`}
          src={`https://tally.so/embed/${FORMULARIO}?alignLeft=1&hideTitle=1&transparentBackground=1&dynamicHeight=1`}
          loading="lazy"
          width="100%"
          height="560"
          title="Formulário de contato do Dado Fácil"
          className="w-full border-0"
        />
        <p className="mt-4 text-sm text-suave">
          O formulário não carregou?{" "}
          <a
            href={`https://tally.so/r/${FORMULARIO}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-marca-700 hover:underline"
          >
            Abrir em outra aba <ExternalLink size={14} aria-hidden="true" />
          </a>
        </p>
      </section>

      <p className="mt-6 text-sm text-suave">
        O formulário é do Tally, serviço usado para receber as mensagens. O contato é opcional e serve só para
        responder você.
      </p>
      <Script src="https://tally.so/widgets/embed.js" strategy="lazyOnload" />
    </div>
  );
}
