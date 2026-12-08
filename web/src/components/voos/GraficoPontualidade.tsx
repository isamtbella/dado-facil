"use client";

import { CartesianGrid, LabelList, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { pontosParaRotular, rotulos } from "@/components/graficos/rotulos";
import { mesAno, numero } from "@/lib/formato";

type Ponto = { mes: string; voos: number; ok: number | null; canc: number | null };

export function GraficoPontualidade({ pontos }: { pontos: [string, number, number | null, number | null][] }) {
  const dados: Ponto[] = pontos.map(([mes, voos, ok, canc]) => ({ mes, voos, ok, canc }));
  if (dados.length === 0) return <p className="mt-4 text-suave">Sem histórico para este aeroporto.</p>;
  const minimo = Math.max(0, Math.floor(Math.min(...dados.map((d) => d.ok ?? 100)) / 10) * 10 - 10);

  return (
    <div className="mt-4 h-64 w-full" role="img" aria-label="Percentual de voos no horário por mês">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={dados} margin={{ top: 28, right: 12, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="#e2e8f0" />
          <XAxis
            dataKey="mes"
            tickFormatter={(m: string) => mesAno(`${m}-01`)}
            minTickGap={24}
            tick={{ fill: "#334155", fontSize: 14 }}
            axisLine={{ stroke: "#cbd5e1" }}
            tickLine={false}
          />
          <YAxis
            domain={[minimo, 100]}
            tickFormatter={(v: number) => `${v}%`}
            width={52}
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
                  <p>{numero(p.ok, 1)}% no horário</p>
                  <p className="text-suave">{numero(p.canc, 1)}% cancelados</p>
                  <p className="text-suave">{numero(p.voos)} voos programados</p>
                </div>
              );
            }}
          />
          <Line
            dataKey="ok"
            stroke="#0f766e"
            strokeWidth={2}
            dot={{ r: 3, fill: "#0f766e", strokeWidth: 0 }}
            activeDot={{ r: 5, stroke: "#fff", strokeWidth: 2 }}
            isAnimationActive={false}
          >
            <LabelList
              dataKey="ok"
              content={rotulos(pontosParaRotular(dados.map((d) => d.ok)), (v) => `${numero(v, 1)}%`)}
            />
          </Line>
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
