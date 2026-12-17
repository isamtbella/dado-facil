"use client";

import { useEffect, useState } from "react";
import type { PerfilCidade } from "@/lib/cidades";
import { CorpoCidade } from "@/components/cidade/CorpoCidade";
import { BuscaCidade } from "@/components/cidade/BuscaCidade";

/** "/cidade/ro/cacoal/" -> "ro/cacoal" (null se o endereço não for de uma cidade) */
function cidadeDoEndereco(caminho: string): string | null {
  const m = caminho.match(/^\/cidade\/([a-z]{2})\/([a-z0-9-]+)\/?$/);
  return m ? `${m[1]}/${m[2]}` : null;
}

export function CidadeNoNavegador() {
  const [perfil, setPerfil] = useState<PerfilCidade | null>(null);
  const [erro, setErro] = useState(false);

  useEffect(() => {
    const cidade = cidadeDoEndereco(window.location.pathname);
    if (!cidade) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setErro(true);
      return;
    }
    fetch(`/cidade/${cidade}/dados.json`)
      .then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.json() as Promise<PerfilCidade>;
      })
      .then((p) => {
        setPerfil(p);
        // endereço canônico = o da própria cidade (para o Google não juntar todas em /cidade/ver/)
        const canonico = document.querySelector<HTMLLinkElement>('link[rel="canonical"]') ?? document.createElement("link");
        canonico.rel = "canonical";
        canonico.href = new URL(p.caminho, window.location.origin).href;
        document.head.appendChild(canonico);
        const temas = p.secoes.flatMap((s) => s.itens.map((i) => i.tema.toLowerCase())).slice(0, 4);
        document.title = `${p.nome} (${p.uf}) em números: ${temas.join(", ")} e mais · Dado Fácil`;
      })
      .catch(() => setErro(true));
  }, []);

  if (erro)
    return (
      <div className="mx-auto max-w-6xl px-5 py-8">
        <h1 className="text-4xl font-bold tracking-tight">Cidade não encontrada</h1>
        <p className="mt-3 max-w-3xl text-lg text-suave">
          Confira o endereço ou procure a cidade pelo nome.
        </p>
        <div className="mt-6">
          <BuscaCidade />
        </div>
      </div>
    );
  if (!perfil)
    return (
      <div className="mx-auto max-w-6xl px-5 py-8">
        <p className="text-lg text-suave">Carregando os números da cidade…</p>
      </div>
    );
  return <CorpoCidade p={perfil} />;
}
