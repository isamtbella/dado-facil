// Lista de todas as cidades para a busca "Sua cidade": [nome, UF, endereço da página, moradores].
// Gerada no build como arquivo estático (/cidade/indice.json).
import { caminhoCidade, listarCidades } from "@/lib/cidades";

export const dynamic = "force-static";

export async function GET() {
  const cidades = await listarCidades();
  return Response.json(cidades.map((c) => [c.nome, c.uf, caminhoCidade(c.uf, c.nome), c.pop]));
}
