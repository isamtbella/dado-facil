"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ExternalLink } from "lucide-react";
import type { PerfilCidade } from "@/lib/cidades";
import { Logo } from "@/components/Logo";
import { BlocoSecao, Destaques } from "@/components/cidade/Secoes";

/** Lê ?cidade=ro/porto-velho&secao=resumo e mostra o bloco pedido, com link para a página completa. */
export function QuadroIncorporado() {
  const busca = useSearchParams();
  const cidade = (busca.get("cidade") ?? "").toLowerCase().replace(/[^a-z0-9/-]/g, "");
  const secao = busca.get("secao") ?? "resumo";
  const [perfil, setPerfil] = useState<PerfilCidade | null>(null);
  const [erro, setErro] = useState(false);

  useEffect(() => {
    if (!/^[a-z]{2}\/[a-z0-9-]+$/.test(cidade)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setErro(true);
      return;
    }
    fetch(`/cidade/${cidade}/dados.json`)
      .then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.json() as Promise<PerfilCidade>;
      })
      .then(setPerfil)
      .catch(() => setErro(true));
  }, [cidade]);

  if (erro)
    return (
      <p className="rounded-2xl border border-borda bg-white p-5 text-base">
        Cidade não encontrada.{" "}
        <a href="/cidade/" target="_blank" className="font-semibold text-marca-700 hover:underline">
          Procure no Dado Fácil
        </a>
        .
      </p>
    );
  if (!perfil) return <p className="p-5 text-suave">Carregando…</p>;

  const bloco = perfil.secoes.find((s) => s.id === secao);
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h1 className="text-2xl font-bold tracking-tight">
          {perfil.nome} <span className="text-lg font-semibold text-suave">({perfil.uf})</span>
          {bloco && <span className="text-lg font-semibold text-suave"> · {bloco.titulo}</span>}
        </h1>
        <a
          href={perfil.caminho}
          target="_blank"
          rel="noopener"
          className="inline-flex items-center gap-1 text-base font-semibold text-marca-700 hover:underline"
        >
          Ver tudo sobre a cidade <ExternalLink size={16} aria-hidden="true" />
        </a>
      </div>
      {bloco ? <BlocoSecao secao={bloco} alvo="_blank" compacto /> : <Destaques itens={perfil.destaques} alvo="_blank" base={perfil.caminho} />}
      <a
        href="/"
        target="_blank"
        rel="noopener"
        className="mt-3 flex items-center gap-2 text-sm text-suave no-underline hover:underline"
      >
        <Logo tamanho={20} /> Dado Fácil · dados públicos de fontes oficiais, em linguagem simples
      </a>
    </div>
  );
}
