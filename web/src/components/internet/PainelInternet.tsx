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
  BlocoInternet,
  InternetUf,
  LinhaInternet,
  ResumoInternet,
} from "@/lib/dados";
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
const pct = (v: number | null) => (v == null ? "–" : `${numero(v, 1)}%`);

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

function Serie({
  titulo,
  serie,
  onde,
}: {
  titulo: string;
  serie: [string, number | null][];
  onde: string;
}) {
  const dados = serie.map(([m, v]) => ({ m, v }));
  const comDado = dados.filter((d): d is { m: string; v: number } => d.v != null);
  if (comDado.length < 6) return null;
  const anos = dados.filter((d) => d.m.endsWith("-01")).map((d) => d.m);
  const ini = comDado[0];
  const fim = comDado[comDado.length - 1];
  const buraco = dados.some((d) => d.v == null);
  return (
    <div className="min-w-0">
      <h3 className="text-xl font-semibold">{titulo}</h3>
      <div
        className="mt-3 h-56 w-full"
        role="img"
        aria-label={`${titulo} em ${onde}: ${numero(ini.v, 1)} em ${mesLongo(ini.m)} e ${numero(fim.v, 1)} em ${mesLongo(fim.m)}.`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={dados}
            margin={{ top: 8, right: 16, bottom: 4, left: 0 }}
          >
            <CartesianGrid stroke="#e2e8f0" vertical={false} />
            <XAxis
              dataKey="m"
              ticks={anos.filter((_, i) => i % 2 === 0)}
              tickFormatter={(m) => String(m).slice(0, 4)}
              tick={{ fill: "#334155", fontSize: 13 }}
            />
            <YAxis
              width={44}
              tickFormatter={(v) => numero(Number(v))}
              tick={{ fill: "#334155", fontSize: 13 }}
            />
            <Tooltip
              labelFormatter={(m) => mesLongo(String(m))}
              formatter={(v) => [v == null ? "sem dado" : numero(Number(v), 1), "Por 100 habitantes"]}
            />
            <Line
              type="monotone"
              dataKey="v"
              stroke={COR}
              strokeWidth={2}
              dot={false}
              connectNulls={false}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      {buraco && (
        <p className="mt-2 text-sm text-suave">
          O espaço sem linha são meses em que a Anatel não publicou o número ou publicou um valor fora da curva.
        </p>
      )}
    </div>
  );
}

function Cartoes({ l, br }: { l: LinhaInternet; br?: LinhaInternet }) {
  return (
    <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Cartao
        rotulo="Acessos de internet fixa"
        valor={numero(l.acessos)}
        detalhe={
          l.por100 != null
            ? `${numero(l.por100, 1)} por 100 moradores${br?.por100 != null ? ` (Brasil: ${numero(br.por100, 1)})` : ""}`
            : undefined
        }
      />
      <Cartao
        rotulo="Por fibra óptica"
        valor={pct(l.fibra)}
        detalhe={br ? `Brasil: ${pct(br.fibra)}` : undefined}
      />
      <Cartao
        rotulo="Acima de 34 Mbps"
        valor={pct(l.rapida)}
        detalhe={br ? `Brasil: ${pct(br.rapida)}` : undefined}
      />
      <Cartao
        rotulo="Empresas que vendem internet fixa"
        valor={numero(l.empresas)}
      />
    </div>
  );
}

function Principais({ l }: { l: LinhaInternet }) {
  if (!l.principais.length) return null;
  return (
    <div className="mt-8 min-w-0">
      <h3 className="text-xl font-semibold">
        Empresas com mais acessos de internet fixa
      </h3>
      <ul className="mt-2 divide-y divide-borda">
        {l.principais.map(([nome, p]) => (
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
          </li>
        ))}
      </ul>
    </div>
  );
}

export function PainelInternet({ resumo }: { resumo: ResumoInternet }) {
  const ufs = ESTADOS.filter(([s]) => resumo.ufs[s]);
  const [uf, setUf] = useState(resumo.ufs.RO ? "RO" : BRASIL);
  const [dados, setDados] = useState<InternetUf | null>(null);
  const [codigo, setCodigo] = useState(ESTADO);
  const salvar = useUfPreferida((u) => {
    if (u && resumo.ufs[u]) setUf(u);
  });

  useEffect(() => {
    if (uf === BRASIL) return;
    let ativo = true;
    fetch(`/dados/internet/uf/${uf}.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: InternetUf | null) => {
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
  const b: BlocoInternet | undefined =
    uf === BRASIL ? resumo.brasil : resumo.ufs[uf];
  if (!b) return null;

  return (
    <section
      aria-labelledby="internet"
      className="rounded-2xl border border-borda bg-white p-6 sm:p-8"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h2 id="internet" className="text-2xl font-semibold">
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
        Dados de {mesLongo(resumo.mes)}. Um acesso é uma assinatura de internet
        fixa (casa ou empresa).
      </p>

      <Cartoes
        l={m ?? b}
        br={uf === BRASIL && !m ? undefined : resumo.brasil}
      />

      {!m && b.celular_por100 != null && (
        <p className="mt-6 text-base">
          Celular: <strong>{numero(b.celular_por100, 1)}</strong> linhas por 100
          habitantes{" "}
          {uf !== BRASIL && resumo.brasil.celular_por100 != null && (
            <span className="text-suave">
              (Brasil: {numero(resumo.brasil.celular_por100, 1)})
            </span>
          )}
          . Passa de 100 porque muita gente tem mais de um chip.
        </p>
      )}

      <div className="mt-8 grid gap-8 lg:grid-cols-2">
        {!m && (
          <>
            <Serie
              titulo="Internet fixa por 100 habitantes"
              serie={b.densidade_fixa}
              onde={nomeUf}
            />
            <Serie
              titulo="Linhas de celular por 100 habitantes"
              serie={b.densidade_movel}
              onde={nomeUf}
            />
          </>
        )}
      </div>
      <Principais l={m ?? b} />
    </section>
  );
}
