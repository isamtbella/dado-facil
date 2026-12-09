"use client";

import { useState } from "react";
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ModeloQueimadas } from "@/lib/dados";
import { useUfPreferida } from "@/lib/estado";
import { numero } from "@/lib/formato";

const COR_FOCOS = "#ea580c";
const COR_PREVISTO = "#1e293b";
const COR_FAIXA = "#94a3b8";

const mesLongo = (aaaamm: string) =>
  new Date(`${aaaamm}-15T12:00:00`).toLocaleDateString("pt-BR", {
    month: "long",
    year: "numeric",
  });
const mesNome = (aaaamm: string) =>
  new Date(`${aaaamm}-15T12:00:00`).toLocaleDateString("pt-BR", {
    month: "long",
  });
const mesCurto = (aaaamm: string) =>
  new Date(`${aaaamm}-15T12:00:00`)
    .toLocaleDateString("pt-BR", { month: "short", year: "2-digit" })
    .replace(". de ", "/")
    .replace(" de ", "/");

/** Arredonda para um número "falável": unidades até 100, dezenas até 1.000, centenas acima. */
const redondo = (v: number) => {
  if (v < 100) return Math.round(v);
  if (v < 1000) return Math.round(v / 10) * 10;
  return Math.round(v / 100) * 100;
};
const variacao = (atual: number, normal: number) =>
  normal > 0 ? Math.round((100 * (atual - normal)) / normal) : 0;
const comparacao = (pct: number) =>
  Math.abs(pct) < 10
    ? "perto do normal"
    : pct > 0
      ? `${pct}% acima do normal`
      : `${-pct}% abaixo do normal`;

const CENARIOS = [-75, -50, -25, 0, 50, 100, 200, 300];

