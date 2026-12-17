"use client";

import Link from "next/link";
import { Fragment, useState } from "react";
import { ArrowRight } from "lucide-react";
import type { ComparacaoEstados, IndicadorComparacao } from "@/lib/dados";
import { useUfPreferida } from "@/lib/estado";
import { numero } from "@/lib/formato";
import { corTexto } from "@/lib/cores";

const COR_A = "#0f766e";
const COR_B = "#c2410c";
// para a segunda opção já vir preenchida com um vizinho
const VIZINHO: Record<string, string> = {
  AC: "RO",
  AL: "PE",
  AP: "PA",
  AM: "PA",
  BA: "PE",
  CE: "RN",
  DF: "GO",
  ES: "RJ",
  GO: "DF",
  MA: "PI",
  MT: "MS",
  MS: "MT",
  MG: "SP",
  PA: "AM",
  PB: "PE",
  PR: "SC",
  PE: "PB",
  PI: "MA",
  RJ: "SP",
  RN: "CE",
  RS: "SC",
  RO: "AC",
  RR: "AM",
  SC: "PR",
  SP: "RJ",
  SE: "AL",
  TO: "GO",
};

function valor(i: IndicadorComparacao, uf: string) {
  const v = i.valores[uf];
  if (v == null) return "—";
  const n = numero(v, i.casas);
  return i.unidade === "%"
    ? `${n}%`
    : i.unidade === "°C"
      ? `${n} °C`
      : i.unidade.startsWith("R$")
        ? `R$ ${n}`
        : n;
}

function Regua({ i, uf }: { i: IndicadorComparacao; uf: string }) {
  const r = i.regua;
  const v = i.valores[uf];
  if (!r || v == null) return null;
  const frente =
    r.max == null
      ? v >= r.min
        ? "alcança a meta"
        : `faltam ${numero(r.min - v, 0)} pontos`
      : v < r.min
        ? "abaixo da referência"
        : v > r.max
          ? "acima da referência"
          : "dentro da referência";
  return (
    <span className="block text-sm text-suave" title={r.texto}>
      {frente}
    </span>
  );
}

function Posicao({ i, uf }: { i: IndicadorComparacao; uf: string }) {
  const p = i.ranking.indexOf(uf);
  if (p < 0) return <span className="text-sm text-suave">sem dado</span>;
  return (
    <span className="text-sm text-suave">
      {p + 1}º {i.posicao} de {i.ranking.length}
    </span>
  );
}

function Ranking({
  i,
  a,
  b,
  nomes,
}: {
  i: IndicadorComparacao;
  a: string;
  b: string;
  nomes: Record<string, string>;
}) {
  const maior = Math.max(...Object.values(i.valores).map(Math.abs), 1e-9);
  return (
    <div className="rounded-xl bg-slate-50 p-4">
      <ol className="space-y-1">
        {i.ranking.map((uf, n) => {
          const destaque = uf === a ? COR_A : uf === b ? COR_B : null;
          return (
            <li
              key={uf}
              className="grid grid-cols-[2rem_minmax(0,7rem)_minmax(0,1fr)_4.5rem] sm:grid-cols-[2.5rem_minmax(0,9rem)_minmax(0,1fr)_5.5rem] items-center gap-2 text-sm"
            >
              <span className="text-right tabular-nums text-suave">
                {n + 1}º
              </span>
              <span
                className={`truncate ${destaque ? "font-bold" : ""}`}
                style={destaque ? { color: destaque } : undefined}
              >
                {nomes[uf] ?? uf}
              </span>
              <span className="h-3 rounded-sm bg-slate-200" aria-hidden="true">
                <span
                  className="block h-3 rounded-sm"
                  style={{
                    width: `${(Math.abs(i.valores[uf]) / maior) * 100}%`,
                    background: destaque ?? "#94a3b8",
                  }}
                />
              </span>
              <span className="text-right tabular-nums">{valor(i, uf)}</span>
            </li>
          );
        })}
      </ol>
      <p className="mt-3 text-sm text-suave">
        {i.unidade} · {i.referencia}
        {i.nota ? ` · ${i.nota}` : ""}
        {i.regua ? ` · ${i.regua.texto}` : ""} ·{" "}
        <Link
          href={i.href}
          className="font-semibold text-marca-700 hover:underline"
        >
          ver a página do tema
        </Link>
      </p>
    </div>
  );
}

