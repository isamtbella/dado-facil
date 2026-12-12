"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { BlocoPortos, PortosUf, ResumoPortos } from "@/lib/dados";
import { useUfPreferida } from "@/lib/estado";
import { ESTADOS } from "@/lib/estados";
import { numero } from "@/lib/formato";

const COR_TOTAL = "#0f766e";
const COR_RIOS = "#2563eb";
const NOMES_UF = Object.fromEntries(ESTADOS);
const BRASIL = "BR";
const TODOS = "";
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

const mesCurto = (m: string) =>
  `${MESES[Number(m.slice(5, 7)) - 1]}/${m.slice(2, 4)}`;
const mesLongo = (m: string) =>
  `${MESES[Number(m.slice(5, 7)) - 1]}/${m.slice(0, 4)}`;

/** Toneladas em texto curto: "2,4 milhões de t", "850 mil t". */
export function toneladas(t: number): string {
  if (t >= 1e6) return `${numero(t / 1e6, t >= 1e8 ? 0 : 1)} milhões de t`;
  if (t >= 1e3) return `${numero(t / 1e3)} mil t`;
  return `${numero(t)} t`;
}

const pct = (parte: number, total: number) =>
  total ? `${numero((100 * parte) / total)}%` : "—";

function Variacao({
  atual,
  anterior,
}: {
  atual: number;
  anterior: number | null;
}) {
  if (!anterior) return null;
  const v = (100 * atual) / anterior - 100;
  return (
    <p>
      <span className="font-semibold">
        {v > 0 ? "▲ +" : v < 0 ? "▼ −" : ""}
        {numero(Math.abs(v), 1)}%
      </span>{" "}
      contra os 12 meses anteriores
    </p>
  );
}

function Cartao({
  titulo,
  valor,
  detalhe,
}: {
  titulo: string;
  valor: string;
  detalhe?: React.ReactNode;
}) {
  return (
    <div className="min-w-0 rounded-xl border border-borda p-4">
      <p className="text-sm text-suave">{titulo}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums text-marca-800 sm:text-3xl">
        {valor}
      </p>
      {detalhe && <div className="mt-1 space-y-1 text-sm">{detalhe}</div>}
    </div>
  );
}

