"use client";

import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  LabelList,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { pontosParaRotular, rotulos } from "@/components/graficos/rotulos";
import { numero } from "@/lib/formato";

export type LinhaMes = {
  mes: string;
  atual: number | null;
  parcial: boolean;
  anterior: number | null;
  media: number | null;
};

export const COR_ATUAL = "#ea580c";
export const COR_ANTERIOR = "#64748b";
export const COR_MEDIA = "#1e293b";

export function GraficoMensal({ dados, ano }: { dados: LinhaMes[]; ano: number }) {
  const marcados = pontosParaRotular(
    dados.map((d) => d.atual),
    true,
  );
  return (
    <div
      className="mt-4 h-80 w-full"
      role="img"
      aria-label={`Focos por mês em ${ano}, no ano anterior e na média histórica`}
    >
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={dados} margin={{ top: 28, right: 8, bottom: 0, left: 0 }} barCategoryGap="22%">
          <CartesianGrid vertical={false} stroke="#e2e8f0" />
          <XAxis
            dataKey="mes"
            tick={{ fill: "#334155", fontSize: 14 }}
            axisLine={{ stroke: "#cbd5e1" }}
            tickLine={false}
          />
          <YAxis
            tickFormatter={(v: number) => numero(v)}
            width={60}
            tick={{ fill: "#334155", fontSize: 14 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            cursor={{ fill: "#f1f5f9" }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const p = payload[0].payload as LinhaMes;
              return (
                <div className="rounded-lg border border-borda bg-white px-3 py-2 text-sm shadow-md">
                  <p className="font-semibold capitalize">{p.mes}</p>
                  <p>
                    {ano}: {p.atual == null ? "sem dado ainda" : `${numero(p.atual)} focos`}
                    {p.parcial && p.atual != null && <span className="text-suave"> (mês em andamento)</span>}
                  </p>
                  <p className="text-suave">
                    {ano - 1}: {numero(p.anterior)} focos
                  </p>
                  <p className="text-suave">Média histórica: {numero(p.media)} focos</p>
                </div>
              );
            }}
          />
          <Bar dataKey="atual" radius={[4, 4, 0, 0]} isAnimationActive={false}>
            {dados.map((d) => (
              <Cell key={d.mes} fill={COR_ATUAL} fillOpacity={d.parcial ? 0.4 : 1} />
            ))}
          </Bar>
          <Line
            dataKey="anterior"
            stroke={COR_ANTERIOR}
            strokeWidth={2}
            dot={{ r: 3, fill: COR_ANTERIOR, strokeWidth: 0 }}
            isAnimationActive={false}
          />
          <Line
            dataKey="media"
            stroke={COR_MEDIA}
            strokeWidth={2}
            strokeDasharray="6 4"
            dot={false}
            isAnimationActive={false}
          />
          {/* linha invisível só para os rótulos das barras ficarem por cima das outras linhas */}
          <Line dataKey="atual" stroke="none" dot={false} activeDot={false} legendType="none" isAnimationActive={false}>
            <LabelList dataKey="atual" content={rotulos(marcados, (v) => numero(v), { centro: true })} />
          </Line>
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
