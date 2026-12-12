"use client";

import { useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { BlocoPrisoes, ResumoPrisoes } from "@/lib/dados";
import { useUfPreferida } from "@/lib/estado";
import { ESTADOS } from "@/lib/estados";
import { numero } from "@/lib/formato";
import { PerfilPrisoes } from "./PerfilPrisoes";

const COR_PRESOS = "#0f766e";
const COR_VAGAS = "#94a3b8";
const NOMES_UF = Object.fromEntries(ESTADOS);

const semestre = (r: string) => `${r.slice(-1)}º sem. ${r.slice(0, 4)}`;
const semestreCurto = (r: string) => `${r.slice(-1)}/${r.slice(2, 4)}`;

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
    <div className="rounded-xl border border-borda p-4">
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
  referencia,
  nome,
}: {
  b: BlocoPrisoes;
  br: BlocoPrisoes;
  referencia: string;
  nome: string;
}) {
  const variacao = b.presos_ano_antes
    ? (100 * b.presos) / b.presos_ano_antes - 100
    : null;
  return (
    <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Cartao
        titulo={`Pessoas presas em cela, ${semestre(referencia)}`}
        valor={numero(b.presos)}
        detalhe={
          <>
            {variacao != null && (
              <p>
                <span className="font-semibold">
                  {variacao > 0 ? "▲ +" : variacao < 0 ? "▼ −" : ""}
                  {numero(Math.abs(variacao), 1)}%
                </span>{" "}
                contra um ano antes ({numero(b.presos_ano_antes ?? 0)})
              </p>
            )}
            {b.domiciliar > 0 && (
              <p className="text-suave">
                Mais {numero(b.domiciliar)} em prisão domiciliar
              </p>
            )}
          </>
        }
      />
      <Cartao
        titulo="Presos por 100 mil moradores"
        valor={b.por_100mil != null ? numero(b.por_100mil) : "—"}
        detalhe={
          <p className="text-suave">
            Brasil: {br.por_100mil != null ? numero(br.por_100mil) : "—"}
          </p>
        }
      />
      <Cartao
        titulo="Presos por vaga"
        valor={b.por_vaga != null ? numero(b.por_vaga, 2) : "—"}
        detalhe={
          <>
            <p>
              {numero(b.vagas)} vagas para {numero(b.presos)} pessoas
              {b.deficit > 0
                ? `: faltam ${numero(b.deficit)} vagas`
                : b.deficit < 0
                  ? `: sobram ${numero(-b.deficit)} vagas`
                  : ""}
            </p>
            <p className="text-suave">
              Brasil: {br.por_vaga != null ? numero(br.por_vaga, 2) : "—"}
            </p>
          </>
        }
      />
      <Cartao
        titulo="Presos sem condenação (provisórios)"
        valor={
          b.pct_provisorios != null ? `${numero(b.pct_provisorios, 1)}%` : "—"
        }
        detalhe={
          <>
            <p>{numero(b.provisorios)} pessoas aguardando julgamento</p>
            <p className="text-suave">
              Brasil:{" "}
              {br.pct_provisorios != null
                ? `${numero(br.pct_provisorios, 1)}%`
                : "—"}
            </p>
          </>
        }
      />
      {!b.presos && <p className="text-base">Sem dados para {nome}.</p>}
    </div>
  );
}

function Historico({ b, nome }: { b: BlocoPrisoes; nome: string }) {
  const dados = b.serie.map(([r, presos, vagas]) => ({ r, presos, vagas }));
  if (dados.length < 3) return null;
  return (
    <div className="mt-8">
      <h3 className="text-xl font-semibold">Presos e vagas a cada semestre</h3>
      <p className="mt-1 text-sm text-suave">
        {nome}, de {semestre(dados[0].r)} a{" "}
        {semestre(dados[dados.length - 1].r)}. Quando a linha dos presos fica
        acima da das vagas, há mais gente do que lugar.
      </p>
      <div
        className="mt-3 h-72 w-full"
        role="img"
        aria-label={`Presos e vagas por semestre em ${nome}.`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={dados}
            margin={{ top: 8, right: 16, bottom: 4, left: 8 }}
          >
            <CartesianGrid stroke="#e2e8f0" vertical={false} />
            <XAxis
              dataKey="r"
              tickFormatter={semestreCurto}
              minTickGap={20}
              tick={{ fill: "#334155", fontSize: 13 }}
            />
            <YAxis
              width={72}
              tick={{ fill: "#334155", fontSize: 13 }}
              tickFormatter={(v: number) => numero(v)}
              domain={[0, "auto"]}
            />
            <Tooltip
              labelFormatter={(r) => semestre(String(r))}
              formatter={(v, n) => [
                numero(Number(v)),
                n === "presos" ? "Presos em cela" : "Vagas",
              ]}
            />
            <Line
              type="monotone"
              dataKey="vagas"
              stroke={COR_VAGAS}
              strokeWidth={2}
              dot={false}
              isAnimationActive={false}
            />
            <Line
              type="monotone"
              dataKey="presos"
              stroke={COR_PRESOS}
              strokeWidth={2}
              dot={false}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <ul className="mt-2 flex flex-wrap gap-4 text-sm text-suave">
        <li className="flex items-center gap-2">
          <span
            className="inline-block h-0.5 w-4"
            style={{ background: COR_PRESOS }}
          />{" "}
          Presos em cela
        </li>
        <li className="flex items-center gap-2">
          <span
            className="inline-block h-0.5 w-4"
            style={{ background: COR_VAGAS }}
          />{" "}
          Vagas
        </li>
      </ul>
    </div>
  );
}

export function PainelPrisoes({ resumo }: { resumo: ResumoPrisoes }) {
  const ufs = ESTADOS.filter(([s]) => resumo.ufs[s]);
  const [uf, setUf] = useState(resumo.ufs.RO ? "RO" : (ufs[0]?.[0] ?? ""));
  const salvar = useUfPreferida((u) => {
    if (u && resumo.ufs[u]) setUf(u);
  });
  const b = resumo.ufs[uf];
  if (!b) return null;
  const nome = NOMES_UF[uf] ?? uf;

  return (
    <section
      aria-labelledby="estado"
      className="rounded-2xl border border-borda bg-white p-6 sm:p-8"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h2 id="estado" className="text-2xl font-semibold">
          Pessoas privadas de liberdade em {nome}
        </h2>
        <label className="flex w-full flex-col text-sm font-medium text-suave sm:w-auto">
          Estado
          <select
            value={uf}
            onChange={(e) => {
              setUf(e.target.value);
              salvar(e.target.value);
            }}
            className="mt-1 w-full rounded-lg border border-borda bg-white px-3 py-2 text-base text-texto sm:w-auto"
          >
            {ufs.map(([s, n]) => (
              <option key={s} value={s}>
                {n}
              </option>
            ))}
          </select>
        </label>
      </div>
      <Resumo
        b={b}
        br={resumo.brasil}
        referencia={resumo.referencia}
        nome={nome}
      />
      <Historico b={b} nome={nome} />
      {b.perfil && (
        <PerfilPrisoes
          p={b.perfil}
          presos={b.presos}
          nome={nome}
          semestre={semestre(resumo.referencia)}
        />
      )}
    </section>
  );
}
