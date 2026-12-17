import type { Metadata } from "next";
import "@fontsource-variable/inter";
import "./globals.css";
import { Cabecalho } from "@/components/Cabecalho";
import { Impressao } from "@/components/Impressao";
import { MarcaRelatorio } from "@/components/MarcaRelatorio";
import { Rodape } from "@/components/Rodape";
import { lerMetadados } from "@/lib/dados";

export const metadata: Metadata = {
  metadataBase: new URL("https://dado-facil.vercel.app"),
  title: { default: "Dado Fácil: dados públicos em linguagem simples", template: "%s · Dado Fácil" },
  description:
    "Dados públicos do dia a dia, em linguagem simples: dengue, queimadas, preço dos alimentos e combustíveis, dólar e inflação, emprego, conta de luz, saneamento e mais, com a fonte oficial de cada número.",
  applicationName: "Dado Fácil",
  keywords: ["dados abertos", "dados públicos", "linguagem simples", "dengue", "inflação", "queimadas", "Dado Fácil"],
  openGraph: {
    type: "website",
    locale: "pt_BR",
    siteName: "Dado Fácil",
    title: "Dado Fácil: dados públicos em linguagem simples",
    description: "Dados públicos do dia a dia, explicados em linguagem simples, com a fonte oficial de cada número.",
    // imagem de prévia do link (WhatsApp, LinkedIn...): PNG fixo em public/, vale para todas as páginas
    images: [{ url: "/og.png", width: 1200, height: 630, alt: "Dado Fácil: dados públicos em linguagem simples" }],
  },
  twitter: { card: "summary_large_image" },
  alternates: { canonical: "./" },
  // código de verificação do Google Search Console (Configurações > Verificação de propriedade > Tag HTML)
  verification: { google: process.env.NEXT_PUBLIC_GOOGLE_VERIFICACAO || undefined },
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const meta = await lerMetadados();
  return (
    <html lang="pt-BR" className="h-full" suppressHydrationWarning>
      <head>
        {/* tela clara ou escura antes de desenhar a página (sem piscar): escolha salva ou a do aparelho */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var t=localStorage.getItem("dadofacil:tema");document.documentElement.dataset.tema=t==="escuro"||t==="claro"?t:(matchMedia("(prefers-color-scheme: dark)").matches?"escuro":"claro")}catch(e){}`,
          }}
        />
      </head>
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
