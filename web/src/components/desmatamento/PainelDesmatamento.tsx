"use client";

import { useEffect, useState } from "react";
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
import type { DesmatamentoUf, ResumoDesmatamento } from "@/lib/dados";
import { useUfPreferida } from "@/lib/estado";
import { ESTADOS } from "@/lib/estados";
import { numero } from "@/lib/formato";

const COR = "#15803d";
const COR_ANTERIOR = "#94a3b8";
const NOMES_UF = Object.fromEntries(ESTADOS);
const MESES = [
  "jan",
  "fev",
  "mar",
  "abr",
  "mai",
  "jun",
  "jul",
  "ago",
  "set",
  "out",
  "nov",
  "dez",
];

const km2 = (v: number | null | undefined, casas = 0) =>
  v == null ? "—" : `${numero(v, casas)} km²`;
const mesCurto = (m: string) =>
  `${MESES[Number(m.slice(5, 7)) - 1]}/${m.slice(2, 4)}`;
const variacao = (atual: number, anterior: number) =>
  anterior > 0 ? (atual / anterior - 1) * 100 : null;

function Variacao({ v }: { v: number | null }) {
  if (v == null) return null;
  const sobe = v > 0;
  return (
    <span className="font-semibold">
      {sobe ? "▲ +" : "▼ −"}
      {numero(Math.abs(v))}%
    </span>
  );
}

function Cartao({
  titulo,
  valor,
  detalhe,
}: {
  titulo: string;
  valor: string;
  detalhe: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-borda p-4">
      <p className="text-sm text-suave">{titulo}</p>
      <p className="mt-1 text-3xl font-bold tabular-nums text-green-900">
        {valor}
      </p>
      <p className="mt-1 text-sm">{detalhe}</p>
    </div>
  );
}

