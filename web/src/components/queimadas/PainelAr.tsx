"use client";

import { useMemo, useState } from "react";
import { ExternalLink } from "lucide-react";
import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { pontosParaRotular, rotulos } from "@/components/graficos/rotulos";
import type { CapitalAr, QualidadeAr } from "@/lib/dados";
import { useUfPreferida } from "@/lib/estado";
import { dataBR, mesAno, numero } from "@/lib/formato";
import { BotaoBaixar } from "@/components/BotaoBaixar";

const COR = "#9a3412";

export function PainelAr({ ar }: { ar: QualidadeAr }) {
  const lista = useMemo(() => [...ar.capitais].sort((a, b) => a.capital.localeCompare(b.capital, "pt-BR")), [ar]);
  const [geocode, setGeocode] = useState(lista[0]?.geocode ?? "");
  const salvar = useUfPreferida((uf) => {
    const c = ar.capitais.find((x) => x.uf === uf);
    if (c) setGeocode(c.geocode);
  });
  const sel = ar.capitais.find((c) => c.geocode === geocode) ?? lista[0];
  const ranking = [...ar.capitais].sort((a, b) => b.dias_acima_30d - a.dias_acima_30d).slice(0, 5);
  const dados = (sel?.meses ?? []).map(([mes, acima, dias, media]) => ({ mes, acima, dias, media }));
  const marcados = pontosParaRotular(
    dados.map((d) => d.acima),
    true,
  );
  if (!sel) return null;

  return (
    <section aria-labelledby="ar" className="rounded-2xl border border-borda bg-white p-6 sm:p-8">
      <h2 id="ar" className="text-2xl font-semibold">
        Fumaça e qualidade do ar
      </h2>
      <p className="mt-1 text-base text-suave">
        Partículas finas no ar (PM2.5), que vêm principalmente da fumaça das queimadas. Estimativa diária para as
        capitais, até {dataBR(ar.data_ref)}.
      </p>

      <div className="mt-5">
        <label htmlFor="capital-ar" className="block text-sm font-medium text-suave">
          Capital
        </label>
        <select
          id="capital-ar"
          value={geocode}
          onChange={(e) => {
            setGeocode(e.target.value);
            salvar(ar.capitais.find((c) => c.geocode === e.target.value)?.uf ?? null);
          }}
          className="mt-1 rounded-lg border border-borda bg-white px-3 py-2 text-lg font-semibold"
        >
          {lista.map((c) => (
            <option key={c.geocode} value={c.geocode}>
              {c.capital} ({c.uf})
            </option>
          ))}
        </select>
      </div>

      <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-5 border-y border-borda py-6 md:grid-cols-3">
        <div>
          <dt className="text-sm text-suave">Média da última semana</dt>
          <dd className="text-3xl font-bold tabular-nums">
            {numero(sel.media_7d, 0)} <span className="text-lg font-semibold">µg/m³</span>
          </dd>
          <dd className={`text-sm font-medium ${(sel.media_7d ?? 0) > ar.limite ? "text-red-700" : "text-green-700"}`}>
            {(sel.media_7d ?? 0) > ar.limite ? "acima" : "dentro"} do limite da OMS ({ar.limite} µg/m³)
          </dd>
        </div>
        <div>
          <dt className="text-sm text-suave">Dias acima do limite, últimos 30 dias</dt>
          <dd className="text-3xl font-bold tabular-nums">{sel.dias_acima_30d}</dd>
        </div>
        <div>
          <dt className="text-sm text-suave">Dias acima do limite, últimos 12 meses</dt>
          <dd className="text-3xl font-bold tabular-nums">{sel.dias_acima_12m}</dd>
        </div>
      </dl>

      <h3 className="mt-6 text-lg font-semibold">Dias com ar acima do limite, por mês</h3>
      <div
        className="mt-4 h-56 w-full"
        role="img"
        aria-label={`Dias com PM2.5 acima do limite da OMS por mês em ${sel.capital}`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={dados} margin={{ top: 28, right: 8, bottom: 0, left: 0 }} barCategoryGap="22%">
            <CartesianGrid vertical={false} stroke="#e2e8f0" />
            <XAxis
              dataKey="mes"
              tickFormatter={(m: string) => mesAno(`${m}-01`)}
              minTickGap={12}
              tick={{ fill: "#334155", fontSize: 14 }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              allowDecimals={false}
              width={36}
              tick={{ fill: "#334155", fontSize: 14 }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              cursor={{ fill: "#f1f5f9" }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const p = payload[0].payload as (typeof dados)[number];
                return (
                  <div className="rounded-lg border border-borda bg-white px-3 py-2 text-sm shadow-md">
                    <p className="font-semibold">{mesAno(`${p.mes}-01`)}</p>
                    <p>
                      {p.acima} de {p.dias} dias acima do limite
                    </p>
                    <p className="text-suave">Média do mês: {numero(p.media, 0)} µg/m³</p>
                  </div>
                );
              }}
            />
            <Bar dataKey="acima" fill={COR} radius={[4, 4, 0, 0]} isAnimationActive={false}>
              <LabelList dataKey="acima" content={rotulos(marcados, (v) => `${v} ${v === 1 ? "dia" : "dias"}`)} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <div>
          <h3 className="text-lg font-semibold">Capitais com mais dias de ar ruim nos últimos 30 dias</h3>
          <ol className="mt-3 space-y-2">
            {ranking.map((c, i) => (
              <li key={c.geocode} className="flex items-baseline justify-between gap-3 border-b border-borda/70 pb-2">
                <span>
                  <span className="mr-2 text-sm font-semibold text-suave">{i + 1}.</span>
                  {c.capital} <span className="text-suave">({c.uf})</span>
                </span>
                <span className="font-semibold tabular-nums">{c.dias_acima_30d} dias</span>
              </li>
            ))}
          </ol>
        </div>
        <div className="rounded-xl bg-slate-50 p-5">
          <h3 className="text-lg font-semibold">Como está o ar agora?</h3>
          <p className="mt-1 text-base text-suave">
            Os números acima são atualizados uma vez por semana. Para a previsão de hoje, por município, use o sistema
            do INPE.
          </p>
          <a
            href="https://data.inpe.br/queimadas/sisam/"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 inline-flex items-center gap-2 font-semibold text-marca-700 hover:underline"
          >
            Qualidade do ar hoje (SISAM/INPE) <ExternalLink size={18} aria-hidden="true" />
          </a>
        </div>
      </div>

      <p className="mt-6 text-sm text-suave">
        Estimativa do modelo CAMS (Copernicus, União Europeia), obtida pelo Open-Meteo. É calculada para uma área de
        cerca de 45 km, não é medição de estação: mostra bem episódios de fumaça, mas não o ar de um bairro. O limite
        usado é o recomendado pela OMS para a média de 24 horas.
      </p>
      <div className="mt-5 flex flex-wrap items-center gap-3 print:hidden">
        <BotaoBaixar<CapitalAr>
          arquivo={["qualidade do ar", "capitais", ar.data_ref]}
          linhas={ar.capitais}
          fonte={`CAMS (Copernicus) via Open-Meteo, PM2.5 estimado, até ${ar.data_ref}`}
          colunas={[
            { titulo: "Capital", valor: (c) => c.capital },
            { titulo: "UF", valor: (c) => c.uf },
            { titulo: "PM2.5 médio nos últimos 7 dias (µg/m³)", valor: (c) => c.media_7d },
            { titulo: "PM2.5 máximo nos últimos 7 dias (µg/m³)", valor: (c) => c.max_7d },
            { titulo: `Dias acima de ${ar.limite} µg/m³ em 30 dias`, valor: (c) => c.dias_acima_30d },
            { titulo: `Dias acima de ${ar.limite} µg/m³ em 12 meses`, valor: (c) => c.dias_acima_12m },
          ]}
        />
        <span className="text-left text-sm text-suave">As 27 capitais.</span>
      </div>
    </section>
  );
}
