import type { Metadata } from "next";
import "@fontsource-variable/inter";
import "./globals.css";
import { Cabecalho } from "@/components/Cabecalho";
import { Rodape } from "@/components/Rodape";
import { lerMetadados } from "@/lib/dados";

export const metadata: Metadata = {
  title: { default: "Monitora Cidadão", template: "%s · Monitora Cidadão" },
  description: "Dados públicos do dia a dia, explicados para qualquer pessoa entender e acompanhar.",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const meta = await lerMetadados();
  return (
    <html lang="pt-BR" className="h-full">
      <body className="flex min-h-full flex-col">
        <a href="#conteudo" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4">
          Pular para o conteúdo
        </a>
        <Cabecalho />
        {meta.amostra && (
          <div role="note" className="border-b border-amber-300 bg-amber-50">
            <p className="mx-auto max-w-6xl px-5 py-3 text-base text-amber-900">
              <strong>Versão de demonstração:</strong> os números exibidos são fictícios, gerados só para testar o
              site. Os dados reais entram na primeira atualização automática.
            </p>
          </div>
        )}
        <main id="conteudo" className="flex-1">
          {children}
        </main>
        <Rodape atualizadoEm={meta.atualizado_em} />
      </body>
    </html>
  );
}
