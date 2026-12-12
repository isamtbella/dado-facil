"use client";

import { useState } from "react";
import {
  CartesianGrid,
  ComposedChart,
  ErrorBar,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type {
  EstacaoModeloRio,
  ModeloRios,
  PrevisaoRio,
  ValidacaoRio,
} from "@/lib/dados";
import { useUfPreferida } from "@/lib/estado";
import { ESTADOS } from "@/lib/estados";
import { dataBR, numero } from "@/lib/formato";

const COR_NIVEL = "#0369a1";
const COR_PREVISAO = "#1e293b";

const metros = (m: number) => `${numero(m, 2)} m`;
const diaMes = (iso: string) => dataBR(iso).slice(0, 5);
const ms = (iso: string) => new Date(`${iso}T12:00:00Z`).getTime();
const isoDe = (t: number) => new Date(t).toISOString().slice(0, 10);

function movimento(cm: number): string {
  if (Math.abs(cm) < 10) return "ficar mais ou menos onde está";
  return cm > 0
    ? `subir cerca de ${numero(cm)} cm`
    : `descer cerca de ${numero(-cm)} cm`;
}

type Ponto = {
  t: number; // data em milissegundos, para o eixo do tempo ter os dias no lugar certo
  data: string;
  nivel?: number;
  previsto?: number;
  baixo?: number;
  alto?: number;
  erro?: [number, number];
};

function porQueSemPrevisao(e: EstacaoModeloRio, h: string): string {
  const v = e.validacao[h];
  if (!v)
    return "Esta estação ainda não tem anos de medição suficientes para treinar e testar o modelo.";
  if (!v.publica)
    return "Nos anos de teste, o modelo não acertou mais que os atalhos simples nesta estação. Por isso não mostramos a previsão.";
  return "A última medição desta estação é antiga demais para prever a partir dela.";
}

function Cartao({
  h,
  p,
  e,
}: {
  h: string;
  p: PrevisaoRio | null;
  e: EstacaoModeloRio;
}) {
  return (
    <li className="rounded-xl bg-sky-50 p-4">
      <p className="text-sm text-suave">
        Daqui a {h} dias{p ? ` · ${diaMes(p.data)}` : ""}
      </p>
      {p ? (
        <>
          <p className="mt-1 text-2xl font-bold tabular-nums text-sky-900">
            ~{metros(p.nivel)}
          </p>
          <p className="text-sm">
            entre {metros(p.baixo)} e {metros(p.alto)}
          </p>
        </>
      ) : (
        <p className="mt-1 text-base">{porQueSemPrevisao(e, h)}</p>
      )}
    </li>
  );
}

function TabelaAcerto({ e }: { e: EstacaoModeloRio }) {
  const linhas = Object.entries(e.validacao).filter(
    (par): par is [string, ValidacaoRio] => par[1] != null,
  );
  if (!linhas.length) return null;
  const cm = (v: number) => `${numero(v)} cm`;
  return (
    <div className="mt-4 overflow-x-auto">
      <table className="w-full min-w-[40rem] text-left text-base">
        <thead>
          <tr className="border-b border-borda text-sm text-suave">
            <th scope="col" className="py-2 pr-4 font-medium">
              Antecedência
            </th>
            <th scope="col" className="py-2 pr-4 text-right font-medium">
              Erro do modelo
            </th>
            <th scope="col" className="py-2 pr-4 text-right font-medium">
              &ldquo;Fica igual&rdquo;
            </th>
            <th scope="col" className="py-2 pr-4 text-right font-medium">
              &ldquo;Segue a tendência&rdquo;
            </th>
            <th scope="col" className="py-2 pr-4 text-right font-medium">
              &ldquo;Faz o que costuma&rdquo;
            </th>
            <th scope="col" className="py-2 text-right font-medium">
              Dentro da faixa
            </th>
          </tr>
        </thead>
        <tbody>
          {linhas.map(([h, v]) => (
            <tr key={h} className="border-b border-borda last:border-0">
              <th scope="row" className="py-2 pr-4 font-medium">
                {h} dias
                <span className="block text-sm font-normal text-suave">
                  {v.publica ? "passou no teste" : "não passou"}
                </span>
              </th>
              <td className="py-2 pr-4 text-right font-semibold tabular-nums">
                {cm(v.erro_cm.modelo)}
              </td>
              <td className="py-2 pr-4 text-right tabular-nums">
                {cm(v.erro_cm.fica_igual)}
              </td>
              <td className="py-2 pr-4 text-right tabular-nums">
                {cm(v.erro_cm.tendencia)}
              </td>
              <td className="py-2 pr-4 text-right tabular-nums">
                {cm(v.erro_cm.epoca)}
              </td>
              <td className="py-2 text-right tabular-nums">
                {numero(v.cobertura)}%
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function PrevisaoRios({ modelo }: { modelo: ModeloRios }) {
  const todas = Object.entries(modelo.estacoes);
  const ufs = ESTADOS.filter(([s]) => todas.some(([, e]) => e.uf === s));
  const [uf, setUf] = useState(
    ufs.some(([s]) => s === "RO") ? "RO" : (ufs[0]?.[0] ?? ""),
  );
  const [codigo, setCodigo] = useState("");
  const salvar = useUfPreferida((u) => {
    if (u && ufs.some(([s]) => s === u)) {
      setUf(u);
      setCodigo("");
    }
  });

  const lista = todas.filter(([, e]) => e.uf === uf);
  const escolhido =
    lista.find(([c]) => c === codigo) ??
    lista.find(([, e]) => e.capital) ??
    lista[0];
  if (!escolhido) return null;
  const [cod, e] = escolhido;
  const p7 = e.previsao["7"];
  const p14 = e.previsao["14"];

  const pontos: Ponto[] = [
    ...e.recentes.map(([data, nivel]) => ({ t: ms(data), data, nivel })),
    ...[p7, p14]
      .filter((p): p is PrevisaoRio => p != null)
      .map((p) => ({
        t: ms(p.data),
        data: p.data,
        previsto: p.nivel,
        baixo: p.baixo,
        alto: p.alto,
        erro: [p.nivel - p.baixo, p.alto - p.nivel] as [number, number],
      })),
  ];
  const g7 = modelo.validacao["7"];
  const g14 = modelo.validacao["14"];
  const erros = g7?.erro_tipico_cm ?? g7?.erro_medio_cm;
  const nome = `${e.rio} em ${e.municipio}`;

  return (
    <div className="space-y-6">
      <section
        aria-labelledby="previsao"
        className="rounded-2xl border border-borda bg-white p-6 sm:p-8"
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 id="previsao" className="text-2xl font-semibold">
            {nome}
          </h2>
          <div className="flex w-full flex-wrap gap-3 sm:w-auto">
            <label className="flex w-full min-w-0 flex-col text-sm font-medium text-suave sm:w-auto">
              Estado
              <select
                value={uf}
                onChange={(ev) => {
                  setUf(ev.target.value);
                  setCodigo("");
                  salvar(ev.target.value);
                }}
                className="mt-1 w-full max-w-full rounded-lg border border-borda bg-white px-3 py-2 text-base text-texto sm:w-auto"
              >
                {ufs.map(([s, n]) => (
                  <option key={s} value={s}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex w-full min-w-0 flex-col text-sm font-medium text-suave sm:w-auto">
              Estação
              <select
                value={cod}
                onChange={(ev) => setCodigo(ev.target.value)}
                className="mt-1 w-full max-w-full rounded-lg border border-borda bg-white px-3 py-2 text-base text-texto sm:w-auto"
              >
                {lista.map(([c, x]) => (
                  <option key={c} value={c}>
                    {x.rio} em {x.municipio}
                    {x.previsao["7"] || x.previsao["14"]
                      ? ""
                      : " (sem previsão)"}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        <p className="mt-4 text-lg">
          Em {dataBR(e.ultimo.data)}, o nível estava em{" "}
          <strong>{metros(e.ultimo.nivel)}</strong>.
          {p7 ? (
            <>
              {" "}
              Na próxima semana, o rio deve{" "}
              <strong>{movimento(p7.variacao_cm)}</strong>: cerca de{" "}
              <strong>{metros(p7.nivel)}</strong> em {dataBR(p7.data)}.
            </>
          ) : p14 ? (
            <>
              {" "}
              Em duas semanas, o rio deve{" "}
              <strong>{movimento(p14.variacao_cm)}</strong>: cerca de{" "}
              <strong>{metros(p14.nivel)}</strong> em {dataBR(p14.data)}.
            </>
          ) : (
            " Para esta estação não há previsão (veja o motivo abaixo)."
          )}
        </p>
        {e.rios_acima && (p7?.com_rios_acima || p14?.com_rios_acima) && (
          <p className="mt-2 text-base text-suave">
            Esta previsão também usa o que está acontecendo rio acima:{" "}
            {e.rios_acima.join(", ")}.
          </p>
        )}

        <ul className="mt-4 grid gap-3 sm:grid-cols-2">
          <Cartao h="7" p={p7} e={e} />
          <Cartao h="14" p={p14} e={e} />
        </ul>

        <ul
          className="mt-6 flex flex-wrap gap-x-5 gap-y-1 text-sm"
          aria-hidden="true"
        >
          <li className="inline-flex items-center gap-2">
            <span
              className="inline-block h-0.5 w-4"
              style={{ background: COR_NIVEL }}
            />{" "}
            Nível medido
          </li>
          {(p7 || p14) && (
            <li className="inline-flex items-center gap-2">
              <span
                className="inline-block h-2.5 w-2.5 rounded-full"
                style={{ background: COR_PREVISAO }}
              />{" "}
              Previsão, com a faixa provável
            </li>
          )}
        </ul>
        <div
          className="mt-2 h-72 w-full"
          role="img"
          aria-label={`Nível do ${nome} nos últimos ${e.recentes.length} dias${p7 ? `, e previsão de ${metros(p7.nivel)} em 7 dias` : ""}${p14 ? ` e ${metros(p14.nivel)} em 14 dias` : ""}.`}
        >
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={pontos}
              margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
            >
              <CartesianGrid vertical={false} stroke="#e2e8f0" />
              <XAxis
                dataKey="t"
                type="number"
                scale="time"
                domain={["dataMin", "dataMax"]}
                tickFormatter={(t: number) => diaMes(isoDe(t))}
                minTickGap={24}
                tick={{ fill: "#334155", fontSize: 13 }}
                axisLine={{ stroke: "#cbd5e1" }}
                tickLine={false}
                padding={{ left: 4, right: 12 }}
              />
              <YAxis
                domain={["auto", "auto"]}
                tickFormatter={(n: number) => `${numero(n, 1)} m`}
                width={64}
                tick={{ fill: "#334155", fontSize: 13 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const p = payload[0].payload as Ponto;
                  return (
                    <div className="rounded-lg border border-borda bg-white px-3 py-2 text-sm shadow-md">
                      <p className="font-semibold">{dataBR(p.data)}</p>
                      {p.nivel != null && <p>Nível: {metros(p.nivel)}</p>}
                      {p.previsto != null && (
                        <>
                          <p>Previsão: cerca de {metros(p.previsto)}</p>
                          <p className="text-suave">
                            Faixa: {metros(p.baixo ?? 0)} a{" "}
                            {metros(p.alto ?? 0)}
                          </p>
                        </>
                      )}
                    </div>
                  );
                }}
              />
              <Line
                dataKey="nivel"
                stroke={COR_NIVEL}
                strokeWidth={2}
                dot={false}
                connectNulls
                isAnimationActive={false}
              />
              <Line
                dataKey="previsto"
                stroke="none"
                dot={{ r: 5, fill: COR_PREVISAO, strokeWidth: 0 }}
                activeDot={{ r: 6 }}
                isAnimationActive={false}
              >
                <ErrorBar
                  dataKey="erro"
                  width={8}
                  stroke={COR_PREVISAO}
                  strokeWidth={1.5}
                  direction="y"
                />
              </Line>
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <p className="mt-2 text-sm text-suave">
          Nível é a altura da água na régua da estação, não a profundidade do
          rio. Para alertas de enchente, siga a Defesa Civil.
        </p>
      </section>

      <section
        aria-labelledby="acerta"
        className="rounded-2xl border border-borda bg-white p-6 sm:p-8"
      >
        <h2 id="acerta" className="text-2xl font-semibold">
          O modelo acerta nesta estação?
        </h2>
        <p className="mt-1 text-base text-suave">
          {(() => {
            const v = e.validacao["7"] ?? e.validacao["14"];
            return v
              ? `Para cada ano de ${v.anos[0]} a ${v.anos[1]}, o modelo foi treinado só com os anos anteriores e previu todos os dias daquele ano. Erro médio, em centímetros, comparado com três atalhos simples.`
              : "Esta estação ainda não tem anos suficientes para o teste.";
          })()}
        </p>
        <TabelaAcerto e={e} />
        <p className="mt-3 text-sm text-suave">
          &ldquo;Fica igual&rdquo;: o nível de hoje. &ldquo;Segue a
          tendência&rdquo;: continua subindo ou descendo no ritmo da última
          semana. &ldquo;Faz o que costuma&rdquo;: a variação típica desta época
          nos anos anteriores. A previsão só aparece quando o modelo erra pelo
          menos 10% menos que os dois primeiros e não erra mais que o terceiro.
          A faixa provável foi feita para acertar cerca de 9 em cada 10 vezes.
        </p>
      </section>

      {g7 && erros && (
        <section
          aria-labelledby="geral"
          className="rounded-2xl border border-borda bg-white p-6 sm:p-8"
        >
          <h2 id="geral" className="text-2xl font-semibold">
            E no Brasil todo?
          </h2>
          <p className="mt-3 text-lg">
            O modelo passou no teste em{" "}
            <strong>
              {g7.publicadas} de {g7.estacoes} estações
            </strong>{" "}
            para 7 dias
            {g14 && (
              <>
                {" "}
                e em{" "}
                <strong>
                  {g14.publicadas} de {g14.estacoes}
                </strong>{" "}
                para 14 dias
              </>
            )}
            . Funciona melhor nos rios grandes, como os da Amazônia, que sobem e
            descem devagar e seguem a época do ano. Em rios pequenos, que enchem
            de repente com uma chuva forte, nem o modelo nem os atalhos acertam
            bem.
          </p>
          <p className="mt-3 text-base text-suave">
            Na estação típica (a do meio da lista, entre todas), em 7 dias: o
            modelo erra {numero(erros.modelo)} cm; &ldquo;fica igual&rdquo;,{" "}
            {numero(erros.fica_igual)} cm; &ldquo;segue a tendência&rdquo;,{" "}
            {numero(erros.tendencia)} cm; e &ldquo;faz o que costuma&rdquo;,{" "}
            {numero(erros.epoca)} cm. Ou seja: a maior parte do acerto vem de
            saber o que o rio costuma fazer em cada época.
          </p>
        </section>
      )}
    </div>
  );
}
