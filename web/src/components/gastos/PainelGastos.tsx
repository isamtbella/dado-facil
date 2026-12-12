"use client";

import { useEffect, useMemo, useState } from "react";
import type { GastoGoverno, GastosUf, ResumoGastos } from "@/lib/dados";
import { useUfPreferida } from "@/lib/estado";
import { ESTADOS } from "@/lib/estados";
import { numero } from "@/lib/formato";

const NOMES_UF = Object.fromEntries(ESTADOS);
const ESTADO = "estado";

function reais(v: number | null | undefined) {
  if (v == null) return "—";
  if (Math.abs(v) >= 1e9)
    return `R$ ${numero(v / 1e9, 1)} ${v >= 2e9 ? "bilhões" : "bilhão"}`;
  if (Math.abs(v) >= 1e6)
    return `R$ ${numero(v / 1e6, 1)} ${v >= 2e6 ? "milhões" : "milhão"}`;
  return `R$ ${numero(v)}`;
}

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

/** Fatia de cada função no total de um conjunto de governos (soma das funções / soma dos totais). */
function fatias(lista: GastoGoverno[]): Record<string, number> {
  const total = lista.reduce((s, g) => s + g.total, 0);
  const soma: Record<string, number> = {};
  for (const g of lista)
    for (const [f, v] of Object.entries(g.funcoes))
      soma[f] = (soma[f] ?? 0) + v;
  return Object.fromEntries(
    Object.entries(soma).map(([f, v]) => [f, total ? (100 * v) / total : 0]),
  );
}

const MOSTRAR = 10;

function Distribuicao({
  g,
  nomes,
  referencia,
  rotuloReferencia,
}: {
  g: GastoGoverno;
  nomes: Record<string, string>;
  referencia: Record<string, number> | null;
  rotuloReferencia: string;
}) {
  const [todas, setTodas] = useState(false);
  const itens = Object.entries(g.funcoes).sort((a, b) => b[1] - a[1]);
  const visiveis = todas ? itens : itens.slice(0, MOSTRAR);
  const maior = itens[0]?.[1] ?? 1;
  return (
    <div className="mt-8">
      <h3 className="text-xl font-semibold">
        A cada R$ 100 gastos, quanto foi para cada área
      </h3>
      {referencia && (
        <p className="mt-1 text-sm text-suave">
          Ao lado, entre parênteses: {rotuloReferencia}.
        </p>
      )}
      <ul className="mt-4 space-y-3">
        {visiveis.map(([f, v]) => {
          const fatia = (100 * v) / g.total;
          return (
            <li key={f}>
              <div className="flex items-baseline justify-between gap-3">
                <span className="font-medium">{nomes[f] ?? f}</span>
                <span className="shrink-0 tabular-nums">
                  <strong>R$ {numero(fatia, 1)}</strong>
                  {referencia && (
                    <span className="text-sm text-suave">
                      {" "}
                      ({numero(referencia[f] ?? 0, 1)})
                    </span>
                  )}
                </span>
              </div>
              <div
                className="mt-1 h-2.5 w-full rounded bg-slate-100"
                aria-hidden="true"
              >
                <div
                  className="h-full rounded bg-marca-700"
                  style={{ width: `${(100 * v) / maior}%` }}
                />
              </div>
              <p className="mt-0.5 text-sm text-suave">
                {reais(v)}
                {g.pop ? ` · R$ ${numero(v / g.pop)} por morador` : ""}
              </p>
            </li>
          );
        })}
      </ul>
      {itens.length > MOSTRAR && (
        <button
          type="button"
          onClick={() => setTodas((t) => !t)}
          className="mt-4 font-semibold text-marca-700 hover:underline"
        >
          {todas
            ? "Mostrar só as 10 maiores"
            : `Mostrar todas as ${itens.length} áreas`}
        </button>
      )}
    </div>
  );
}

