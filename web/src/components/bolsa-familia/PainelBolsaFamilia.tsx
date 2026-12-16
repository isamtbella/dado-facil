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
import { BotaoBaixar } from "@/components/BotaoBaixar";
import type {
  BlocoBolsaFamilia,
  BolsaFamiliaUf,
  LinhaBolsaFamilia,
  ResumoBolsaFamilia,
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

/** R$ com 2 casas para valores pequenos; "R$ 1,2 milhão/bilhões" para os grandes. */
export function reais(v: number | null | undefined) {
  if (v == null) return "–";
  const a = Math.abs(v);
  if (a >= 1e9) return `R$ ${numero(v / 1e9, 1)} ${a < 2e9 ? "bilhão" : "bilhões"}`;
  if (a >= 1e6) return `R$ ${numero(v / 1e6, 1)} ${a < 2e6 ? "milhão" : "milhões"}`;
  return `R$ ${numero(v, a >= 1e4 ? 0 : 2)}`;
}

const variacao = (v: number | null) =>
  v == null ? null : `${v > 0 ? "+" : ""}${numero(v, 1)}% em 12 meses`;

function Cartao({
  rotulo,
  valor,
  detalhe,
}: {
  rotulo: string;
  valor: string;
  detalhe?: string | null;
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

function Cartoes({ l, br }: { l: LinhaBolsaFamilia; br?: LinhaBolsaFamilia }) {
  return (
    <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Cartao
        rotulo="Famílias atendidas"
        valor={numero(l.familias)}
        detalhe={variacao(l.variacao12)}
      />
      <Cartao
        rotulo="Pessoas nessas famílias"
        valor={numero(l.pessoas)}
        detalhe={
          l.por100 != null
            ? `${numero(l.por100, 1)} por 100 moradores${br?.por100 != null ? ` (Brasil: ${numero(br.por100, 1)})` : ""}`
            : null
        }
      />
      <Cartao rotulo="Valor pago no mês" valor={reais(l.valor)} />
      <Cartao
        rotulo="Benefício médio por família"
        valor={reais(l.medio)}
        detalhe={br ? `Brasil: ${reais(br.medio)}` : null}
      />
    </div>
  );
}

function Serie({ serie, onde }: { serie: [string, number, number][]; onde: string }) {
  if (serie.length < 6) return null;
  const dados = serie.map(([m, f]) => ({ m, f }));
  const ini = dados[0];
  const fim = dados[dados.length - 1];
  return (
    <div className="mt-8 min-w-0">
      <h3 className="text-xl font-semibold">Famílias atendidas mês a mês</h3>
      <div
        className="mt-3 h-56 w-full"
        role="img"
        aria-label={`Famílias atendidas pelo Bolsa Família em ${onde}: ${numero(ini.f)} em ${mesLongo(ini.m)} e ${numero(fim.f)} em ${mesLongo(fim.m)}.`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={dados} margin={{ top: 8, right: 16, bottom: 4, left: 8 }}>
            <CartesianGrid stroke="#e2e8f0" vertical={false} />
            <XAxis
              dataKey="m"
              tickFormatter={(m) => mesLongo(String(m))}
              minTickGap={24}
              tick={{ fill: "#334155", fontSize: 13 }}
            />
            <YAxis
              width={64}
              tickFormatter={(v) => numero(Number(v))}
              tick={{ fill: "#334155", fontSize: 13 }}
            />
            <Tooltip
              labelFormatter={(m) => mesLongo(String(m))}
              formatter={(v) => [numero(Number(v)), "Famílias"]}
            />
            <Line
              type="monotone"
              dataKey="f"
              stroke={COR}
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

export function PainelBolsaFamilia({ resumo }: { resumo: ResumoBolsaFamilia }) {
  const ufs = ESTADOS.filter(([s]) => resumo.ufs[s]);
  const [uf, setUf] = useState(resumo.ufs.RO ? "RO" : BRASIL);
  const [dados, setDados] = useState<BolsaFamiliaUf | null>(null);
  const [codigo, setCodigo] = useState(ESTADO);
  const salvar = useUfPreferida((u) => {
    if (u && resumo.ufs[u]) setUf(u);
  });

  useEffect(() => {
    if (uf === BRASIL) return;
    let ativo = true;
    fetch(`/dados/bolsa-familia/uf/${uf}.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: BolsaFamiliaUf | null) => {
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
  const b: BlocoBolsaFamilia | undefined =
    uf === BRASIL ? resumo.brasil : resumo.ufs[uf];
  if (!b) return null;

  return (
    <section
      aria-labelledby="bolsa-familia"
      className="rounded-2xl border border-borda bg-white p-6 sm:p-8"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h2 id="bolsa-familia" className="text-2xl font-semibold">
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
        Folha de pagamento de {mesLongo(resumo.mes)}, a mais recente publicada
        pelo Ministério do Desenvolvimento e Assistência Social.
      </p>

      <Cartoes l={m ?? b} br={uf === BRASIL && !m ? undefined : resumo.brasil} />

      {!m && <Serie serie={b.serie} onde={nomeUf} />}

      {uf !== BRASIL && municipios.length > 0 && (
        <div className="mt-6">
          <BotaoBaixar<LinhaBolsaFamilia>
            arquivo={["bolsa familia", nomeUf]}
            linhas={municipios}
            fonte={`${resumo.fonte}, folha de ${mesLongo(resumo.mes)}`}
            colunas={[
              { titulo: "Município", valor: (x) => x.nome ?? "" },
              { titulo: "Famílias atendidas", valor: (x) => x.familias },
              { titulo: "Pessoas nas famílias", valor: (x) => x.pessoas },
              { titulo: "Valor pago no mês (R$)", valor: (x) => x.valor },
              { titulo: "Benefício médio por família (R$)", valor: (x) => x.medio },
              { titulo: "Pessoas por 100 moradores", valor: (x) => x.por100 },
              { titulo: "Variação das famílias em 12 meses (%)", valor: (x) => x.variacao12 },
            ]}
          />
        </div>
      )}
    </section>
  );
}
