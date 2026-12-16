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
import { BotaoBaixar } from "@/components/BotaoBaixar";
import type {
  BlocoVacinacao,
  LinhaVacinacao,
  ResumoVacinacao,
  VacinacaoUf,
} from "@/lib/dados";
import { useUfPreferida } from "@/lib/estado";
import { ESTADOS } from "@/lib/estados";
import { numero } from "@/lib/formato";

const COR = "#0f766e";
const NOMES_UF = Object.fromEntries(ESTADOS);
const BRASIL = "BR";
const ESTADO = "";
const MESES = "jan fev mar abr mai jun jul ago set out nov dez".split(" ");
const mesLongo = (m: string) => `${MESES[Number(m.slice(5, 7)) - 1]}/${m.slice(0, 4)}`;
const pct = (parte: number, total: number) => (total ? (100 * parte) / total : 0);

function Cartao({ rotulo, valor, detalhe }: { rotulo: string; valor: string; detalhe?: string | null }) {
  return (
    <div className="min-w-0 rounded-xl border border-borda p-4">
      <p className="text-sm text-suave">{rotulo}</p>
      <p className="mt-1 text-3xl font-bold tabular-nums text-marca-800">{valor}</p>
      {detalhe && <p className="mt-1 text-sm text-suave">{detalhe}</p>}
    </div>
  );
}

