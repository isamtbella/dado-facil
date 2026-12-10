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

const COR_MAX = "#c2410c";
const COR_MIN = "#0369a1";
const COR_RETA = "#1e293b";

const sinal = (v: number, casas = 2) =>
  `${v > 0 ? "+" : v < 0 ? "−" : ""}${numero(Math.abs(v), casas)}`;
const valorP = (p: number) => (p < 0.001 ? "p < 0,001" : `p = ${numero(p, 3)}`);

function frase(
  t: Tend,
  unidade: string,
  subiu: string,
  desceu: string,
): string {
  const casas = unidade === "°C" ? 2 : 0;
  if (!t.significativa)
    return `não mudou de forma clara (${sinal(t.por_decada, casas)} ${unidade} por década, o que pode ser acaso)`;
  return `${t.por_decada > 0 ? subiu : desceu} ${numero(Math.abs(t.por_decada), casas)} ${unidade} por década`;
}

function Grafico({
  t,
  unidade,
  rotulo,
  cor,
}: {
  t: Tend;
  unidade: string;
  rotulo: string;
  cor: string;
}) {
  const dados = t.serie.map(([ano, v]) => ({
    ano,
    v,
    reta: t.intercepto + t.inclinacao_ano * ano,
  }));
  const casas = unidade === "°C" ? 1 : 0;
  return (
    <div
      className="mt-3 h-56 w-full"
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
            allowDataOverflow={unidade !== "°C"}
            width={48}
            tick={{ fill: "#334155", fontSize: 13 }}
            axisLine={false}
            tickLine={false}
            tickFormatter={(v: number) => numero(v, casas)}
          />
          <Tooltip
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const p = payload[0].payload as { ano: number; v: number };
              return (
                <div className="rounded-lg border border-borda bg-white px-3 py-2 text-sm shadow-md">
                  <p className="font-semibold">{p.ano}</p>
                  <p>
                    {rotulo}: {numero(p.v, casas)} {unidade}
                  </p>
                </div>
              );
            }}
          />
          <Scatter dataKey="v" fill={cor} isAnimationActive={false} />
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

function Bloco({
  titulo,
  t,
  unidade,
  rotulo,
  cor,
  subiu,
  desceu,
}: {
  titulo: string;
  t: Tend;
  unidade: string;
  rotulo: string;
  cor: string;
  subiu: string;
  desceu: string;
}) {
  return (
    <div>
      <h3 className="text-xl font-semibold">{titulo}</h3>
      <p className="mt-1 text-base">
        {rotulo}: {frase(t, unidade, subiu, desceu)}.
        {t.diferenca_recente && (
          <>
            {" "}
            De {t.diferenca_recente.recentes[0]} a{" "}
            {t.diferenca_recente.recentes[1]}, ficou{" "}
            <strong>{sinal(t.diferenca_recente.graus, 1)} °C</strong> em relação
            a {t.diferenca_recente.referencia[0]}–
            {t.diferenca_recente.referencia[1]}.
          </>
        )}
      </p>
      <p className="mt-1 text-sm text-suave">
        Margem de 95%: {sinal(t.intervalo[0], unidade === "°C" ? 2 : 0)} a{" "}
        {sinal(t.intervalo[1], unidade === "°C" ? 2 : 0)} {unidade} por década ·
        Mann-Kendall: {valorP(t.mann_kendall_p)}
      </p>
      <Grafico t={t} unidade={unidade} rotulo={rotulo} cor={cor} />
    </div>
  );
}

export function TendenciaTemperatura({ modelo }: { modelo: ModeloCalor }) {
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
  const ranking = [...modelo.capitais].sort(
    (a, b) => b.media_maxima.por_decada - a.media_maxima.por_decada,
  );
  const celula = (t?: Tend) =>
    t ? (
      <>
        <span className="font-semibold">{sinal(t.por_decada)} °C</span>
        <span className="block text-xs text-suave">
          {t.significativa ? "clara" : "pode ser acaso"}
        </span>
      </>
    ) : (
      "—"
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
        <div className="mt-6 grid gap-8 lg:grid-cols-2">
          <Bloco
            titulo="Os dias"
            t={c.media_maxima}
            unidade="°C"
            rotulo="Média da máxima"
            cor={COR_MAX}
            subiu="subiu"
            desceu="caiu"
          />
          {c.media_minima && (
            <Bloco
              titulo="As noites"
              t={c.media_minima}
              unidade="°C"
              rotulo="Média da mínima"
              cor={COR_MIN}
              subiu="subiu"
              desceu="caiu"
            />
          )}
          {c.dias_quentes && (
            <Bloco
              titulo="Dias muito quentes para a época"
              t={c.dias_quentes}
              unidade="dias"
              rotulo="Por ano"
              cor={COR_MAX}
              subiu="aumentaram"
              desceu="diminuíram"
            />
          )}
          {c.noites_frias && (
            <Bloco
              titulo="Noites muito frias para a época"
              t={c.noites_frias}
              unidade="dias"
              rotulo="Por ano"
              cor={COR_MIN}
              subiu="aumentaram"
              desceu="diminuíram"
            />
          )}
        </div>
      </section>

      <section
        aria-labelledby="capitais"
        className="rounded-2xl border border-borda bg-white p-6 sm:p-8"
      >
        <h2 id="capitais" className="text-2xl font-semibold">
          Todas as capitais
        </h2>
        <p className="mt-1 text-base text-suave">
          Mudança por década da média da máxima (os dias) e da mínima (as
          noites). &ldquo;Clara&rdquo; quando passa no teste; senão, pode ser
          acaso.
        </p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[32rem] text-left text-base">
            <thead>
              <tr className="border-b border-borda text-sm text-suave">
                <th scope="col" className="py-2 pr-4 font-medium">
                  Capital
                </th>
                <th scope="col" className="py-2 pr-4 text-right font-medium">
                  Máxima (dias)
                </th>
                <th scope="col" className="py-2 text-right font-medium">
                  Mínima (noites)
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
                  <td className="py-2 pr-4 text-right tabular-nums">
                    {celula(x.media_maxima)}
                  </td>
                  <td className="py-2 text-right tabular-nums">
                    {celula(x.media_minima)}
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
