"use client";

import { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type {
  CalorCapitais,
  CapitalCalor,
  SituacaoCalor,
  SituacaoFrio,
} from "@/lib/dados";
import { useUfPreferida } from "@/lib/estado";
import { dataBR, numero } from "@/lib/formato";
import { corTexto } from "@/lib/cores";

const COR_MAX = "#c2410c";
const COR_MIN = "#0369a1";
const COR_NORMAL = "#94a3b8";
const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

const graus = (v: number | null | undefined, casas = 0) =>
  v == null ? "—" : `${numero(v, casas)} °C`;
const ms = (iso: string) => new Date(`${iso}T12:00:00Z`).getTime();
const isoDe = (t: number) => new Date(t).toISOString().slice(0, 10);
const diaSemana = (iso: string) =>
  SEMANA[new Date(`${iso}T12:00:00Z`).getUTCDay()];

const SELO_CALOR: Record<
  Exclude<SituacaoCalor, null>,
  { texto: string; classe: string } | null
> = {
  muito_acima: { texto: "Muito quente", classe: "bg-red-100 text-red-900" },
  acima: { texto: "Mais quente", classe: "bg-orange-100 text-orange-900" },
  normal: null,
};
const SELO_FRIO: Record<
  Exclude<SituacaoFrio, null>,
  { texto: string; classe: string } | null
> = {
  muito_abaixo: { texto: "Muito frio", classe: "bg-blue-100 text-blue-900" },
  abaixo: { texto: "Mais frio", classe: "bg-sky-100 text-sky-900" },
  normal: null,
};

function Selos({ calor, frio }: { calor: SituacaoCalor; frio: SituacaoFrio }) {
  const selos = [calor && SELO_CALOR[calor], frio && SELO_FRIO[frio]].filter(
    (s): s is { texto: string; classe: string } => Boolean(s),
  );
  if (!selos.length) {
    return calor || frio ? (
      <span className="inline-block rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-800">
        Normal
      </span>
    ) : null;
  }
  return (
    <span className="flex flex-wrap gap-1">
      {selos.map((s) => (
        <span
          key={s.texto}
          className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${s.classe}`}
        >
          {s.texto}
        </span>
      ))}
    </span>
  );
}

type Ponto = {
  t: number;
  data: string;
  tmax?: number;
  nmax?: number | null;
  tmin?: number | null;
  nmin?: number | null;
  pmax?: number;
  pmin?: number | null;
};

function GraficoRecente({ c }: { c: CapitalCalor }) {
  const pontos: Ponto[] = [
    ...c.recentes.map(([data, tmax, nmax, tmin, nmin]) => ({
      t: ms(data),
      data,
      tmax,
      nmax,
      tmin,
      nmin,
    })),
    ...c.proximos.map((d) => ({
      t: ms(d.data),
      data: d.data,
      pmax: d.tmax,
      pmin: d.tmin,
      nmax: d.normal_max,
      nmin: d.normal_min,
    })),
  ];
  // liga o último dia medido ao primeiro previsto, para a linha não ficar com buraco
  const ultimo = pontos[c.recentes.length - 1];
  if (ultimo && c.proximos.length)
    Object.assign(ultimo, { pmax: ultimo.tmax, pmin: ultimo.tmin });
  return (
    <div
      className="mt-4 h-72 w-full"
      role="img"
      aria-label={`Temperaturas máxima e mínima em ${c.capital} nos últimos ${c.recentes.length} dias e nos próximos ${c.proximos.length}, comparadas com o normal da época.`}
    >
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart
          data={pontos}
          margin={{ top: 8, right: 12, bottom: 0, left: 0 }}
        >
          <CartesianGrid vertical={false} stroke="#e2e8f0" />
          <XAxis
            dataKey="t"
            type="number"
            scale="time"
            domain={["dataMin", "dataMax"]}
            tickFormatter={(t: number) => dataBR(isoDe(t)).slice(0, 5)}
            minTickGap={24}
            tick={{ fill: "#334155", fontSize: 13 }}
            axisLine={{ stroke: "#cbd5e1" }}
            tickLine={false}
          />
          <YAxis
            domain={["auto", "auto"]}
            tickFormatter={(v: number) => `${numero(v)}°`}
            width={40}
            tick={{ fill: "#334155", fontSize: 13 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const p = payload[0].payload as Ponto;
              const previsao = p.tmax == null;
              return (
                <div className="rounded-lg border border-borda bg-white px-3 py-2 text-sm shadow-md">
                  <p className="font-semibold">
                    {dataBR(p.data)}
                    {previsao ? " (previsão)" : ""}
                  </p>
                  <p>
                    Máxima: {graus(previsao ? p.pmax : p.tmax, 1)}{" "}
                    <span className="text-suave">
                      (normal {graus(p.nmax, 1)})
                    </span>
                  </p>
                  <p>
                    Mínima: {graus(previsao ? p.pmin : p.tmin, 1)}{" "}
                    <span className="text-suave">
                      (normal {graus(p.nmin, 1)})
                    </span>
                  </p>
                </div>
              );
            }}
          />
          <Line
            dataKey="nmax"
            stroke={COR_NORMAL}
            strokeDasharray="4 4"
            dot={false}
            strokeWidth={1.5}
            isAnimationActive={false}
            connectNulls
          />
          <Line
            dataKey="nmin"
            stroke={COR_NORMAL}
            strokeDasharray="4 4"
            dot={false}
            strokeWidth={1.5}
            isAnimationActive={false}
            connectNulls
          />
          <Line
            dataKey="tmax"
            stroke={COR_MAX}
            dot={false}
            strokeWidth={2.5}
            isAnimationActive={false}
          />
          <Line
            dataKey="tmin"
            stroke={COR_MIN}
            dot={false}
            strokeWidth={2.5}
            isAnimationActive={false}
          />
          <Line
            dataKey="pmax"
            stroke={COR_MAX}
            strokeDasharray="6 4"
            dot={{ r: 3, fill: COR_MAX }}
            strokeWidth={2}
            isAnimationActive={false}
          />
          <Line
            dataKey="pmin"
            stroke={COR_MIN}
            strokeDasharray="6 4"
            dot={{ r: 3, fill: COR_MIN }}
            strokeWidth={2}
            isAnimationActive={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

type Medida = "quentes" | "frias";

function GraficoAnos({ c, medida }: { c: CapitalCalor; medida: Medida }) {
  const indice = medida === "quentes" ? 3 : 5;
  const dados = c.anos
    .filter((a) => a[indice] != null)
    .map((a) => ({
      ano: a[0],
      valor: a[indice] as number,
      media: medida === "quentes" ? a[1] : a[4],
    }));
  const rotulo =
    medida === "quentes"
      ? "dias muito quentes para a época"
      : "noites muito frias para a época";
  if (!dados.length) return null;
  return (
    <div
      className="mt-4 h-64 w-full"
      role="img"
      aria-label={`Quantidade de ${rotulo} em ${c.capital}, por ano, de ${dados[0].ano} a ${dados.at(-1)?.ano}.`}
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={dados}
          margin={{ top: 8, right: 12, bottom: 0, left: 0 }}
        >
          <CartesianGrid vertical={false} stroke="#e2e8f0" />
          <XAxis
            dataKey="ano"
            minTickGap={16}
            tick={{ fill: "#334155", fontSize: 13 }}
            axisLine={{ stroke: "#cbd5e1" }}
            tickLine={false}
          />
          <YAxis
            width={40}
            tick={{ fill: "#334155", fontSize: 13 }}
            axisLine={false}
            tickLine={false}
            allowDecimals={false}
          />
          <Tooltip
            cursor={{ fill: "#f1f5f9" }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const p = payload[0].payload as {
                ano: number;
                valor: number;
                media: number | null;
              };
              return (
                <div className="rounded-lg border border-borda bg-white px-3 py-2 text-sm shadow-md">
                  <p className="font-semibold">{p.ano}</p>
                  <p>
                    {numero(p.valor)} {rotulo}
                  </p>
                  <p className="text-suave">
                    Média da {medida === "quentes" ? "máxima" : "mínima"}:{" "}
                    {graus(p.media, 1)}
                  </p>
                </div>
              );
            }}
          />
          <Bar
            dataKey="valor"
            fill={medida === "quentes" ? COR_MAX : COR_MIN}
            radius={[4, 4, 0, 0]}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function Extremos({
  titulo,
  itens,
}: {
  titulo: string;
  itens: [number, string][];
}) {
  if (!itens.length) return null;
  return (
    <div>
      <h3 className="text-lg font-semibold">{titulo}</h3>
      <ol className="mt-2 space-y-1">
        {itens.map(([t, data], i) => (
          <li key={data} className="flex justify-between gap-3 tabular-nums">
            <span>
              {i + 1}º · {dataBR(data)}
            </span>
            <strong>{graus(t, 1)}</strong>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function PainelTemperatura({ dados }: { dados: CalorCapitais }) {
  const lista = [...dados.capitais].sort((a, b) =>
    a.capital.localeCompare(b.capital, "pt-BR"),
  );
  const [geocode, setGeocode] = useState(
    (lista.find((c) => c.uf === "RO") ?? lista[0])?.geocode ?? "",
  );
  const [medida, setMedida] = useState<Medida>("quentes");
  const salvar = useUfPreferida((uf) => {
    const achada = lista.find((c) => c.uf === uf);
    if (achada) setGeocode(achada.geocode);
  });
  const c = lista.find((x) => x.geocode === geocode) ?? lista[0];
  if (!c) return null;
  const hoje = c.proximos[0];
  const completos = c.anos.length;

  return (
    <div className="space-y-6">
      <section
        aria-labelledby="agora"
        className="rounded-2xl border border-borda bg-white p-6 sm:p-8"
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 id="agora" className="text-2xl font-semibold">
            {c.capital}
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

        {hoje && (
          <p className="mt-4 text-lg">
            Hoje ({dataBR(hoje.data)}): máxima de{" "}
            <strong>{graus(hoje.tmax)}</strong>
            {hoje.normal_max != null && (
              <> (o normal é {graus(hoje.normal_max)})</>
            )}
            {hoje.tmin != null && (
              <>
                {" "}
                e mínima de <strong>{graus(hoje.tmin)}</strong>
                {hoje.normal_min != null && (
                  <> (normal {graus(hoje.normal_min)})</>
                )}
              </>
            )}
            .
            {hoje.sensacao != null && (
              <> Sensação de até {graus(hoje.sensacao)}.</>
            )}
          </p>
        )}

        <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          {c.proximos.map((d, i) => (
            <li key={d.data} className="rounded-xl bg-slate-50 p-3 text-left">
              <p className="text-sm text-suave">
                {i === 0 ? "hoje" : diaSemana(d.data)} ·{" "}
                {dataBR(d.data).slice(0, 5)}
              </p>
              <p
                className="mt-1 text-2xl font-bold tabular-nums"
                style={{ color: corTexto(COR_MAX) }}
              >
                {graus(d.tmax)}
              </p>
              <p
                className="text-base font-semibold tabular-nums"
                style={{ color: corTexto(COR_MIN) }}
              >
                {graus(d.tmin)}
              </p>
              {d.sensacao != null && (
                <p className="text-sm">sensação {graus(d.sensacao)}</p>
              )}
              <div className="mt-1">
                <Selos calor={d.calor} frio={d.frio} />
              </div>
            </li>
          ))}
        </ul>

        <GraficoRecente c={c} />
        <ul
          className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm"
          aria-hidden="true"
        >
          <li className="inline-flex items-center gap-2">
            <span
              className="inline-block h-0.5 w-4"
              style={{ background: COR_MAX }}
            />{" "}
            Máxima
          </li>
          <li className="inline-flex items-center gap-2">
            <span
              className="inline-block h-0.5 w-4"
              style={{ background: COR_MIN }}
            />{" "}
            Mínima
          </li>
          <li className="inline-flex items-center gap-2">
            <span
              className="inline-block w-4 border-t-2 border-dashed"
              style={{ borderColor: COR_MAX }}
            />{" "}
            Previsão
          </li>
          <li className="inline-flex items-center gap-2">
            <span
              className="inline-block w-4 border-t-2 border-dashed"
              style={{ borderColor: COR_NORMAL }}
            />{" "}
            Normal da época
          </li>
        </ul>
      </section>

      <section
        aria-labelledby="anos"
        className="rounded-2xl border border-borda bg-white p-6 sm:p-8"
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 id="anos" className="text-2xl font-semibold">
            Ano a ano em {c.capital}
          </h2>
          {completos >= 10 && (
            <div
              className="inline-flex rounded-lg border border-borda p-1"
              role="group"
              aria-label="O que mostrar"
            >
              {(
                [
                  ["quentes", "Dias muito quentes"],
                  ["frias", "Noites muito frias"],
                ] as [Medida, string][]
              ).map(([m, rotulo]) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={medida === m}
                  onClick={() => setMedida(m)}
                  className={`rounded-md px-3 py-1.5 text-sm font-semibold ${
                    medida === m
                      ? "bg-marca-700 text-white"
                      : "text-marca-800 hover:bg-marca-50"
                  }`}
                >
                  {rotulo}
                </button>
              ))}
            </div>
          )}
        </div>
        {completos >= 10 ? (
          <>
            <GraficoAnos c={c} medida={medida} />
            <p className="mt-2 text-sm text-suave">
              {medida === "quentes"
                ? "Dias com a máxima acima da que só 1 em cada 10 dias daquela época alcançava"
                : "Noites com a mínima abaixo da que só 1 em cada 10 noites daquela época alcançava"}
              {c.normal_periodo
                ? `, entre ${c.normal_periodo[0]} e ${c.normal_periodo[1]}`
                : ""}
              .
            </p>
          </>
        ) : (
          <p className="mt-3 text-base">
            O histórico desta capital ainda está sendo montado: a cada
            atualização semanal entram mais anos
            {completos ? ` (por enquanto, ${completos})` : ""}.
          </p>
        )}
        <div className="mt-6 grid gap-6 sm:grid-cols-2">
          <Extremos
            titulo={`Dias mais quentes desde ${c.desde}`}
            itens={c.mais_quentes}
          />
          <Extremos
            titulo={`Noites mais frias desde ${c.desde}`}
            itens={c.mais_frias ?? []}
          />
        </div>
      </section>
    </div>
  );
}