export function PainelGastos({ resumo }: { resumo: ResumoGastos }) {
  const ufs = ESTADOS.filter(([s]) => resumo.estados[s] || resumo.capitais[s]);
  const [uf, setUf] = useState(resumo.estados.RO ? "RO" : (ufs[0]?.[0] ?? ""));
  const [escolha, setEscolha] = useState<string>(ESTADO);
  const [dadosUf, setDadosUf] = useState<GastosUf | null>(null);
  const salvar = useUfPreferida((u) => {
    if (u && (resumo.estados[u] || resumo.capitais[u])) setUf(u);
  });

  useEffect(() => {
    let ativo = true;
    fetch(`/dados/gastos/uf/${uf}.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: GastosUf | null) => {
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
  const mediaPrefeituras = useMemo(
    () => (municipios.length > 1 ? fatias(municipios) : null),
    [municipios],
  );
  const mediaEstados = useMemo(
    () => fatias(Object.values(resumo.estados)),
    [resumo.estados],
  );

  const nomeUf = NOMES_UF[uf] ?? uf;
  const g: GastoGoverno | undefined =
    escolha === ESTADO
      ? resumo.estados[uf]
      : municipios.find((m) => String(m.codigo) === escolha);
  const ehEstado = escolha === ESTADO;
  const titulo = ehEstado
    ? uf === "DF"
      ? "Governo do Distrito Federal"
      : `Governo de ${nomeUf}`
    : `Prefeitura de ${g?.nome ?? ""}`;
  const variacao = g?.total_antes
    ? (100 * g.total) / g.total_antes - 100
    : null;

  return (
    <section
      aria-labelledby="governo"
      className="rounded-2xl border border-borda bg-white p-6 sm:p-8"
    >
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex w-full flex-col text-sm font-medium text-suave sm:w-auto">
          Estado
          <select
            value={uf}
            onChange={(e) => {
              setUf(e.target.value);
              setEscolha(ESTADO);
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
        <label className="flex w-full flex-col text-sm font-medium text-suave sm:w-auto">
          Governo
          <select
            value={escolha}
            onChange={(e) => setEscolha(e.target.value)}
            className="mt-1 w-full rounded-lg border border-borda bg-white px-3 py-2 text-base text-texto sm:w-80"
          >
            {resumo.estados[uf] && (
              <option value={ESTADO}>
                {uf === "DF"
                  ? "Governo do Distrito Federal"
                  : `Governo do estado (${nomeUf})`}
              </option>
            )}
            {municipios.map((m) => (
              <option key={m.codigo} value={String(m.codigo)}>
                Prefeitura de {m.nome}
                {m.capital ? " (capital)" : ""}
              </option>
            ))}
          </select>
        </label>
      </div>

      {g ? (
        <>
          <h2 id="governo" className="mt-6 text-2xl font-semibold">
            {titulo}, em {resumo.exercicio}
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Cartao
              titulo="Total gasto no ano"
              valor={reais(g.total)}
              detalhe={
                variacao != null && (
                  <p>
                    <span className="font-semibold">
                      {variacao > 0 ? "▲ +" : variacao < 0 ? "▼ −" : ""}
                      {numero(Math.abs(variacao), 1)}%
                    </span>{" "}
                    contra {resumo.exercicio - 1} ({reais(g.total_antes)})
                  </p>
                )
              }
            />
            <Cartao
              titulo="Gasto por morador"
              valor={g.pop ? `R$ ${numero(g.total / g.pop)}` : "—"}
              detalhe={
                g.pop ? (
                  <p className="text-suave">{numero(g.pop)} moradores</p>
                ) : undefined
              }
            />
            <Cartao
              titulo="Investimentos (obras e equipamentos)"
              valor={
                g.investimentos != null
                  ? `${numero((100 * g.investimentos) / g.total, 1)}%`
                  : "—"
              }
              detalhe={
                g.investimentos != null ? (
                  <p className="text-suave">{reais(g.investimentos)}</p>
                ) : undefined
              }
            />
            <Cartao
              titulo="Salários, aposentadorias e encargos"
              valor={
                g.pessoal != null
                  ? `${numero((100 * g.pessoal) / g.total, 1)}%`
                  : "—"
              }
              detalhe={
                g.divida != null && (
                  <p className="text-suave">
                    Juros e parcelas da dívida:{" "}
                    {numero((100 * g.divida) / g.total, 1)}%
                  </p>
                )
              }
            />
          </div>
          <Distribuicao
            g={g}
            nomes={resumo.funcoes}
            referencia={ehEstado ? mediaEstados : mediaPrefeituras}
            rotuloReferencia={
              ehEstado
                ? "a fatia no conjunto dos 27 governos estaduais"
                : `a fatia no conjunto das prefeituras de ${nomeUf}`
            }
          />
        </>
      ) : (
        <p className="mt-6 text-base">
          {escolha === ESTADO
            ? "Carregando…"
            : "Esta prefeitura ainda não entregou as contas do ano ao Tesouro Nacional."}
        </p>
      )}
    </section>
  );
}
