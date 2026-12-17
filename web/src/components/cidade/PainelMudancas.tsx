"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowRight, ArrowUp } from "lucide-react";
import { useUfPreferida } from "@/lib/estado";
import { ESTADOS } from "@/lib/estados";
import type { BlocoMudanca, ItemMudanca, Mudancas } from "@/lib/mudancas";

function Lista({ rotulo, itens, sobe, mostrarUf }: { rotulo: string; itens: ItemMudanca[]; sobe: boolean; mostrarUf: boolean }) {
  const Icone = sobe ? ArrowUp : ArrowDown;
  return (
    <div className="min-w-0">
      <h4 className="flex items-center gap-2 text-base font-semibold">
        <Icone size={18} className="text-marca-700" aria-hidden="true" />
        {rotulo}
      </h4>
      {itens.length ? (
        <ol className="mt-2 space-y-1.5">
          {itens.map((i) => (
            <li key={i.caminho} className="flex flex-wrap items-baseline justify-between gap-x-3 border-b border-borda pb-1.5">
              <Link href={i.caminho} className="font-semibold text-marca-700 hover:underline">
                {i.nome}
                {mostrarUf && <span className="font-normal text-suave"> ({i.uf})</span>}
              </Link>
              <span className="text-left text-base tabular-nums">{i.texto}</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="mt-2 text-base text-suave">Nenhuma cidade.</p>
      )}
    </div>
  );
}

function Bloco({ b, mostrarUf }: { b: BlocoMudanca; mostrarUf: boolean }) {
  return (
    <article className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h3 className="text-2xl font-semibold">{b.titulo}</h3>
        <span className="text-sm text-suave">{b.quando}</span>
      </div>
      <p className="mt-2 text-base">{b.resumo}</p>
      <div className="mt-4 grid gap-6 md:grid-cols-2">
        <Lista rotulo={b.subiu.rotulo} itens={b.subiu.itens} sobe mostrarUf={mostrarUf} />
        <Lista rotulo={b.desceu.rotulo} itens={b.desceu.itens} sobe={false} mostrarUf={mostrarUf} />
      </div>
      <Link href={b.href} className="mt-4 inline-flex items-center gap-1 font-semibold text-marca-700 hover:underline">
        Ver o tema completo <ArrowRight size={16} aria-hidden="true" />
      </Link>
    </article>
  );
}

export function PainelMudancas({ mudancas }: { mudancas: Mudancas }) {
  const [uf, setUf] = useState("BR");
  const salvar = useUfPreferida((u) => setUf(u && mudancas[u] ? u : "BR"));
  const blocos = mudancas[uf] ?? mudancas.BR;

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-borda bg-white px-5 py-4">
        <label htmlFor="uf-mudancas" className="font-semibold">
          Onde
        </label>
        <select
          id="uf-mudancas"
          value={uf}
          onChange={(e) => {
            setUf(e.target.value);
            salvar(e.target.value === "BR" ? null : e.target.value);
          }}
          className="rounded-lg border border-borda bg-white px-3 py-2 text-base font-semibold"
        >
          <option value="BR">Brasil (todos)</option>
          {ESTADOS.map(([sigla, nome]) => (
            <option key={sigla} value={sigla}>
              {nome}
            </option>
          ))}
        </select>
      </div>
      <div className="mt-6 space-y-6">
        {blocos.map((b) => (
          <Bloco key={b.id} b={b} mostrarUf={uf === "BR"} />
        ))}
        {!blocos.length && (
          <p className="rounded-2xl border border-borda bg-white p-6 text-lg">Nenhuma mudança para mostrar aqui.</p>
        )}
      </div>
    </>
  );
}
