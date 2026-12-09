"use client";

import { useState } from "react";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  ErrorBar,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ModeloDengue } from "@/lib/dados";
import { useUfPreferida } from "@/lib/estado";
import { dataBR, numero } from "@/lib/formato";

const COR_CASOS = "#c2410c";
const COR_PREVISAO = "#1e293b";

const redondo = (v: number) =>
  v < 100
    ? Math.round(v)
    : v < 1000
      ? Math.round(v / 10) * 10
      : Math.round(v / 100) * 100;
const diaMes = (iso: string) => dataBR(iso).slice(0, 5);

type Ponto = {
  data: string;
  casos?: number;
  previsto?: number;
  erro?: [number, number];
  baixo?: number;
  alto?: number;
};

export function PrevisaoDengue({ modelo }: { modelo: ModeloDengue }) {
  const ids = Object.keys(modelo.capitais).sort((a, b) =>
    modelo.capitais[a].nome.localeCompare(modelo.capitais[b].nome, "pt-BR"),
  );
  // Sem estado salvo, começa na capital com mais casos por habitante na última semana
  const incidencia = (id: string) => {
    const c = modelo.capitais[id];
    return (c.historico.at(-1)?.[1] ?? 0) / (c.populacao || 1);
  };
  const [id, setId] = useState(
    [...ids].sort((a, b) => incidencia(b) - incidencia(a))[0],
  );
  const salvar = useUfPreferida((uf) => {
    const achada = ids.find((i) => modelo.capitais[i].uf === uf);
    if (achada) setId(achada);
  });

  const c = modelo.capitais[id];
  const ultima = c.historico.at(-1)!;
  const quarta = c.previsao.at(-1)!;
  const variacao = ultima[1] > 0 ? (quarta[1] - ultima[1]) / ultima[1] : 0;
  const tendencia =
    Math.abs(variacao) < 0.15
      ? "estável"
      : variacao > 0
        ? "de alta"
        : "de queda";
  const pontos: Ponto[] = [
    ...c.historico.map(([data, casos]) => ({ data, casos })),
    ...c.previsao.map(([data, esperado, baixo, alto]) => ({
      data,
      previsto: esperado,
      baixo,
      alto,
      erro: [esperado - baixo, alto - esperado] as [number, number],
    })),
  ];
  const v = modelo.validacao.por_horizonte;

  return (
    <div className="space-y-6">
      <section
        aria-labelledby="previsao"
        className="rounded-2xl border border-borda bg-white p-6 sm:p-8"
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 id="previsao" className="text-2xl font-semibold">
            Próximas 4 semanas em {c.nome}
          </h2>
          <div>
            <label
              htmlFor="lab-capital"
              className="block text-sm font-medium text-suave"
            >
              Capital
            </label>
            <select
              id="lab-capital"
              value={id}
              onChange={(e) => {
                setId(e.target.value);
                salvar(modelo.capitais[e.target.value].uf);
              }}
              className="mt-1 rounded-lg border border-borda bg-white px-3 py-2 text-lg font-semibold"
            >
              {ids.map((i) => (
                <option key={i} value={i}>
                  {modelo.capitais[i].nome} ({modelo.capitais[i].uf})
                </option>
              ))}
            </select>
          </div>
        </div>

        <p className="mt-4 text-lg">
          Na semana de {dataBR(ultima[0])} foram cerca de{" "}
          <strong>{numero(redondo(ultima[1]))} casos</strong>. Para as próximas
          4 semanas, a tendência é <strong>{tendencia}</strong>: cerca de{" "}
          <strong>{numero(redondo(quarta[1]))} casos</strong> na semana de{" "}
          {dataBR(quarta[0])}.
        </p>

        <ul className="mt-4 grid gap-3 sm:grid-cols-4">
          {c.previsao.map(([data, esperado, baixo, alto], i) => (
            <li key={data} className="rounded-xl bg-orange-50 p-4">
              <p className="text-sm text-suave">
                {i + 1} semana{i ? "s" : ""} à frente · {diaMes(data)}
              </p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-orange-900">
                ~{numero(redondo(esperado))}
              </p>
              <p className="text-sm">
                entre {numero(redondo(baixo))} e {numero(redondo(alto))}
              </p>
            </li>
          ))}
        </ul>

        <ul
          className="mt-6 flex flex-wrap gap-x-5 gap-y-1 text-sm"
          aria-hidden="true"
        >
          <li className="inline-flex items-center gap-2">
            <span
              className="inline-block h-3 w-3 rounded-sm"
              style={{ background: COR_CASOS }}
            />{" "}
            Casos por semana
          </li>
          <li className="inline-flex items-center gap-2">
            <span
              className="inline-block h-2.5 w-2.5 rounded-full"
              style={{ background: COR_PREVISAO }}
            />{" "}
            Previsão, com a faixa provável
          </li>
        </ul>
        <div
          className="mt-2 h-72 w-full"
          role="img"
          aria-label={`Casos de dengue por semana em ${c.nome} nas últimas ${c.historico.length} semanas e previsão para as próximas 4, de cerca de ${numero(redondo(c.previsao[0][1]))} a ${numero(redondo(quarta[1]))} casos.`}
        >
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={pontos}
              margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
              barCategoryGap="20%"
            >
              <CartesianGrid vertical={false} stroke="#e2e8f0" />
              <XAxis
                dataKey="data"
                tickFormatter={diaMes}
                minTickGap={14}
                tick={{ fill: "#334155", fontSize: 13 }}
                axisLine={{ stroke: "#cbd5e1" }}
                tickLine={false}
              />
              <YAxis
                tickFormatter={(n: number) => numero(n)}
                width={56}
                tick={{ fill: "#334155", fontSize: 13 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: "#f1f5f9" }}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const p = payload[0].payload as Ponto;
                  return (
                    <div className="rounded-lg border border-borda bg-white px-3 py-2 text-sm shadow-md">
                      <p className="font-semibold">
                        Semana de {dataBR(p.data)}
                      </p>
                      {p.casos != null && (
                        <p>Casos estimados: {numero(redondo(p.casos))}</p>
                      )}
                      {p.previsto != null && (
                        <>
                          <p>
                            Previsão: cerca de {numero(redondo(p.previsto))}
                          </p>
                          <p className="text-suave">
                            Faixa: {numero(redondo(p.baixo ?? 0))} a{" "}
                            {numero(redondo(p.alto ?? 0))}
                          </p>
                        </>
                      )}
                    </div>
                  );
                }}
              />
              <Bar
                dataKey="casos"
                fill={COR_CASOS}
                radius={[4, 4, 0, 0]}
                isAnimationActive={false}
              />
              <Line
                dataKey="previsto"
                stroke="none"
                dot={{ r: 5, fill: COR_PREVISAO, strokeWidth: 0 }}
                activeDot={{ r: 6 }}
                isAnimationActive={false}
              >
                <ErrorBar
                  dataKey="erro"
                  width={8}
                  stroke={COR_PREVISAO}
                  strokeWidth={1.5}
                  direction="y"
                />
              </Line>
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <p className="mt-2 text-sm text-suave">
          As últimas semanas são estimativas do InfoDengue, porque parte das
          notificações ainda não chegou.
        </p>
      </section>

      <section
        aria-labelledby="acerta"
        className="rounded-2xl border border-borda bg-white p-6 sm:p-8"
      >
        <h2 id="acerta" className="text-2xl font-semibold">
          O modelo acerta?
        </h2>
        <p className="mt-1 text-base text-suave">
          Treinado sem as semanas de {dataBR(modelo.validacao.semanas_teste[0])}{" "}
          a {dataBR(modelo.validacao.semanas_teste[1])} e depois testado nelas,
          nas {modelo.capitais_treino} capitais, sabendo só o que se sabia 1 a 4
          semanas antes.
        </p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[32rem] text-left text-base">
            <thead>
              <tr className="border-b border-borda text-sm text-suave">
                <th scope="col" className="py-2 pr-4 font-medium">
                  Antecedência
                </th>
                <th scope="col" className="py-2 pr-4 text-right font-medium">
                  Erro do modelo
                </th>
                <th scope="col" className="py-2 pr-4 text-right font-medium">
                  Erro de repetir a última semana
                </th>
                <th scope="col" className="py-2 text-right font-medium">
                  Dentro da faixa
                </th>
              </tr>
            </thead>
            <tbody>
              {v.map((h) => (
                <tr key={h.h} className="border-b border-borda last:border-0">
                  <th scope="row" className="py-2 pr-4 font-medium">
                    {h.h} semana{h.h > 1 ? "s" : ""}
                  </th>
                  <td className="py-2 pr-4 text-right font-semibold tabular-nums">
                    {numero(h.erro_modelo, 0)}%
                  </td>
                  <td className="py-2 pr-4 text-right tabular-nums">
                    {numero(h.erro_repetir, 0)}%
                  </td>
                  <td className="py-2 text-right tabular-nums">
                    {numero(h.cobertura, 0)}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-sm text-suave">
          Erro: a diferença entre previsto e real somada em todas as capitais e
          semanas, em % do total de casos. A faixa provável foi feita para
          acertar 8 em cada 10 previsões (80%).
        </p>
        <p className="mt-4 text-sm text-suave">
          O modelo não sabe da chuva e do calor das próximas semanas, de
          mutirões contra o mosquito nem de mudanças no sorotipo do vírus. Ele
          segue a tendência recente, então demora a perceber uma virada.
        </p>
      </section>
    </div>
  );
}
