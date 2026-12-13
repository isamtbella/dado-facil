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
  BlocoSeguranca,
  ChaveSeguranca,
  MunicipioSeguranca,
  ResumoSeguranca,
  SegurancaUf,
} from "@/lib/dados";
import { useUfPreferida } from "@/lib/estado";
import { ESTADOS } from "@/lib/estados";
import { numero } from "@/lib/formato";

const COR = "#0f766e";
const NOMES_UF = Object.fromEntries(ESTADOS);
const BRASIL = "BR";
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
const mesLongo = (m: string) =>
  `${MESES[Number(m.slice(5, 7)) - 1]}/${m.slice(0, 4)}`;

type Item = {
  chave: ChaveSeguranca;
  nome: string;
  unidade: "vítimas" | "ocorrências" | "pessoas";
  nota?: string;
};

const GRUPOS: { titulo: string; itens: Item[] }[] = [
  {
    titulo: "Mortes",
    itens: [
      { chave: "homicidio", nome: "Homicídio doloso", unidade: "vítimas" },
      {
        chave: "feminicidio",
        nome: "Feminicídio",
        unidade: "vítimas",
        nota: "Morte de mulher por ser mulher (violência doméstica ou discriminação).",
      },
      {
        chave: "latrocinio",
        nome: "Latrocínio (roubo seguido de morte)",
        unidade: "vítimas",
      },
      {
        chave: "lesao_morte",
        nome: "Lesão corporal seguida de morte",
        unidade: "vítimas",
      },
      {
        chave: "transito",
        nome: "Mortes no trânsito",
        unidade: "vítimas",
        nota: "Registradas pelas polícias do estado (sem as rodovias federais).",
      },
    ],
  },
  {
    titulo: "Outros registros",
    itens: [
      {
        chave: "tentativa_homicidio",
        nome: "Tentativa de homicídio",
        unidade: "vítimas",
      },
      { chave: "estupro", nome: "Estupro", unidade: "vítimas" },
      {
        chave: "estupro_vulneravel",
        nome: "Estupro de vulnerável",
        unidade: "vítimas",
        nota: "Menores de 14 anos ou pessoas que não podiam se defender.",
      },
      {
        chave: "roubo_veiculo",
        nome: "Roubo de veículo",
        unidade: "ocorrências",
      },
      {
        chave: "furto_veiculo",
        nome: "Furto de veículo",
        unidade: "ocorrências",
      },
      {
        chave: "desaparecidos",
        nome: "Pessoas desaparecidas",
        unidade: "pessoas",
      },
      {
        chave: "localizados",
        nome: "Pessoas localizadas",
        unidade: "pessoas",
      },
    ],
  },
];

function Mudanca({
  agora,
  antes,
}: {
  agora: number;
  antes: number | undefined;
}) {
  if (antes == null || antes === 0) return null;
  const dif = agora - antes;
  const pct = Math.round((100 * Math.abs(dif)) / antes);
  return (
    <p className="mt-1 text-sm text-suave">
      {dif === 0
        ? "Igual aos 12 meses anteriores"
        : `${numero(Math.abs(dif))} ${dif > 0 ? "a mais" : "a menos"} que nos 12 meses anteriores (${pct}%)`}
    </p>
  );
}

function Cartoes({ b, br }: { b: BlocoSeguranca; br: BlocoSeguranca }) {
  return (
    <div className="mt-6 space-y-8">
      {GRUPOS.map((g) => (
        <div key={g.titulo}>
          <h3 className="text-xl font-semibold">{g.titulo}</h3>
          <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {g.itens
              .filter((i) => b.ultimos12[i.chave] != null)
              .map((i) => {
                const v = b.ultimos12[i.chave] ?? 0;
                const taxa =
                  i.chave in b.taxa
                    ? b.taxa[i.chave as keyof BlocoSeguranca["taxa"]]
                    : null;
                const taxaBr =
                  i.chave in br.taxa
                    ? br.taxa[i.chave as keyof BlocoSeguranca["taxa"]]
                    : null;
                return (
                  <div
                    key={i.chave}
                    className="min-w-0 rounded-xl border border-borda p-4"
                  >
                    <p className="text-sm text-suave">{i.nome}</p>
                    <p className="mt-1 text-3xl font-bold tabular-nums text-marca-800">
                      {numero(v)}{" "}
                      <span className="text-base font-normal text-suave">
                        {i.unidade}
                      </span>
                    </p>
                    {taxa != null && (
                      <p className="mt-1 text-sm">
                        {numero(taxa, 1)} por 100 mil moradores
                        {b !== br && taxaBr != null && (
                          <span className="text-suave">
                            {" "}
                            (Brasil: {numero(taxaBr, 1)})
                          </span>
                        )}
                      </p>
                    )}
                    <Mudanca agora={v} antes={b.anteriores12[i.chave]} />
                    {i.nota && (
                      <p className="mt-2 text-sm text-suave">{i.nota}</p>
                    )}
                  </div>
                );
              })}
          </div>
        </div>
      ))}
    </div>
  );
}

