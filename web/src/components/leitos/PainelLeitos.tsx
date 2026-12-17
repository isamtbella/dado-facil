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
  MunicipioLeitos,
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

// Referência histórica do Ministério da Saúde (Portaria GM/MS 1.101/2002, hoje revogada):
// 2,5 a 3 leitos de internação por mil moradores. A regra atual (Parâmetros SUS) calcula a
// necessidade de cada lugar pelas internações esperadas, por isso aqui é só uma régua de comparação.
// UTI: 4% a 10% dos leitos, ou 1 a 3 por 10 mil moradores (mesma portaria; ainda usada pela AMIB).
const REF_MIN = 2.5;
const REF_MAX = 3;
const REF_UTI_MIN = 1;
const REF_UTI_MAX = 3;

function frenteReferencia(
  valor: number | null | undefined,
  min = REF_MIN,
  max = REF_MAX,
): string {
  if (valor == null) return "";
  if (valor < min) return "abaixo da referência";
  if (valor > max) return "acima da referência";
  return "dentro da referência";
}

function Resumo({
  b,
  br,
  nome,
}: {
  b: BlocoLeitos | MunicipioLeitos;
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
            {b.por_mil != null && (
              <p className="text-suave">
                Referência do Ministério da Saúde: 2,5 a 3 por mil (
                {frenteReferencia(b.por_mil)})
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
            {b.uti_por_10mil != null && (
              <p className="text-suave">
                Referência: 1 a 3 por 10 mil (
                {frenteReferencia(b.uti_por_10mil, REF_UTI_MIN, REF_UTI_MAX)})
              </p>
            )}
          </>
        }
      />
      <Cartao
        titulo="Do SUS"
        valor={pct(b.leitos_sus, b.leitos)}
        detalhe={
          <>
            <p>
              dos leitos de internação ({numero(b.leitos_sus)}) e{" "}
              {pct(b.uti_sus, b.uti)} dos de UTI ({numero(b.uti_sus)})
            </p>
            {b.sus_por_mil != null && (
              <p className="text-suave">
                {numero(b.sus_por_mil, 2)} leitos do SUS por mil moradores (
                {frenteReferencia(b.sus_por_mil)})
              </p>
            )}
            {b.uti_sus_por_10mil != null && (
              <p className="text-suave">
                {numero(b.uti_sus_por_10mil, 2)} de UTI do SUS por 10 mil (
                {frenteReferencia(b.uti_sus_por_10mil, REF_UTI_MIN, REF_UTI_MAX)})
              </p>
            )}
            <p className="mt-1 text-sm text-suave">
              Comparado com toda a população: a maioria das pessoas depende só do
              SUS.
            </p>
          </>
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

const TIPOS = ["Público", "Filantrópico ou sem fins lucrativos", "Privado"];

function Barras({
  titulo,
  itens,
  nota,
}: {
  titulo: string;
  itens: [string, number][];
  nota?: string;
}) {
  const total = itens.reduce((s, [, v]) => s + v, 0);
  if (!total) return null;
  const maior = Math.max(...itens.map(([, v]) => v), 1);
  return (
    <div className="min-w-0">
      <h4 className="text-lg font-semibold">{titulo}</h4>
      <ul className="mt-3 space-y-2.5">
        {itens.map(([nome, v]) => (
          <li key={nome}>
            <div className="flex flex-col text-base sm:flex-row sm:justify-between sm:gap-3">
              <span className="min-w-0">{nome}</span>
              <span className="tabular-nums text-suave sm:shrink-0">
                {pct(v, total)} · {numero(v)}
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
      {nota && <p className="mt-2 text-sm text-suave">{nota}</p>}
    </div>
  );
}

function QuemAdministra({ b }: { b: BlocoLeitos | MunicipioLeitos }) {
  const t = b.por_tipo;
  if (!t) return null;
  const ordem = [...TIPOS, ...Object.keys(t).filter((k) => !TIPOS.includes(k))];
  const itens = (campo: "leitos" | "uti") =>
    ordem.filter((k) => t[k]).map((k) => [k, t[k][campo]] as [string, number]);
  return (
    <div className="mt-8">
      <h3 className="text-xl font-semibold">Quem administra os hospitais</h3>
      <p className="mt-1 text-sm text-suave">
        Hospitais filantrópicos (como as Santas Casas) e particulares também
        podem atender pelo SUS.
      </p>
      <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-2">
        <Barras titulo="Leitos de internação" itens={itens("leitos")} />
        <Barras titulo="Leitos de UTI" itens={itens("uti")} />
      </div>
    </div>
  );
}

function variacao(serie: SerieLeitos, i: 1 | 3, mesesAtras: number | "inicio") {
  if (serie.length < 2) return null;
  const ult = serie[serie.length - 1];
  const antes =
    mesesAtras === "inicio"
      ? serie[0]
      : serie.find((s) => {
          const [a, m] = ult[0].split("-").map(Number);
          const t = a * 12 + m - 1 - mesesAtras;
          return (
            s[0] ===
            `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`
          );
        });
  if (!antes || !antes[i]) return null;
  return { mes: antes[0], antes: antes[i], agora: ult[i] };
}

function AntesEAgora({ serie }: { serie: SerieLeitos }) {
  const linhas = [
    ["Leitos de internação", 1],
    ["Leitos de UTI", 3],
  ] as const;
  const fmt = (v: { mes: string; antes: number; agora: number } | null) => {
    if (!v) return "—";
    const d = (100 * v.agora) / v.antes - 100;
    return `${d > 0 ? "+" : d < 0 ? "−" : ""}${numero(Math.abs(d), 1)}% (${numero(v.antes)} em ${mesLongo(v.mes)})`;
  };
  return (
    <div className="mt-8">
      <h3 className="text-xl font-semibold">Antes e agora</h3>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[30rem] text-left text-base">
          <thead>
            <tr className="border-b border-borda text-sm text-suave">
              <th scope="col" className="py-2 pr-3 font-medium">
                <span className="sr-only">Tipo de leito</span>
              </th>
              <th scope="col" className="py-2 pr-3 font-medium">
                Em 12 meses
              </th>
              <th scope="col" className="py-2 font-medium">
                Desde {serie[0] ? mesLongo(serie[0][0]) : ""}
              </th>
            </tr>
          </thead>
          <tbody>
            {linhas.map(([nome, i]) => (
              <tr key={nome} className="border-b border-borda">
                <th scope="row" className="py-2 pr-3 font-normal">
                  {nome}
                </th>
                <td className="py-2 pr-3 tabular-nums">
                  {fmt(variacao(serie, i, 12))}
                </td>
                <td className="py-2 tabular-nums">
                  {fmt(variacao(serie, i, "inicio"))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-sm text-suave">
        Em 2020 e 2021, muitos leitos de UTI foram abertos para a covid-19 e
        parte deles foi fechada depois.
      </p>
    </div>
  );
}

function Municipios({
  b,
  municipios,
  nomeUf,
}: {
  b: BlocoLeitos;
  municipios: MunicipioLeitos[];
  nomeUf: string;
}) {
  const top = [...municipios].sort((x, y) => y.leitos - x.leitos).slice(0, 8);
  return (
    <div className="mt-8">
      <h3 className="text-xl font-semibold">Cidades com mais leitos</h3>
      {b.municipios && (
        <p className="mt-1 text-base">
          Em {nomeUf}, <strong>{numero(b.municipios.com_leito)}</strong> dos{" "}
          {numero(b.municipios.total)} municípios têm hospital com leito de
          internação, e <strong>{numero(b.municipios.com_uti)}</strong> têm
          leito de UTI.
        </p>
      )}
      {top.length > 0 && (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[30rem] text-left text-base">
            <thead>
              <tr className="border-b border-borda text-sm text-suave">
                <th scope="col" className="py-2 pr-3 font-medium">
                  Município
                </th>
                <th scope="col" className="py-2 pr-3 text-right font-medium">
                  Internação
                </th>
                <th scope="col" className="py-2 pr-3 text-right font-medium">
                  Por mil moradores
                </th>
                <th scope="col" className="py-2 text-right font-medium">
                  UTI
                </th>
              </tr>
            </thead>
            <tbody>
              {top.map((m) => (
                <tr key={m.codigo} className="border-b border-borda">
                  <td className="py-2 pr-3">{m.nome}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">
                    {numero(m.leitos)}
                  </td>
                  <td className="py-2 pr-3 text-right tabular-nums">
                    {m.por_mil != null ? numero(m.por_mil, 1) : "—"}
                  </td>
                  <td className="py-2 text-right tabular-nums">
                    {numero(m.uti)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-2 text-sm text-suave">
        Cidades-polo recebem pacientes da região, então têm mais leitos por
        morador.
      </p>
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

      {b && <QuemAdministra b={b} />}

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
      {!municipio && bloco && <AntesEAgora serie={bloco.serie} />}
      {!municipio && uf !== BRASIL && bloco && (
        <Municipios b={bloco} municipios={municipios} nomeUf={nomeUf} />
      )}
    </section>
  );
}
