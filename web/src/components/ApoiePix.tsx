"use client";

import { useState } from "react";
import { Check, Copy, Heart, Repeat } from "lucide-react";
import { PIX_CHAVE, PIX_NOME } from "@/lib/apoio";

/** Caixa "Apoie o Dado Fácil" com a chave Pix para copiar. Some quando não há chave configurada. */
export function ApoiePix() {
  const [copiado, setCopiado] = useState(false);
  if (!PIX_CHAVE) return null;
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(PIX_CHAVE);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2500);
    } catch {
      setCopiado(false);
    }
  };
  return (
    <section aria-labelledby="titulo-apoie" className="rounded-2xl border border-borda bg-white p-6 print:hidden">
      <h2 id="titulo-apoie" className="inline-flex items-center gap-2 text-xl font-semibold">
        <Heart size={20} className="text-marca-700" aria-hidden="true" />
        Apoie o Dado Fácil
      </h2>
      <p className="mt-2 text-base text-suave">
        O site é gratuito e continua gratuito. Se ele te ajudou, qualquer valor via Pix ajuda a manter os dados
        atualizados.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <code className="rounded-lg bg-marca-50 px-3 py-2 text-base">{PIX_CHAVE}</code>
        <button
          type="button"
          onClick={copiar}
          className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-marca-700 px-4 py-2 font-semibold text-white hover:bg-marca-800"
        >
          {copiado ? <Check size={18} aria-hidden="true" /> : <Copy size={18} aria-hidden="true" />}
          {copiado ? "Chave copiada" : "Copiar chave Pix"}
        </button>
      </div>
      {PIX_NOME && <p className="mt-2 text-sm text-suave">Recebedor: {PIX_NOME}</p>}
      <div className="mt-4 border-t border-borda pt-4">
        <h3 className="inline-flex items-center gap-2 text-lg font-semibold">
          <Repeat size={18} className="text-marca-700" aria-hidden="true" />
          Quer apoiar todo mês?
        </h3>
        <p className="mt-1 text-base text-suave">
          Dá para agendar um Pix recorrente no app do seu banco, com a mesma chave: na área Pix, escolha transferir,
          cole a chave, informe o valor e, em vez de pagar agora, escolha <strong>agendar</strong> e marque a
          repetição <strong>mensal</strong>. O nome da opção muda um pouco de banco para banco. Você pode mudar ou
          cancelar quando quiser, no próprio app, sem falar com ninguém.
        </p>
      </div>
      <p className="sr-only" aria-live="polite">
        {copiado ? "Chave Pix copiada" : ""}
      </p>
    </section>
  );
}
