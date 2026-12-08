"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { pontosParaRotular, rotulos } from "@/components/graficos/rotulos";
import { mesAno, numero } from "@/lib/formato";

export const COR_POSITIVO = "#0f766e";
export const COR_NEGATIVO = "#c2410c";

type Ponto = { mes: string; adm: number; desl: number; saldo: number };

export function GraficoSaldo({ pontos }: { pontos: [string, number, number, number][] }) {
  const dados: Ponto[] = pontos.map(([mes, adm, desl, saldo]) => ({ mes, adm, desl, saldo }));
  if (dados.length === 0) return <p className="mt-4 text-suave">Sem dados.</p>;
  const marcados = pontosParaRotular(
    dados.map((d) => d.saldo),
    true,
  );
  return (
    <div className="mt-4 h-64 w-full" role="img" aria-label="Saldo de empregos formais por mês">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={dados} margin={{ top: 28, right: 8, bottom: 8, left: 0 }} barCategoryGap="22%">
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
            tickFormatter={(v: number) => numero(v)}
            width={70}
            tick={{ fill: "#334155", fontSize: 14 }}
            axisLine={false}
            tickLine={false}
          />
          <ReferenceLine y={0} stroke="#94a3b8" />
          <Tooltip
            cursor={{ fill: "#f1f5f9" }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const p = payload[0].payload as Ponto;
              return (
                <div className="rounded-lg border border-borda bg-white px-3 py-2 text-sm shadow-md">
                  <p className="font-semibold">{mesAno(`${p.mes}-01`)}</p>
                  <p>
                    Saldo: {p.saldo > 0 ? "+" : ""}
                    {numero(p.saldo)}
                  </p>
                  <p className="text-suave">{numero(p.adm)} admissões</p>
                  <p className="text-suave">{numero(p.desl)} desligamentos</p>
                </div>
              );
            }}
          />
          <Bar dataKey="saldo" radius={[4, 4, 4, 4]} isAnimationActive={false}>
            {dados.map((d) => (
              <Cell key={d.mes} fill={d.saldo >= 0 ? COR_POSITIVO : COR_NEGATIVO} />
            ))}
            <LabelList dataKey="saldo" content={rotulos(marcados, (v) => `${v > 0 ? "+" : ""}${numero(v)}`)} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
