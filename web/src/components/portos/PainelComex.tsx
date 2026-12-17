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
import type { BlocoComex, ComexUf, ResumoComex } from "@/lib/dados";
import { useUfPreferida } from "@/lib/estado";
import { ESTADOS } from "@/lib/estados";
import { numero } from "@/lib/formato";
import { toneladas } from "./PainelPortos";

const COR_MAR = "#0f766e";
const COR_RIO = "#2563eb";
const NOMES_UF = Object.fromEntries(ESTADOS);
const BRASIL = "BR";
const MESES = "jan fev mar abr mai jun jul ago set out nov dez".split(" ");
const mesCurto = (m: string) =>
  `${MESES[Number(m.slice(5, 7)) - 1]}/${m.slice(2, 4)}`;
const mesLongo = (m: string) =>
  `${MESES[Number(m.slice(5, 7)) - 1]}/${m.slice(0, 4)}`;

/** Dólares em texto curto: "US$ 1,2 bilhão", "US$ 850 milhões". */
export function dolares(v: number): string {
  if (v >= 2e9) return `US$ ${numero(v / 1e9, 1)} bilhões`;
  if (v >= 1e9) return `US$ ${numero(v / 1e9, 1)} bilhão`;
  if (v >= 1e6) return `US$ ${numero(v / 1e6, v >= 1e8 ? 0 : 1)} milhões`;
  if (v >= 1e3) return `US$ ${numero(v / 1e3)} mil`;
  return `US$ ${numero(v)}`;
}

const pct = (parte: number, total: number) =>
  total ? `${numero((100 * parte) / total)}%` : "—";

type Fluxo = "exp" | "imp";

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

function Grafico({
  b,
  fluxo,
  nome,
}: {
  b: BlocoComex;
  fluxo: Fluxo;
  nome: string;
}) {
  const dados = b.serie.map(([m, em, ef, im, imf]) =>
    fluxo === "exp" ? { m, mar: em, rio: ef } : { m, mar: im, rio: imf },
  );
  const temRio = dados.some((d) => d.rio > 0);
  if (dados.length < 3) return null;
  return (
    <>
      <div
        className="mt-3 h-72 w-full"
        role="img"
        aria-label={`${fluxo === "exp" ? "Exportações" : "Importações"} de ${nome} pela água, em toneladas por mês, de ${mesLongo(dados[0].m)} a ${mesLongo(dados[dados.length - 1].m)}.`}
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
                n === "rio" ? "Via fluvial" : "Via marítima",
              ]}
            />
            <Line
              type="monotone"
              dataKey="mar"
              stroke={COR_MAR}
              strokeWidth={2}
              dot={false}
              isAnimationActive={false}
            />
            {temRio && (
              <Line
                type="monotone"
                dataKey="rio"
                stroke={COR_RIO}
                strokeWidth={2}
                dot={false}
                isAnimationActive={false}
              />
            )}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <ul className="mt-2 flex flex-wrap gap-4 text-sm text-suave">
        <li className="flex items-center gap-2">
          <span
            className="inline-block h-0.5 w-4"
            style={{ background: COR_MAR }}
          />{" "}
          Via marítima
        </li>
        {temRio && (
          <li className="flex items-center gap-2">
            <span
              className="inline-block h-0.5 w-4"
              style={{ background: COR_RIO }}
            />{" "}
            Via fluvial (saída ou entrada pelo rio, na fronteira)
          </li>
        )}
      </ul>
    </>
  );
}