/** Barras horizontais simples (lista lida por leitor de tela como texto). */
function Barras({ titulo, itens, total }: { titulo: string; itens: [string, number][]; total: number }) {
  const maior = Math.max(...itens.map(([, v]) => v), 1);
  return (
    <div className="min-w-0">
      <h3 className="text-xl font-semibold">{titulo}</h3>
      <ul className="mt-3 space-y-2">
        {itens.map(([nome, v]) => (
          <li key={nome}>
            <div className="flex justify-between gap-3 text-sm">
              <span>{nome}</span>
              <span className="tabular-nums text-suave">
                {numero(v)} ({numero(pct(v, total), 1)}%)
              </span>
            </div>
            <div className="mt-1 h-2 rounded-full bg-slate-100" aria-hidden="true">
              <div className="h-2 rounded-full" style={{ width: `${(100 * v) / maior}%`, background: COR }} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Serie({ serie, onde }: { serie: [string, number][]; onde: string }) {
  if (serie.length < 6) return null;
  const dados = serie.map(([m, d]) => ({ m, d }));
  const maior = dados.reduce((a, b) => (b.d > a.d ? b : a));
  return (
    <div className="mt-8 min-w-0">
      <h3 className="text-xl font-semibold">Doses aplicadas mês a mês</h3>
      <p className="mt-1 text-sm text-suave">
        Os meses de campanha (gripe, multivacinação) costumam ter mais doses.
      </p>
      <div
        className="mt-3 h-56 w-full"
        role="img"
        aria-label={`Doses de vacina aplicadas por mês em ${onde}; o mês com mais doses foi ${mesLongo(maior.m)}, com ${numero(maior.d)}.`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={dados} margin={{ top: 8, right: 16, bottom: 4, left: 8 }}>
            <CartesianGrid stroke="#e2e8f0" vertical={false} />
            <XAxis
              dataKey="m"
              tickFormatter={(m) => mesLongo(String(m))}
              minTickGap={16}
              tick={{ fill: "#334155", fontSize: 13 }}
            />
            <YAxis width={72} tickFormatter={(v) => numero(Number(v))} tick={{ fill: "#334155", fontSize: 13 }} />
            <Tooltip
              labelFormatter={(m) => mesLongo(String(m))}
              formatter={(v) => [numero(Number(v)), "Doses"]}
            />
            <Bar dataKey="d" fill={COR} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export function PainelVacinacao({ resumo }: { resumo: ResumoVacinacao }) {
  const ufs = ESTADOS.filter(([s]) => resumo.ufs[s]);
  const [uf, setUf] = useState(resumo.ufs.RO ? "RO" : BRASIL);
  const [dados, setDados] = useState<VacinacaoUf | null>(null);
  const [codigo, setCodigo] = useState(ESTADO);
  const salvar = useUfPreferida((u) => {
    if (u && resumo.ufs[u]) setUf(u);
  });

  useEffect(() => {
    if (uf === BRASIL) return;
    let ativo = true;
    fetch(`/dados/vacinacao/uf/${uf}.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: VacinacaoUf | null) => {
        if (ativo && d) setDados(d);
      })
      .catch(() => {});
    return () => {
      ativo = false;
    };
  }, [uf]);

  const municipios = useMemo(() => (dados && dados.uf === uf ? dados.municipios : []), [dados, uf]);
  const m = municipios.find((x) => x.codigo === codigo);
  const nomeUf = uf === BRASIL ? "Brasil" : (NOMES_UF[uf] ?? uf);
  const b: BlocoVacinacao | undefined = uf === BRASIL ? resumo.brasil : resumo.ufs[uf];
  if (!b) return null;
  const l: LinhaVacinacao = m ?? b;
  const br = resumo.brasil;
  const periodo = `${mesLongo(resumo.de)} a ${mesLongo(resumo.ate)}`;
  const [maisAplicada] = l.vacinas;
  const idosos = l.idades[3] ?? 0;
  const criancas = l.idades[0] ?? 0;

  return (
    <section aria-labelledby="vacinacao" className="rounded-2xl border border-borda bg-white p-6 sm:p-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h2 id="vacinacao" className="text-2xl font-semibold">
          {m ? `Moradores de ${m.nome}` : uf === BRASIL ? "No Brasil" : `Moradores de ${nomeUf}`}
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
        Doses registradas de {periodo} (12 meses), contadas pelo município onde a pessoa mora.
      </p>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Cartao rotulo="Doses aplicadas em 12 meses" valor={numero(l.doses)} />
        <Cartao
          rotulo="Doses por 100 moradores"
          valor={l.por100 != null ? numero(l.por100, 1) : "–"}
          detalhe={l !== br && br.por100 != null ? `Brasil: ${numero(br.por100, 1)}` : "uma pessoa pode tomar várias doses"}
        />
        <Cartao
          rotulo="Vacina mais aplicada"
          valor={maisAplicada ? maisAplicada[0] : "–"}
          detalhe={maisAplicada ? `${numero(pct(maisAplicada[1], l.doses), 1)}% das doses` : null}
        />
        <Cartao
          rotulo="Doses em crianças até 4 anos"
          valor={`${numero(pct(criancas, l.doses), 1)}%`}
          detalhe={`60 anos ou mais: ${numero(pct(idosos, l.doses), 1)}%`}
        />
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-2">
        <Barras titulo="Doses por vacina" itens={l.vacinas} total={l.doses} />
        <Barras
          titulo="Doses por idade"
          itens={resumo.faixas.map((f, i) => [f, l.idades[i] ?? 0] as [string, number])}
          total={l.doses}
        />
      </div>

      {!m && <Serie serie={b.serie} onde={nomeUf} />}

      {uf !== BRASIL && municipios.length > 0 && (
        <div className="mt-6">
          <BotaoBaixar<LinhaVacinacao>
            arquivo={["vacinacao", nomeUf]}
            linhas={municipios}
            fonte={`${resumo.fonte}, ${periodo}`}
            colunas={[
              { titulo: "Município", valor: (x) => x.nome ?? "" },
              { titulo: "Doses em 12 meses", valor: (x) => x.doses },
              { titulo: "Doses por 100 moradores", valor: (x) => x.por100 },
              ...resumo.faixas.map((f, i) => ({ titulo: `Doses de ${f}`, valor: (x: LinhaVacinacao) => x.idades[i] ?? 0 })),
              { titulo: "Vacinas mais aplicadas", valor: (x) => x.vacinas.slice(0, 5).map(([n, d]) => `${n}: ${d}`).join("; ") },
            ]}
          />
        </div>
      )}
    </section>
  );
}