function PorAno({
  serie,
  titulo,
  nome,
}: {
  serie: [number, number][] | undefined;
  titulo: string;
  nome: string;
}) {
  if (!serie || serie.length < 3) return null;
  const dados = serie.map(([a, n]) => ({ a: String(a), n }));
  return (
    <div className="mt-8 min-w-0">
      <h3 className="text-xl font-semibold">{titulo}</h3>
      <div
        className="mt-3 h-64 w-full"
        role="img"
        aria-label={`${titulo} em ${nome}, de ${dados[0].a} a ${dados[dados.length - 1].a}: ${dados.map((d) => `${d.a}, ${numero(d.n)}`).join("; ")}.`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={dados}
            margin={{ top: 8, right: 16, bottom: 4, left: 0 }}
          >
            <CartesianGrid stroke="#e2e8f0" vertical={false} />
            <XAxis dataKey="a" tick={{ fill: "#334155", fontSize: 13 }} />
            <YAxis
              width={56}
              allowDecimals={false}
              tickFormatter={(v) => numero(Number(v))}
              tick={{ fill: "#334155", fontSize: 13 }}
            />
            <Tooltip formatter={(v) => [numero(Number(v)), "Vítimas"]} />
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

function Municipio({ m }: { m: MunicipioSeguranca }) {
  const linhas: [string, number][] = [
    ["Homicídio doloso", m.homicidio],
    ["Feminicídio", m.feminicidio],
    ["Latrocínio", m.latrocinio],
    ["Lesão corporal seguida de morte", m.lesao_morte],
    ["Mortes no trânsito", m.transito],
    ["Tentativa de homicídio", m.tentativa_homicidio],
  ];
  linhas.sort((a, b) => b[1] - a[1]); // do maior para o menor
  return (
    <div className="mt-4 grid gap-6 lg:grid-cols-2">
      <div className="min-w-0">
        <p className="text-base">
          <strong>{numero(m.homicidio)}</strong>{" "}
          {m.homicidio === 1 ? "vítima" : "vítimas"} de homicídio nos últimos 12
          meses
          {m.taxa_homicidio != null && (
            <> ({numero(m.taxa_homicidio, 1)} por 100 mil moradores)</>
          )}
          .
        </p>
        <Mudanca agora={m.homicidio} antes={m.homicidio_ant} />
        <table className="mt-3 w-full text-left text-base">
          <caption className="sr-only">
            Registros em {m.nome} nos últimos 12 meses
          </caption>
          <tbody>
            {linhas.map(([nome, v]) => (
              <tr key={nome} className="border-b border-borda">
                <th scope="row" className="py-2 pr-3 font-normal">
                  {nome}
                </th>
                <td className="py-2 text-right tabular-nums">{numero(v)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {m.pop != null && m.pop < 20000 && (
          <p className="mt-2 text-sm text-suave">
            Em cidades pequenas, poucos casos mudam muito a taxa por 100 mil.
          </p>
        )}
      </div>
      <div className="min-w-0">
        <PorAno
          serie={m.anual}
          titulo="Vítimas de homicídio por ano"
          nome={m.nome}
        />
      </div>
    </div>
  );
}

function Municipios({ uf, nomeUf }: { uf: string; nomeUf: string }) {
  const [dados, setDados] = useState<SegurancaUf | null>(null);
  const [codigo, setCodigo] = useState("");
  useEffect(() => {
    let ativo = true;
    fetch(`/dados/seguranca/uf/${uf}.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: SegurancaUf | null) => {
        if (!ativo || !d) return;
        setDados(d);
        const maior = [...d.municipios].sort(
          (a, b) => (b.pop ?? 0) - (a.pop ?? 0),
        )[0];
        setCodigo(maior?.codigo ?? "");
      })
      .catch(() => {});
    return () => {
      ativo = false;
    };
  }, [uf]);

  const top = useMemo(
    () =>
      dados
        ? [...dados.municipios]
            .filter((m) => m.homicidio > 0)
            .sort((a, b) => b.homicidio - a.homicidio)
            .slice(0, 8)
        : [],
    [dados],
  );
  if (!dados || dados.uf !== uf) return null;
  const m = dados.municipios.find((x) => x.codigo === codigo);

  return (
    <div className="mt-10 border-t border-borda pt-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h3 className="text-xl font-semibold">No seu município</h3>
        <label className="flex w-full flex-col text-sm font-medium text-suave sm:w-auto">
          Município
          <select
            value={codigo}
            onChange={(e) => setCodigo(e.target.value)}
            className="mt-1 w-full rounded-lg border border-borda bg-white px-3 py-2 text-base text-texto sm:w-auto"
          >
            {dados.municipios.map((x) => (
              <option key={x.codigo} value={x.codigo}>
                {x.nome}
              </option>
            ))}
          </select>
        </label>
      </div>
      {m && <Municipio key={m.codigo} m={m} />}

      {top.length > 0 && (
        <div className="mt-8">
          <h3 className="text-xl font-semibold">
            Cidades de {nomeUf} com mais vítimas de homicídio
          </h3>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[26rem] text-left text-base">
              <caption className="sr-only">
                Vítimas de homicídio nos últimos 12 meses por município
              </caption>
              <thead>
                <tr className="border-b border-borda text-sm text-suave">
                  <th scope="col" className="py-2 pr-3 font-medium">
                    Município
                  </th>
                  <th scope="col" className="py-2 pr-3 text-right font-medium">
                    Vítimas
                  </th>
                  <th scope="col" className="py-2 text-right font-medium">
                    Por 100 mil moradores
                  </th>
                </tr>
              </thead>
              <tbody>
                {top.map((x) => (
                  <tr key={x.codigo} className="border-b border-borda">
                    <td className="py-2 pr-3">{x.nome}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">
                      {numero(x.homicidio)}
                    </td>
                    <td className="py-2 text-right tabular-nums">
                      {numero(x.taxa_homicidio, 1)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-sm text-suave">
            Cidades maiores têm mais casos porque têm mais moradores; a taxa por
            100 mil ajuda a comparar.
          </p>
        </div>
      )}
    </div>
  );
}

export function PainelSeguranca({ resumo }: { resumo: ResumoSeguranca }) {
  const ufs = ESTADOS.filter(([s]) => resumo.ufs[s]);
  const [uf, setUf] = useState(resumo.ufs.RO ? "RO" : BRASIL);
  const salvar = useUfPreferida((u) => {
    if (u && resumo.ufs[u]) setUf(u);
  });
  const b = uf === BRASIL ? resumo.brasil : resumo.ufs[uf];
  const nome = uf === BRASIL ? "Brasil" : (NOMES_UF[uf] ?? uf);

  return (
    <section
      aria-labelledby="registros"
      className="rounded-2xl border border-borda bg-white p-6 sm:p-8"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h2 id="registros" className="text-2xl font-semibold">
          Registros policiais {uf === BRASIL ? "no Brasil" : `em ${nome}`}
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
      <p className="mt-2 max-w-3xl text-sm text-suave">
        Últimos 12 meses: de {mesLongo(resumo.de)} a {mesLongo(resumo.ate)}. São
        os casos que chegaram às polícias e foram lançados pelo estado no
        sistema nacional.
      </p>
      {b && (
        <>
          <Cartoes b={b} br={resumo.brasil} />
          <PorAno
            serie={b.anual.homicidio}
            titulo="Vítimas de homicídio por ano"
            nome={nome}
          />
        </>
      )}
      {uf !== BRASIL && <Municipios key={uf} uf={uf} nomeUf={nome} />}
    </section>
  );
}