function GraficoAnual({
  serie,
  rotulo,
}: {
  serie: [number, number][];
  rotulo: string;
}) {
  const dados = serie.map(([ano, v]) => ({ ano, v }));
  return (
    <div
      className="mt-3 h-64 w-full"
      role="img"
      aria-label={`${rotulo} por ano, de ${serie[0]?.[0]} a ${serie.at(-1)?.[0]}.`}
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
            width={56}
            tick={{ fill: "#334155", fontSize: 13 }}
            axisLine={false}
            tickLine={false}
            tickFormatter={(v: number) => numero(v)}
          />
          <Tooltip
            cursor={{ fill: "#f1f5f9" }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const p = payload[0].payload as { ano: number; v: number };
              return (
                <div className="rounded-lg border border-borda bg-white px-3 py-2 text-sm shadow-md">
                  <p className="font-semibold">
                    Ago/{p.ano - 1} a jul/{p.ano}
                  </p>
                  <p>
                    {rotulo}: {km2(p.v)}
                  </p>
                </div>
              );
            }}
          />
          <Bar
            dataKey="v"
            fill={COR}
            radius={[4, 4, 0, 0]}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function PainelDesmatamento({ resumo }: { resumo: ResumoDesmatamento }) {
  const ufs = ESTADOS.filter(([s]) => resumo.ufs[s]);
  const [uf, setUf] = useState(resumo.ufs.RO ? "RO" : (ufs[0]?.[0] ?? ""));
  const [dados, setDados] = useState<DesmatamentoUf | null>(null);
  const [todos, setTodos] = useState(false);
  const salvar = useUfPreferida((u) => {
    if (u && resumo.ufs[u]) setUf(u);
  });

  useEffect(() => {
    if (!uf) return;
    let ativo = true;
    fetch(`/dados/desmatamento/uf/${uf}.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: DesmatamentoUf | null) => {
        if (ativo) setDados(d);
      })
      .catch(() => {});
    return () => {
      ativo = false;
    };
  }, [uf]);

  const u = resumo.ufs[uf];
  if (!u) return null;
  const nome = NOMES_UF[uf] ?? uf;
  const taxa = u.taxa ?? [];
  const ultimaTaxa = taxa.at(-1);
  const penultima = taxa.at(-2);
  const biomas = Object.entries(u.biomas).filter(([, s]) => s.length);
  // onde há taxa oficial (Amazônia Legal), ela já representa a Amazônia: o cartão de área mapeada sairia repetido
  const cartoesBioma = biomas.filter(([b]) => !(taxa.length && b === "amazonia"));
  const av = u.avisos;
  const municipios = dados?.uf === uf ? dados.municipios : [];
  const lista = todos ? municipios : municipios.slice(0, 10);

  return (
    <div className="space-y-6">
      <section
        aria-labelledby="estado"
        className="rounded-2xl border border-borda bg-white p-6 sm:p-8"
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 id="estado" className="text-2xl font-semibold">
            Desmatamento em {nome}
          </h2>
          <label className="flex w-full flex-col text-sm font-medium text-suave sm:w-auto">
            Estado
            <select
              value={uf}
              onChange={(e) => {
                setUf(e.target.value);
                setTodos(false);
                salvar(e.target.value);
              }}
              className="mt-1 w-full rounded-lg border border-borda bg-white px-3 py-2 text-base text-texto sm:w-auto"
            >
              {ufs.map(([s, n]) => (
                <option key={s} value={s}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {ultimaTaxa && (
            <Cartao
              titulo={`Taxa oficial (PRODES), ago/${ultimaTaxa[0] - 1} a jul/${ultimaTaxa[0]}`}
              valor={km2(ultimaTaxa[1])}
              detalhe={
                penultima ? (
                  <>
                    <Variacao v={variacao(ultimaTaxa[1], penultima[1])} />{" "}
                    contra o ano anterior ({km2(penultima[1])})
                  </>
                ) : (
                  "Amazônia Legal"
                )
              }
            />
          )}
          {av && (
            <Cartao
              titulo={`Avisos (DETER) de ago/${av.ano - 1} a ${mesCurto(av.ate)}`}
              valor={km2(av.acumulado)}
              detalhe={
                <>
                  <Variacao v={av.variacao} /> contra os mesmos meses do ano
                  anterior ({km2(av.acumulado_anterior)})
                </>
              }
            />
          )}
          {cartoesBioma.map(([b, s]) => {
            const [ano, v] = s.at(-1)!;
            const ant = s.at(-2);
            return (
              <Cartao
                key={b}
                titulo={`Área desmatada mapeada, ${resumo.biomas[b] ?? b}, ${ano}`}
                valor={km2(v)}
                detalhe={
                  ant ? (
                    <>
                      <Variacao v={variacao(v, ant[1])} /> contra {ant[0]}
                    </>
                  ) : null
                }
              />
            );
          })}
        </div>

        {taxa.length > 0 ? (
          <div className="mt-8">
            <h3 className="text-xl font-semibold">
              Taxa anual de desmatamento (PRODES, Amazônia Legal)
            </h3>
            <GraficoAnual serie={taxa} rotulo="Taxa" />
            <p className="mt-2 text-sm text-suave">
              Cada barra é um ano PRODES, de agosto a julho. O último ano é uma
              estimativa; o número final sai no ano seguinte.
            </p>
          </div>
        ) : (
          biomas.map(([b, s]) => (
            <div key={b} className="mt-8">
              <h3 className="text-xl font-semibold">
                Área desmatada mapeada por ano, {resumo.biomas[b] ?? b}
              </h3>
              <GraficoAnual serie={s} rotulo="Área mapeada" />
            </div>
          ))
        )}

        {av && (
          <div className="mt-8">
            <h3 className="text-xl font-semibold">
              Avisos de desmatamento mês a mês (DETER)
            </h3>
            <div
              className="mt-3 h-64 w-full"
              role="img"
              aria-label={`Avisos de desmatamento por mês em ${nome}, de agosto de ${av.ano - 1} a ${mesCurto(av.ate)}, comparados com o ano anterior.`}
            >
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={av.meses.map(([m, atual, anterior]) => ({
                    m,
                    atual,
                    anterior,
                  }))}
                  margin={{ top: 8, right: 12, bottom: 0, left: 0 }}
                >
                  <CartesianGrid vertical={false} stroke="#e2e8f0" />
                  <XAxis
                    dataKey="m"
                    tickFormatter={mesCurto}
                    tick={{ fill: "#334155", fontSize: 13 }}
                    axisLine={{ stroke: "#cbd5e1" }}
                    tickLine={false}
                  />
                  <YAxis
                    width={48}
                    tick={{ fill: "#334155", fontSize: 13 }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v: number) => numero(v)}
                  />
                  <Tooltip
                    cursor={{ fill: "#f1f5f9" }}
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const p = payload[0].payload as {
                        m: string;
                        atual: number | null;
                        anterior: number;
                      };
                      return (
                        <div className="rounded-lg border border-borda bg-white px-3 py-2 text-sm shadow-md">
                          <p className="font-semibold">{mesCurto(p.m)}</p>
                          {p.atual != null && (
                            <p>Neste ano: {km2(p.atual, 1)}</p>
                          )}
                          <p className="text-suave">
                            Ano anterior: {km2(p.anterior, 1)}
                          </p>
                        </div>
                      );
                    }}
                  />
                  <Bar
                    dataKey="atual"
                    fill={COR}
                    radius={[4, 4, 0, 0]}
                    isAnimationActive={false}
                  />
                  <Line
                    dataKey="anterior"
                    stroke={COR_ANTERIOR}
                    strokeWidth={2}
                    dot={{ r: 3, fill: COR_ANTERIOR }}
                    isAnimationActive={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
            <ul
              className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm"
              aria-hidden="true"
            >
              <li className="inline-flex items-center gap-2">
                <span
                  className="inline-block h-3 w-3 rounded-sm"
                  style={{ background: COR }}
                />{" "}
                Ago/{av.ano - 1} a jul/{av.ano}
              </li>
              <li className="inline-flex items-center gap-2">
                <span
                  className="inline-block h-0.5 w-4"
                  style={{ background: COR_ANTERIOR }}
                />{" "}
                Mesmo mês do ano anterior
              </li>
            </ul>
          </div>
        )}
      </section>

      {municipios.length > 0 && (
        <section
          aria-labelledby="municipios"
          className="rounded-2xl border border-borda bg-white p-6 sm:p-8"
        >
          <h2 id="municipios" className="text-2xl font-semibold">
            Municípios que mais desmataram em {dados?.ano}
          </h2>
          <p className="mt-1 text-base text-suave">
            Área desmatada mapeada pelo PRODES (soma dos biomas do município) e
            avisos do DETER nos últimos 12 meses.
          </p>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[36rem] text-left text-base">
              <thead>
                <tr className="border-b border-borda text-sm text-suave">
                  <th scope="col" className="py-2 pr-4 font-medium">
                    Município
                  </th>
                  <th scope="col" className="py-2 pr-4 text-right font-medium">
                    {dados?.ano}
                  </th>
                  <th scope="col" className="py-2 pr-4 text-right font-medium">
                    {(dados?.ano ?? 0) - 1}
                  </th>
                  <th scope="col" className="py-2 pr-4 text-right font-medium">
                    Variação
                  </th>
                  <th scope="col" className="py-2 text-right font-medium">
                    Avisos em 12 meses
                  </th>
                </tr>
              </thead>
              <tbody>
                {lista.map((m) => (
                  <tr
                    key={m.codigo}
                    className="border-b border-borda last:border-0"
                  >
                    <th scope="row" className="py-2 pr-4 font-medium">
                      {m.nome}
                    </th>
                    <td className="py-2 pr-4 text-right font-semibold tabular-nums">
                      {km2(m.ultimo, 1)}
                    </td>
                    <td className="py-2 pr-4 text-right tabular-nums">
                      {km2(m.anterior, 1)}
                    </td>
                    <td className="py-2 pr-4 text-right tabular-nums">
                      <Variacao v={variacao(m.ultimo, m.anterior)} />
                    </td>
                    <td className="py-2 text-right tabular-nums">
                      {km2(m.avisos_12m, 1)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {municipios.length > 10 && (
            <button
              type="button"
              onClick={() => setTodos((t) => !t)}
              className="mt-4 font-semibold text-marca-700 hover:underline"
            >
              {todos
                ? "Mostrar menos"
                : `Mostrar os ${municipios.length} municípios`}
            </button>
          )}
        </section>
      )}
    </div>
  );
}
