"use client";

import { useEffect, useMemo, useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BotaoBaixar } from "@/components/BotaoBaixar";
import type { IndicadorMundo, PaisMundo, ResumoMundo, SerieMundo, ValoresMundo } from "@/lib/dados";
import { comparar, grande, valorMundo } from "@/lib/mundo";
import { numero } from "@/lib/formato";

const COR_BR = "#0f766e";
const COR_PAIS = "#b45309";
const COR_MUNDO = "#64748b";

function Valor({ ind, v }: { ind: IndicadorMundo; v: [number, number] | undefined }) {
  if (!v) return <span className="text-suave">sem dado</span>;
  return (
    <>
      <span className="font-semibold tabular-nums">{valorMundo(ind, v[1])}</span>{" "}
      <span className="text-sm text-suave">({v[0]})</span>
    </>
  );
}

function useSeries(codigos: string[]) {
  const [series, setSeries] = useState<Record<string, SerieMundo>>({});
  const chave = codigos.join(",");
  useEffect(() => {
    let ativo = true;
    for (const c of chave.split(",")) {
      if (!c) continue;
      fetch(`/dados/mundo/serie/${c}.json`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d: SerieMundo | null) => {
          if (ativo && d) setSeries((s) => ({ ...s, [c]: d }));
        })
        .catch(() => {});
    }
    return () => {
      ativo = false;
    };
  }, [chave]);
  return series;
}

