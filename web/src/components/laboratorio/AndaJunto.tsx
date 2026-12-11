"use client";

import { useState } from "react";
import {
  CartesianGrid,
  LabelList,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type {
  ComparacaoEstados,
  IndicadorComparacao,
  ModeloEstados,
  ParRelacao,
} from "@/lib/dados";
import { useUfPreferida } from "@/lib/estado";
import { numero } from "@/lib/formato";
import { Minus, TrendingDown, TrendingUp } from "lucide-react";

function Sentido({ rho }: { rho: number }) {
  const [Icone, texto] =
    Math.abs(rho) < 0.2
      ? [Minus, "sem relação"]
      : rho > 0
        ? [TrendingUp, "positiva"]
        : [TrendingDown, "negativa"];
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-borda bg-slate-50 px-2 py-0.5 align-middle text-sm font-semibold text-texto">
      <Icone size={16} aria-hidden="true" />
      {texto}
    </span>
  );
}

const COR = "#94a3b8";
const COR_DESTAQUE = "#0f766e";

const PontoDestaque = (props: { cx?: number; cy?: number }) => (
  <circle
    cx={props.cx}
    cy={props.cy}
    r={7}
    fill={COR_DESTAQUE}
    stroke="#fff"
    strokeWidth={2}
  />
);

function forca(rho: number): string {
  const a = Math.abs(rho);
  const intensidade =
    a >= 0.7
      ? "forte"
      : a >= 0.4
        ? "moderada"
        : a >= 0.2
          ? "fraca"
          : "quase nenhuma";
  if (intensidade === "quase nenhuma") return "quase nenhuma relação";
  return `relação ${intensidade}, ${rho > 0 ? "no mesmo sentido" : "em sentido contrário"}`;
}

function explicar(
  par: ParRelacao,
  a: IndicadorComparacao,
  b: IndicadorComparacao,
): string {
  if (Math.abs(par.rho) < 0.2)
    return `Saber a posição de um estado em ${a.tema.toLowerCase()} quase não diz nada sobre ${b.tema.toLowerCase()}.`;
  return par.rho > 0
    ? `Estados que ficam mais alto em ${a.tema.toLowerCase()} tendem a ficar mais alto também em ${b.tema.toLowerCase()}.`
    : `Estados que ficam mais alto em ${a.tema.toLowerCase()} tendem a ficar mais baixo em ${b.tema.toLowerCase()}.`;
}

const valorP = (p: number) =>
  p < 0.001 ? "menos de 0,1%" : `${numero(p * 100, 1)}%`;

