"use client";

import { CartesianGrid, LabelList, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { pontosParaRotular, rotulos } from "@/components/graficos/rotulos";
import type { SerieCombustiveis } from "@/lib/dados";
import { mesAno, numero } from "@/lib/formato";

export const COR_GASOLINA = "#c2410c";
export const COR_ETANOL = "#15803d";

type Ponto = { mes: string; gasolina?: number; etanol?: number };

export function GraficoCombustiveis({ serie }: { serie: SerieCombustiveis }) {
  const meses = new Map<string, Ponto>();
  for (const [m, v] of serie.gasolina ?? []) meses.set(m, { ...(meses.get(m) ?? { mes: m }), gasolina: v });
  for (const [m, v] of serie.etanol ?? []) meses.set(m, { ...(meses.get(m) ?? { mes: m }), etanol: v });
  const dados = [...meses.values()].sort((a, b) => a.mes.localeCompare(b.mes));
  if (dados.length === 0) return <p className="mt-4 text-suave">Sem histórico.</p>;
  const fmt = (v: number) => `R$ ${numero(v, 2)}`;
  return (
    <div className="mt-4 h-64 w-full" role="img" aria-label="Preço médio da gasolina e do etanol por mês">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={dados} margin={{ top: 28, right: 12, bottom: 8, left: 0 }}>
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
            domain={["auto", "auto"]}
            tickFormatter={(v: number) => `R$ ${numero(v, 2)}`}
            width={72}
            tick={{ fill: "#334155", fontSize: 14 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            cursor={{ stroke: "#94a3b8", strokeWidth: 1 }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const p = payload[0].payload as Ponto;
              return (
                <div className="rounded-lg border border-borda bg-white px-3 py-2 text-sm shadow-md">
                  <p className="font-semibold">{mesAno(`${p.mes}-01`)}</p>
                  <p>Gasolina: R$ {numero(p.gasolina, 2)}</p>
                  <p>Etanol: R$ {numero(p.etanol, 2)}</p>
                </div>
              );
            }}
          />
          <Line
            dataKey="gasolina"
            stroke={COR_GASOLINA}
            strokeWidth={3}
            dot={{ r: 3, fill: COR_GASOLINA, strokeWidth: 0 }}
            isAnimationActive={false}
          >
            <LabelList dataKey="gasolina" content={rotulos(pontosParaRotular(dados.map((d) => d.gasolina)), fmt)} />
          </Line>
          <Line
            dataKey="etanol"
            stroke={COR_ETANOL}
            strokeWidth={3}
            dot={{ r: 3, fill: COR_ETANOL, strokeWidth: 0 }}
            isAnimationActive={false}
          >
            <LabelList
              dataKey="etanol"
              content={rotulos(pontosParaRotular(dados.map((d) => d.etanol)), fmt, { lado: "abaixo" })}
            />
          </Line>
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
