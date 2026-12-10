"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type {
  EstacaoRio,
  ResumoEstacaoRio,
  ResumoRios,
  RiosUf,
  SituacaoRio,
} from "@/lib/dados";
import { useUfPreferida } from "@/lib/estado";
import { ESTADOS } from "@/lib/estados";
import { dataBR, numero } from "@/lib/formato";

const NOMES_UF = Object.fromEntries(ESTADOS);
const COR_ANO = "#0f766e";
const COR_PASSADO = "#94a3b8";
const COR_FAIXA = "#ccfbf1";
// primeiro dia de cada mês num ano comum, para as marcas do eixo
const INICIO_MES = [1, 32, 60, 91, 121, 152, 182, 213, 244, 274, 305, 335];
const MESES = [
  "jan",
  "fev",
  "mar",
  "abr",
  "mai",
  "jun",
  "jul",
  "ago",
  "set",
  "out",
  "nov",
  "dez",
];

const SITUACAO: Record<
  Exclude<SituacaoRio, null>,
  { texto: string; classe: string }
> = {
  acima: {
    texto: "Acima do normal para a época",
    classe: "bg-sky-100 text-sky-900",
  },
  abaixo: {
    texto: "Abaixo do normal para a época",
    classe: "bg-amber-100 text-amber-900",
  },
  normal: {
    texto: "Dentro do normal para a época",
    classe: "bg-emerald-100 text-emerald-900",
  },
};

const metros = (v: number) => `${numero(v, 2)} m`;

function tendencia(var7: number | null): string {
  if (var7 === null) return "sem medição de 7 dias atrás";
  const cm = Math.round(Math.abs(var7) * 100);
  if (cm < 5) return "estável na última semana";
  return `${var7 > 0 ? "subiu" : "desceu"} ${numero(cm)} cm em 7 dias`;
}

function Selo({ situacao }: { situacao: SituacaoRio }) {
  if (!situacao)
    return (
      <span className="text-sm text-suave">
        Sem histórico suficiente para comparar
      </span>
    );
  const s = SITUACAO[situacao];
  return (
    <span
      className={`inline-block rounded-full px-2.5 py-0.5 text-sm font-medium ${s.classe}`}
    >
      {s.texto}
    </span>
  );
}

function dataDoDia(dia: number, ano: number): string {
  const d = new Date(Date.UTC(ano, 0, dia));
  return `${String(d.getUTCDate()).padStart(2, "0")}/${MESES[d.getUTCMonth()]}`;
}

/** Completa falhas curtas (até 5 dias) por interpolação; as longas ficam em branco no gráfico, sem uma
 * reta ligando meses sem medição. */
function semFuros(pontos: [number, number][]): [number, number][] {
  const saida: [number, number][] = [];
  pontos.forEach(([dia, v], i) => {
    const anterior = pontos[i - 1];
    if (anterior && dia - anterior[0] > 1 && dia - anterior[0] <= 5) {
      for (let d = anterior[0] + 1; d < dia; d++) {
        const t = (d - anterior[0]) / (dia - anterior[0]);
        saida.push([d, anterior[1] + t * (v - anterior[1])]);
      }
    }
    saida.push([dia, v]);
  });
  return saida;
}