export function PainelMundo({ resumo }: { resumo: ResumoMundo }) {
  const { indicadores, paises } = resumo;
  const inicial = paises.some((p) => p.iso3 === resumo.padrao) ? resumo.padrao : (paises[0]?.iso3 ?? "");
  const [iso3, setIso3] = useState(inicial);
  const [chave, setChave] = useState(indicadores.some((i) => i.chave === "pib_pessoa") ? "pib_pessoa" : indicadores[0].chave);
  const pais: PaisMundo | undefined = paises.find((p) => p.iso3 === iso3);
  const ind = indicadores.find((i) => i.chave === chave) ?? indicadores[0];
  const series = useSeries(["BRA", "WLD", iso3]);
  const grupos = [...new Set(indicadores.map((i) => i.grupo))];

  const dadosGrafico = useMemo(() => {
    const anos = new Map<number, { ano: number; br?: number; pais?: number; mundo?: number }>();
    const por = (cod: string, campo: "br" | "pais" | "mundo") =>
      (series[cod]?.s[ind.chave] ?? []).forEach(([a, v]) => {
        anos.set(a, { ...(anos.get(a) ?? { ano: a }), [campo]: v });
      });
    por("BRA", "br");
    por("WLD", "mundo");
    if (iso3) por(iso3, "pais");
    return [...anos.values()].sort((a, b) => a.ano - b.ano);
  }, [series, ind.chave, iso3]);

  const eixo = (v: number) =>
    ind.unidade === "pessoas" || ind.unidade === "usd" || ind.unidade === "km2" ? grande(v) : numero(v, v % 1 ? 1 : 0);
  const refs: [string, ValoresMundo][] = [
    ["Mundo", resumo.mundo],
    ["América Latina e Caribe", resumo.america_latina],
  ];

  return (
    <div className="space-y-6">
      {/* 1. O Brasil e as médias do mundo */}
      <section aria-labelledby="brasil-mundo" className="rounded-2xl border border-borda bg-white p-6 sm:p-8">
        <h2 id="brasil-mundo" className="text-2xl font-semibold">
          O Brasil e o mundo
        </h2>
        <p className="mt-2 max-w-3xl text-sm text-suave">
          Último dado de cada indicador, com o ano entre parênteses. &quot;Mundo&quot; e &quot;América Latina e
          Caribe&quot; são os totais e médias calculados pelo Banco Mundial.
        </p>
        <div className="mt-6 grid gap-8 lg:grid-cols-3">
          {grupos.map((g) => (
            <div key={g} className="min-w-0">
              <h3 className="text-xl font-semibold">{g}</h3>
              <ul className="mt-3 space-y-4">
                {indicadores
                  .filter((i) => i.grupo === g)
                  .map((i) => (
                    <li key={i.chave} className="rounded-xl border border-borda p-4">
                      <p className="text-sm text-suave">{i.nome}</p>
                      <p className="mt-1 text-2xl font-bold tabular-nums text-marca-800">
                        {resumo.brasil[i.chave] ? valorMundo(i, resumo.brasil[i.chave][1]) : "sem dado"}
                      </p>
                      {resumo.brasil[i.chave] && (
                        <p className="text-sm text-suave">Brasil, {resumo.brasil[i.chave][0]}</p>
                      )}
                      <ul className="mt-2 space-y-0.5 text-sm">
                        {refs.map(([nome, v]) =>
                          v[i.chave] ? (
                            <li key={nome}>
                              {nome}: <Valor ind={i} v={v[i.chave]} />
                            </li>
                          ) : null,
                        )}
                      </ul>
                      <details className="mt-1 text-xs text-suave">
                        <summary className="cursor-pointer">O que é</summary>
                        <p className="mt-1">{i.explica}</p>
                      </details>
                    </li>
                  ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* 2. Brasil x outro país */}
      <section aria-labelledby="comparar-pais" className="rounded-2xl border border-borda bg-white p-6 sm:p-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 id="comparar-pais" className="text-2xl font-semibold">
            Brasil e {pais?.nome ?? "outro país"}
          </h2>
          <label className="flex w-full flex-col text-sm font-medium text-suave sm:w-auto">
            Comparar com
            <select
              value={iso3}
              onChange={(e) => setIso3(e.target.value)}
              className="mt-1 w-full rounded-lg border border-borda bg-white px-3 py-2 text-base text-texto sm:w-auto"
            >
              {paises.map((p) => (
                <option key={p.iso3} value={p.iso3}>
                  {p.nome}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="mt-2 max-w-3xl text-sm text-suave">
          Países publicam em anos diferentes: confira o ano de cada número antes de comparar.
        </p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[36rem] text-left text-base">
            <thead>
              <tr className="border-b border-borda text-sm text-suave">
                <th className="py-2 pr-4 font-medium">Indicador</th>
                <th className="py-2 pr-4 font-medium">Brasil</th>
                <th className="py-2 pr-4 font-medium">{pais?.nome}</th>
                <th className="py-2 font-medium">{pais?.nome} em relação ao Brasil</th>
              </tr>
            </thead>
            <tbody>
              {indicadores.map((i) => (
                <tr key={i.chave} className="border-b border-borda/60 align-top">
                  <td className="py-2 pr-4">{i.nome}</td>
                  <td className="py-2 pr-4">
                    <Valor ind={i} v={resumo.brasil[i.chave]} />
                  </td>
                  <td className="py-2 pr-4">
                    <Valor ind={i} v={pais?.v[i.chave]} />
                  </td>
                  <td className="py-2 text-sm">
                    {comparar(i, pais?.v[i.chave]?.[1], resumo.brasil[i.chave]?.[1]) ?? "–"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-8 flex flex-wrap items-end justify-between gap-4">
          <h3 className="text-xl font-semibold">Ano a ano, desde {resumo.ano_inicio}</h3>
          <label className="flex w-full flex-col text-sm font-medium text-suave sm:w-auto">
            Indicador
            <select
              value={ind.chave}
              onChange={(e) => setChave(e.target.value)}
              className="mt-1 w-full rounded-lg border border-borda bg-white px-3 py-2 text-base text-texto sm:w-auto"
            >
              {indicadores.map((i) => (
                <option key={i.chave} value={i.chave}>
                  {i.nome}
                </option>
              ))}
            </select>
          </label>
        </div>
        <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm" aria-hidden="true">
          {(
            [
              ["Brasil", COR_BR, false],
              [pais?.nome ?? "", COR_PAIS, false],
              ["Mundo", COR_MUNDO, true],
            ] as const
          ).map(([nome, cor, tracejado]) => (
            <li key={nome} className="inline-flex items-center gap-2">
              <span
                className="inline-block w-5"
                style={{ borderTop: `2px ${tracejado ? "dashed" : "solid"} ${cor}` }}
              />
              {nome}
            </li>
          ))}
        </ul>
        <div
          className="mt-3 h-72 w-full"
          role="img"
          aria-label={`${ind.nome} por ano: Brasil, ${pais?.nome ?? ""} e mundo.`}
        >
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={dadosGrafico} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke="#e2e8f0" />
              <XAxis
                dataKey="ano"
                minTickGap={24}
                tick={{ fill: "#334155", fontSize: 13 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                domain={["auto", "auto"]}
                tickFormatter={eixo}
                width={72}
                tick={{ fill: "#334155", fontSize: 13 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ stroke: "#94a3b8", strokeWidth: 1 }}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const p = payload[0].payload as { ano: number; br?: number; pais?: number; mundo?: number };
                  return (
                    <div className="rounded-lg border border-borda bg-white px-3 py-2 text-sm shadow-md">
                      <p className="font-semibold">{p.ano}</p>
                      {p.br != null && <p>Brasil: {valorMundo(ind, p.br)}</p>}
                      {p.pais != null && (
                        <p>
                          {pais?.nome}: {valorMundo(ind, p.pais)}
                        </p>
                      )}
                      {p.mundo != null && <p>Mundo: {valorMundo(ind, p.mundo)}</p>}
                    </div>
                  );
                }}
              />
              <Line dataKey="mundo" stroke={COR_MUNDO} strokeDasharray="5 4" strokeWidth={2} dot={false} connectNulls isAnimationActive={false} />
              <Line dataKey="pais" stroke={COR_PAIS} strokeWidth={2} dot={false} connectNulls isAnimationActive={false} />
              <Line dataKey="br" stroke={COR_BR} strokeWidth={2.5} dot={false} connectNulls isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
        <p className="mt-2 text-sm text-suave">{ind.explica}</p>

        <div className="mt-6">
          <BotaoBaixar<PaisMundo>
            arquivo={["brasil no mundo", "todos os paises"]}
            linhas={[{ iso3: "BRA", nome: "Brasil", v: resumo.brasil }, ...paises]}
            fonte={`${resumo.fonte}, data.worldbank.org`}
            colunas={[
              { titulo: "País", valor: (x) => x.nome },
              { titulo: "Código (ISO)", valor: (x) => x.iso3 },
              ...indicadores.flatMap((i) => [
                { titulo: `${i.nome} (${i.rotulo})`, valor: (x: PaisMundo) => x.v[i.chave]?.[1] ?? null },
                { titulo: `${i.nome}: ano`, valor: (x: PaisMundo) => x.v[i.chave]?.[0] ?? null },
              ]),
            ]}
          />
        </div>
      </section>
    </div>
  );
}
