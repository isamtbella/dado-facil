import { readFile } from "node:fs/promises";
import path from "node:path";
import type { MetadataRoute } from "next";
import { TEMAS } from "@/lib/temas";
import { caminhoCidade, listarCidadesProntas } from "@/lib/cidades";

export const dynamic = "force-static";

export const SITE = "https://dado-facil.vercel.app";

const OUTRAS = [
  "/",
  "/laboratorio/",
  "/laboratorio/gasolina/",
  "/laboratorio/rios/",
  "/laboratorio/temperatura/",
  "/laboratorio/o-que-anda-junto/",
  "/laboratorio/estados-parecidos/",
  "/laboratorio/dengue/",
  "/laboratorio/bandeira/",
  "/laboratorio/queimadas/",
  "/laboratorio/atraso-de-voos/",
  "/laboratorio/cidades/",
  "/laboratorio/acidentes/",
  "/comparar/",
  "/comparar/cidades/",
  "/cidade/",
  "/o-que-mudou/",
  "/pergunte/",
  "/sobre/",
  "/contato/",
];

/** Mapa do site para o Google: todos os temas, o Laboratório, as páginas fixas e as páginas prontas das cidades. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // data da última atualização dos dados (não a do build): o Google confia mais num lastmod que só muda
  // quando o conteúdo muda de verdade
  let agora = new Date();
  try {
    const meta = JSON.parse(
      await readFile(path.join(process.cwd(), "public", "dados", "metadados.json"), "utf-8"),
    ) as { atualizado_em?: string };
    if (meta.atualizado_em) agora = new Date(`${meta.atualizado_em}T12:00:00Z`);
  } catch {
    // sem metadados: fica a data do build
  }
  // só as cidades com página pronta no build (HTML com o conteúdo); as menores abrem por /cidade/ver/,
  // que fica fora do Google (ver cidade/ver/page.tsx)
  const cidades = (await listarCidadesProntas()).map((c) => caminhoCidade(c.uf, c.nome));
  return [...OUTRAS, ...TEMAS.map((t) => t.href), ...cidades].map((caminho) => ({
    url: `${SITE}${caminho}`,
    lastModified: agora,
    changeFrequency: "weekly",
    priority:
      caminho === "/"
        ? 1
        : caminho.startsWith("/laboratorio") || caminho === "/contato/" || /^\/cidade\/.+/.test(caminho)
          ? 0.5
          : 0.8,
  }));
}