function Barras({
  titulo,
  itens,
  total,
}: {
  titulo: string;
  itens: [string, number][];
  total: number;
}) {
  const maior = Math.max(...itens.map(([, v]) => v), 1);
  return (
    <div className="min-w-0">
      <h3 className="text-xl font-semibold">{titulo}</h3>
      <ul className="mt-3 space-y-3">
        {itens.map(([nome, v]) => (
          <li key={nome}>
            <div className="flex flex-col text-base sm:flex-row sm:justify-between sm:gap-3">
              <span className="min-w-0">{nome}</span>
              <span className="tabular-nums text-suave sm:shrink-0">
                {toneladas(v)} · {pct(v, total)}
              </span>
            </div>
            <div className="mt-1 h-2 rounded-full bg-slate-100">
              <div
                className="h-2 rounded-full"
                style={{
                  width: `${Math.max(2, (100 * v) / maior)}%`,
                  background: COR_TOTAL,
                }}
              />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Grafico({
  serie,
  nome,
  comRios,
}: {
  serie: [string, number, number?][];
  nome: string;
  comRios: boolean;
}) {
  const dados = serie.map(([m, total, rios]) => ({ m, total, rios }));
  if (dados.length < 3) return null;
  return (
    <>
      <div
        className="mt-3 h-72 w-full"
        role="img"
        aria-label={`Carga movimentada por mês em ${nome}, de ${mesLongo(dados[0].m)} a ${mesLongo(dados[dados.length - 1].m)}.`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={dados}
            margin={{ top: 8, right: 16, bottom: 4, left: 8 }}
          >
            <CartesianGrid stroke="#e2e8f0" vertical={false} />
            <XAxis
              dataKey="m"
              tickFormatter={mesCurto}
              minTickGap={28}
              tick={{ fill: "#334155", fontSize: 13 }}
            />
            <YAxis
              width={64}
              tick={{ fill: "#334155", fontSize: 13 }}
              tickFormatter={(v: number) =>
                v >= 1e6 ? `${numero(v / 1e6, 1)} mi` : `${numero(v / 1e3)} mil`
              }
              domain={[0, "auto"]}
            />
            <Tooltip
              labelFormatter={(m) => mesLongo(String(m))}
              formatter={(v, n) => [
                toneladas(Number(v)),
                n === "rios" ? "Pelos rios" : "Total",
              ]}
            />
            <Line
              type="monotone"
              dataKey="total"
              stroke={COR_TOTAL}
              strokeWidth={2}
              dot={false}
              isAnimationActive={false}
            />
            {comRios && (
              <Line
                type="monotone"
                dataKey="rios"
                stroke={COR_RIOS}
                strokeWidth={2}
                dot={false}
                isAnimationActive={false}
              />
            )}
          </LineChart>
        </ResponsiveContainer>
      </div>
      {comRios && (
        <ul className="mt-2 flex flex-wrap gap-4 text-sm text-suave">
          <li className="flex items-center gap-2">
            <span
              className="inline-block h-0.5 w-4"
              style={{ background: COR_TOTAL }}
            />{" "}
            Toda a carga
          </li>
          <li className="flex items-center gap-2">
            <span
              className="inline-block h-0.5 w-4"
              style={{ background: COR_RIOS }}
            />{" "}
            Pelos rios (navegação interior)
          </li>
        </ul>
      )}
    </>
  );
}

function Detalhe({ b, nome }: { b: BlocoPortos; nome: string }) {
  const [porto, setPorto] = useState(TODOS);
  const p = b.portos.find((x) => x.nome === porto);
  const nav = b.navegacao;
  const tiposNav: [string, number][] = (
    [
      ["Pelos rios (navegação interior)", nav.interior],
      ["Pela costa do Brasil (cabotagem)", nav.cabotagem],
      ["De e para outros países (longo curso)", nav.longo_curso],
      ["Apoio marítimo, portuário e outros", nav.outros],
    ] as [string, number][]
  ).filter(([, v]) => v > 0);

  return (
    <>
      <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Cartao
          titulo={`Carga nos portos, ${mesLongo(b.de)} a ${mesLongo(b.ate)}`}
          valor={toneladas(b.total)}
          detalhe={<Variacao atual={b.total} anterior={b.anterior} />}
        />
        <Cartao
          titulo="Pelos rios (navegação interior)"
          valor={toneladas(nav.interior)}
          detalhe={<p>{pct(nav.interior, b.total)} de toda a carga</p>}
        />
        <Cartao
          titulo="Carga embarcada"
          valor={pct(b.embarque, b.total)}
          detalhe={
            <p>
              {toneladas(b.embarque)} embarcadas e {toneladas(b.desembarque)}{" "}
              desembarcadas
            </p>
          }
        />
      </div>

      <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-2">
        <Barras
          titulo="O que passa pelos portos"
          itens={b.mercadorias}
          total={b.total}
        />
        <Barras
          titulo="Por tipo de navegação"
          itens={tiposNav}
          total={b.total}
        />
      </div>

      <div className="mt-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h3 className="text-xl font-semibold">Carga a cada mês</h3>
          <label className="flex w-full flex-col text-sm font-medium text-suave sm:w-auto">
            Porto ou terminal
            <select
              value={porto}
              onChange={(e) => setPorto(e.target.value)}
              className="mt-1 w-full rounded-lg border border-borda bg-white px-3 py-2 text-base text-texto sm:w-auto"
            >
              <option value={TODOS}>Todos ({nome})</option>
              {b.portos.map((x) => (
                <option key={x.nome} value={x.nome}>
                  {x.nome}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="mt-1 text-sm text-suave">
          Toneladas por mês, desde{" "}
          {mesLongo((p?.serie ?? b.serie)[0]?.[0] ?? b.de)}.
          {p ? "" : " A carga pelos rios sobe e desce com a cheia e a seca."}
        </p>
        <Grafico
          key={porto}
          serie={p ? p.serie : b.serie}
          nome={p?.nome ?? nome}
          comRios={!p}
        />
      </div>

      <div className="mt-8">
        <h3 className="text-xl font-semibold">Maiores portos e terminais</h3>
        <p className="mt-1 text-sm text-suave">
          Carga movimentada de {mesLongo(b.de)} a {mesLongo(b.ate)}.
        </p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[36rem] text-left text-base">
            <thead>
              <tr className="border-b border-borda text-sm text-suave">
                <th scope="col" className="py-2 pr-3 font-medium">
                  Porto ou terminal
                </th>
                <th scope="col" className="py-2 pr-3 text-right font-medium">
                  Carga
                </th>
                <th scope="col" className="py-2 pr-3 text-right font-medium">
                  Pelos rios
                </th>
                <th scope="col" className="py-2 font-medium">
                  Principais cargas
                </th>
              </tr>
            </thead>
            <tbody>
              {b.portos.map((x) => (
                <tr key={x.nome} className="border-b border-borda align-top">
                  <td className="py-2 pr-3">
                    {x.nome}
                    {x.municipio && (
                      <span className="block text-sm text-suave">
                        {x.municipio}
                      </span>
                    )}
                  </td>
                  <td className="py-2 pr-3 text-right tabular-nums">
                    {toneladas(x.total)}
                  </td>
                  <td className="py-2 pr-3 text-right tabular-nums">
                    {pct(x.interior, x.total)}
                  </td>
                  <td className="py-2 text-sm">
                    {x.mercadorias.map(([n]) => n).join(", ")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

export function PainelPortos({ resumo }: { resumo: ResumoPortos }) {
  const ufs = ESTADOS.filter(([s]) => resumo.ufs[s]);
  const [uf, setUf] = useState(resumo.ufs.RO ? "RO" : BRASIL);
  const [dadosUf, setDadosUf] = useState<PortosUf | null>(null);
  const salvar = useUfPreferida((u) => {
    if (u && resumo.ufs[u]) setUf(u);
  });

  useEffect(() => {
    if (uf === BRASIL) return;
    let ativo = true;
    fetch(`/dados/portos/uf/${uf}.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: PortosUf | null) => {
        if (ativo) setDadosUf(d);
      })
      .catch(() => {});
    return () => {
      ativo = false;
    };
  }, [uf]);

  const b = useMemo(
    () => (uf === BRASIL ? resumo.brasil : dadosUf?.uf === uf ? dadosUf : null),
    [uf, resumo, dadosUf],
  );
  const nome = uf === BRASIL ? "Brasil" : (NOMES_UF[uf] ?? uf);

  return (
    <section
      aria-labelledby="estado"
      className="rounded-2xl border border-borda bg-white p-6 sm:p-8"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h2 id="estado" className="text-2xl font-semibold">
          Portos {uf === BRASIL ? "do Brasil" : `em ${nome}`}
        </h2>
        <label className="flex w-full flex-col text-sm font-medium text-suave sm:w-auto">
          Estado
          <select
            value={uf}
            onChange={(e) => {
              setUf(e.target.value);
              if (e.target.value !== BRASIL) salvar(e.target.value);
            }}
            className="mt-1 w-full rounded-lg border border-borda bg-white px-3 py-2 text-base text-texto sm:w-auto"
          >
            <option value={BRASIL}>Brasil</option>
            {ufs.map(([s, n]) => (
              <option key={s} value={s}>
                {n}
              </option>
            ))}
          </select>
        </label>
      </div>
      {b ? (
        <Detalhe key={uf} b={b} nome={nome} />
      ) : (
        <p className="mt-5 text-base text-suave">Carregando…</p>
      )}
      {uf !== BRASIL && (
        <p className="mt-6 text-sm text-suave">
          Estados sem portos ou terminais com movimento de carga declarado à
          ANTAQ não aparecem na lista.
        </p>
      )}
    </section>
  );
}
