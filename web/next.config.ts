import type { NextConfig } from "next";

// Site 100% estático (pasta out/), hospedado na Vercel. Os dados vêm de public/dados/,
// gerados pelo pipeline em Python. Cache Components e Partial Prefetching não são
// suportados com exportação estática, por isso ficam desligados.
const nextConfig: NextConfig = {
  output: "export",
  cacheComponents: false,
  partialPrefetching: false,
  trailingSlash: true,
  images: { unoptimized: true },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
