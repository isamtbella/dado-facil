"use client";

import { useState } from "react";
import {
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Scatter,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type {
  CapitalTendencia,
  ModeloCalor,
  TendenciaCalor as Tend,
} from "@/lib/dados";
import { useUfPreferida } from "@/lib/estado";
import { numero } from "@/lib/formato";

const COR_PONTO = "#c2410c";
const COR_RETA = "#1e293b";

const sinal = (v: number, casas = 2) =>
  `${v > 0 ? "+" : v < 0 ? "−" : ""}${numero(Math.abs(v), casas)}`;

function frase(t: Tend, unidade: string): string {
  const casas = unidade === "°C" ? 2 : 0;
  if (!t.significativa)
    return "a variação não é clara o bastante para descartar o acaso";
  return `${t.por_decada > 0 ? "alta" : "queda"} consistente, de ${sinal(t.por_decada, casas)} ${unidade} por década`;
}

const valorP = (p: number) => (p < 0.001 ? "p < 0,001" : `p = ${numero(p, 3)}`);

function Grafico({
  serie,
  t,
  unidade,
  rotulo,
}: {
  serie: [number, number][];
  t: Tend;
  unidade: string;
  rotulo: string;
}) {
  const dados = serie.map(([ano, v]) => ({
    ano,
    v,
    reta: t.intercepto + t.inclinacao_ano * ano,
  }));
  return (
    <div
      className="mt-4 h-64 w-full"
      role="img"
      aria-label={`${rotulo} por ano, com a reta da tendência: ${sinal(t.por_decada)} ${unidade} por década.`}
    >
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart
          data={dados}
          margin={{ top: 8, right: 12, bottom: 0, left: 0 }}
        >
          <CartesianGrid vertical={false} stroke="#e2e8f0" />
          <XAxis
            dataKey="ano"
            type="number"
            domain={["dataMin", "dataMax"]}
            tick={{ fill: "#334155", fontSize: 13 }}
            axisLine={{ stroke: "#cbd5e1" }}
            tickLine={false}
            allowDecimals={false}
          />
          <YAxis
            domain={unidade === "°C" ? ["auto", "auto"] : [0, "auto"]}
            width={48}
            tick={{ fill: "#334155", fontSize: 13 }}
            axisLine={false}
            tickLine={false}
            tickFormatter={(v: number) => numero(v, unidade === "°C" ? 1 : 0)}
          />
          <Tooltip
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const p = payload[0].payload as { ano: number; v: number };
              return (
                <div className="rounded-lg border border-borda bg-white px-3 py-2 text-sm shadow-md">
                  <p className="font-semibold">{p.ano}</p>
                  <p>
                    {rotulo}: {numero(p.v, unidade === "°C" ? 1 : 0)} {unidade}
                  </p>
                </div>
              );
            }}
          />
          <Scatter dataKey="v" fill={COR_PONTO} isAnimationActive={false} />
          <Line
            dataKey="reta"
            stroke={COR_RETA}
            dot={false}
            strokeWidth={2}
            isAnimationActive={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

export function TendenciaCalor({ modelo }: { modelo: ModeloCalor }) {
  const lista = [...modelo.capitais].sort((a, b) =>
    a.capital.localeCompare(b.capital, "pt-BR"),
  );
  const [geocode, setGeocode] = useState(
    (lista.find((c) => c.uf === "RO") ?? lista[0])?.geocode ?? "",
  );
  const salvar = useUfPreferida((uf) => {
    const achada = lista.find((c) => c.uf === uf);
    if (achada) setGeocode(achada.geocode);
  });
  const c: CapitalTendencia | undefined =
    lista.find((x) => x.geocode === geocode) ?? lista[0];
  if (!c) return null;
  const m = c.media_maxima;
  const ranking = [...modelo.capitais].sort(
    (a, b) => b.media_maxima.por_decada - a.media_maxima.por_decada,
  );

  return (
    <div className="space-y-6">
      <section
        aria-labelledby="tendencia"
        className="rounded-2xl border border-borda bg-white p-6 sm:p-8"
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 id="tendencia" className="text-2xl font-semibold">
            {c.capital}, de {c.anos[0]} a {c.anos[1]}
          </h2>
          <label className="flex w-full flex-col text-sm font-medium text-suave sm:w-auto">
            Capital
            <select
              value={c.geocode}
              onChange={(e) => {
                setGeocode(e.target.value);
                salvar(
                  lista.find((x) => x.geocode === e.target.value)?.uf ?? null,
                );
              }}
              className="mt-1 w-full rounded-lg border border-borda bg-white px-3 py-2 text-base text-texto sm:w-auto"
            >
              {lista.map((x) => (
                <option key={x.geocode} value={x.geocode}>
                  {x.capital} ({x.uf})
                </option>
              ))}
            </select>
          </label>
        </div>

        <p className="mt-4 text-lg">
          A média da temperatura máxima do ano mostra {frase(m, "°C")}
          {m.significativa ? "" : ` (${sinal(m.por_decada)} °C por década)`}.
          {c.diferenca_recente && (
            <>
              {" "}
              De {c.diferenca_recente.recentes[0]} a{" "}
              {c.diferenca_recente.recentes[1]}, a máxima média ficou{" "}
              <strong>{sinal(c.diferenca_recente.graus, 1)} °C</strong> em
              relação a {c.diferenca_recente.referencia[0]}–
              {c.diferenca_recente.referencia[1]}.
            </>
          )}
        </p>
        <p className="mt-2 text-base text-suave">
          Margem de 95%: de {sinal(m.intervalo[0])} a {sinal(m.intervalo[1])} °C
          por década. Teste de Mann-Kendall: {valorP(m.mann_kendall_p)} (
          {m.mann_kendall_p < 0.05
            ? "menos de 5% de chance de ser acaso"
            : "pode ser acaso"}
          ).
        </p>
        <Grafico serie={c.serie} t={m} unidade="°C" rotulo="Média da máxima" />
        <ul
          className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm"
          aria-hidden="true"
        >
          <li className="inline-flex items-center gap-2">
            <span
              className="inline-block h-2.5 w-2.5 rounded-full"
              style={{ background: COR_PONTO }}
            />{" "}
            Média da máxima no ano
          </li>
          <li className="inline-flex items-center gap-2">
            <span
              className="inline-block h-0.5 w-4"
              style={{ background: COR_RETA }}
            />{" "}
            Tendência (reta)
          </li>
        </ul>

        {c.serie_quentes && c.dias_quentes && (
          <div className="mt-8">
            <h3 className="text-xl font-semibold">
              Dias muito quentes para a época
            </h3>
            <p className="mt-1 text-base">
              Quantos dias por ano passaram da máxima que só 1 em cada 10 dias
              daquela época alcançava: {frase(c.dias_quentes, "dias")}
              {c.dias_quentes.significativa
                ? ""
                : ` (${sinal(c.dias_quentes.por_decada, 0)} dias por década)`}
              .
            </p>
            <Grafico
              serie={c.serie_quentes}
              t={c.dias_quentes}
              unidade="dias"
              rotulo="Dias muito quentes"
            />
          </div>
        )}
      </section>

      <section
        aria-labelledby="capitais"
        className="rounded-2xl border border-borda bg-white p-6 sm:p-8"
      >
        <h2 id="capitais" className="text-2xl font-semibold">
          Todas as capitais
        </h2>
        <p className="mt-1 text-base text-suave">
          Em {modelo.capitais_com_alta} de {modelo.capitais.length} capitais, a
          alta da máxima média passou no teste.
        </p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[36rem] text-left text-base">
            <thead>
              <tr className="border-b border-borda text-sm text-suave">
                <th scope="col" className="py-2 pr-4 font-medium">
                  Capital
                </th>
                <th scope="col" className="py-2 pr-4 text-right font-medium">
                  Por década
                </th>
                <th scope="col" className="py-2 pr-4 text-right font-medium">
                  Margem de 95%
                </th>
                <th scope="col" className="py-2 text-right font-medium">
                  Passou no teste?
                </th>
              </tr>
            </thead>
            <tbody>
              {ranking.map((x) => (
                <tr
                  key={x.geocode}
                  className="border-b border-borda last:border-0"
                >
                  <th scope="row" className="py-2 pr-4 font-medium">
                    {x.capital} ({x.uf})
                  </th>
                  <td className="py-2 pr-4 text-right font-semibold tabular-nums">
                    {sinal(x.media_maxima.por_decada)} °C
                  </td>
                  <td className="py-2 pr-4 text-right tabular-nums">
                    {sinal(x.media_maxima.intervalo[0])} a{" "}
                    {sinal(x.media_maxima.intervalo[1])}
                  </td>
                  <td className="py-2 text-right">
                    {x.media_maxima.significativa ? "sim" : "não"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
