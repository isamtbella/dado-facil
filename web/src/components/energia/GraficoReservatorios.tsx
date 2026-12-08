"use client";

import { CartesianGrid, LabelList, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { pontosParaRotular, rotulos } from "@/components/graficos/rotulos";
import { numero } from "@/lib/formato";

export type PontoReservatorio = {
  semana: number;
  rotulo: string;
  atual: number | null;
  anterior: number | null;
  media: number | null;
};

export const COR_ATUAL = "#0f766e";
export const COR_ANTERIOR = "#64748b";
export const COR_MEDIA = "#1e293b";

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
// semana do ano (0..52) em que cada mês começa, aproximadamente
const INICIO_MES = [0, 4, 8, 13, 17, 21, 26, 30, 34, 39, 43, 47];

export function GraficoReservatorios({ dados, ano }: { dados: PontoReservatorio[]; ano: number }) {
  return (
    <div className="mt-4 h-72 w-full" role="img" aria-label={`Nível dos reservatórios ao longo de ${ano}`}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={dados} margin={{ top: 28, right: 12, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="#e2e8f0" />
          <XAxis
            dataKey="semana"
            type="number"
            domain={[0, 52]}
            ticks={INICIO_MES}
            tickFormatter={(s: number) => MESES[INICIO_MES.indexOf(s)] ?? ""}
            tick={{ fill: "#334155", fontSize: 14 }}
            axisLine={{ stroke: "#cbd5e1" }}
            tickLine={false}
          />
          <YAxis
            domain={[0, 100]}
            ticks={[0, 25, 50, 75, 100]}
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
              const p = payload[0].payload as PontoReservatorio;
              return (
                <div className="rounded-lg border border-borda bg-white px-3 py-2 text-sm shadow-md">
                  <p className="font-semibold">Início de {p.rotulo}</p>
                  <p>
                    {ano}: {p.atual == null ? "sem dado ainda" : `${numero(p.atual, 1)}%`}
                  </p>
                  <p className="text-suave">
                    {ano - 1}: {numero(p.anterior, 1)}%
                  </p>
                  <p className="text-suave">Média histórica: {numero(p.media, 1)}%</p>
                </div>
              );
            }}
          />
          <Line
            dataKey="media"
            stroke={COR_MEDIA}
            strokeWidth={2}
            strokeDasharray="6 4"
            dot={false}
            isAnimationActive={false}
          />
          <Line dataKey="anterior" stroke={COR_ANTERIOR} strokeWidth={2} dot={false} isAnimationActive={false} />
          <Line
            dataKey="atual"
            stroke={COR_ATUAL}
            strokeWidth={3}
            dot={false}
            activeDot={{ r: 5, stroke: "#fff", strokeWidth: 2 }}
            connectNulls={false}
            isAnimationActive={false}
          >
            <LabelList
              dataKey="atual"
              content={rotulos(pontosParaRotular(dados.map((d) => d.atual)), (v) => `${numero(v, 1)}%`)}
            />
          </Line>
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
