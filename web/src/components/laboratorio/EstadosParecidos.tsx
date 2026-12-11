"use client";

import { useState } from "react";
import type { ComparacaoEstados, ModeloEstados } from "@/lib/dados";
import { useUfPreferida } from "@/lib/estado";
import { numero } from "@/lib/formato";

function valor(c: ComparacaoEstados, id: string, uf: string) {
  const i = c.indicadores.find((x) => x.id === id);
  const v = i?.valores[uf];
  if (!i || v == null) return "—";
  const n = numero(v, i.casas);
  return i.unidade === "%"
    ? `${n}%`
    : i.unidade === "°C"
      ? `${n} °C`
      : i.unidade.startsWith("R$")
        ? `R$ ${n}`
        : n;
}

export function EstadosParecidos({
  modelo,
  comparacao,
}: {
  modelo: ModeloEstados;
  comparacao: ComparacaoEstados;
}) {
  const siglas = Object.keys(comparacao.estados)
    .filter((s) => modelo.parecidos[s]?.length)
    .sort((x, y) =>
      comparacao.estados[x].localeCompare(comparacao.estados[y], "pt-BR"),
    );
  const [uf, setUf] = useState(
    siglas.includes("RO") ? "RO" : (siglas[0] ?? ""),
  );
  const salvar = useUfPreferida((u) => {
    if (u && siglas.includes(u)) setUf(u);
  });
  const tema = (id: string) =>
    comparacao.indicadores.find((i) => i.id === id)?.tema ?? id;
  const vizinhos = modelo.parecidos[uf] ?? [];
  if (!siglas.length) return null;

  return (
    <section
      aria-labelledby="parecidos"
      className="rounded-2xl border border-borda bg-white p-6 sm:p-8"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h2 id="parecidos" className="text-2xl font-semibold">
          Os estados mais parecidos com {comparacao.estados[uf]}
        </h2>
        <label className="flex w-full flex-col text-sm font-medium text-suave sm:w-auto">
          Estado
          <select
            value={uf}
            onChange={(e) => {
              setUf(e.target.value);
              salvar(e.target.value);
            }}
            className="mt-1 w-full rounded-lg border border-borda bg-white px-3 py-2 text-base text-texto sm:w-60"
          >
            {siglas.map((s) => (
              <option key={s} value={s}>
                {comparacao.estados[s]}
              </option>
            ))}
          </select>
        </label>
      </div>

      <ol className="mt-6 grid gap-4 lg:grid-cols-3">
        {vizinhos.map((v, n) => (
          <li key={v.uf} className="rounded-xl border border-borda p-5">
            <p className="text-sm text-suave">{n + 1}º mais parecido</p>
            <p className="mt-1 text-2xl font-bold">
              {comparacao.estados[v.uf]}
            </p>
            <p className="text-sm text-suave">
              diferença média de {numero(v.distancia * 100)} posições em 100, em{" "}
              {v.temas} temas
            </p>
            <p className="mt-4 text-sm font-semibold text-marca-800">
              Parecidos em
            </p>
            <ul className="mt-1 space-y-1 text-sm">
              {v.parecidos_em.map((id) => (
                <li key={id} className="flex justify-between gap-3">
                  <span>{tema(id)}</span>
                  <span className="tabular-nums text-suave">
                    {valor(comparacao, id, uf)} × {valor(comparacao, id, v.uf)}
                  </span>
                </li>
              ))}
            </ul>
            {v.diferentes_em.length > 0 && (
              <>
                <p className="mt-4 text-sm font-semibold text-marca-800">
                  Mais diferentes em
                </p>
                <ul className="mt-1 space-y-1 text-sm">
                  {v.diferentes_em.map((id) => (
                    <li key={id} className="flex justify-between gap-3">
                      <span>{tema(id)}</span>
                      <span className="tabular-nums text-suave">
                        {valor(comparacao, id, uf)} ×{" "}
                        {valor(comparacao, id, v.uf)}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </li>
        ))}
      </ol>
      <p className="mt-4 text-sm text-suave">
        Valores: {comparacao.estados[uf]} × o estado parecido. &ldquo;Posições
        em 100&rdquo;: cada tema vira uma escala de 0 (o menor valor entre os
        estados) a 100 (o maior), para todos pesarem igual.
      </p>
    </section>
  );
}
