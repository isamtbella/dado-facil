"use client";

import { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { DolarInflacao } from "@/lib/dados";
import { dataBR, mesAno, numero } from "@/lib/formato";

const COR_DOLAR = "#0f766e";
const COR_IPCA = "#b45309";
const COR_META = "#94a3b8";
const COR_GRUPO = "#b45309";
const COR_GRUPO_NEG = "#0f766e";

// Exemplo de orçamento mensal (R$) por grupo do IPCA; a pessoa troca pelos seus números
const GASTOS_EXEMPLO: Record<string, string> = {
  "1": "900",
  "2": "1200",
  "3": "150",
  "4": "150",
  "5": "600",
  "6": "400",
  "7": "300",
  "8": "200",
  "9": "150",
};
const lerReais = (t: string) => {
  const n = Number(t.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : 0;
};

const reais = (v: number, casas = 2) => `R$ ${numero(v, casas)}`;
const pct = (v: number | null | undefined, casas = 1) =>
  v == null ? "—" : `${v > 0 ? "+" : ""}${numero(v, casas)}%`;

function Variacao({ rotulo, valor }: { rotulo: string; valor: number | null }) {
  return (
    <div>
      <dt className="text-sm text-suave">{rotulo}</dt>
      <dd className="text-xl font-semibold tabular-nums">{pct(valor)}</dd>
    </div>
  );
}

export function PainelEconomia({ dados }: { dados: DolarInflacao }) {
  const { dolar, ipca } = dados;
  const [periodo, setPeriodo] = useState<"12m" | "10a">("12m");
  const [valor, setValor] = useState("100");
  // Brasil primeiro, depois por nome (o navegador reordena chaves numéricas, como "1501")
  const locais = Object.keys(ipca.grupos).sort((a, b) =>
    a === "BR"
      ? -1
      : b === "BR"
        ? 1
        : ipca.grupos[a].nome.localeCompare(ipca.grupos[b].nome, "pt-BR"),
  );
  const [local, setLocal] = useState(locais[0] ?? "BR");

  const serieDolar =
    periodo === "12m"
      ? dolar.serie_diaria
          .filter(
            ([d]) =>
              d >
              dolar.serie_diaria
                .at(-1)![0]
                .replace(/^\d{4}/, (a) => String(+a - 1)),
          )
          .map(([d, v]) => ({ x: d, v }))
      : dolar.serie_mensal.map(([m, v]) => ({ x: m, v }));
  const rotuloX = (x: string) =>
    x.length === 10 ? dataBR(x).slice(0, 5) : mesAno(`${x}-01`);

  const { centro, tolerancia, desde } = ipca.meta;
  const teto = centro + tolerancia;
  const piso = centro - tolerancia;
  const v12 = ipca.var_12m;
  const situacaoMeta =
    v12 == null
      ? ""
      : v12 > teto
        ? `acima do teto da meta (${numero(teto, 1)}%)`
        : v12 < piso
          ? `abaixo do piso da meta (${numero(piso, 1)}%)`
          : `dentro da meta (de ${numero(piso, 1)}% a ${numero(teto, 1)}%)`;
  const serieIpca = ipca.serie.map(([mes, a12, mesv]) => ({ mes, a12, mesv }));
  const inicioMeta = serieIpca.find((p) => p.mes >= desde)?.mes;

  const numeroDigitado = Number(valor.replace(/\./g, "").replace(",", "."));
  const valido = Number.isFinite(numeroDigitado) && numeroDigitado > 0;
  const corrigido =
    valido && v12 != null ? numeroDigitado * (1 + v12 / 100) : null;
  const mesAnoPassado = `${ipca.mes_ref.ano - 1}-${String(ipca.mes_ref.mes).padStart(2, "0")}-01`;

  const g = ipca.grupos[local];
  const [gastos, setGastos] = useState<Record<string, string>>(GASTOS_EXEMPLO);
  const grupos = g
    ? [...g.grupos]
        .sort((a, b) => b[2] - a[2])
        .map(([, nome, a12, mesv]) => ({ nome, a12, mesv }))
    : [];

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Dólar */}
        <section
          aria-labelledby="dolar"
          className="rounded-2xl border border-borda bg-white p-6 sm:p-7"
        >
          <h2 id="dolar" className="text-2xl font-semibold">
            Dólar
          </h2>
          <p className="mt-3 text-5xl font-bold tabular-nums text-marca-800">
            {reais(dolar.valor)}
          </p>
          <p className="mt-1 text-base text-suave">
            Cotação oficial (PTAX) de {dataBR(dolar.data)}
          </p>
          <p className="mt-2 text-sm text-suave">
            A PTAX é calculada uma vez por dia, com a média do mercado entre 10h
            e 13h (horário de Brasília). Sites de busca e bancos mostram o dólar
            em tempo real, que pode estar um pouco acima ou abaixo depois desse
            horário.
          </p>
          <dl className="mt-4 grid grid-cols-3 gap-3">
            <Variacao rotulo="Em 30 dias" valor={dolar.var_30d} />
            <Variacao rotulo="Em 12 meses" valor={dolar.var_12m} />
            <div>
              <dt className="text-sm text-suave">Faixa em 12 meses</dt>
              <dd className="text-xl font-semibold tabular-nums">
                {numero(dolar.min_12m, 2)} a {numero(dolar.max_12m, 2)}
              </dd>
            </div>
          </dl>
          <div
            className="mt-5 flex gap-2"
            role="group"
            aria-label="Período do gráfico do dólar"
          >
            {(
              [
                ["12m", "12 meses"],
                ["10a", "10 anos"],
              ] as const
            ).map(([k, r]) => (
              <button
                key={k}
                type="button"
                aria-pressed={periodo === k}
                onClick={() => setPeriodo(k)}
                className={`rounded-lg border px-3 py-1.5 text-sm font-semibold ${periodo === k ? "border-marca-700 bg-marca-700 text-white" : "border-borda text-texto hover:bg-marca-50"}`}
              >
                {r}
              </button>
            ))}
          </div>
          <div
            className="mt-3 h-60 w-full"
            role="img"
            aria-label={`Cotação do dólar nos últimos ${periodo === "12m" ? "12 meses" : "10 anos"}. Última: ${reais(dolar.valor)}.`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={serieDolar}
                margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
              >
                <CartesianGrid vertical={false} stroke="#e2e8f0" />
                <XAxis
                  dataKey="x"
                  tickFormatter={rotuloX}
                  minTickGap={28}
                  tick={{ fill: "#334155", fontSize: 13 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  domain={["auto", "auto"]}
                  tickFormatter={(v: number) => numero(v, 2)}
                  width={48}
                  tick={{ fill: "#334155", fontSize: 13 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ stroke: "#94a3b8", strokeWidth: 1 }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const p = payload[0].payload as { x: string; v: number };
                    return (
                      <div className="rounded-lg border border-borda bg-white px-3 py-2 text-sm shadow-md">
                        <p className="font-semibold">
                          {p.x.length === 10
                            ? dataBR(p.x)
                            : `Média de ${mesAno(`${p.x}-01`)}`}
                        </p>
                        <p>{reais(p.v, 4)}</p>
                      </div>
                    );
                  }}
                />
                <Line
                  dataKey="v"
                  stroke={COR_DOLAR}
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Inflação */}
        <section
          aria-labelledby="inflacao"
          className="rounded-2xl border border-borda bg-white p-6 sm:p-7"
        >
          <h2 id="inflacao" className="text-2xl font-semibold">
            Inflação (IPCA)
          </h2>
          <p className="mt-3 text-5xl font-bold tabular-nums text-amber-800">
            {v12 == null ? "—" : `${numero(v12, 2)}%`}
          </p>
          <p className="mt-1 text-base text-suave">
            em 12 meses até {ipca.mes_ref.rotulo}, {situacaoMeta}
          </p>
          <dl className="mt-4 grid grid-cols-2 gap-3">
            <Variacao
              rotulo={`Só em ${ipca.mes_ref.rotulo.split(" de ")[0]}`}
              valor={ipca.var_mes}
            />
            <div>
              <dt className="text-sm text-suave">Meta do governo</dt>
              <dd className="text-xl font-semibold tabular-nums">
                {numero(centro, 1)}% ({numero(piso, 1)}% a {numero(teto, 1)}%)
              </dd>
            </div>
          </dl>
          <ul
            className="mt-5 flex flex-wrap gap-x-5 gap-y-1 text-sm"
            aria-hidden="true"
          >
            <li className="inline-flex items-center gap-2">
              <span
                className="inline-block h-0.5 w-5"
                style={{ background: COR_IPCA }}
              />{" "}
              Inflação em 12 meses
            </li>
            <li className="inline-flex items-center gap-2">
              <span
                className="inline-block h-3 w-5 rounded-sm"
                style={{ background: COR_META, opacity: 0.3 }}
              />{" "}
              Faixa da meta (desde 2025)
            </li>
          </ul>
          <div
            className="mt-2 h-60 w-full"
            role="img"
            aria-label={`Inflação acumulada em 12 meses nos últimos 10 anos. Última: ${numero(v12, 2)}%.`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={serieIpca}
                margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
              >
                <CartesianGrid vertical={false} stroke="#e2e8f0" />
                {inicioMeta && (
                  <ReferenceArea
                    x1={inicioMeta}
                    x2={serieIpca.at(-1)?.mes}
                    y1={piso}
                    y2={teto}
                    fill={COR_META}
                    fillOpacity={0.3}
                    stroke="none"
                  />
                )}
                <ReferenceLine y={0} stroke="#94a3b8" />
                <XAxis
                  dataKey="mes"
                  tickFormatter={(m: string) => mesAno(`${m}-01`)}
                  minTickGap={28}
                  tick={{ fill: "#334155", fontSize: 13 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(v: number) => `${numero(v)}%`}
                  width={44}
                  tick={{ fill: "#334155", fontSize: 13 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ stroke: "#94a3b8", strokeWidth: 1 }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const p = payload[0].payload as (typeof serieIpca)[number];
                    return (
                      <div className="rounded-lg border border-borda bg-white px-3 py-2 text-sm shadow-md">
                        <p className="font-semibold">{mesAno(`${p.mes}-01`)}</p>
                        <p>12 meses: {numero(p.a12, 2)}%</p>
                        <p className="text-suave">
                          No mês: {numero(p.mesv, 2)}%
                        </p>
                      </div>
                    );
                  }}
                />
                <Line
                  dataKey="a12"
                  stroke={COR_IPCA}
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Calculadora */}
      <section
        aria-labelledby="poder-compra"
        className="rounded-2xl border border-borda bg-white p-6 sm:p-7"
      >
        <h2 id="poder-compra" className="text-2xl font-semibold">
          Quanto vale o seu dinheiro hoje?
        </h2>
        <div className="mt-4 flex flex-wrap items-end gap-4">
          <div>
            <label
              htmlFor="valor-antes"
              className="block text-sm font-medium text-suave"
            >
              Valor em {mesAno(mesAnoPassado)}
            </label>
            <div className="mt-1 flex items-center rounded-lg border border-borda bg-white px-3">
              <span className="text-suave" aria-hidden="true">
                R$
              </span>
              <input
                id="valor-antes"
                inputMode="decimal"
                value={valor}
                onChange={(e) => setValor(e.target.value)}
                className="w-32 px-2 py-2 text-lg font-semibold tabular-nums outline-none"
              />
            </div>
          </div>
          <p className="text-lg" aria-live="polite">
            {corrigido == null ? (
              "Digite um valor em reais."
            ) : (
              <>
                Para comprar, em média, o mesmo que {reais(numeroDigitado)}{" "}
                compravam em {mesAno(mesAnoPassado)}, hoje é preciso{" "}
                <strong className="tabular-nums">{reais(corrigido)}</strong>.
              </>
            )}
          </p>
        </div>
        <p className="mt-3 text-sm text-suave">
          Conta feita com a inflação oficial (IPCA) de 12 meses do Brasil. Cada
          família sente a inflação de um jeito, conforme o que mais compra.
        </p>
      </section>

      {/* Por grupo */}
      {g && (
        <section
          aria-labelledby="grupos"
          className="rounded-2xl border border-borda bg-white p-6 sm:p-7"
        >
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 id="grupos" className="text-2xl font-semibold">
                O que mais subiu
              </h2>
              <p className="mt-1 text-base text-suave">
                Inflação em 12 meses por grupo de gastos
                {ipca.grupos_mes ? `, até ${ipca.grupos_mes.rotulo}` : ""}.
                Inflação geral{" "}
                {g.nome === "Brasil" ? "no Brasil" : `em ${g.nome}`}:{" "}
                {pct(g.geral_12m, 2)}.
              </p>
            </div>
            <div>
              <label
                htmlFor="local-ipca"
                className="block text-sm font-medium text-suave"
              >
                Onde
              </label>
              <select
                id="local-ipca"
                value={local}
                onChange={(e) => setLocal(e.target.value)}
                className="mt-1 rounded-lg border border-borda bg-white px-3 py-2 font-semibold"
              >
                {locais.map((l) => (
                  <option key={l} value={l}>
                    {ipca.grupos[l].nome}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div
            className="mt-4 w-full"
            style={{ height: grupos.length * 40 + 30 }}
            role="img"
            aria-label={`Inflação em 12 meses por grupo em ${g.nome}. Maior: ${grupos[0]?.nome} (${pct(grupos[0]?.a12, 2)}).`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={grupos}
                layout="vertical"
                margin={{ top: 0, right: 56, bottom: 0, left: 0 }}
              >
                <CartesianGrid horizontal={false} stroke="#e2e8f0" />
                <XAxis
                  type="number"
                  tickFormatter={(v: number) => `${numero(v)}%`}
                  tick={{ fill: "#334155", fontSize: 13 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="nome"
                  width={190}
                  tick={{ fill: "#334155", fontSize: 14 }}
                  axisLine={false}
                  tickLine={false}
                />
                <ReferenceLine x={0} stroke="#94a3b8" />
                {g.geral_12m != null && (
                  <ReferenceLine
                    x={g.geral_12m}
                    stroke="#334155"
                    strokeDasharray="4 3"
                    label={{
                      value: "geral",
                      position: "top",
                      fill: "#334155",
                      fontSize: 12,
                    }}
                  />
                )}
                <Tooltip
                  cursor={{ fill: "#f1f5f9" }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const p = payload[0].payload as (typeof grupos)[number];
                    return (
                      <div className="rounded-lg border border-borda bg-white px-3 py-2 text-sm shadow-md">
                        <p className="font-semibold">{p.nome}</p>
                        <p>12 meses: {pct(p.a12, 2)}</p>
                        <p className="text-suave">No mês: {pct(p.mesv, 2)}</p>
                      </div>
                    );
                  }}
                />
                <Bar
                  dataKey="a12"
                  radius={4}
                  barSize={22}
                  isAnimationActive={false}
                  label={{
                    position: "right",
                    fill: "#334155",
                    fontSize: 13,
                    formatter: (v: unknown) =>
                      pct(typeof v === "number" ? v : null, 1),
                  }}
                >
                  {grupos.map((d) => (
                    <Cell
                      key={d.nome}
                      fill={d.a12 >= 0 ? COR_GRUPO : COR_GRUPO_NEG}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-2 text-sm text-suave">
            O IBGE pesquisa os preços em algumas capitais e regiões
            metropolitanas. Quem mora em outro lugar pode usar o Brasil ou o
            local mais próximo (para Rondônia, Rio Branco ou Belém).
          </p>
        </section>
      )}

      {/* Inflação pessoal */}
      {g && (
        <section
          aria-labelledby="pessoal"
          className="rounded-2xl border border-borda bg-white p-6 sm:p-7"
        >
          <h2 id="pessoal" className="text-2xl font-semibold">
            Qual é a sua inflação?
          </h2>
          <p className="mt-1 text-base text-suave">
            Cada família gasta de um jeito. Coloque quanto você gasta por mês em
            cada grupo (os valores abaixo são só um exemplo) e veja a inflação
            do seu bolso, com os números{" "}
            {g.nome === "Brasil" ? "do Brasil" : `de ${g.nome}`}.
          </p>
          {(() => {
            const linhas = g.grupos.map(([codigo, nome, a12]) => ({
              codigo,
              nome,
              a12,
              gasto: lerReais(gastos[codigo] ?? ""),
            }));
            const total = linhas.reduce((s, l) => s + l.gasto, 0);
            const pessoal =
              total > 0
                ? linhas.reduce((s, l) => s + l.gasto * l.a12, 0) / total
                : null;
            const maior = [...linhas].sort(
              (a, b) => b.gasto * b.a12 - a.gasto * a.a12,
            )[0];
            return (
              <div className="mt-4 grid gap-6 lg:grid-cols-[1fr_20rem]">
                <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
                  {linhas.map((l) => (
                    <div key={l.codigo}>
                      <label
                        htmlFor={`gasto-${l.codigo}`}
                        className="block text-sm font-medium"
                      >
                        {l.nome}{" "}
                        <span className="text-suave">({pct(l.a12, 1)})</span>
                      </label>
                      <div className="mt-1 flex items-center rounded-lg border border-borda bg-white px-3">
                        <span className="text-suave" aria-hidden="true">
                          R$
                        </span>
                        <input
                          id={`gasto-${l.codigo}`}
                          inputMode="decimal"
                          value={gastos[l.codigo] ?? ""}
                          onChange={(e) =>
                            setGastos((atual) => ({
                              ...atual,
                              [l.codigo]: e.target.value,
                            }))
                          }
                          className="w-full px-2 py-1.5 tabular-nums outline-none"
                        />
                      </div>
                    </div>
                  ))}
                </div>
                <div
                  className="self-start rounded-xl bg-amber-50 p-5"
                  aria-live="polite"
                >
                  <p className="text-sm font-medium text-suave">
                    A sua inflação em 12 meses
                  </p>
                  <p className="mt-1 text-4xl font-bold tabular-nums text-amber-800">
                    {pessoal == null ? "—" : `${numero(pessoal, 2)}%`}
                  </p>
                  {pessoal != null && g.geral_12m != null && (
                    <p className="mt-2 text-base">
                      {Math.abs(pessoal - g.geral_12m) < 0.1
                        ? "Igual à inflação oficial."
                        : `${pessoal > g.geral_12m ? "Acima" : "Abaixo"} da inflação oficial (${numero(g.geral_12m, 2)}%).`}{" "}
                      {maior &&
                        maior.gasto > 0 &&
                        maior.a12 > 0 &&
                        `O que mais pesou: ${maior.nome.toLowerCase()}.`}
                    </p>
                  )}
                  <p className="mt-3 text-sm text-suave">
                    Gasto mensal informado: {reais(total)}. Os valores ficam só
                    no seu aparelho.
                  </p>
                </div>
              </div>
            );
          })()}
        </section>
      )}
    </div>
  );
}
