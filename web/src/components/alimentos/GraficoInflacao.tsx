"use client";

import {
  CartesianGrid,
  LabelList,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { pontosParaRotular, rotulos } from "@/components/graficos/rotulos";
import type { PontoAlimentos } from "@/lib/dados";
import { mesAno, numero } from "@/lib/formato";

export const COR_COMIDA = "#c2410c";
export const COR_GERAL = "#334155";

type Ponto = { mes: string; geral: number | null; comida: number | null };

export function GraficoInflacao({ pontos }: { pontos: PontoAlimentos[] }) {
  const dados: Ponto[] = pontos.map(([mes, geral, comida]) => ({ mes, geral, comida }));
  if (dados.length === 0) return <p className="mt-4 text-suave">Sem dados.</p>;
  const ultimo = dados[dados.length - 1];
  const comidaAcima = (ultimo.comida ?? 0) >= (ultimo.geral ?? 0);
  const fmt = (v: number) => `${numero(v, 1)}%`;
  return (
    <div
      className="mt-4 h-64 w-full"
      role="img"
      aria-label="Inflação acumulada em 12 meses: comida em casa e índice geral"
    >
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={dados} margin={{ top: 28, right: 12, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="#e2e8f0" />
          <XAxis
            dataKey="mes"
            tickFormatter={(m: string) => mesAno(`${m}-01`)}
            minTickGap={16}
            tick={{ fill: "#334155", fontSize: 14 }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            tickFormatter={(v: number) => `${numero(v)}%`}
            width={56}
            tick={{ fill: "#334155", fontSize: 14 }}
            axisLine={false}
            tickLine={false}
          />
          <ReferenceLine y={0} stroke="#94a3b8" />
          <Tooltip
            cursor={{ stroke: "#94a3b8", strokeWidth: 1 }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const p = payload[0].payload as Ponto;
              return (
                <div className="rounded-lg border border-borda bg-white px-3 py-2 text-sm shadow-md">
                  <p className="font-semibold">12 meses até {mesAno(`${p.mes}-01`)}</p>
                  <p>Comida em casa: {numero(p.comida, 2)}%</p>
                  <p className="text-suave">Inflação geral: {numero(p.geral, 2)}%</p>
                </div>
              );
            }}
          />
          <Line dataKey="geral" stroke={COR_GERAL} strokeWidth={2} dot={false} isAnimationActive={false}>
            <LabelList
              dataKey="geral"
              content={rotulos(pontosParaRotular(dados.map((d) => d.geral)), fmt, {
                lado: comidaAcima ? "abaixo" : "acima",
              })}
            />
          </Line>
          <Line
            dataKey="comida"
            stroke={COR_COMIDA}
            strokeWidth={3}
            dot={{ r: 3, fill: COR_COMIDA, strokeWidth: 0 }}
            isAnimationActive={false}
          >
            <LabelList
              dataKey="comida"
              content={rotulos(pontosParaRotular(dados.map((d) => d.comida)), fmt, {
                lado: comidaAcima ? "acima" : "abaixo",
              })}
            />
          </Line>
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
