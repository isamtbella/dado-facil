"use client";

import { useEffect, useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { ResumoSecas, SecasUf } from "@/lib/dados";
import { CAPITAIS, ESTADOS } from "@/lib/estados";
import { useUfPreferida } from "@/lib/estado";
import { numero } from "@/lib/formato";
import { CLASSES_SECA, corClasse, emSecaModerada, mesSeca, nomeClasse, totalMunicipios } from "@/lib/secas";

const nomeUf = (uf: string) => ESTADOS.find(([s]) => s === uf)?.[1] ?? uf;

export function PainelSeca({ resumo }: { resumo: ResumoSecas }) {
  const [uf, setUf] = useState("");
  const [dadosUf, setDadosUf] = useState<SecasUf | null>(null);
  const [codigo, setCodigo] = useState("");
  useUfPreferida((u) => {
    if (u === "" || resumo.ufs[u]) setUf(u);
  });

  useEffect(() => {
    if (!uf) return;
    let ativo = true;
    fetch(`/dados/secas/uf/${uf}.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: SecasUf | null) => {
        if (!ativo || !d) return;
        setDadosUf(d);
        setCodigo(d.municipios.some((m) => m.codigo === CAPITAIS[uf]) ? CAPITAIS[uf] : (d.municipios[0]?.codigo ?? ""));
      })
      .catch(() => {});
    return () => {
      ativo = false;
    };
  }, [uf]);

  const bloco = uf ? resumo.ufs[uf] : resumo.brasil;
  const onde = uf ? nomeUf(uf) : "Brasil";
  const municipios = uf && dadosUf?.uf === uf ? dadosUf.municipios : [];
  const cidade = municipios.find((m) => m.codigo === codigo);
  const meses = dadosUf?.meses ?? [];
  const total = totalMunicipios(bloco?.atual);
  const comSeca = emSecaModerada(bloco?.atual);
  const grafico = useMemo(
    () => (bloco?.serie ?? []).map(([m, c]) => ({ m, ...Object.fromEntries(CLASSES_SECA.map(([k]) => [`c${k}`, c[k] ?? 0])) })),
    [bloco],
  );
  const atualCidade = cidade?.iis3[cidade.iis3.length - 1] ?? null;

  return (
    <section aria-labelledby="seca-agora" className="mb-6 rounded-2xl border border-borda bg-white p-6 sm:p-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 id="seca-agora" className="text-2xl font-semibold">
            Seca agora
          </h2>
          <p className="mt-1 text-sm text-suave">
            Índice Integrado de Seca do Cemaden, {mesSeca(resumo.mes)} (últimos 3 meses de chuva, solo e vegetação).
          </p>
        </div>
        <div className="flex w-full flex-wrap gap-3 sm:w-auto">
          <label className="flex w-full flex-col text-sm font-medium text-suave sm:w-auto">
            Estado
            <select
              value={uf}
              onChange={(e) => setUf(e.target.value)}
              className="mt-1 w-full rounded-lg border border-borda bg-white px-3 py-2 text-base text-texto sm:w-auto"
            >
              <option value="">Brasil</option>
              {ESTADOS.filter(([s]) => resumo.ufs[s]).map(([s, n]) => (
                <option key={s} value={s}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          {municipios.length > 0 && (
            <label className="flex w-full flex-col text-sm font-medium text-suave sm:w-auto">
              Cidade
              <select
                value={codigo}
                onChange={(e) => setCodigo(e.target.value)}
                className="mt-1 w-full rounded-lg border border-borda bg-white px-3 py-2 text-base text-texto sm:w-auto"
              >
                {municipios.map((m) => (
                  <option key={m.codigo} value={m.codigo}>
                    {m.nome}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        {cidade && (
          <div className="rounded-xl border border-borda p-4">
            <p className="text-sm text-suave">{cidade.nome}</p>
            <p className="mt-1 flex items-center gap-2 text-2xl font-bold">
              <span className="inline-block h-4 w-4 rounded-sm" style={{ background: corClasse(atualCidade) }} aria-hidden="true" />
              {nomeClasse(atualCidade)}
            </p>
            <p className="mt-1 text-sm">
              {cidade.meses_seca > 0
                ? `${cidade.meses_seca} ${cidade.meses_seca === 1 ? "mês" : "meses seguidos"} com seca moderada ou pior`
                : "Sem seca moderada ou pior neste mês"}
              {cidade.iis6 != null && ` · nos últimos 6 meses: ${nomeClasse(cidade.iis6).toLowerCase()}`}
            </p>
          </div>
        )}
        <div className="rounded-xl border border-borda p-4">
          <p className="text-sm text-suave">{onde}</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-marca-800">
            {numero(comSeca)} de {numero(total)} municípios
          </p>
          <p className="mt-1 text-sm">com seca moderada, severa, extrema ou excepcional em {mesSeca(resumo.mes)}</p>
        </div>
      </div>

      {cidade && meses.length > 0 && (
        <div className="mt-6">
          <h3 className="text-lg font-semibold">{cidade.nome}, mês a mês</h3>
          <ol className="mt-2 flex flex-wrap gap-1" aria-label={`Classe de seca de ${cidade.nome} nos últimos ${meses.length} meses`}>
            {meses.map((m, i) => (
              <li
                key={m}
                title={`${mesSeca(m)}: ${nomeClasse(cidade.iis3[i])}`}
                className="h-7 w-7 rounded-sm border border-white"
                style={{ background: corClasse(cidade.iis3[i]) }}
              >
                <span className="sr-only">
                  {mesSeca(m)}: {nomeClasse(cidade.iis3[i])}
                </span>
              </li>
            ))}
          </ol>
          <p className="mt-1 text-xs text-suave">
            De {mesSeca(meses[0])} a {mesSeca(meses[meses.length - 1])}; passe o dedo ou o mouse para ver cada mês.
          </p>
        </div>
      )}

      <h3 className="mt-6 text-lg font-semibold">Municípios em cada situação, {onde}</h3>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {CLASSES_SECA.map(([k, nome, cor]) => (
          <li key={k} className="inline-flex items-center gap-1.5">
            <span className="inline-block h-3 w-3 rounded-sm" style={{ background: cor }} aria-hidden="true" />
            {nome}: {numero(bloco?.atual[k] ?? 0)}
          </li>
        ))}
      </ul>
      <div className="mt-3 h-64 w-full" role="img" aria-label={`Quantos municípios de ${onde} estavam em cada classe de seca, mês a mês.`}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={grafico} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="#e2e8f0" />
            <XAxis dataKey="m" tickFormatter={mesSeca} minTickGap={30} tick={{ fill: "#334155", fontSize: 13 }} axisLine={false} tickLine={false} />
            <YAxis width={48} tick={{ fill: "#334155", fontSize: 13 }} axisLine={false} tickLine={false} tickFormatter={(v) => numero(Number(v))} />
            <Tooltip
              cursor={{ fill: "#f1f5f9" }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const d = payload[0].payload as Record<string, number | string>;
                return (
                  <div className="rounded-lg border border-borda bg-white px-3 py-2 text-sm shadow-md">
                    <p className="font-semibold">{mesSeca(String(d.m))}</p>
                    {CLASSES_SECA.map(([k, nome]) => (
                      <p key={k}>
                        {nome}: {numero(Number(d[`c${k}`]))}
                      </p>
                    ))}
                  </div>
                );
              }}
            />
            {CLASSES_SECA.map(([k, , cor]) => (
              <Bar key={k} dataKey={`c${k}`} stackId="s" fill={cor} isAnimationActive={false} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-2 text-sm text-suave">
        Seca aqui é falta de chuva e de umidade em relação ao normal de cada lugar, não falta de água na torneira. Fonte:
        Cemaden (Ministério da Ciência, Tecnologia e Inovação), boletim mensal de secas.
      </p>
    </section>
  );
}
