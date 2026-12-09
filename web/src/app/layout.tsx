import type { Metadata } from "next";
import "@fontsource-variable/inter";
import "./globals.css";
import { Cabecalho } from "@/components/Cabecalho";
import { Impressao } from "@/components/Impressao";
import { MarcaRelatorio } from "@/components/MarcaRelatorio";
import { Rodape } from "@/components/Rodape";
import { lerMetadados } from "@/lib/dados";

export const metadata: Metadata = {
  title: { default: "Dado Fácil", template: "%s · Dado Fácil" },
  description: "Dados públicos do dia a dia, em linguagem simples: fáceis de entender e de acompanhar.",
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
        <main id="conteudo" className="flex-1">
          <Impressao />
          {children}
          <MarcaRelatorio />
        </main>
        <Rodape atualizadoEm={meta.atualizado_em} />
      </body>
    </html>
  );
}
