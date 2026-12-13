"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type {
  BlocoSolar,
  MunicipioSolar,
  ResumoSolar,
  SolarUf,
} from "@/lib/dados";
import { useUfPreferida } from "@/lib/estado";
import { ESTADOS } from "@/lib/estados";
import { numero } from "@/lib/formato";

const COR = "#0f766e";
const NOMES_UF = Object.fromEntries(ESTADOS);
const BRASIL = "BR";
const ESTADO = "";
const CLASSES: [string, string][] = [
  ["residencial", "Casas"],
  ["comercial", "Comércio e serviços"],
  ["rural", "Propriedades rurais"],
  ["industrial", "Indústrias"],
  ["outros", "Órgãos públicos e outros"],
];
const MESES = "jan fev mar abr mai jun jul ago set out nov dez".split(" ");
const mesLongo = (m: string) =>
  `${MESES[Number(m.slice(5, 7)) - 1]}/${m.slice(0, 4)}`;

function Cartao({
  rotulo,
  valor,
  detalhe,
}: {
  rotulo: string;
  valor: string;
  detalhe?: string;
}) {
  return (
    <div className="min-w-0 rounded-xl border border-borda p-4">
      <p className="text-sm text-suave">{rotulo}</p>
      <p className="mt-1 text-3xl font-bold tabular-nums text-marca-800">
        {valor}
      </p>
      {detalhe && <p className="mt-1 text-sm text-suave">{detalhe}</p>}
    </div>
  );
}