export function PainelComparar({ dados }: { dados: ComparacaoEstados }) {
  const siglas = Object.keys(dados.estados).sort((x, y) =>
    dados.estados[x].localeCompare(dados.estados[y], "pt-BR"),
  );
  const [a, setA] = useState("RO");
  const [b, setB] = useState("AC");
  const [aberto, setAberto] = useState<string | null>(null);
  const salvar = useUfPreferida((u) => {
    if (u && dados.estados[u]) {
      setA(u);
      setB(VIZINHO[u] ?? (u === "SP" ? "RJ" : "SP"));
    }
  });
  const grupos = [...new Set(dados.indicadores.map((i) => i.grupo))];

  const seletor = (
    rotulo: string,
    v: string,
    mudar: (s: string) => void,
    cor: string,
  ) => (
    <label className="flex w-full flex-col text-sm font-medium text-suave sm:w-auto">
      <span className="inline-flex items-center gap-2">
        <span
          className="inline-block h-3 w-3 rounded-full"
          style={{ background: cor }}
          aria-hidden="true"
        />
        {rotulo}
      </span>
      <select
        value={v}
        onChange={(e) => mudar(e.target.value)}
        className="mt-1 w-full rounded-lg border border-borda bg-white px-3 py-2 text-base text-texto sm:w-60"
      >
        {siglas.map((s) => (
          <option key={s} value={s}>
            {dados.estados[s]}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <div className="space-y-6">
      <section
        aria-label="Escolha os estados"
        className="rounded-2xl border border-borda bg-white p-6 sm:p-8"
      >
        <div className="flex flex-wrap items-end gap-4">
          {seletor(
            "Estado",
            a,
            (s) => {
              setA(s);
              salvar(s);
            },
            COR_A,
          )}
          <span className="hidden pb-2 text-lg font-semibold text-suave sm:block">
            ×
          </span>
          {seletor("Comparar com", b, setB, COR_B)}
        </div>
        <p className="mt-4 text-base text-suave">
          Os números são proporções (por morador, por área do estado, preço
          médio, porcentagem), para comparar estados grandes e pequenos de forma
          justa. Clique num tema para ver os 27 estados em ordem.
        </p>
      </section>

      {grupos.map((g) => (
        <section
          key={g}
          aria-labelledby={`g-${g}`}
          className="rounded-2xl border border-borda bg-white p-6 sm:p-8"
        >
          <h2 id={`g-${g}`} className="text-2xl font-semibold">
            {g}
          </h2>
          <div className="mt-4 hidden overflow-x-auto sm:block">
            <table className="w-full min-w-[40rem] table-fixed text-left text-base">
              <thead>
                <tr className="border-b border-borda text-sm text-suave">
                  <th scope="col" className="w-1/2 py-2 pr-4 font-medium">
                    Tema
                  </th>
                  <th
                    scope="col"
                    className="py-2 pr-4 font-medium"
                    style={{ color: corTexto(COR_A) }}
                  >
                    {dados.estados[a]}
                  </th>
                  <th
                    scope="col"
                    className="py-2 font-medium"
                    style={{ color: corTexto(COR_B) }}
                  >
                    {dados.estados[b]}
                  </th>
                </tr>
              </thead>
              <tbody>
                {dados.indicadores
                  .filter((i) => i.grupo === g)
                  .map((i) => (
                    <Fragment key={i.id}>
                      <tr className="border-b border-borda align-top">
                        <th scope="row" className="py-3 pr-4 font-normal">
                          <button
                            type="button"
                            aria-expanded={aberto === i.id}
                            onClick={() =>
                              setAberto(aberto === i.id ? null : i.id)
                            }
                            className="group block text-left"
                          >
                            <span className="inline-flex items-center gap-1.5 font-semibold text-texto">
                              {i.tema}
                              <ArrowRight
                                size={16}
                                aria-hidden="true"
                                className={`text-marca-700 transition-transform ${aberto === i.id ? "rotate-90" : ""}`}
                              />
                            </span>
                            <span className="block text-sm text-suave">
                              {i.rotulo}
                            </span>
                          </button>
                        </th>
                        {[a, b].map((uf) => (
                          <td key={uf} className="py-3 pr-4">
                            <span className="block text-lg font-bold tabular-nums">
                              {valor(i, uf)}
                            </span>
                            <Posicao i={i} uf={uf} />
                            <Regua i={i} uf={uf} />
                          </td>
                        ))}
                      </tr>
                      {aberto === i.id && (
                        <tr>
                          <td colSpan={3} className="pb-4 pt-2">
                            <Ranking i={i} a={a} b={b} nomes={dados.estados} />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  ))}
              </tbody>
            </table>
          </div>
          <ul className="mt-4 divide-y divide-borda sm:hidden">
            {dados.indicadores
              .filter((i) => i.grupo === g)
              .map((i) => (
                <li key={i.id} className="py-3">
                  <button
                    type="button"
                    aria-expanded={aberto === i.id}
                    onClick={() => setAberto(aberto === i.id ? null : i.id)}
                    className="block w-full text-left"
                  >
                    <span className="inline-flex items-center gap-1.5 font-semibold text-texto">
                      {i.tema}
                      <ArrowRight
                        size={16}
                        aria-hidden="true"
                        className={`text-marca-700 transition-transform ${aberto === i.id ? "rotate-90" : ""}`}
                      />
                    </span>
                    <span className="block text-sm text-suave">{i.rotulo}</span>
                  </button>
                  <div className="mt-2 grid grid-cols-2 gap-3">
                    {[a, b].map((uf, n) => (
                      <div key={uf}>
                        <span
                          className="block text-xs font-semibold"
                          style={{ color: corTexto(n ? COR_B : COR_A) }}
                        >
                          {dados.estados[uf]}
                        </span>
                        <span className="block text-lg font-bold tabular-nums">
                          {valor(i, uf)}
                        </span>
                        <Posicao i={i} uf={uf} />
                        <Regua i={i} uf={uf} />
                      </div>
                    ))}
                  </div>
                  {aberto === i.id && (
                    <div className="mt-3">
                      <Ranking i={i} a={a} b={b} nomes={dados.estados} />
                    </div>
                  )}
                </li>
              ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
