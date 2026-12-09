"use client";

import { useMemo, useRef, useState } from "react";
import { ArrowDownRight, ArrowRight, ArrowUpRight, Minus } from "lucide-react";
import type { Nivel, Series, Situacao, SituacaoCapital, Tendencia } from "@/lib/dados";
import { useUfPreferida } from "@/lib/estado";
import { numero } from "@/lib/formato";
import { GraficoSemanal } from "./GraficoSemanal";
import { BotaoBaixar } from "@/components/BotaoBaixar";

const DOENCAS = [
  { id: "dengue", rotulo: "Dengue" },
  { id: "chikungunya", rotulo: "Chikungunya" },
];

const TENDENCIA: Record<Tendencia, { rotulo: string; Icone: typeof ArrowUpRight; classe: string }> = {
  alta: { rotulo: "Em alta", Icone: ArrowUpRight, classe: "text-red-700" },
  queda: { rotulo: "Em queda", Icone: ArrowDownRight, classe: "text-green-700" },
  estavel: { rotulo: "Estável", Icone: ArrowRight, classe: "text-suave" },
  sem_base: { rotulo: "Sem base", Icone: Minus, classe: "text-suave" },
};

function Selo({ nivel, niveis }: { nivel: number; niveis: Nivel[] }) {
  const n = niveis.find((x) => x.nivel === nivel);
  if (!n) return null;
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-borda bg-white px-3 py-1 text-sm font-semibold">
      <span className="size-3 rounded-full" style={{ background: n.cor }} aria-hidden="true" />
      {n.rotulo}
    </span>
  );
}

function TendenciaTexto({ t, variacao }: { t: Tendencia; variacao: number | null }) {
  const { rotulo, Icone, classe } = TENDENCIA[t];
  return (
    <span className={`inline-flex items-center gap-1 font-medium ${classe}`}>
      <Icone size={18} aria-hidden="true" />
      {rotulo}
      {variacao != null && t !== "sem_base" && (
        <span className="font-normal text-suave">
          {" "}
          ({variacao > 0 ? "+" : ""}
          {numero(variacao)}%)
        </span>
      )}
    </span>
  );
}

