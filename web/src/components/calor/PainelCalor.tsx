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
import type { CalorCapitais, CapitalCalor, SituacaoCalor } from "@/lib/dados";
import { useUfPreferida } from "@/lib/estado";
import { dataBR, numero } from "@/lib/formato";

const COR_MAX = "#c2410c";
const COR_NORMAL = "#64748b";
const COR_BARRA = "#ea580c";
const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

const graus = (v: number | null | undefined, casas = 0) =>
  v == null ? "—" : `${numero(v, casas)} °C`;
const ms = (iso: string) => new Date(`${iso}T12:00:00Z`).getTime();
const isoDe = (t: number) => new Date(t).toISOString().slice(0, 10);
const diaSemana = (iso: string) =>
  SEMANA[new Date(`${iso}T12:00:00Z`).getUTCDay()];

const SELO: Record<
  Exclude<SituacaoCalor, null>,
  { texto: string; classe: string }
> = {
  muito_acima: {
    texto: "Muito acima",
    classe: "bg-red-100 text-red-900",
  },
  acima: { texto: "Acima", classe: "bg-orange-100 text-orange-900" },
  normal: {
    texto: "Normal",
    classe: "bg-slate-100 text-slate-800",
  },
};

function Selo({ situacao }: { situacao: SituacaoCalor }) {
  if (!situacao) return null;
  const s = SELO[situacao];
  return (
    <span
      className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${s.classe}`}
    >
      {s.texto}
    </span>
  );
}

function GraficoRecente({ c }: { c: CapitalCalor }) {
  const pontos = [
    ...c.recentes.map(([data, tmax, normal]) => ({
      t: ms(data),
      data,
      tmax,
      normal,
    })),
    ...c.proximos.map((d) => ({
      t: ms(d.data),
      data: d.data,
      previsto: d.tmax,
      normal: d.normal,
    })),
  ];
  // liga o último dia medido ao primeiro previsto, para a linha não ficar com buraco
  const ultimo = c.recentes.at(-1);
  if (ultimo && c.proximos.length)
    Object.assign(pontos[c.recentes.length - 1], { previsto: ultimo[1] });
  return (
    <div
      className="mt-4 h-64 w-full"
      role="img"
      aria-label={`Temperatura máxima em ${c.capital} nos últimos ${c.recentes.length} dias e nos próximos ${c.proximos.length}, comparada com o normal da época.`}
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
              const p = payload[0].payload as {
                data: string;
                tmax?: number;
                previsto?: number;
                normal?: number | null;
              };
              return (
                <div className="rounded-lg border border-borda bg-white px-3 py-2 text-sm shadow-md">
                  <p className="font-semibold">{dataBR(p.data)}</p>
                  {p.tmax != null && <p>Máxima: {graus(p.tmax, 1)}</p>}
                  {p.tmax == null && p.previsto != null && (
                    <p>Previsão: {graus(p.previsto, 1)}</p>
                  )}
                  {p.normal != null && (
                    <p className="text-suave">Normal: {graus(p.normal, 1)}</p>
                  )}
                </div>
              );
            }}
          />
          <Line
            dataKey="normal"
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
            dataKey="previsto"
            stroke={COR_MAX}
            strokeDasharray="6 4"
            dot={{ r: 3, fill: COR_MAX }}
            strokeWidth={2}
            isAnimationActive={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

function GraficoAnos({ c, limiar }: { c: CapitalCalor; limiar: number }) {
  const temQuentes = c.anos.some((a) => a[3] != null);
  const dados = c.anos.map(([ano, media, acima, quentes]) => ({
    ano,
    media,
    valor: temQuentes ? quentes : acima,
  }));
  const rotulo = temQuentes
    ? "dias muito quentes para a época"
    : `dias com máxima de ${numero(limiar)} °C ou mais`;
  return (
    <>
      <div
        className="mt-4 h-64 w-full"
        role="img"
        aria-label={`Quantidade de ${rotulo} em ${c.capital}, por ano, de ${c.anos[0]?.[0]} a ${c.anos.at(-1)?.[0]}.`}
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
                  media: number;
                  valor: number;
                };
                return (
                  <div className="rounded-lg border border-borda bg-white px-3 py-2 text-sm shadow-md">
                    <p className="font-semibold">{p.ano}</p>
                    <p>
                      {numero(p.valor)} {rotulo}
                    </p>
                    <p className="text-suave">
                      Média da máxima: {graus(p.media, 1)}
                    </p>
                  </div>
                );
              }}
            />
            <Bar
              dataKey="valor"
              fill={COR_BARRA}
              radius={[4, 4, 0, 0]}
              isAnimationActive={false}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-2 text-sm text-suave">
        Cada barra: {rotulo} no ano.
        {temQuentes &&
          ` "Muito quente para a época" é uma máxima acima da que só 1 em cada 10 dias daquela época alcançava entre ${c.normal_periodo?.[0]} e ${c.normal_periodo?.[1]}.`}
      </p>
    </>
  );
}

export function PainelCalor({ dados }: { dados: CalorCapitais }) {
  const lista = [...dados.capitais].sort((a, b) =>
    a.capital.localeCompare(b.capital, "pt-BR"),
  );
  const [geocode, setGeocode] = useState(
    (lista.find((c) => c.uf === "RO") ?? lista[0])?.geocode ?? "",
  );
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
            Hoje ({dataBR(hoje.data)}), a máxima prevista é de{" "}
            <strong>{graus(hoje.tmax)}</strong>
            {hoje.sensacao != null && (
              <>
                , com sensação de até <strong>{graus(hoje.sensacao)}</strong>
              </>
            )}
            .
            {hoje.normal != null && (
              <> O normal para esta época é {graus(hoje.normal)}.</>
            )}
          </p>
        )}

        <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          {c.proximos.map((d, i) => (
            <li key={d.data} className="rounded-xl bg-orange-50 p-3">
              <p className="text-sm text-suave">
                {i === 0 ? "hoje" : diaSemana(d.data)} ·{" "}
                {dataBR(d.data).slice(0, 5)}
              </p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-orange-900">
                {graus(d.tmax)}
              </p>
              {d.sensacao != null && (
                <p className="text-sm">sensação {graus(d.sensacao)}</p>
              )}
              <p className="mt-1 text-left">
                <Selo situacao={d.situacao} />
              </p>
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
            Máxima do dia
          </li>
          <li className="inline-flex items-center gap-2">
            <span
              className="inline-block h-0.5 w-4 border-t-2 border-dashed"
              style={{ borderColor: COR_MAX }}
            />{" "}
            Previsão
          </li>
          <li className="inline-flex items-center gap-2">
            <span
              className="inline-block h-0.5 w-4 border-t-2 border-dashed"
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
        <h2 id="anos" className="text-2xl font-semibold">
          Os anos estão mais quentes em {c.capital}?
        </h2>
        {completos >= 10 ? (
          <GraficoAnos c={c} limiar={dados.limiar} />
        ) : (
          <p className="mt-3 text-base">
            O histórico desta capital ainda está sendo montado: a cada
            atualização semanal entram mais anos
            {completos ? ` (por enquanto, ${completos})` : ""}.
          </p>
        )}
        {c.mais_quentes.length > 0 && (
          <div className="mt-6">
            <h3 className="text-xl font-semibold">
              Dias mais quentes desde {c.desde}
            </h3>
            <ol className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
              {c.mais_quentes.map(([t, data], i) => (
                <li key={data} className="rounded-xl border border-borda p-3">
                  <p className="text-sm text-suave">{i + 1}º</p>
                  <p className="text-xl font-bold tabular-nums">
                    {graus(t, 1)}
                  </p>
                  <p className="text-sm">{dataBR(data)}</p>
                </li>
              ))}
            </ol>
          </div>
        )}
      </section>
    </div>
  );
}
