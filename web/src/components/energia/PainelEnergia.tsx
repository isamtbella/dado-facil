"use client";

import { useMemo, useState } from "react";
import type { LocalEnergia, ResumoEnergia, SerieEnergia } from "@/lib/dados";
import { dataBR, numero } from "@/lib/formato";
import { Bandeirinha, COR_BANDEIRA, SIGNIFICADO } from "./Bandeira";
import {
  COR_ANTERIOR,
  COR_ATUAL,
  COR_MEDIA,
  GraficoReservatorios,
  type PontoReservatorio,
} from "./GraficoReservatorios";
import { BotaoBaixar } from "@/components/BotaoBaixar";

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

function Diferenca({ pp, sufixo }: { pp: number | null; sufixo: string }) {
  if (pp == null) return <span className="text-suave">sem comparação</span>;
  const classe = pp > 0 ? "text-green-700" : pp < 0 ? "text-red-700" : "text-suave";
  const abs = Math.abs(pp);
  return (
    <span className={`font-semibold ${classe}`}>
      {pp === 0 ? "igual" : `${numero(abs, 1)} ponto${abs === 1 ? "" : "s"} ${pp > 0 ? "acima" : "abaixo"}`}{" "}
      <span className="font-normal text-suave">{sufixo}</span>
    </span>
  );
}

