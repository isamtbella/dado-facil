"use client";

import { Area, AreaChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { pontosParaRotular, rotulos } from "@/components/graficos/rotulos";
import type { Nivel, PontoSerie } from "@/lib/dados";
import { dataBR, mesAno, numero } from "@/lib/formato";

type Linha = { data: string; casos: number | null; inc: number | null; nivel: number };

export function GraficoSemanal({ pontos, niveis }: { pontos: PontoSerie[]; niveis: Nivel[] }) {
  const dados: Linha[] = pontos.map(([data, casos, inc, nivel]) => ({ data, casos, inc, nivel }));
  const marcados = pontosParaRotular(
    dados.map((d) => d.casos),
    true,
  );
  if (dados.length === 0) return <p className="mt-4 text-suave">Sem dados para esta capital.</p>;

  return (
    <div className="mt-4 h-72 w-full" role="img" aria-label="Gráfico de casos estimados por semana">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={dados} margin={{ top: 28, right: 12, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id="preenchimento" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0f766e" stopOpacity={0.25} />
              <stop offset="100%" stopColor="#0f766e" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="#e2e8f0" />
          <XAxis
            dataKey="data"
            tickFormatter={mesAno}
            minTickGap={40}
            tick={{ fill: "#334155", fontSize: 14 }}
            axisLine={{ stroke: "#cbd5e1" }}
            tickLine={false}
          />
          <YAxis
            tickFormatter={(v: number) => numero(v)}
            width={56}
            tick={{ fill: "#334155", fontSize: 14 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            cursor={{ stroke: "#94a3b8", strokeWidth: 1 }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const p = payload[0].payload as Linha;
              const n = niveis.find((x) => x.nivel === p.nivel);
              return (
                <div className="rounded-lg border border-borda bg-white px-3 py-2 text-sm shadow-md">
                  <p className="font-semibold">Semana de {dataBR(p.data)}</p>
                  <p>{numero(p.casos)} casos estimados</p>
                  <p className="text-suave">{numero(p.inc, 1)} por 100 mil</p>
                  {n && (
                    <p className="mt-1 flex items-center gap-2">
                      <span className="size-2.5 rounded-full" style={{ background: n.cor }} aria-hidden="true" />
                      Nível {n.rotulo.toLowerCase()}
                    </p>
                  )}
                </div>
              );
            }}
          />
          <Area
            type="monotone"
            dataKey="casos"
            stroke="#0f766e"
            strokeWidth={2}
            fill="url(#preenchimento)"
            activeDot={{ r: 5, stroke: "#fff", strokeWidth: 2 }}
            isAnimationActive={false}
          >
            <LabelList dataKey="casos" content={rotulos(marcados, (v) => numero(v))} />
          </Area>
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
