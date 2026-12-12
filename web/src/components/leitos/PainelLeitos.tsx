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
import type {
  BlocoLeitos,
  LeitosUf,
  ResumoLeitos,
  SerieLeitos,
} from "@/lib/dados";
import { useUfPreferida } from "@/lib/estado";
import { ESTADOS } from "@/lib/estados";
import { numero } from "@/lib/formato";

const COR_TOTAL = "#0f766e";
const COR_SUS = "#2563eb";
const NOMES_UF = Object.fromEntries(ESTADOS);
const BRASIL = "BR";
const ESTADO = "";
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
const pct = (parte: number, total: number) =>
  total ? `${numero((100 * parte) / total)}%` : "—";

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
      <p className="mt-1 text-3xl font-bold tabular-nums text-marca-800">
        {valor}
      </p>
      {detalhe && <div className="mt-1 space-y-1 text-sm">{detalhe}</div>}
    </div>
  );
}

function Resumo({
  b,
  br,
  nome,
}: {
  b: BlocoLeitos;
  br: BlocoLeitos;
  nome: string;
}) {
  const ehBrasil = b === br;
  return (
    <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <Cartao
        titulo="Leitos de internação"
        valor={numero(b.leitos)}
        detalhe={
          <>
            <p>
              {b.por_mil != null
                ? `${numero(b.por_mil, 2)} por mil moradores`
                : ""}
            </p>
            {!ehBrasil && (
              <p className="text-suave">
                Brasil: {numero(br.por_mil, 2)} por mil
              </p>
            )}
          </>
        }
      />
      <Cartao
        titulo="Leitos de UTI"
        valor={numero(b.uti)}
        detalhe={
          <>
            <p>
              {b.uti_por_10mil != null
                ? `${numero(b.uti_por_10mil, 2)} por 10 mil moradores`
                : ""}
            </p>
            {!ehBrasil && (
              <p className="text-suave">
                Brasil: {numero(br.uti_por_10mil, 2)} por 10 mil
              </p>
            )}
          </>
        }
      />
      <Cartao
        titulo="Do SUS"
        valor={pct(b.leitos_sus, b.leitos)}
        detalhe={
          <p>
            dos leitos de internação ({numero(b.leitos_sus)}) e{" "}
            {pct(b.uti_sus, b.uti)} dos de UTI ({numero(b.uti_sus)})
          </p>
        }
      />
      {b.uti > 0 && (
        <div className="min-w-0 rounded-xl border border-borda p-4 sm:col-span-2 lg:col-span-3">
          <p className="text-sm text-suave">Leitos de UTI por tipo</p>
          <ul className="mt-2 flex flex-wrap gap-x-8 gap-y-2 text-base">
            <li>
              <strong className="tabular-nums">{numero(b.uti_adulto)}</strong>{" "}
              para adultos
            </li>
            <li>
              <strong className="tabular-nums">
                {numero(b.uti_pediatrico)}
              </strong>{" "}
              para crianças
            </li>
            <li>
              <strong className="tabular-nums">{numero(b.uti_neonatal)}</strong>{" "}
              para recém-nascidos
            </li>
            {b.uti - b.uti_adulto - b.uti_pediatrico - b.uti_neonatal > 0 && (
              <li>
                <strong className="tabular-nums">
                  {numero(
                    b.uti - b.uti_adulto - b.uti_pediatrico - b.uti_neonatal,
                  )}
                </strong>{" "}
                coronarianas e para queimados
              </li>
            )}
          </ul>
        </div>
      )}
      {!b.leitos && !b.uti && (
        <p className="text-base">Nenhum leito cadastrado em {nome}.</p>
      )}
    </div>
  );
}