function PorAno({ serie, nome }: { serie: [number, number][]; nome: string }) {
  if (serie.length < 3) return null;
  const dados = serie.map(([a, n]) => ({ a: String(a), n }));
  return (
    <div className="min-w-0">
      <h3 className="text-xl font-semibold">Sistemas novos por ano</h3>
      <div
        className="mt-3 h-64 w-full"
        role="img"
        aria-label={`Sistemas solares novos por ano em ${nome}: ${dados.map((d) => `${d.a}, ${numero(d.n)}`).join("; ")}.`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={dados}
            margin={{ top: 8, right: 16, bottom: 4, left: 0 }}
          >
            <CartesianGrid stroke="#e2e8f0" vertical={false} />
            <XAxis dataKey="a" tick={{ fill: "#334155", fontSize: 13 }} />
            <YAxis
              width={64}
              allowDecimals={false}
              tickFormatter={(v) => numero(Number(v))}
              tick={{ fill: "#334155", fontSize: 13 }}
            />
            <Tooltip formatter={(v) => [numero(Number(v)), "Sistemas"]} />
            <Bar
              dataKey="n"
              fill={COR}
              radius={[4, 4, 0, 0]}
              isAnimationActive={false}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function Classes({ b }: { b: BlocoSolar }) {
  return (
    <div className="min-w-0">
      <h3 className="text-xl font-semibold">Onde estão os painéis</h3>
      <ul className="mt-2 divide-y divide-borda">
        {CLASSES.filter(([c]) => b.classes[c]).map(([c, nome]) => {
          const [n, mw] = b.classes[c];
          const pct = (100 * n) / b.sistemas;
          return (
            <li key={c} className="py-3">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-base">{nome}</span>
                <span className="shrink-0 text-base font-semibold tabular-nums text-marca-800">
                  {numero(pct, 1)}%
                </span>
              </div>
              <div
                className="mt-1 h-2.5 w-full overflow-hidden rounded-full bg-slate-100"
                aria-hidden="true"
              >
                <div
                  className="h-full rounded-full bg-marca-700"
                  style={{ width: `${pct}%` }}
                />
              </div>
              <p className="mt-1 text-sm text-suave">
                {numero(n)} sistemas · {numero(mw, 1)} MW
              </p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Municipio({ m, nomeUf }: { m: MunicipioSolar; nomeUf: string }) {
  return (
    <>
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Cartao
          rotulo="Sistemas de energia solar"
          valor={numero(m.sistemas)}
          detalhe={
            m.por_mil != null
              ? `${numero(m.por_mil, 1)} por mil moradores`
              : undefined
          }
        />
        <Cartao
          rotulo="Potência instalada"
          valor={`${numero(m.kw / 1000, 1)} MW`}
        />
        <Cartao
          rotulo="Em casas"
          valor={numero(m.residencial)}
          detalhe={`${numero((100 * m.residencial) / Math.max(1, m.sistemas))}% dos sistemas`}
        />
        <Cartao
          rotulo="Novos nos últimos 12 meses"
          valor={numero(m.ultimos12)}
        />
      </div>
      <div className="mt-8">
        <PorAno serie={m.por_ano} nome={`${m.nome} (${nomeUf})`} />
      </div>
    </>
  );
}

export function PainelSolar({ resumo }: { resumo: ResumoSolar }) {
  const ufs = ESTADOS.filter(([s]) => resumo.ufs[s]);
  const [uf, setUf] = useState(resumo.ufs.RO ? "RO" : BRASIL);
  const [dados, setDados] = useState<SolarUf | null>(null);
  const [codigo, setCodigo] = useState(ESTADO);
  const salvar = useUfPreferida((u) => {
    if (u && resumo.ufs[u]) setUf(u);
  });

  useEffect(() => {
    if (uf === BRASIL) return;
    let ativo = true;
    fetch(`/dados/solar/uf/${uf}.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: SolarUf | null) => {
        if (ativo && d) setDados(d);
      })
      .catch(() => {});
    return () => {
      ativo = false;
    };
  }, [uf]);

  const municipios = useMemo(
    () => (dados && dados.uf === uf ? dados.municipios : []),
    [dados, uf],
  );
  const top = useMemo(
    () => [...municipios].sort((a, b) => b.sistemas - a.sistemas).slice(0, 8),
    [municipios],
  );
  const m = municipios.find((x) => x.codigo === codigo);
  const nomeUf = uf === BRASIL ? "Brasil" : (NOMES_UF[uf] ?? uf);
  const b = uf === BRASIL ? resumo.brasil : resumo.ufs[uf];
  if (!b) return null;

  return (
    <section
      aria-labelledby="solar"
      className="rounded-2xl border border-borda bg-white p-6 sm:p-8"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h2 id="solar" className="text-2xl font-semibold">
          {m ? `Em ${m.nome}` : uf === BRASIL ? "No Brasil" : `Em ${nomeUf}`}
        </h2>
        <div className="flex w-full flex-wrap gap-3 sm:w-auto">
          <label className="flex w-full flex-col text-sm font-medium text-suave sm:w-auto">
            Estado
            <select
              value={uf}
              onChange={(e) => {
                setUf(e.target.value);
                setCodigo(ESTADO);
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
          {uf !== BRASIL && municipios.length > 0 && (
            <label className="flex w-full flex-col text-sm font-medium text-suave sm:w-auto">
              Município
              <select
                value={codigo}
                onChange={(e) => setCodigo(e.target.value)}
                className="mt-1 w-full rounded-lg border border-borda bg-white px-3 py-2 text-base text-texto sm:w-auto"
              >
                <option value={ESTADO}>Todo o estado</option>
                {municipios.map((x) => (
                  <option key={x.codigo} value={x.codigo}>
                    {x.nome}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      </div>
      <p className="mt-2 max-w-3xl text-sm text-suave">
        Sistemas registrados nas distribuidoras de energia até{" "}
        {resumo.ref.split("-").reverse().join("/")}. &quot;Últimos 12
        meses&quot;: de {mesLongo(resumo.ultimos12_de)} a{" "}
        {mesLongo(resumo.ultimos12_ate)}.
      </p>

      {m ? (
        <Municipio m={m} nomeUf={nomeUf} />
      ) : (
        <>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Cartao
              rotulo="Sistemas de energia solar"
              valor={numero(b.sistemas)}
              detalhe={
                b.por_mil != null
                  ? `${numero(b.por_mil, 1)} por mil moradores${uf !== BRASIL && resumo.brasil.por_mil != null ? ` (Brasil: ${numero(resumo.brasil.por_mil, 1)})` : ""}`
                  : undefined
              }
            />
            <Cartao
              rotulo="Potência instalada"
              valor={`${numero(b.mw >= 1000 ? b.mw / 1000 : b.mw, 1)} ${b.mw >= 1000 ? "GW" : "MW"}`}
              detalhe={
                b.kw_medio != null
                  ? `${numero(b.kw_medio, 1)} kW por sistema, em média`
                  : undefined
              }
            />
            <Cartao
              rotulo="Contas de luz que recebem os créditos"
              valor={numero(b.ucs)}
              detalhe="Casas e empresas que abatem a energia gerada"
            />
            <Cartao
              rotulo="Novos nos últimos 12 meses"
              valor={numero(b.ultimos12)}
            />
          </div>
          <div className="mt-8 grid gap-8 lg:grid-cols-2">
            <PorAno serie={b.por_ano.map(([a, n]) => [a, n])} nome={nomeUf} />
            <Classes b={b} />
          </div>
          {top.length > 0 && (
            <div className="mt-8">
              <h3 className="text-xl font-semibold">
                Cidades de {nomeUf} com mais sistemas
              </h3>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[26rem] text-left text-base">
                  <caption className="sr-only">
                    Municípios com mais sistemas de energia solar
                  </caption>
                  <thead>
                    <tr className="border-b border-borda text-sm text-suave">
                      <th scope="col" className="py-2 pr-3 font-medium">
                        Município
                      </th>
                      <th
                        scope="col"
                        className="py-2 pr-3 text-right font-medium"
                      >
                        Sistemas
                      </th>
                      <th scope="col" className="py-2 text-right font-medium">
                        Por mil moradores
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {top.map((x) => (
                      <tr key={x.codigo} className="border-b border-borda">
                        <td className="py-2 pr-3">{x.nome}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">
                          {numero(x.sistemas)}
                        </td>
                        <td className="py-2 text-right tabular-nums">
                          {x.por_mil != null ? numero(x.por_mil, 1) : "–"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