export function PainelArboviroses({
  situacao,
  series,
  niveis,
}: {
  situacao: Situacao;
  series: Series;
  niveis: Nivel[];
}) {
  const [doenca, setDoenca] = useState("dengue");
  // Sem estado salvo, abre na capital em situação mais grave
  const [geocode, setGeocode] = useState(() => {
    const lista = situacao.doencas["dengue"] ?? [];
    return [...lista].sort((a, b) => b.nivel - a.nivel || (b.incidencia_100mil ?? 0) - (a.incidencia_100mil ?? 0))[0]
      ?.geocode;
  });
  const salvar = useUfPreferida((u) => {
    const capital = (situacao.doencas["dengue"] ?? []).find((c) => c.uf === u);
    if (capital) setGeocode(capital.geocode);
  });
  const detalheRef = useRef<HTMLElement>(null);

  const capitais = useMemo(() => situacao.doencas[doenca] ?? [], [situacao, doenca]);
  const ordenadas = useMemo(
    () =>
      [...capitais].sort(
        (a, b) => b.nivel - a.nivel || (b.incidencia_100mil ?? 0) - (a.incidencia_100mil ?? 0),
      ),
    [capitais],
  );
  const alfabetica = useMemo(
    () => [...capitais].sort((a, b) => a.capital.localeCompare(b.capital, "pt-BR")),
    [capitais],
  );
  const sel: SituacaoCapital | undefined = capitais.find((c) => c.geocode === geocode) ?? alfabetica[0];
  const nivelSel = niveis.find((n) => n.nivel === sel?.nivel);
  const nomeDoenca = DOENCAS.find((d) => d.id === doenca)?.rotulo ?? doenca;

  const escolher = (g: string) => {
    setGeocode(g);
    salvar(capitais.find((c) => c.geocode === g)?.uf ?? null);
    detalheRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="space-y-6">
      {/* Passo 1: doença */}
      <div role="radiogroup" aria-label="Doença" className="inline-flex rounded-xl border border-borda bg-white p-1">
        {DOENCAS.map((d) => (
          <button
            key={d.id}
            role="radio"
            aria-checked={doenca === d.id}
            onClick={() => setDoenca(d.id)}
            className={`rounded-lg px-5 py-2 text-base font-semibold transition ${
              doenca === d.id ? "bg-marca-700 text-white" : "text-suave hover:bg-marca-50"
            }`}
          >
            {d.rotulo}
          </button>
        ))}
      </div>

      {/* Resumo: quantas capitais em cada nível */}
      <section aria-labelledby="resumo">
        <h2 id="resumo" className="mb-4 text-2xl font-semibold">
          Panorama das 27 capitais
        </h2>
        <ul className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[...niveis].reverse().map((n) => {
            const qtd = capitais.filter((c) => c.nivel === n.nivel).length;
            return (
              <li key={n.nivel} className="rounded-2xl border border-borda bg-white p-5">
                <div className="flex items-center gap-2 text-base font-semibold">
                  <span className="size-3.5 rounded-full" style={{ background: n.cor }} aria-hidden="true" />
                  {n.rotulo}
                </div>
                <p className="mt-2 text-4xl font-bold tabular-nums">{qtd}</p>
                <p className="text-sm text-suave">{qtd === 1 ? "capital" : "capitais"}</p>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Passo 2: detalhe da capital */}
      <section ref={detalheRef} aria-labelledby="detalhe" className="scroll-mt-6 rounded-2xl border border-borda bg-white p-6 sm:p-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <label htmlFor="capital" className="block text-sm font-medium text-suave">
              Escolha a capital
            </label>
            <select
              id="capital"
              value={sel?.geocode}
              onChange={(e) => {
                setGeocode(e.target.value);
                salvar(capitais.find((c) => c.geocode === e.target.value)?.uf ?? null);
              }}
              className="mt-1 rounded-lg border border-borda bg-white px-3 py-2 text-lg font-semibold"
            >
              {alfabetica.map((c) => (
                <option key={c.geocode} value={c.geocode}>
                  {c.capital} ({c.uf})
                </option>
              ))}
            </select>
          </div>
          {sel && <Selo nivel={sel.nivel} niveis={niveis} />}
        </div>

        {sel && (
          <>
            <h2 id="detalhe" className="mt-6 text-2xl font-semibold">
              {nomeDoenca} em {sel.capital}
            </h2>
            {nivelSel && <p className="mt-1 text-lg text-suave">{nivelSel.descricao}</p>}

            <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-5 border-y border-borda py-6 md:grid-cols-4">
              <div>
                <dt className="text-sm text-suave">Casos estimados na semana</dt>
                <dd className="text-3xl font-bold tabular-nums">{numero(sel.casos_estimados)}</dd>
              </div>
              <div>
                <dt className="text-sm text-suave">Por 100 mil habitantes</dt>
                <dd className="text-3xl font-bold tabular-nums">{numero(sel.incidencia_100mil, 1)}</dd>
              </div>
              <div>
                <dt className="text-sm text-suave">Tendência (4 semanas)</dt>
                <dd className="mt-1 text-lg">
                  <TendenciaTexto t={sel.tendencia} variacao={sel.variacao_pct} />
                </dd>
              </div>
              <div>
                <dt className="text-sm text-suave">Casos no ano</dt>
                <dd className="text-3xl font-bold tabular-nums">{numero(sel.casos_no_ano)}</dd>
              </div>
            </dl>

            <h3 className="mt-6 text-lg font-semibold">Casos estimados por semana</h3>
            <p className="text-sm text-suave">Passe o mouse ou toque no gráfico para ver cada semana.</p>
            <GraficoSemanal pontos={series[doenca]?.[sel.geocode] ?? []} niveis={niveis} />
          </>
        )}
      </section>

      {/* Passo 3: todas as capitais, das mais graves para as mais tranquilas */}
      <section aria-labelledby="capitais">
        <h2 id="capitais" className="text-2xl font-semibold">
          Todas as capitais
        </h2>
        <p className="mb-4 text-base text-suave">
          Ordenadas do nível mais grave para o mais tranquilo. Clique para ver os detalhes.
        </p>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {ordenadas.map((c) => {
            const n = niveis.find((x) => x.nivel === c.nivel);
            return (
              <li key={c.geocode}>
                <button
                  onClick={() => escolher(c.geocode)}
                  aria-pressed={c.geocode === sel?.geocode}
                  className={`flex w-full items-stretch overflow-hidden rounded-xl border bg-white text-left transition hover:shadow-md ${
                    c.geocode === sel?.geocode ? "border-marca-600 ring-2 ring-marca-600" : "border-borda"
                  }`}
                >
                  <span className="w-2 shrink-0" style={{ background: n?.cor }} aria-hidden="true" />
                  <span className="flex-1 px-4 py-3">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="text-lg font-semibold">
                        {c.capital} <span className="text-base font-normal text-suave">{c.uf}</span>
                      </span>
                      <span className="text-sm font-medium text-suave">{n?.rotulo}</span>
                    </span>
                    <span className="mt-1 flex items-center justify-between gap-2 text-sm">
                      <span className="text-suave">{numero(c.incidencia_100mil, 1)} por 100 mil</span>
                      <TendenciaTexto t={c.tendencia} variacao={null} />
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        <details className="mt-6 rounded-xl border border-borda bg-white p-4">
          <summary className="cursor-pointer font-semibold text-marca-700">Ver como tabela</summary>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-base">
              <thead className="border-b border-borda text-sm text-suave">
                <tr>
                  <th className="py-2 pr-4 font-medium">Capital</th>
                  <th className="text-center py-2 pr-4 font-medium">Nível</th>
                  <th className="py-2 pr-4 text-center font-medium">Casos estimados</th>
                  <th className="py-2 pr-4 text-center font-medium">Por 100 mil</th>
                  <th className="text-center py-2 pr-4 font-medium">Tendência</th>
                  <th className="py-2 text-center font-medium">Casos no ano</th>
                </tr>
              </thead>
              <tbody>
                {ordenadas.map((c) => (
                  <tr key={c.geocode} className="border-b border-borda/70">
                    <td className="py-2 pr-4">
                      {c.capital} ({c.uf})
                    </td>
                    <td className="text-center py-2 pr-4">{c.nivel_rotulo}</td>
                    <td className="py-2 pr-4 text-center tabular-nums">{numero(c.casos_estimados)}</td>
                    <td className="py-2 pr-4 text-center tabular-nums">{numero(c.incidencia_100mil, 1)}</td>
                    <td className="text-center py-2 pr-4">{TENDENCIA[c.tendencia].rotulo}</td>
                    <td className="py-2 text-center tabular-nums">{numero(c.casos_no_ano)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </section>

      {/* Como ler os níveis */}
      <section aria-labelledby="niveis" className="rounded-2xl border border-borda bg-white p-6 sm:p-8">
        <h2 id="niveis" className="text-2xl font-semibold">
          O que significa cada nível
        </h2>
        <ul className="mt-5 grid gap-5 sm:grid-cols-2">
          {niveis.map((n) => (
            <li key={n.nivel} className="flex gap-3">
              <span className="mt-1.5 size-4 shrink-0 rounded-full" style={{ background: n.cor }} aria-hidden="true" />
              <span>
                <strong className="block">{n.rotulo}</strong>
                <span className="text-suave">{n.descricao}</span>
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-6 border-t border-borda pt-5 text-base text-suave">
          O nível não depende só do número de casos: o InfoDengue também considera o clima. Por isso uma capital
          com poucos casos pode estar em amarelo, porque o tempo está favorável ao mosquito, enquanto outra com
          mais casos, mas em queda e com clima desfavorável, fica em verde.
        </p>
      </section>
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <BotaoBaixar<SituacaoCapital>
          arquivo={["dengue e chikungunya", nomeDoenca, `semana ${situacao.semana_referencia.semana}-${situacao.semana_referencia.ano}`]}
          linhas={alfabetica}
          fonte={`InfoDengue (Fiocruz e FGV), semana ${situacao.semana_referencia.semana} de ${situacao.semana_referencia.ano}`}
          colunas={[
            { titulo: "Capital", valor: (c) => c.capital },
            { titulo: "UF", valor: (c) => c.uf },
            { titulo: "Doença", valor: () => nomeDoenca },
            { titulo: "Semana epidemiológica", valor: (c) => c.se },
            { titulo: "Nível de alerta", valor: (c) => c.nivel_rotulo },
            { titulo: "Casos estimados na semana", valor: (c) => c.casos_estimados },
            { titulo: "Casos por 100 mil habitantes", valor: (c) => c.incidencia_100mil },
            { titulo: "Casos nas últimas 4 semanas", valor: (c) => c.casos_4sem },
            { titulo: "Variação contra as 4 semanas anteriores (%)", valor: (c) => c.variacao_pct },
            { titulo: "Tendência", valor: (c) => TENDENCIA[c.tendencia].rotulo },
            { titulo: "Casos estimados no ano", valor: (c) => c.casos_no_ano },
            { titulo: "População", valor: (c) => c.populacao },
          ]}
        />
        <span className="text-left text-sm text-suave">As 27 capitais, com a doença escolhida.</span>
      </div>
    </div>
  );
}