function Detalhe({
  b,
  nome,
  ehUf,
}: {
  b: BlocoComex;
  nome: string;
  ehUf: boolean;
}) {
  const [fluxo, setFluxo] = useState<Fluxo>("exp");
  const v = b.por_via;
  const total =
    v.maritima[fluxo].usd + v.fluvial[fluxo].usd + v.outras[fluxo].usd;
  const verbo = fluxo === "exp" ? "exportou" : "importou";
  const alf = b.alfandegas.filter(
    (a) => a[`${fluxo}_t`] > 0 || a[`${fluxo}_usd`] > 0,
  );

  return (
    <>
      <div
        className="mt-5 flex flex-wrap gap-2"
        role="group"
        aria-label="Exportação ou importação"
      >
        {(["exp", "imp"] as Fluxo[]).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFluxo(f)}
            aria-pressed={fluxo === f}
            className={`rounded-lg border px-3 py-2 text-base ${
              fluxo === f
                ? "border-marca-700 bg-marca-700 text-white"
                : "border-borda bg-white"
            }`}
          >
            {f === "exp" ? "Exportações" : "Importações"}
          </button>
        ))}
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Cartao
          titulo={`Pela água, ${mesLongo(b.de)} a ${mesLongo(b.ate)}`}
          valor={dolares(b.agua[fluxo].usd)}
          detalhe={
            <p>
              {toneladas(b.agua[fluxo].t)}; {pct(b.agua[fluxo].usd, total)} do
              valor que {ehUf ? `${nome} ${verbo}` : `o Brasil ${verbo}`}
            </p>
          }
        />
        <Cartao
          titulo="Via fluvial"
          valor={dolares(v.fluvial[fluxo].usd)}
          detalhe={
            <p>
              {toneladas(v.fluvial[fluxo].t)}: mercadoria que cruzou a fronteira
              pelo rio
            </p>
          }
        />
        <Cartao
          titulo="Outras vias (avião, estrada, trem, dutos)"
          valor={dolares(v.outras[fluxo].usd)}
          detalhe={<p>{pct(v.outras[fluxo].usd, total)} do valor</p>}
        />
      </div>

      <div className="mt-8">
        <h3 className="text-xl font-semibold">Pela água, a cada mês</h3>
        <p className="mt-1 text-sm text-suave">
          Toneladas por mês, desde {mesLongo(b.serie[0]?.[0] ?? b.de)}.
        </p>
        <Grafico key={fluxo} b={b} fluxo={fluxo} nome={nome} />
      </div>

      <div className="mt-8">
        <h3 className="text-xl font-semibold">
          Por quais alfândegas {fluxo === "exp" ? "saiu" : "entrou"}
        </h3>
        <p className="mt-1 text-sm text-suave">
          Via marítima e fluvial, de {mesLongo(b.de)} a {mesLongo(b.ate)}, em
          ordem alfabética.
          {ehUf &&
            " A alfândega pode ficar em outro estado: é onde a mercadoria passou pela Receita Federal."}
        </p>
        {alf.length ? (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[32rem] text-left text-base">
              <thead>
                <tr className="border-b border-borda text-sm text-suave">
                  <th scope="col" className="py-2 pr-3 font-medium">
                    Alfândega
                  </th>
                  <th scope="col" className="py-2 pr-3 text-right font-medium">
                    Valor
                  </th>
                  <th scope="col" className="py-2 pr-3 text-right font-medium">
                    Peso
                  </th>
                  <th scope="col" className="py-2 text-right font-medium">
                    Via fluvial
                  </th>
                </tr>
              </thead>
              <tbody>
                {alf.map((a) => (
                  <tr key={a.urf} className="border-b border-borda">
                    <td className="py-2 pr-3">{a.nome}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">
                      {dolares(a[`${fluxo}_usd`])}
                    </td>
                    <td className="py-2 pr-3 text-right tabular-nums">
                      {a[`${fluxo}_t`]
                        ? toneladas(a[`${fluxo}_t`])
                        : "menos de 1 t"}
                    </td>
                    <td className="py-2 text-right tabular-nums">
                      {a.fluvial_pct == null
                        ? "—"
                        : `${numero(a.fluvial_pct)}%`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-sm text-suave">
              A coluna “via fluvial” junta exportação e importação daquela
              alfândega.
            </p>
          </div>
        ) : (
          <p className="mt-3 text-base">
            Nada {fluxo === "exp" ? "saiu" : "entrou"} pela água no período.
          </p>
        )}
      </div>
    </>
  );
}

export function PainelComex({ resumo }: { resumo: ResumoComex }) {
  const ufs = ESTADOS.filter(([s]) => resumo.ufs[s]);
  const [uf, setUf] = useState(resumo.ufs.RO ? "RO" : BRASIL);
  const [dadosUf, setDadosUf] = useState<ComexUf | null>(null);
  const salvar = useUfPreferida((u) => {
    if (u && resumo.ufs[u]) setUf(u);
  });

  useEffect(() => {
    if (uf === BRASIL) return;
    let ativo = true;
    fetch(`/dados/comex/uf/${uf}.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: ComexUf | null) => {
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
      aria-labelledby="comex"
      className="mt-6 rounded-2xl border border-borda bg-white p-6 sm:p-8"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-3xl">
          <h2 id="comex" className="text-2xl font-semibold">
            Comércio com outros países pela água
            {uf === BRASIL ? " no Brasil" : `: produtos de ${nome}`}
          </h2>
          <p className="mt-2 text-base text-suave">
            Só exportação e importação. Não inclui a carga que vai de um porto a
            outro do Brasil, pela costa ou pelos rios.
            {uf !== BRASIL &&
              ` Mostra o que foi produzido em ${nome} e vendido para fora (ou comprado de fora para ${nome}), por onde quer que tenha saído ou entrado.`}
          </p>
        </div>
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
        <Detalhe key={uf} b={b} nome={nome} ehUf={uf !== BRASIL} />
      ) : (
        <p className="mt-5 text-base text-suave">Carregando…</p>
      )}
    </section>
  );
}