function Grafico({
  serie,
  i,
  titulo,
  nome,
}: {
  serie: SerieLeitos;
  i: 1 | 3;
  titulo: string;
  nome: string;
}) {
  const dados = serie.map((s) => ({ m: s[0], total: s[i], sus: s[i + 1] }));
  if (dados.length < 3) return null;
  return (
    <div className="min-w-0">
      <h3 className="text-xl font-semibold">{titulo}</h3>
      <div
        className="mt-3 h-64 w-full"
        role="img"
        aria-label={`${titulo} em ${nome}, de ${mesLongo(dados[0].m)} a ${mesLongo(dados[dados.length - 1].m)}.`}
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
              tickFormatter={(v: number) => numero(v)}
              domain={[0, "auto"]}
            />
            <Tooltip
              labelFormatter={(m) => mesLongo(String(m))}
              formatter={(v, n) => [
                numero(Number(v)),
                n === "sus" ? "Do SUS" : "Todos",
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
            <Line
              type="monotone"
              dataKey="sus"
              stroke={COR_SUS}
              strokeWidth={2}
              dot={false}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function Hospitais({ m }: { m: LeitosUf["municipios"][number] }) {
  if (!m.hospitais.length) return null;
  return (
    <div className="mt-8">
      <h3 className="text-xl font-semibold">Hospitais com mais leitos</h3>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[34rem] text-left text-base">
          <thead>
            <tr className="border-b border-borda text-sm text-suave">
              <th scope="col" className="py-2 pr-3 font-medium">
                Hospital
              </th>
              <th scope="col" className="py-2 pr-3 text-right font-medium">
                Internação
              </th>
              <th scope="col" className="py-2 pr-3 text-right font-medium">
                UTI
              </th>
              <th scope="col" className="py-2 text-right font-medium">
                Do SUS
              </th>
            </tr>
          </thead>
          <tbody>
            {m.hospitais.map(([nome, leitos, sus, uti, utiSus, tipo]) => (
              <tr key={nome} className="border-b border-borda align-top">
                <td className="py-2 pr-3">
                  {nome}
                  {tipo && (
                    <span className="block text-sm text-suave">{tipo}</span>
                  )}
                </td>
                <td className="py-2 pr-3 text-right tabular-nums">
                  {numero(leitos)}
                </td>
                <td className="py-2 pr-3 text-right tabular-nums">
                  {numero(uti)}
                </td>
                <td className="py-2 text-right tabular-nums">
                  {pct(sus + utiSus, leitos + uti)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function PainelLeitos({ resumo }: { resumo: ResumoLeitos }) {
  const ufs = ESTADOS.filter(([s]) => resumo.ufs[s]);
  const [uf, setUf] = useState(resumo.ufs.RO ? "RO" : BRASIL);
  const [escolha, setEscolha] = useState(ESTADO);
  const [dadosUf, setDadosUf] = useState<LeitosUf | null>(null);
  const salvar = useUfPreferida((u) => {
    if (u && resumo.ufs[u]) setUf(u);
  });

  useEffect(() => {
    if (uf === BRASIL) return;
    let ativo = true;
    fetch(`/dados/leitos/uf/${uf}.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: LeitosUf | null) => {
        if (ativo) setDadosUf(d);
      })
      .catch(() => {});
    return () => {
      ativo = false;
    };
  }, [uf]);

  const municipios = useMemo(
    () => (dadosUf?.uf === uf ? dadosUf.municipios : []),
    [dadosUf, uf],
  );
  const municipio =
    uf === BRASIL || escolha === ESTADO
      ? null
      : municipios.find((m) => m.codigo === escolha);
  const bloco = uf === BRASIL ? resumo.brasil : resumo.ufs[uf];
  const b = municipio ?? bloco;
  const nomeUf = uf === BRASIL ? "Brasil" : (NOMES_UF[uf] ?? uf);
  const nome = municipio?.nome ?? nomeUf;

  return (
    <section
      aria-labelledby="lugar"
      className="rounded-2xl border border-borda bg-white p-6 sm:p-8"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h2 id="lugar" className="text-2xl font-semibold">
          Leitos {uf === BRASIL ? "no Brasil" : `em ${nome}`}
        </h2>
        <div className="flex w-full flex-wrap gap-3 sm:w-auto">
          <label className="flex w-full flex-col text-sm font-medium text-suave sm:w-auto">
            Estado
            <select
              value={uf}
              onChange={(e) => {
                setUf(e.target.value);
                setEscolha(ESTADO);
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
          {uf !== BRASIL && (
            <label className="flex w-full flex-col text-sm font-medium text-suave sm:w-auto">
              Município
              <select
                value={escolha}
                onChange={(e) => setEscolha(e.target.value)}
                className="mt-1 w-full rounded-lg border border-borda bg-white px-3 py-2 text-base text-texto sm:w-auto"
              >
                <option value={ESTADO}>Todo o estado</option>
                {municipios.map((m) => (
                  <option key={m.codigo} value={m.codigo}>
                    {m.nome}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      </div>
      <p className="mt-2 text-sm text-suave">
        Cadastro de {mesLongo(resumo.ref)}.
        {uf !== BRASIL &&
          " Municípios sem hospital com leito cadastrado não aparecem na lista."}
      </p>

      {b && <Resumo b={b} br={resumo.brasil} nome={nome} />}

      {municipio ? (
        <Hospitais m={municipio} />
      ) : (
        bloco && (
          <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-2">
            <Grafico
              serie={bloco.serie}
              i={1}
              titulo="Leitos de internação a cada mês"
              nome={nomeUf}
            />
            <Grafico
              serie={bloco.serie}
              i={3}
              titulo="Leitos de UTI a cada mês"
              nome={nomeUf}
            />
            <ul className="flex flex-wrap gap-4 text-sm text-suave lg:col-span-2">
              <li className="flex items-center gap-2">
                <span
                  className="inline-block h-0.5 w-4"
                  style={{ background: COR_TOTAL }}
                />{" "}
                Todos
              </li>
              <li className="flex items-center gap-2">
                <span
                  className="inline-block h-0.5 w-4"
                  style={{ background: COR_SUS }}
                />{" "}
                Do SUS
              </li>
            </ul>
          </div>
        )
      )}
    </section>
  );
}
