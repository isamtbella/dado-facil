// Os números da página da cidade em JSON (/cidade/ro/porto-velho/dados.json).
// Servem ao modo incorporar e a quem quiser reaproveitar os dados de uma cidade.
import { acharCidade, listarCidades, perfilCidade, slugCidade } from "@/lib/cidades";

export const dynamic = "force-static";
export const dynamicParams = false;

export async function generateStaticParams() {
  return (await listarCidades()).map((c) => ({ uf: c.uf.toLowerCase(), cidade: slugCidade(c.nome) }));
}

export async function GET(_: Request, { params }: { params: Promise<{ uf: string; cidade: string }> }) {
  const { uf, cidade } = await params;
  const c = await acharCidade(uf, cidade);
  if (!c) return new Response("Cidade não encontrada", { status: 404 });
  return Response.json(await perfilCidade(c));
}
