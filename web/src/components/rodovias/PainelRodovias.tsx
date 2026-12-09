"use client";

import { useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { pontosParaRotular, rotulos } from "@/components/graficos/rotulos";
import type { BlocoRodovias, ResumoRodovias, RodoviasUf, TrechoRodovia } from "@/lib/dados";
import { useUfPreferida } from "@/lib/estado";
import { ESTADOS } from "@/lib/estados";
import { dataBR, mesAno, numero } from "@/lib/formato";
import { BotaoBaixar } from "@/components/BotaoBaixar";

const COR = "#be123c";
const NOMES_UF = Object.fromEntries(ESTADOS);

function Comparacao({ atual, anterior }: { atual: number; anterior: number }) {
  if (!anterior) return null;
  const v = (100 * (atual - anterior)) / anterior;
  const classe = v > 0.5 ? "text-red-700" : v < -0.5 ? "text-green-700" : "text-suave";
  return (
    <dd className={`text-sm font-medium ${classe}`}>
      {Math.abs(v) < 0.5 ? "igual" : `${v > 0 ? "+" : ""}${numero(v, 0)}%`}{" "}
      <span className="font-normal text-suave">contra o mesmo período do ano passado ({numero(anterior)})</span>
    </dd>
  );
}

export function PainelRodovias({ resumo }: { resumo: ResumoRodovias }) {
  const [uf, setUf] = useState("");
  const [dadosUf, setDadosUf] = useState<RodoviasUf | null>(null);
  const salvar = useUfPreferida((u) => setUf(u && resumo.ufs[u] ? u : ""));

  useEffect(() => {
    if (!uf) return;
    let ativo = true;
    fetch(`/dados/rodovias/uf/${uf}.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: RodoviasUf | null) => {
        if (ativo && d) setDadosUf(d);
      });
    return () => {
      ativo = false;
    };
  }, [uf]);

  const b: BlocoRodovias = uf && dadosUf?.uf === uf ? dadosUf : resumo.brasil;
  const onde = uf ? NOMES_UF[uf] : "Brasil";
  const ano = resumo.data_ref.slice(0, 4);
  const dados = b.serie.map(([mes, acidentes, mortos]) => ({
    mes,
    acidentes,
    mortos,
  }));
  const marcados = pontosParaRotular(
    dados.map((d) => d.mortos),
    true,
  );
  const maxCausa = Math.max(1, ...b.causas.map((c) => c.pct));
  const totalMortosPeriodo = b.periodos.reduce((s, p) => s + p.mortos, 0) || 1;

  return (
    <div className="space-y-6">
      <section aria-labelledby="numeros" className="rounded-2xl border border-borda bg-white p-6 sm:p-8">
        <div>
          <label htmlFor="uf-rodovias" className="block text-sm font-medium text-suave">
            Estado
          </label>
          <select
            id="uf-rodovias"
            value={uf}
            onChange={(e) => {
              setUf(e.target.value);
              salvar(e.target.value || null);
            }}
            className="mt-1 rounded-lg border border-borda bg-white px-3 py-2 text-lg font-semibold"
          >
            <option value="">Brasil</option>
            {ESTADOS.filter(([s]) => resumo.ufs[s]).map(([s, nome]) => (
              <option key={s} value={s}>
                {nome}
              </option>
            ))}
          </select>
        </div>

        <h2 id="numeros" className="mt-6 text-2xl font-semibold">
          {onde}: de janeiro a {dataBR(resumo.data_ref)}
        </h2>
        <dl className="mt-4 grid grid-cols-1 gap-x-6 gap-y-5 border-y border-borda py-6 sm:grid-cols-3">
          <div>
            <dt className="text-sm text-suave">Mortes</dt>
            <dd className="text-4xl font-bold tabular-nums">{numero(b.ano.mortos)}</dd>
            <Comparacao atual={b.ano.mortos} anterior={b.ano_anterior.mortos} />
          </div>
          <div>
            <dt className="text-sm text-suave">Feridos graves</dt>
            <dd className="text-4xl font-bold tabular-nums">{numero(b.ano.feridos_graves)}</dd>
            <Comparacao atual={b.ano.feridos_graves} anterior={b.ano_anterior.feridos_graves} />
          </div>
          <div>
            <dt className="text-sm text-suave">Acidentes registrados</dt>
            <dd className="text-4xl font-bold tabular-nums">{numero(b.ano.acidentes)}</dd>
            <Comparacao atual={b.ano.acidentes} anterior={b.ano_anterior.acidentes} />
          </div>
        </dl>

        <h3 className="mt-6 text-lg font-semibold">Mortes por mês</h3>
        <div className="mt-4 h-60 w-full" role="img" aria-label={`Mortes por mês nas rodovias federais, ${onde}`}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={dados} margin={{ top: 28, right: 8, bottom: 0, left: 0 }} barCategoryGap="20%">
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
                allowDecimals={false}
                width={44}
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
                      <p>{numero(p.mortos)} mortes</p>
                      <p className="text-suave">{numero(p.acidentes)} acidentes</p>
                    </div>
                  );
                }}
              />
              <Bar dataKey="mortos" fill={COR} radius={[4, 4, 0, 0]} isAnimationActive={false}>
                <LabelList dataKey="mortos" content={rotulos(marcados, (v) => numero(v))} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section aria-labelledby="trechos" className="rounded-2xl border border-borda bg-white p-6 sm:p-8">
        <h2 id="trechos" className="text-2xl font-semibold">
          Trechos com mais mortes nos últimos 12 meses
        </h2>
        <p className="mt-1 text-base text-suave">
          Rodovia dividida em trechos de 10 km. Atenção redobrada ao passar por eles.
        </p>
        <ol className="mt-5 divide-y divide-borda/70">
          {b.trechos.map((t, i) => (
            <li
              key={`${t.uf}${t.br}${t.km_inicio}`}
              className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3"
            >
              <span className="text-lg">
                <span className="mr-2 text-sm font-semibold text-suave">{i + 1}.</span>
                <strong>{t.br}</strong>, km {t.km_inicio} a {t.km_fim}
                <span className="text-suave">
                  {" "}
                  · {t.municipio}
                  {uf ? "" : ` (${t.uf})`}
                </span>
              </span>
              <span className="tabular-nums">
                <strong>{numero(t.mortos)}</strong> {t.mortos === 1 ? "morte" : "mortes"}
                <span className="text-suave"> · {numero(t.acidentes)} acidentes</span>
              </span>
            </li>
          ))}
        </ol>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="causas" className="rounded-2xl border border-borda bg-white p-6 sm:p-8">
          <h2 id="causas" className="text-2xl font-semibold">
            Por que acontecem
          </h2>
          <p className="mt-1 text-base text-suave">
            Principais causas apontadas pela PRF nos acidentes com vítimas, últimos 12 meses.
          </p>
          <ul className="mt-5 space-y-4">
            {b.causas.map((c) => (
              <li key={c.causa}>
                <div className="flex items-baseline justify-between gap-3">
                  <span>{c.causa}</span>
                  <span className="font-semibold tabular-nums">{numero(c.pct, 0)}%</span>
                </div>
                <div className="mt-1 h-2.5 rounded-full bg-slate-100">
                  <div
                    className="h-2.5 rounded-full"
                    style={{
                      width: `${(100 * c.pct) / maxCausa}%`,
                      background: COR,
                    }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="quando" className="rounded-2xl border border-borda bg-white p-6 sm:p-8">
          <h2 id="quando" className="text-2xl font-semibold">
            Quando acontecem as mortes
          </h2>
          <p className="mt-1 text-base text-suave">Parte das mortes em cada período do dia, últimos 12 meses.</p>
          <dl className="mt-5 grid grid-cols-2 gap-4">
            {b.periodos.map((p) => (
              <div key={p.periodo} className="rounded-xl bg-slate-50 p-4">
                <dt className="text-sm text-suave">{p.periodo}</dt>
                <dd className="text-3xl font-bold tabular-nums">{numero((100 * p.mortos) / totalMortosPeriodo, 0)}%</dd>
                <dd className="text-sm text-suave">
                  {numero(p.mortos)} mortes em {numero(p.acidentes)} acidentes
                </dd>
              </div>
            ))}
          </dl>
          <h3 className="mt-6 text-lg font-semibold">Tipos de acidente que mais matam</h3>
          <ol className="mt-3 space-y-2">
            {b.tipos.map((t, i) => (
              <li key={t.tipo} className="flex items-baseline justify-between gap-3 border-b border-borda/70 pb-2">
                <span>
                  <span className="mr-2 text-sm font-semibold text-suave">{i + 1}.</span>
                  {t.tipo}
                </span>
                <span className="font-semibold tabular-nums">{numero(t.mortos)} mortes</span>
              </li>
            ))}
          </ol>
        </section>
      </div>

      <p className="text-sm text-suave">
        Dados até {dataBR(resumo.data_ref)}. Valem só para as rodovias federais (BRs) atendidas pela PRF; estradas
        estaduais e ruas das cidades não entram. Mortes contadas no local do acidente ({ano} é parcial).
      </p>
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <BotaoBaixar<{ nome: string; k: Pick<BlocoRodovias, "ano" | "ano_anterior" | "doze_meses"> }>
          arquivo={["rodovias", "estados", resumo.data_ref]}
          linhas={[
            { nome: "Brasil", k: resumo.brasil },
            ...ESTADOS.filter(([s]) => resumo.ufs[s]).map(([s, nome]) => ({ nome, k: resumo.ufs[s] })),
          ]}
          fonte={`PRF, dados abertos de acidentes, até ${resumo.data_ref}`}
          colunas={[
            { titulo: "Local", valor: (l) => l.nome },
            { titulo: `Mortes em ${ano} (até ${resumo.data_ref})`, valor: (l) => l.k.ano.mortos },
            { titulo: `Acidentes em ${ano}`, valor: (l) => l.k.ano.acidentes },
            { titulo: `Feridos graves em ${ano}`, valor: (l) => l.k.ano.feridos_graves },
            { titulo: "Mortes no mesmo período do ano anterior", valor: (l) => l.k.ano_anterior.mortos },
            { titulo: "Acidentes no mesmo período do ano anterior", valor: (l) => l.k.ano_anterior.acidentes },
            { titulo: "Mortes em 12 meses", valor: (l) => l.k.doze_meses.mortos },
            { titulo: "Acidentes em 12 meses", valor: (l) => l.k.doze_meses.acidentes },
          ]}
        />
        <BotaoBaixar<TrechoRodovia>
          rotulo={`Trechos mais perigosos (${onde})`}
          arquivo={["rodovias", "trechos", onde, resumo.data_ref]}
          linhas={b.trechos}
          fonte={`PRF, dados abertos de acidentes, 12 meses até ${resumo.data_ref}`}
          colunas={[
            { titulo: "UF", valor: (t) => t.uf },
            { titulo: "Rodovia", valor: (t) => t.br },
            { titulo: "Do km", valor: (t) => t.km_inicio },
            { titulo: "Ao km", valor: (t) => t.km_fim },
            { titulo: "Cidade mais frequente", valor: (t) => t.municipio },
            { titulo: "Mortes em 12 meses", valor: (t) => t.mortos },
            { titulo: "Acidentes em 12 meses", valor: (t) => t.acidentes },
            { titulo: "Feridos graves em 12 meses", valor: (t) => t.feridos_graves },
          ]}
        />
      </div>
    </div>
  );
}