export function PrevisaoQueimadas({ modelo }: { modelo: ModeloQueimadas }) {
  const ufs = Object.keys(modelo.estados).sort((a, b) =>
    modelo.estados[a].nome.localeCompare(modelo.estados[b].nome, "pt-BR"),
  );
  // Sem estado salvo, começa no estado com mais focos nos últimos 12 meses
  const maisFocos = [...ufs].sort(
    (a, b) => modelo.estados[b].focos_12m - modelo.estados[a].focos_12m,
  )[0];
  const [uf, setUf] = useState(maisFocos);
  const salvar = useUfPreferida((u) => {
    if (modelo.estados[u]) setUf(u);
  });
  const [cenario, setCenario] = useState(3); // índice em CENARIOS (0% = igual ao normal)

  const e = modelo.estados[uf];
  const p = e.previsao;
  const c = modelo.coef;
  const v = modelo.validacao;

  // A mesma conta do modelo, feita aqui no navegador
  const esperadoCom = (anomalia: number) =>
    Math.exp(
      c.intercepto + c.normal * Math.log1p(p.normal) + c.anomalia * anomalia,
    );
  const pctUltimo = variacao(e.ultimo.focos, e.ultimo.normal);
  const pctPrevisao = variacao(p.esperado, p.normal);
  const pctCenario = CENARIOS[cenario];
  const focosCenario = e.ultimo.normal * (1 + pctCenario / 100);
  const esperadoCenario = esperadoCom(
    Math.log1p(focosCenario) - Math.log1p(e.ultimo.normal),
  );

  const serie = e.serie.map(([mes, focos, previsto, baixo, alto]) => ({
    mes,
    focos,
    previsto,
    faixa: [baixo, alto] as [number, number],
  }));
  const dentro = serie.filter(
    (s) =>
      s.focos >= Math.floor(s.faixa[0]) && s.focos <= Math.ceil(s.faixa[1]),
  ).length;
  const ganho = Math.round(100 * (1 - v.erro_modelo / v.erro_media_historica));

  return (
    <div className="space-y-6">
      <section
        aria-labelledby="previsao"
        className="rounded-2xl border border-borda bg-white p-6 sm:p-8"
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 id="previsao" className="text-2xl font-semibold">
            Quantos focos esperar em {mesNome(p.mes)}?
          </h2>
          <div>
            <label
              htmlFor="lab-uf"
              className="block text-sm font-medium text-suave"
            >
              Estado
            </label>
            <select
              id="lab-uf"
              value={uf}
              onChange={(ev) => {
                setUf(ev.target.value);
                salvar(ev.target.value);
              }}
              className="mt-1 rounded-lg border border-borda bg-white px-3 py-2 text-lg font-semibold"
            >
              {ufs.map((u) => (
                <option key={u} value={u}>
                  {modelo.estados[u].nome}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl bg-orange-50 p-5">
            <p className="text-sm font-medium text-suave">
              Previsão para {mesLongo(p.mes)} · {e.nome}
            </p>
            <p className="mt-1 text-4xl font-bold tabular-nums text-orange-800">
              cerca de {numero(redondo(p.esperado))} focos
            </p>
            <p className="mt-2 text-base">
              Provavelmente entre <strong>{numero(redondo(p.baixo))}</strong> e{" "}
              <strong>{numero(redondo(p.alto))}</strong>. O normal para{" "}
              {mesNome(p.mes)} é {numero(redondo(p.normal))} focos, então a
              previsão está {comparacao(pctPrevisao)}.
            </p>
          </div>
          <div className="rounded-xl border border-borda p-5">
            <p className="text-sm font-medium text-suave">
              Por que esse número
            </p>
            <p className="mt-2 text-base">
              Em {mesLongo(e.ultimo.mes)}, {e.nome} teve{" "}
              <strong>{numero(e.ultimo.focos)} focos</strong>,{" "}
              {comparacao(pctUltimo)} ({numero(redondo(e.ultimo.normal))}).{" "}
              {pctUltimo >= 10
                ? `Por isso a previsão parte do normal de ${mesNome(p.mes)} e sobe: mês mais seco que o normal costuma ser seguido de outro.`
                : pctUltimo <= -10
                  ? `Por isso a previsão parte do normal de ${mesNome(p.mes)} e desce: mês mais úmido que o normal costuma ser seguido de outro.`
                  : `Como ficou perto do normal, a previsão fica perto do normal de ${mesNome(p.mes)}.`}
            </p>
          </div>
        </div>

        <div className="mt-6 rounded-xl border border-borda p-5">
          <label htmlFor="lab-cenario" className="block font-semibold">
            E se {mesNome(e.ultimo.mes)} tivesse sido diferente?
          </label>
          <p className="mt-1 text-sm text-suave">
            Mova para ver como a previsão muda com o mês anterior.
          </p>
          <input
            id="lab-cenario"
            type="range"
            min={0}
            max={CENARIOS.length - 1}
            step={1}
            value={cenario}
            onChange={(ev) => setCenario(Number(ev.target.value))}
            aria-valuetext={`${pctCenario >= 0 ? "+" : ""}${pctCenario}% em relação ao normal`}
            className="mt-3 w-full accent-orange-600"
          />
          <div
            className="flex justify-between text-xs text-suave"
            aria-hidden="true"
          >
            <span>mais úmido</span>
            <span>mais seco</span>
          </div>
          <p className="mt-3 text-base">
            Se {mesNome(e.ultimo.mes)} tivesse{" "}
            <strong>{numero(redondo(focosCenario))} focos</strong> (
            {pctCenario === 0
              ? "igual ao normal"
              : pctCenario > 0
                ? `${pctCenario}% acima do normal`
                : `${-pctCenario}% abaixo do normal`}
            ), o modelo esperaria{" "}
            <strong>cerca de {numero(redondo(esperadoCenario))} focos</strong>{" "}
            em {mesNome(p.mes)}.
          </p>
        </div>
      </section>

      <section
        aria-labelledby="acerta"
        className="rounded-2xl border border-borda bg-white p-6 sm:p-8"
      >
        <h2 id="acerta" className="text-2xl font-semibold">
          O modelo acerta?
        </h2>
        <p className="mt-1 text-base text-suave">
          O modelo foi treinado sem os meses de {mesLongo(v.meses_teste[0])} a{" "}
          {mesLongo(v.meses_teste[1])} e depois previu cada um deles, um mês de
          cada vez, sabendo só o que tinha acontecido até o mês anterior.
        </p>

        <h3 className="mt-5 text-lg font-semibold">{e.nome}, mês a mês</h3>
        <ul
          className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm"
          aria-hidden="true"
        >
          <li className="inline-flex items-center gap-2">
            <span
              className="inline-block h-3 w-3 rounded-sm"
              style={{ background: COR_FOCOS }}
            />{" "}
            Focos que aconteceram
          </li>
          <li className="inline-flex items-center gap-2">
            <span
              className="inline-block h-0.5 w-5"
              style={{ background: COR_PREVISTO }}
            />{" "}
            Previsão do modelo
          </li>
          <li className="inline-flex items-center gap-2">
            <span
              className="inline-block h-3 w-5 rounded-sm"
              style={{ background: COR_FAIXA, opacity: 0.35 }}
            />{" "}
            Faixa provável
          </li>
        </ul>
        <div
          className="mt-3 h-80 w-full"
          role="img"
          aria-label={`Focos em ${e.nome} de ${mesLongo(serie[0]?.mes ?? p.mes)} a ${mesLongo(serie.at(-1)?.mes ?? p.mes)}, com a previsão do modelo e a faixa provável. Em ${dentro} de ${serie.length} meses o valor real ficou dentro da faixa.`}
        >
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={serie}
              margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
              barCategoryGap="18%"
            >
              <CartesianGrid vertical={false} stroke="#e2e8f0" />
              <XAxis
                dataKey="mes"
                tickFormatter={mesCurto}
                interval="preserveStartEnd"
                minTickGap={16}
                tick={{ fill: "#334155", fontSize: 13 }}
                axisLine={{ stroke: "#cbd5e1" }}
                tickLine={false}
              />
              <YAxis
                tickFormatter={(n: number) => numero(n)}
                width={60}
                tick={{ fill: "#334155", fontSize: 13 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: "#f1f5f9" }}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const d = payload[0].payload as (typeof serie)[number];
                  return (
                    <div className="rounded-lg border border-borda bg-white px-3 py-2 text-sm shadow-md">
                      <p className="font-semibold capitalize">
                        {mesLongo(d.mes)}
                      </p>
                      <p>Aconteceram: {numero(d.focos)} focos</p>
                      <p className="text-suave">
                        Previsão: cerca de {numero(redondo(d.previsto))}
                      </p>
                      <p className="text-suave">
                        Faixa: {numero(redondo(d.faixa[0]))} a{" "}
                        {numero(redondo(d.faixa[1]))}
                      </p>
                    </div>
                  );
                }}
              />
              <Area
                dataKey="faixa"
                stroke="none"
                fill={COR_FAIXA}
                fillOpacity={0.35}
                isAnimationActive={false}
                activeDot={false}
              />
              <Bar
                dataKey="focos"
                fill={COR_FOCOS}
                radius={[4, 4, 0, 0]}
                isAnimationActive={false}
              />
              <Line
                dataKey="previsto"
                stroke={COR_PREVISTO}
                strokeWidth={2}
                dot={{ r: 2.5, fill: COR_PREVISTO, strokeWidth: 0 }}
                isAnimationActive={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <p className="mt-2 text-sm text-suave">
          Em {e.nome}, o número real ficou dentro da faixa provável em {dentro}{" "}
          de {serie.length} meses.
        </p>

        <h3 className="mt-6 text-lg font-semibold">Todos os estados</h3>
        <dl className="mt-3 grid gap-4 text-left sm:grid-cols-3">
          <div className="rounded-xl border border-borda p-4">
            <dt className="text-sm text-suave">Erro do modelo</dt>
            <dd className="mt-1 text-3xl font-bold tabular-nums">
              {numero(v.erro_modelo, 0)}%
            </dd>
            <dd className="mt-1 text-sm">
              Somando todos os estados e meses de teste, a diferença entre
              previsto e real foi {numero(v.erro_modelo, 0)}% do total de focos.
            </dd>
          </div>
          <div className="rounded-xl border border-borda p-4">
            <dt className="text-sm text-suave">Melhor que usar só a média?</dt>
            <dd className="mt-1 text-3xl font-bold tabular-nums">
              {ganho > 0 ? `${ganho}% menos erro` : "Não"}
            </dd>
            <dd className="mt-1 text-sm">
              Usar só a média histórica do mês errou{" "}
              {numero(v.erro_media_historica, 0)}%. Repetir o mês anterior errou{" "}
              {numero(v.erro_mes_anterior, 0)}%.
            </dd>
          </div>
          <div className="rounded-xl border border-borda p-4">
            <dt className="text-sm text-suave">A faixa provável funciona?</dt>
            <dd className="mt-1 text-3xl font-bold tabular-nums">
              {numero(v.cobertura_faixa, 0)}%
            </dd>
            <dd className="mt-1 text-sm">
              das {numero(v.previsoes_teste)} previsões de teste (cada estado em
              cada mês) caíram dentro da faixa. Ela foi feita para acertar 8 em
              cada 10 (80%).
            </dd>
          </div>
        </dl>
        <p className="mt-5 text-sm text-suave">
          O modelo não sabe da chuva prevista, de seca extrema anunciada nem de
          operações de fiscalização. Ele mostra o que o histórico sugere, não o
          que vai acontecer.
        </p>
      </section>
    </div>
  );
}