function Grafico({ e }: { e: EstacaoRio }) {
  const anoAtual = Number(e.data.slice(0, 4));
  const dados = useMemo(() => {
    const porDia = new Map<number, Record<string, number | [number, number]>>();
    const linha = (dia: number) => {
      if (!porDia.has(dia)) porDia.set(dia, { dia });
      return porDia.get(dia)!;
    };
    for (const [dia, p10, p50, p90] of e.normal)
      Object.assign(linha(dia), { faixa: [p10, p90], p50 });
    for (const [dia, v] of semFuros(e.ano)) linha(dia).ano = v;
    for (const [dia, v] of semFuros(e.ano_passado)) linha(dia).passado = v;
    return [...porDia.values()].sort(
      (a, b) => (a.dia as number) - (b.dia as number),
    );
  }, [e]);

  // rio que varia pouco (menos de 5 m no ano): eixo com uma casa decimal, para os valores não se repetirem
  const valores = dados.flatMap((d) =>
    [d.ano, d.passado, d.p50].filter((v): v is number => typeof v === "number"),
  );
  const amplitude = valores.length
    ? Math.max(...valores) - Math.min(...valores)
    : 99;
  const casas = amplitude < 2 ? 2 : amplitude < 5 ? 1 : 0;

  return (
    <div
      className="mt-4 h-80 w-full"
      role="img"
      aria-label={`Nível do ${e.rio} em ${e.municipio} ao longo do ano, comparado com o normal`}
    >
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart
          data={dados}
          margin={{ top: 16, right: 12, bottom: 8, left: 0 }}
        >
          <CartesianGrid vertical={false} stroke="#e2e8f0" />
          <XAxis
            dataKey="dia"
            type="number"
            domain={[1, 366]}
            ticks={INICIO_MES}
            tickFormatter={(d: number) => MESES[INICIO_MES.indexOf(d)] ?? ""}
            tick={{ fill: "#334155", fontSize: 14 }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            tickFormatter={(v: number) => `${numero(v, casas)} m`}
            width={52}
            tick={{ fill: "#334155", fontSize: 14 }}
            axisLine={false}
            tickLine={false}
            domain={["auto", "auto"]}
          />
          <Tooltip
            content={({ active, payload, label }) => {
              if (!active || !payload?.length) return null;
              const p = payload[0].payload as {
                faixa?: [number, number];
                p50?: number;
                ano?: number;
                passado?: number;
              };
              return (
                <div className="rounded-lg border border-borda bg-white px-3 py-2 text-sm shadow-md">
                  <p className="font-semibold">
                    {dataDoDia(Number(label), anoAtual)}
                  </p>
                  {p.ano != null && (
                    <p>
                      {anoAtual}: <strong>{metros(p.ano)}</strong>
                    </p>
                  )}
                  {p.passado != null && (
                    <p>
                      {anoAtual - 1}: {metros(p.passado)}
                    </p>
                  )}
                  {p.faixa && (
                    <p className="text-suave">
                      Normal: {metros(p.faixa[0])} a {metros(p.faixa[1])}
                    </p>
                  )}
                </div>
              );
            }}
          />
          <Area
            dataKey="faixa"
            stroke="none"
            fill={COR_FAIXA}
            isAnimationActive={false}
            connectNulls
          />
          <Line
            dataKey="p50"
            stroke="#5eead4"
            strokeDasharray="4 4"
            dot={false}
            strokeWidth={1.5}
            isAnimationActive={false}
            connectNulls
          />
          <Line
            dataKey="passado"
            stroke={COR_PASSADO}
            dot={false}
            strokeWidth={2}
            isAnimationActive={false}
          />
          <Line
            dataKey="ano"
            stroke={COR_ANO}
            dot={false}
            strokeWidth={2.5}
            isAnimationActive={false}
          />
          {e.recorde && (
            <ReferenceLine
              y={e.recorde.max.nivel}
              stroke="#0369a1"
              strokeDasharray="6 4"
              label={{
                value: `maior nível: ${metros(e.recorde.max.nivel)}`,
                position: "insideTopLeft",
                fill: "#0369a1",
                fontSize: 13,
              }}
            />
          )}
          {e.recorde && (
            <ReferenceLine
              y={e.recorde.min.nivel}
              stroke="#b45309"
              strokeDasharray="6 4"
              label={{
                value: `menor nível: ${metros(e.recorde.min.nivel)}`,
                position: "insideBottomLeft",
                fill: "#b45309",
                fontSize: 13,
              }}
            />
          )}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

function Legenda({ ano }: { ano: number }) {
  const item = (cor: string, texto: string, tracejado = false) => (
    <li className="flex items-center gap-2">
      <span
        className="inline-block h-0.5 w-6"
        style={{
          background: tracejado ? "none" : cor,
          borderTop: tracejado ? `2px dashed ${cor}` : undefined,
        }}
        aria-hidden="true"
      />
      {texto}
    </li>
  );
  return (
    <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-suave">
      {item(COR_ANO, String(ano))}
      {item(COR_PASSADO, String(ano - 1))}
      <li className="flex items-center gap-2">
        <span
          className="inline-block h-3 w-6 rounded-sm"
          style={{ background: COR_FAIXA }}
          aria-hidden="true"
        />
        Faixa normal (8 em cada 10 anos ficam aqui)
      </li>
      {item("#5eead4", "Nível típico", true)}
    </ul>
  );
}

function periodoRecorde(qual: "Maior" | "Menor", e: EstacaoRio): string {
  return e.desde
    ? `${qual} nível desde ${e.desde}`
    : `${qual} nível nos últimos ${e.anos_historico + 1} anos`;
}

function ListaEventos({
  titulo,
  itens,
}: {
  titulo: string;
  itens: [number, string][];
}) {
  return (
    <div className="rounded-xl border border-borda p-4">
      <p className="text-sm font-semibold text-suave">{titulo}</p>
      <ol className="mt-2 space-y-1">
        {itens.map(([nivel, data], i) => (
          <li key={data} className="flex justify-between gap-3 tabular-nums">
            <span>
              {i + 1}º · {data.slice(0, 4)}
            </span>
            <span>
              <strong>{metros(nivel)}</strong>{" "}
              <span className="text-sm text-suave">
                em {dataBR(data).slice(0, 5)}
              </span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function PainelRios({ resumo }: { resumo: ResumoRios }) {
  const ufs = ESTADOS.filter(([s]) => resumo.ufs[s]?.length);
  const [uf, setUf] = useState(resumo.ufs.RO ? "RO" : (ufs[0]?.[0] ?? ""));
  const [codigo, setCodigo] = useState("");
  const [dados, setDados] = useState<RiosUf | null>(null);
  const salvar = useUfPreferida((u) => {
    if (u && resumo.ufs[u]) setUf(u);
  });

  useEffect(() => {
    if (!uf) return;
    let ativo = true;
    fetch(`/dados/rios/uf/${uf}.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: RiosUf | null) => {
        if (ativo && d) setDados(d);
      })
      .catch(() => {});
    return () => {
      ativo = false;
    };
  }, [uf]);

  const lista: ResumoEstacaoRio[] = resumo.ufs[uf] ?? [];
  const escolhida =
    codigo && lista.some((e) => e.codigo === codigo)
      ? codigo
      : lista[0]?.codigo;
  const detalhe =
    dados?.uf === uf
      ? dados.estacoes.find((e) => e.codigo === escolhida)
      : undefined;

  return (
    <div className="space-y-6">
      <section
        aria-labelledby="estacoes"
        className="rounded-2xl border border-borda bg-white p-6 sm:p-7"
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 id="estacoes" className="text-2xl font-semibold">
            Rios de {NOMES_UF[uf] ?? uf}
          </h2>
          <label className="flex flex-col text-sm font-medium text-suave">
            Estado
            <select
              value={uf}
              onChange={(e) => {
                setUf(e.target.value);
                setCodigo("");
                salvar(e.target.value);
              }}
              className="mt-1 rounded-lg border border-borda bg-white px-3 py-2 text-base text-texto"
            >
              {ufs.map(([s, nome]) => (
                <option key={s} value={s}>
                  {nome}
                </option>
              ))}
            </select>
          </label>
        </div>
        <ul className="mt-4 grid gap-3 md:grid-cols-2">
          {lista.map((e) => (
            <li key={e.codigo}>
              <button
                type="button"
                onClick={() => setCodigo(e.codigo)}
                aria-pressed={e.codigo === escolhida}
                className={`w-full rounded-xl border p-4 text-left transition ${
                  e.codigo === escolhida
                    ? "border-marca-600 ring-2 ring-marca-600/30"
                    : "border-borda hover:border-marca-600"
                }`}
              >
                <p className="font-semibold">
                  {e.rio} em {e.municipio}
                  {e.capital && (
                    <span className="ml-2 text-sm font-normal text-suave">
                      capital
                    </span>
                  )}
                </p>
                <p className="mt-1 text-3xl font-bold tabular-nums">
                  {metros(e.nivel)}
                </p>
                <p className="text-sm text-suave">
                  {tendencia(e.var7)} · medido em {dataBR(e.data)}
                </p>
                <p className="mt-2">
                  <Selo situacao={e.situacao} />
                </p>
              </button>
            </li>
          ))}
        </ul>
      </section>

      {detalhe && (
        <section
          aria-labelledby="detalhe"
          className="rounded-2xl border border-borda bg-white p-6 sm:p-7"
        >
          <h2 id="detalhe" className="text-2xl font-semibold">
            {detalhe.rio} em {detalhe.municipio} ao longo do ano
          </h2>
          <p className="mt-1 text-base text-suave">
            {detalhe.normal.length > 0
              ? `A faixa clara mostra onde o rio costuma estar em cada época, pelos ${detalhe.anos_historico} anos anteriores.`
              : "Ainda não há anos suficientes de medição para mostrar o normal da época. O histórico desta estação está sendo montado: a cada atualização semanal, entram mais meses."}
          </p>
          <Grafico e={detalhe} />
          <Legenda ano={Number(detalhe.data.slice(0, 4))} />
          {detalhe.recorde && (
            <dl className="mt-5 grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-borda p-4">
                <dt className="text-sm text-suave">
                  {periodoRecorde("Maior", detalhe)}
                </dt>
                <dd className="mt-1 text-2xl font-bold tabular-nums">
                  {metros(detalhe.recorde.max.nivel)}
                </dd>
                <dd className="text-sm">
                  em {dataBR(detalhe.recorde.max.data)}
                </dd>
              </div>
              <div className="rounded-xl border border-borda p-4">
                <dt className="text-sm text-suave">
                  {periodoRecorde("Menor", detalhe)}
                </dt>
                <dd className="mt-1 text-2xl font-bold tabular-nums">
                  {metros(detalhe.recorde.min.nivel)}
                </dd>
                <dd className="text-sm">
                  em {dataBR(detalhe.recorde.min.data)}
                </dd>
              </div>
            </dl>
          )}
          {detalhe.eventos && (
            <div className="mt-6">
              <h3 className="text-xl font-semibold">
                Maiores cheias e secas medidas
              </h3>
              <p className="mt-1 text-sm text-suave">
                O maior e o menor nível de cada ano, nos {detalhe.eventos.anos}{" "}
                anos com medição quase completa
                {detalhe.desde ? ` desde ${detalhe.desde}` : ""}.
              </p>
              <div className="mt-3 grid gap-4 sm:grid-cols-2">
                <ListaEventos titulo="Cheias" itens={detalhe.eventos.cheias} />
                <ListaEventos titulo="Secas" itens={detalhe.eventos.secas} />
              </div>
            </div>
          )}
          <p className="mt-4 text-base">
            Enchentes e secas que viraram situação de emergência em{" "}
            {detalhe.municipio}:{" "}
            <Link
              href="/meio-ambiente/desastres/"
              className="font-semibold text-marca-700 hover:underline"
            >
              veja na página Enchentes e secas
            </Link>
            .
          </p>
          {detalhe.referencia_diferente && (
            <p className="mt-4 text-sm text-suave">
              A medição automática desta estação usa uma régua diferente da do
              histórico, por isso não comparamos com o normal nem com os
              recordes.
            </p>
          )}
          <p className="mt-4 text-sm text-suave">
            O nível é a altura da água na régua da estação, não a profundidade
            do rio. Serve para comparar a mesma estação ao longo do tempo, não
            rios diferentes.
          </p>
        </section>
      )}
    </div>
  );
}