export function AndaJunto({
  modelo,
  comparacao,
}: {
  modelo: ModeloEstados;
  comparacao: ComparacaoEstados;
}) {
  const porId = Object.fromEntries(
    comparacao.indicadores.map((i) => [i.id, i]),
  );
  const pares = modelo.pares.filter((p) => porId[p.a] && porId[p.b]);
  const inicial = pares.find((p) => p.clara) ?? pares[0];
  const [a, setA] = useState(inicial?.a ?? "");
  const [b, setB] = useState(inicial?.b ?? "");
  const [uf, setUf] = useState<string | null>(null);
  useUfPreferida((u) => setUf(u || null));
  if (!inicial) return null;

  const par = pares.find(
    (p) => (p.a === a && p.b === b) || (p.a === b && p.b === a),
  );
  const ia = porId[a];
  const ib = porId[b];
  const pontos =
    ia && ib
      ? Object.keys(ia.valores)
          .filter((u) => ib.valores[u] != null)
          .map((u) => ({ uf: u, x: ia.valores[u], y: ib.valores[u] }))
      : [];
  const claros = pares.filter((p) => p.clara).slice(0, 12);
  const escolher = (p: ParRelacao) => {
    setA(p.a);
    setB(p.b);
    document
      .getElementById("par")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const seletor = (rotulo: string, v: string, mudar: (s: string) => void) => (
    <label className="flex w-full flex-col text-sm font-medium text-suave sm:w-auto">
      {rotulo}
      <select
        value={v}
        onChange={(e) => mudar(e.target.value)}
        className="mt-1 w-full rounded-lg border border-borda bg-white px-3 py-2 text-base text-texto sm:w-72"
      >
        {comparacao.indicadores.map((i) => (
          <option
            key={i.id}
            value={i.id}
            disabled={i.id === (rotulo === "Tema 1" ? b : a)}
          >
            {i.tema}: {i.rotulo}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <div className="space-y-6">
      <section
        aria-labelledby="par"
        className="rounded-2xl border border-borda bg-white p-6 sm:p-8"
      >
        <div className="flex flex-wrap items-end gap-4">
          {seletor("Tema 1", a, setA)}
          {seletor("Tema 2", b, setB)}
        </div>

        {par && ia && ib && (
          <>
            <h2 id="par" className="mt-6 text-2xl font-semibold">
              {ia.tema} × {ib.tema}: {forca(par.rho)}
            </h2>
            <p className="mt-2">
              <Sentido rho={par.rho} />
            </p>
            <p className="mt-2 text-lg">{explicar(par, ia, ib)}</p>
            <p className="mt-2 text-base text-suave">
              Correlação de Spearman: {numero(par.rho, 2)} (positiva quando os
              dois sobem juntos, negativa quando um sobe e o outro desce; não
              quer dizer bom ou ruim) ({par.n} estados). Se não houvesse relação
              nenhuma, uma tão forte quanto essa apareceria por acaso em{" "}
              {valorP(par.p)} das vezes; depois de corrigir pelo número de pares
              testados,{" "}
              {par.clara
                ? "a relação continua clara."
                : "não dá para descartar o acaso."}
            </p>
            <div
              className="mt-4 h-96 w-full"
              role="img"
              aria-label={`Gráfico de pontos: cada ponto é um estado, com ${ia.rotulo} no eixo horizontal e ${ib.rotulo} no vertical.`}
            >
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart
                  margin={{ top: 12, right: 24, bottom: 28, left: 8 }}
                >
                  <CartesianGrid stroke="#e2e8f0" />
                  <XAxis
                    type="number"
                    dataKey="x"
                    name={ia.tema}
                    domain={["auto", "auto"]}
                    tick={{ fill: "#334155", fontSize: 13 }}
                    tickFormatter={(v: number) =>
                      numero(v, ia.casas > 1 ? 1 : 0)
                    }
                    label={{
                      value: `${ia.tema} (${ia.unidade})`,
                      position: "bottom",
                      offset: 8,
                      fill: "#334155",
                      fontSize: 13,
                    }}
                  />
                  <YAxis
                    type="number"
                    dataKey="y"
                    name={ib.tema}
                    domain={["auto", "auto"]}
                    width={56}
                    tick={{ fill: "#334155", fontSize: 13 }}
                    tickFormatter={(v: number) =>
                      numero(v, ib.casas > 1 ? 1 : 0)
                    }
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const p = payload[0].payload as {
                        uf: string;
                        x: number;
                        y: number;
                      };
                      return (
                        <div className="rounded-lg border border-borda bg-white px-3 py-2 text-sm shadow-md">
                          <p className="font-semibold">
                            {comparacao.estados[p.uf]}
                          </p>
                          <p>
                            {ia.tema}: {numero(p.x, ia.casas)} {ia.unidade}
                          </p>
                          <p>
                            {ib.tema}: {numero(p.y, ib.casas)} {ib.unidade}
                          </p>
                        </div>
                      );
                    }}
                  />
                  <Scatter
                    data={pontos.filter((p) => p.uf !== uf)}
                    fill={COR}
                    isAnimationActive={false}
                  >
                    <LabelList
                      dataKey="uf"
                      position="top"
                      fontSize={11}
                      fill="#475569"
                    />
                  </Scatter>
                  <Scatter
                    data={pontos.filter((p) => p.uf === uf)}
                    fill={COR_DESTAQUE}
                    shape={PontoDestaque}
                    isAnimationActive={false}
                  >
                    <LabelList
                      dataKey="uf"
                      position="top"
                      fontSize={13}
                      fontWeight={700}
                      fill={COR_DESTAQUE}
                    />
                  </Scatter>
                </ScatterChart>
              </ResponsiveContainer>
            </div>
            <p className="text-sm text-suave">
              Eixo vertical: {ib.rotulo} ({ib.unidade}). Cada ponto é um estado
              {uf ? `; ${comparacao.estados[uf]} em destaque` : ""}.
            </p>
          </>
        )}
      </section>

      <section
        aria-labelledby="claros"
        className="rounded-2xl border border-borda bg-white p-6 sm:p-8"
      >
        <h2 id="claros" className="text-2xl font-semibold">
          Os pares com relação clara
        </h2>
        <p className="mt-1 text-base text-suave">
          De {pares.length} pares testados, {modelo.pares_claros} passaram no
          teste. Clique para ver o gráfico.
        </p>
        {claros.length ? (
          <ul className="mt-4 divide-y divide-borda">
            {claros.map((p) => (
              <li key={`${p.a}-${p.b}`}>
                <button
                  type="button"
                  onClick={() => escolher(p)}
                  className="flex w-full items-center justify-between gap-4 py-3 text-left hover:bg-slate-50"
                >
                  <span>
                    <span className="font-semibold">
                      {porId[p.a].tema} × {porId[p.b].tema}
                    </span>
                    <span className="block text-sm text-suave">
                      {forca(p.rho)}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-3 tabular-nums font-semibold">
                    <Sentido rho={p.rho} />
                    {numero(p.rho, 2)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 text-base">
            Nenhum par passou no teste. Com só 27 estados, uma relação precisa
            ser bem forte para não ser confundida com acaso.
          </p>
        )}
      </section>
    </div>
  );
}
