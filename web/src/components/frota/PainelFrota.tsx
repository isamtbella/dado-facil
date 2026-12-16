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
import type { FrotaUf, LinhaFrota, ResumoFrota } from "@/lib/dados";
import { useUfPreferida } from "@/lib/estado";
import { ESTADOS } from "@/lib/estados";
import { numero } from "@/lib/formato";

const COR = "#0f766e";
const NOMES_UF = Object.fromEntries(ESTADOS);
const BRASIL = "BR";
const ESTADO = "";
const MESES = "jan fev mar abr mai jun jul ago set out nov dez".split(" ");
const mesLongo = (m: string) =>
  `${MESES[Number(m.slice(5, 7)) - 1]}/${m.slice(0, 4)}`;
const TIPOS: [keyof LinhaFrota, string][] = [
  ["automoveis", "Carros"],
  ["motos", "Motos"],
  ["caminhonetes", "Caminhonetes e utilitários"],
  ["caminhoes", "Caminhões"],
  ["onibus", "Ônibus e micro-ônibus"],
];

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

function Variacao({ l }: { l: LinhaFrota }) {
  if (!l.ha_um_ano) return null;
  const dif = l.total - l.ha_um_ano;
  const pct = (100 * Math.abs(dif)) / l.ha_um_ano;
  return (
    <p className="mt-4 text-base">
      {dif === 0
        ? "Mesma frota de um ano antes."
        : `${numero(Math.abs(dif))} veículos ${dif > 0 ? "a mais" : "a menos"} que um ano antes (${numero(pct, 1)}%).`}
    </p>
  );
}

function Tipos({ l }: { l: LinhaFrota }) {
  const outros = l.total - TIPOS.reduce((s, [k]) => s + (Number(l[k]) || 0), 0);
  const itens: [string, number][] = [
    ...TIPOS.map(([k, n]) => [n, Number(l[k]) || 0] as [string, number]),
    ["Outros (reboques, tratores e demais)", Math.max(0, outros)],
  ];
  return (
    <div className="min-w-0">
      <h3 className="text-xl font-semibold">De que tipo são</h3>
      <ul className="mt-2 divide-y divide-borda">
        {itens.map(([nome, n]) => {
          const p = l.total ? (100 * n) / l.total : 0;
          return (
            <li key={nome} className="py-3">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-base">{nome}</span>
                <span className="shrink-0 text-base font-semibold tabular-nums text-marca-800">
                  {numero(p, 1)}%
                </span>
              </div>
              <div
                className="mt-1 h-2.5 w-full overflow-hidden rounded-full bg-slate-100"
                aria-hidden="true"
              >
                <div
                  className="h-full rounded-full bg-marca-700"
                  style={{ width: `${p}%` }}
                />
              </div>
              <p className="mt-1 text-sm text-suave">{numero(n)} veículos</p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function PorAno({ l, onde }: { l: LinhaFrota; onde: string }) {
  if (l.anual.length < 3) return null;
  const dados = l.anual.map(([a, n]) => ({ a: String(a), n }));
  return (
    <div className="min-w-0">
      <h3 className="text-xl font-semibold">Frota em dezembro de cada ano</h3>
      <div
        className="mt-3 h-64 w-full"
        role="img"
        aria-label={`Frota de veículos em ${onde}, em dezembro de cada ano: ${dados.map((d) => `${d.a}, ${numero(d.n)}`).join("; ")}.`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={dados}
            margin={{ top: 8, right: 16, bottom: 4, left: 8 }}
          >
            <CartesianGrid stroke="#e2e8f0" vertical={false} />
            <XAxis dataKey="a" tick={{ fill: "#334155", fontSize: 13 }} />
            <YAxis
              width={72}
              tickFormatter={(v) =>
                Number(v) >= 1e6
                  ? `${numero(Number(v) / 1e6, 1)} mi`
                  : Number(v) >= 1e3
                    ? `${numero(Number(v) / 1e3)} mil`
                    : numero(Number(v))
              }
              tick={{ fill: "#334155", fontSize: 13 }}
            />
            <Tooltip formatter={(v) => [numero(Number(v)), "Veículos"]} />
            <Bar
              dataKey="n"
              fill={COR}
              radius={[4, 4, 0, 0]}
              isAnimationActive={false}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-2 text-sm text-suave">
        Só os anos em que a Senatran publicou a planilha por município e tipo.
      </p>
    </div>
  );
}

export function PainelFrota({ resumo }: { resumo: ResumoFrota }) {
  const ufs = ESTADOS.filter(([s]) => resumo.ufs[s]);
  const [uf, setUf] = useState(resumo.ufs.RO ? "RO" : BRASIL);
  const [dados, setDados] = useState<FrotaUf | null>(null);
  const [codigo, setCodigo] = useState(ESTADO);
  const salvar = useUfPreferida((u) => {
    if (u && resumo.ufs[u]) setUf(u);
  });

  useEffect(() => {
    if (uf === BRASIL) return;
    let ativo = true;
    fetch(`/dados/frota/uf/${uf}.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: FrotaUf | null) => {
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
  const m = municipios.find((x) => x.codigo === codigo);
  const nomeUf = uf === BRASIL ? "Brasil" : (NOMES_UF[uf] ?? uf);
  const l = m ?? (uf === BRASIL ? resumo.brasil : resumo.ufs[uf]);
  if (!l) return null;
  const onde = m?.nome ?? nomeUf;
  const br = resumo.brasil;
  const comBr = uf !== BRASIL || m;

  return (
    <section
      aria-labelledby="frota"
      className="rounded-2xl border border-borda bg-white p-6 sm:p-8"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h2 id="frota" className="text-2xl font-semibold">
          {uf === BRASIL && !m ? "No Brasil" : `Em ${onde}`}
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
        Veículos registrados no Detran em {mesLongo(resumo.mes)}. O veículo
        conta no município do endereço do dono.
      </p>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Cartao
          rotulo="Veículos registrados"
          valor={numero(l.total)}
          detalhe={
            l.por_mil != null
              ? `${numero(l.por_mil)} por mil moradores${comBr && br.por_mil != null ? ` (Brasil: ${numero(br.por_mil)})` : ""}`
              : undefined
          }
        />
        <Cartao
          rotulo="Carros"
          valor={numero(l.automoveis)}
          detalhe={
            l.carros_por_mil != null
              ? `${numero(l.carros_por_mil)} por mil moradores${comBr && br.carros_por_mil != null ? ` (Brasil: ${numero(br.carros_por_mil)})` : ""}`
              : undefined
          }
        />
        <Cartao
          rotulo="Motos"
          valor={numero(l.motos)}
          detalhe={`${numero(l.total ? (100 * l.motos) / l.total : 0, 1)}% da frota${comBr ? ` (Brasil: ${numero((100 * br.motos) / br.total, 1)}%)` : ""}`}
        />
        {l.eletricos != null && (
          <Cartao
            rotulo="Elétricos e híbridos"
            valor={numero(l.eletricos)}
            detalhe={`${numero(l.total ? (100 * l.eletricos) / l.total : 0, 2)}% da frota`}
          />
        )}
      </div>
      <Variacao l={l} />

      <div className="mt-8 grid gap-8 lg:grid-cols-2">
        <Tipos l={l} />
        <PorAno l={l} onde={onde} />
      </div>
    </section>
  );
}