export function PainelEnergia({ resumo, serie }: { resumo: ResumoEnergia; serie: SerieEnergia }) {
  const [local, setLocal] = useState("SIN");
  const sel = resumo.locais.find((l) => l.local === local) ?? resumo.locais[0];
  const ano = Number(resumo.data_ref.slice(0, 4));
  const atual = resumo.bandeira_atual;
  const proxima = resumo.bandeira_proxima;

  const dados: PontoReservatorio[] = useMemo(() => {
    const porAno = serie[local] ?? {};
    const anosHist = Object.keys(porAno)
      .map(Number)
      .filter((a) => a < ano);
    return Array.from({ length: 53 }, (_, i) => {
      const valores = anosHist.map((a) => porAno[a]?.[i]).filter((v): v is number => v != null);
      const data = new Date(ano, 0, 1 + i * 7);
      return {
        semana: i,
        rotulo: `${data.getDate()} de ${MESES[data.getMonth()]}`,
        atual: porAno[ano]?.[i] ?? null,
        anterior: porAno[ano - 1]?.[i] ?? null,
        media: valores.length ? Math.round((10 * valores.reduce((s, v) => s + v, 0)) / valores.length) / 10 : null,
      };
    });
  }, [serie, local, ano]);

  return (
    <div className="space-y-6">
      {/* Passo 1: bandeira do mês */}
      <section aria-labelledby="bandeira" className="rounded-2xl border border-borda bg-white p-6 sm:p-8">
        <h2 id="bandeira" className="text-2xl font-semibold">
          Bandeira da conta de luz
        </h2>
        {atual ? (
          <div className="mt-5 flex flex-wrap items-start gap-5">
            <span
              className="flex size-16 shrink-0 items-center justify-center rounded-2xl"
              style={{ background: atual.bandeira ? COR_BANDEIRA[atual.bandeira] : "#cbd5e1" }}
              aria-hidden="true"
            />
            <div className="min-w-0 flex-1">
              <p className="text-base text-suave">Em {atual.rotulo}</p>
              <p className="text-3xl font-bold">Bandeira {atual.nome.toLowerCase()}</p>
              <p className="mt-1 text-lg">
                {atual.bandeira === "verde" || !atual.adicional_100kwh
                  ? "Sem acréscimo na conta."
                  : `Acréscimo de R$ ${numero(atual.adicional_100kwh, 2)} a cada 100 kWh consumidos (sem impostos).`}
              </p>
              {atual.bandeira && <p className="mt-1 text-base text-suave">{SIGNIFICADO[atual.bandeira]}</p>}
              {proxima && (
                <p className="mt-3 inline-flex max-w-full flex-wrap items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-base">
                  <Bandeirinha chave={proxima.bandeira} />
                  Já anunciada para {proxima.rotulo}: <strong>{proxima.nome.toLowerCase()}</strong>
                </p>
              )}
            </div>
          </div>
        ) : (
          <p className="mt-4 text-suave">Bandeira do mês ainda não disponível.</p>
        )}

        <h3 className="mt-8 text-lg font-semibold">Bandeiras nos últimos meses</h3>
        <ol className="mt-3 grid grid-cols-6 gap-1.5 sm:grid-cols-12">
          {resumo.bandeiras.map((b) => (
            <li key={b.competencia} className="text-center" title={`${b.rotulo}: ${b.nome}`}>
              <span
                className="block h-8 rounded-md"
                style={{ background: b.bandeira ? COR_BANDEIRA[b.bandeira] : "#cbd5e1" }}
                aria-hidden="true"
              />
              <span className="mt-1 block text-xs text-suave">{b.rotulo_curto}</span>
              <span className="sr-only">{b.nome}</span>
            </li>
          ))}
        </ol>
        <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-sm text-suave" aria-label="Legenda das bandeiras">
          {(["verde", "amarela", "vermelha1", "vermelha2", "escassez"] as const)
            .filter((c) => resumo.bandeiras.some((b) => b.bandeira === c))
            .map((c) => (
              <li key={c} className="flex items-center gap-2">
                <Bandeirinha chave={c} />
                {resumo.bandeiras.find((b) => b.bandeira === c)?.nome}
              </li>
            ))}
        </ul>
      </section>

      {/* Passo 2: reservatórios */}
      <section aria-labelledby="reservatorios" className="rounded-2xl border border-borda bg-white p-6 sm:p-8">
        <h2 id="reservatorios" className="text-2xl font-semibold">
          Nível dos reservatórios das hidrelétricas
        </h2>
        <p className="mt-1 text-lg text-suave">Situação em {dataBR(resumo.data_ref)}.</p>

        <div role="radiogroup" aria-label="Região" className="mt-5 flex flex-wrap gap-2">
          {resumo.locais.map((l) => (
            <button
              key={l.local}
              role="radio"
              aria-checked={local === l.local}
              onClick={() => setLocal(l.local)}
              className={`rounded-lg border px-4 py-2 text-base font-semibold transition ${
                local === l.local
                  ? "border-marca-700 bg-marca-700 text-white"
                  : "border-borda bg-white text-suave hover:bg-marca-50"
              }`}
            >
              {l.local === "SIN" ? "Brasil" : l.nome}
            </button>
          ))}
        </div>

        <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-5 border-y border-borda py-6 md:grid-cols-4">
          <div>
            <dt className="text-sm text-suave">Nível atual</dt>
            <dd className="text-3xl font-bold tabular-nums">{numero(sel.pct, 1)}%</dd>
            <dd className="text-sm text-suave">da capacidade</dd>
          </div>
          <div>
            <dt className="text-sm text-suave">Contra a média para esta época</dt>
            <dd className="mt-1 text-lg">
              <Diferenca pp={sel.dif_media_pp} sufixo="" />
            </dd>
            <dd className="text-sm text-suave">média de {numero(sel.media_historica, 1)}%</dd>
          </div>
          <div>
            <dt className="text-sm text-suave">Um ano atrás</dt>
            <dd className="text-3xl font-bold tabular-nums">{numero(sel.pct_ano_anterior, 1)}%</dd>
          </div>
          <div>
            <dt className="text-sm text-suave">Menor nível nesta época</dt>
            <dd className="text-3xl font-bold tabular-nums">{numero(sel.minimo_historico, 1)}%</dd>
            <dd className="text-sm text-suave">nos últimos {sel.anos_historico ?? "—"} anos</dd>
          </div>
        </dl>

        <h3 className="mt-6 text-lg font-semibold">Ao longo do ano</h3>
        <ul className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm text-suave" aria-label="Legenda">
          <li className="flex items-center gap-2">
            <span className="h-1 w-5 rounded" style={{ background: COR_ATUAL }} aria-hidden="true" />
            {ano}
          </li>
          <li className="flex items-center gap-2">
            <span className="h-0.5 w-5" style={{ background: COR_ANTERIOR }} aria-hidden="true" />
            {ano - 1}
          </li>
          <li className="flex items-center gap-2">
            <span className="w-5 border-t-2 border-dashed" style={{ borderColor: COR_MEDIA }} aria-hidden="true" />
            Média histórica
          </li>
        </ul>
        <GraficoReservatorios dados={dados} ano={ano} />

        <h3 className="mt-8 text-lg font-semibold">Por região</h3>
        <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {resumo.locais
            .filter((l) => l.local !== "SIN")
            .map((l) => (
              <li key={l.local} className="rounded-xl border border-borda p-4">
                <p className="font-semibold">{l.nome}</p>
                <p className="mt-1 text-2xl font-bold tabular-nums">{numero(l.pct, 1)}%</p>
                <span className="mt-2 block h-2 rounded-full bg-slate-100">
                  <span className="block h-2 rounded-full" style={{ width: `${l.pct}%`, background: COR_ATUAL }} />
                </span>
                <p className="mt-2 text-sm text-suave">{numero(l.participacao_pct)}% da capacidade do país</p>
              </li>
            ))}
        </ul>
      </section>
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <BotaoBaixar<LocalEnergia>
          arquivo={["reservatorios", resumo.data_ref]}
          linhas={resumo.locais}
          fonte={`ONS, energia armazenada, ${resumo.data_ref}`}
          colunas={[
            { titulo: "Região", valor: (l) => l.nome },
            { titulo: "Nível (%)", valor: (l) => l.pct },
            { titulo: "Mesmo dia do ano anterior (%)", valor: (l) => l.pct_ano_anterior },
            { titulo: "Média desse dia nos anos anteriores (%)", valor: (l) => l.media_historica },
            { titulo: "Mínimo desse dia nos anos anteriores (%)", valor: (l) => l.minimo_historico },
            { titulo: "Parte da capacidade do país (%)", valor: (l) => l.participacao_pct },
          ]}
        />
        <span className="text-left text-sm text-suave">Brasil e as quatro regiões.</span>
      </div>
    </div>
  );
}
