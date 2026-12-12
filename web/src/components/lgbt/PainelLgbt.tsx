"use client";

import { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { BlocoLgbt, ResumoLgbt } from "@/lib/dados";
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
const mesCurto = (m: string) =>
  `${MESES[Number(m.slice(5, 7)) - 1]}/${m.slice(2, 4)}`;
const mesLongo = (m: string) =>
  `${MESES[Number(m.slice(5, 7)) - 1]}/${m.slice(0, 4)}`;

function Lista({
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
      <h3 className="text-lg font-semibold">{titulo}</h3>
      <ul className="mt-3 space-y-2.5">
        {itens.map(([nome, v]) => (
          <li key={nome}>
            <div className="flex flex-col text-base sm:flex-row sm:justify-between sm:gap-3">
              <span className="min-w-0">{nome}</span>
              <span className="tabular-nums text-suave sm:shrink-0">
                {numero(v)}
              </span>
            </div>
            <div className="mt-1 h-2 rounded-full bg-slate-100">
              <div
                className="h-2 rounded-full"
                style={{
                  width: `${Math.max(2, (100 * v) / maior)}%`,
                  background: COR,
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

function Detalhe({
  b,
  br,
  nome,
  de,
  ate,
}: {
  b: BlocoLgbt;
  br: BlocoLgbt;
  nome: string;
  de: string;
  ate: string;
}) {
  const dados = b.serie.map(([m, n]) => ({ m, n }));
  return (
    <>
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <div className="min-w-0 rounded-xl border border-borda p-4">
          <p className="text-sm text-suave">
            Denúncias de {mesLongo(de)} a {mesLongo(ate)}
          </p>
          <p className="mt-1 text-3xl font-bold tabular-nums text-marca-800">
            {numero(b.denuncias_12m)}
          </p>
        </div>
        <div className="min-w-0 rounded-xl border border-borda p-4">
          <p className="text-sm text-suave">Por 100 mil moradores</p>
          <p className="mt-1 text-3xl font-bold tabular-nums text-marca-800">
            {b.por_100mil != null ? numero(b.por_100mil, 1) : "—"}
          </p>
          {b !== br && (
            <p className="mt-1 text-sm text-suave">
              Brasil: {numero(br.por_100mil, 1)}
            </p>
          )}
        </div>
      </div>

      {dados.length > 2 && (
        <div className="mt-8">
          <h3 className="text-lg font-semibold">Denúncias a cada mês</h3>
          <div
            className="mt-3 h-64 w-full"
            role="img"
            aria-label={`Denúncias por mês em ${nome}, de ${mesLongo(dados[0].m)} a ${mesLongo(dados[dados.length - 1].m)}.`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={dados}
                margin={{ top: 8, right: 16, bottom: 4, left: 0 }}
              >
                <CartesianGrid stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="m"
                  tickFormatter={mesCurto}
                  minTickGap={20}
                  tick={{ fill: "#334155", fontSize: 13 }}
                />
                <YAxis
                  width={48}
                  allowDecimals={false}
                  tick={{ fill: "#334155", fontSize: 13 }}
                />
                <Tooltip
                  labelFormatter={(m) => mesLongo(String(m))}
                  formatter={(v) => [numero(Number(v)), "Denúncias"]}
                />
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
      )}

      <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-3">
        <Lista
          titulo="Como a vítima se identifica"
          itens={b.orientacao}
          nota="Quando a denúncia informa. Uma denúncia pode ter mais de uma vítima."
        />
        <Lista titulo="Onde aconteceu" itens={b.cenario} />
        <Lista titulo="Quem é o suspeito" itens={b.relacao} />
      </div>
    </>
  );
}

export function PainelLgbt({ resumo }: { resumo: ResumoLgbt }) {
  const ufs = ESTADOS.filter(([s]) => resumo.ufs[s]);
  const [uf, setUf] = useState(resumo.ufs.RO ? "RO" : BRASIL);
  const salvar = useUfPreferida((u) => {
    if (u && resumo.ufs[u]) setUf(u);
  });
  const b = uf === BRASIL ? resumo.brasil : resumo.ufs[uf];
  const nome = uf === BRASIL ? "Brasil" : (NOMES_UF[uf] ?? uf);

  return (
    <section
      aria-labelledby="denuncias"
      className="rounded-2xl border border-borda bg-white p-6 sm:p-8"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h2 id="denuncias" className="text-2xl font-semibold">
          Denúncias de violência ao Disque 100{" "}
          {uf === BRASIL ? "no Brasil" : `em ${nome}`}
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
        Denúncias do grupo &ldquo;violência contra população LGBTQIA+&rdquo;.
        Uma denúncia não é um caso confirmado, e muita violência não chega a ser
        denunciada: os números sobem quando mais gente conhece o canal.
      </p>
      {resumo.meses != null && resumo.meses < 12 && (
        <p className="mt-2 max-w-3xl text-sm text-suave">
          O período tem {resumo.meses} {resumo.meses === 1 ? "mês" : "meses"}, e
          não 12, porque parte dos arquivos do Disque 100 não pôde ser baixada
          nesta atualização.
        </p>
      )}
      {b && (
        <Detalhe
          key={uf}
          b={b}
          br={resumo.brasil}
          nome={nome}
          de={resumo.de}
          ate={resumo.ate}
        />
      )}
    </section>
  );
}
