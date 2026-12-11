import type { MetadataRoute } from "next";
import { TEMAS } from "@/lib/temas";

export const dynamic = "force-static";

export const SITE = "https://dado-facil.vercel.app";

const OUTRAS = [
  "/",
  "/laboratorio/",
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
  "/pergunte/",
  "/sobre/",
  "/contato/",
];

/** Mapa do site para o Google: todos os temas, o Laboratório e as páginas fixas. */
export default function sitemap(): MetadataRoute.Sitemap {
  const agora = new Date();
  return [...OUTRAS, ...TEMAS.map((t) => t.href)].map((caminho) => ({
    url: `${SITE}${caminho}`,
    lastModified: agora,
    changeFrequency: "weekly",
    priority: caminho === "/" ? 1 : caminho.startsWith("/laboratorio") || caminho === "/contato/" ? 0.5 : 0.8,
  }));
}
