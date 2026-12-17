import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CorpoCidade } from "@/components/cidade/CorpoCidade";
import { acharCidade, listarCidadesProntas, perfilCidade, slugCidade } from "@/lib/cidades";

export const dynamicParams = false;

// Só as cidades maiores ganham página pronta no build (ver listarCidadesProntas); as demais abrem no
// mesmo endereço pela página /cidade/ver/, montada no navegador (redirecionamento em vercel.json).
export async function generateStaticParams() {
  return (await listarCidadesProntas()).map((c) => ({ uf: c.uf.toLowerCase(), cidade: slugCidade(c.nome) }));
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
  return <CorpoCidade p={await carregar(params)} />;
}
