// Blocos da página da cidade. Sem estado e sem leitura de arquivo: servem à página (no build)
// e ao modo incorporar (no navegador, a partir de dados.json).
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { Indicador, Secao } from "@/lib/cidades";

export function Destaques({ itens, alvo, base = "" }: { itens: Indicador[]; alvo?: "_blank"; base?: string }) {
  if (!itens.length) return null;
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {itens.map((i) => (
        <a
          key={i.id}
          href={`${base}#${i.id}`}
          target={alvo}
          className="min-w-0 rounded-2xl border border-borda bg-white p-5 no-underline hover:border-marca-600"
        >
          <p className="text-left text-sm font-semibold uppercase tracking-wider text-marca-700">{i.tema}</p>
          <p className="mt-1 text-3xl font-bold tabular-nums text-marca-800">{i.valor}</p>
          <p className="mt-1 text-left text-base text-suave">{i.titulo}</p>
        </a>
      ))}
    </div>
  );
}

export function BlocoSecao({ secao, alvo, compacto = false }: { secao: Secao; alvo?: "_blank"; compacto?: boolean }) {
  return (
    <section id={secao.id} className={`scroll-mt-6 rounded-2xl border border-borda bg-white ${compacto ? "p-5" : "p-6 sm:p-7"}`}>
      {!compacto && <h2 className="text-2xl font-semibold">{secao.titulo}</h2>}
      <dl className={`grid gap-x-8 ${compacto ? "gap-y-4 sm:grid-cols-2" : "mt-4 gap-y-6 md:grid-cols-2"}`}>
        {secao.itens.map((i) => (
          <div key={i.id} id={i.id} className="min-w-0 scroll-mt-6 border-t border-borda pt-4">
            <dt className="text-left text-base text-suave">{i.titulo}</dt>
            <dd className="mt-1">
              <span className="text-3xl font-bold tabular-nums text-marca-800">{i.valor}</span>
              {i.detalhe && <p className="mt-1 whitespace-pre-line text-left text-base">{i.detalhe}</p>}
              <Link
                href={i.href}
                target={alvo}
                className="mt-2 inline-flex items-center gap-1 text-base font-semibold text-marca-700 hover:underline"
              >
                {i.tema} <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
