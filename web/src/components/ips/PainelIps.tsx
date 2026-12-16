"use client";

import { useEffect, useMemo, useState } from "react";
import { BotaoBaixar } from "@/components/BotaoBaixar";
import type { BlocoIps, IpsUf, LinhaIps, ResumoIps } from "@/lib/dados";
import { useUfPreferida } from "@/lib/estado";
import { ESTADOS } from "@/lib/estados";
import { numero } from "@/lib/formato";

const COR = "#0f766e";
const NOMES_UF = Object.fromEntries(ESTADOS);
const BRASIL = "BR";
const ESTADO = "";
const n1 = (v: number | null | undefined) => (v == null ? "–" : numero(v, 1));

/** Diferença em pontos, em palavras (sem juízo de "melhor/pior" do lugar como um todo). */
function diferenca(v: number | null | undefined, ref: number | null | undefined, nomeRef: string) {
  if (v == null || ref == null) return null;
  const d = v - ref;
  if (Math.abs(d) < 0.5) return `perto da média ${nomeRef} (${n1(ref)})`;
  return `${n1(Math.abs(d))} ${Math.abs(d) >= 1.95 ? "pontos" : "ponto"} ${d > 0 ? "acima" : "abaixo"} da média ${nomeRef} (${n1(ref)})`;
}

function Cartao({ rotulo, valor, detalhe }: { rotulo: string; valor: string; detalhe?: string | null }) {
  return (
    <div className="min-w-0 rounded-xl border border-borda p-4">
      <p className="text-sm text-suave">{rotulo}</p>
      <p className="mt-1 text-3xl font-bold tabular-nums text-marca-800">{valor}</p>
      {detalhe && <p className="mt-1 text-sm text-suave">{detalhe}</p>}
    </div>
  );
}

/** Barra de 0 a 100 com um traço na média de referência. */
function Barra({ nome, v, ref, nomeRef, indicadores }: {
  nome: string;
  v: number | null;
  ref: number | null | undefined;
  nomeRef: string;
  indicadores: string[];
}) {
  return (
    <li>
      <div className="flex justify-between gap-3 text-sm">
        <span className="font-medium">{nome}</span>
        <span className="tabular-nums text-suave">{v == null ? "sem nota" : `${n1(v)} de 100`}</span>
      </div>
      <div className="relative mt-1 h-2.5 rounded-full bg-slate-100" aria-hidden="true">
        {v != null && <div className="h-2.5 rounded-full" style={{ width: `${v}%`, background: COR }} />}
        {ref != null && (
          <div className="absolute -top-1 h-4.5 w-0.5 bg-slate-700" style={{ left: `calc(${ref}% - 1px)` }} />
        )}
      </div>
      {ref != null && v != null && <p className="mt-1 text-xs text-suave">{diferenca(v, ref, nomeRef)}</p>}
      <details className="mt-1 text-xs text-suave">
        <summary className="cursor-pointer">O que entra nesta nota</summary>
        <ul className="mt-1 list-disc pl-5">
          {indicadores.map((i) => (
            <li key={i}>{i}</li>
          ))}
        </ul>
      </details>
    </li>
  );
}

export function PainelIps({ resumo }: { resumo: ResumoIps }) {
  const ufs = ESTADOS.filter(([s]) => resumo.ufs[s]);
  const [uf, setUf] = useState(resumo.ufs.RO ? "RO" : BRASIL);
  const [dados, setDados] = useState<IpsUf | null>(null);
  const [codigo, setCodigo] = useState(ESTADO);
  const salvar = useUfPreferida((u) => {
    if (u && resumo.ufs[u]) setUf(u);
  });

  useEffect(() => {
    if (uf === BRASIL) return;
    let ativo = true;
    fetch(`/dados/ips/uf/${uf}.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: IpsUf | null) => {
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
  const b: BlocoIps | undefined = uf === BRASIL ? resumo.brasil : resumo.ufs[uf];
  if (!b) return null;
  const l: LinhaIps = m ?? b;
  const br = resumo.brasil;
  // referência da comparação: município -> média do estado; estado -> média do Brasil; Brasil -> nenhuma
  const ref: LinhaIps | null = m ? b : uf === BRASIL ? null : br;
  const nomeRef = m ? `dos municípios de ${nomeUf}` : "dos municípios do Brasil";
  let k = 0;
  const comps = resumo.estrutura.map((d) => d.componentes.map((c) => ({ ...c, i: k++ })));

  return (
    <section aria-labelledby="ips" className="rounded-2xl border border-borda bg-white p-6 sm:p-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h2 id="ips" className="text-2xl font-semibold">
          {m ? m.nome : uf === BRASIL ? "Brasil" : nomeUf}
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
                <option value={ESTADO}>Todo o estado (média)</option>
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
        IPS Brasil {resumo.edicao}. Notas de 0 a 100: quanto maior, melhor.{" "}
        {m
          ? `O traço em cada barra é a média dos municípios de ${nomeUf}.`
          : uf === BRASIL
            ? `Média simples dos ${numero(b.municipios)} municípios.`
            : `Média simples dos ${numero(b.municipios)} municípios do estado; o traço em cada barra é a média do Brasil.`}
      </p>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Cartao
          rotulo="Índice de Progresso Social"
          valor={n1(l.ips)}
          detalhe={ref ? diferenca(l.ips, ref.ips, nomeRef) : "de 100"}
        />
        {resumo.estrutura.map((d, i) => (
          <Cartao
            key={d.chave}
            rotulo={d.nome}
            valor={n1(l.d[i])}
            detalhe={ref ? diferenca(l.d[i], ref.d[i], nomeRef) : "de 100"}
          />
        ))}
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-3">
        {resumo.estrutura.map((d, j) => (
          <div key={d.chave} className="min-w-0">
            <h3 className="text-xl font-semibold">{d.nome}</h3>
            <ul className="mt-3 space-y-4">
              {comps[j].map((c) => (
                <Barra
                  key={c.chave}
                  nome={c.nome}
                  v={l.c[c.i]}
                  ref={ref?.c[c.i]}
                  nomeRef={nomeRef}
                  indicadores={c.indicadores}
                />
              ))}
            </ul>
          </div>
        ))}
      </div>

      {uf !== BRASIL && municipios.length > 0 && (
        <div className="mt-6">
          <BotaoBaixar<LinhaIps>
            arquivo={["progresso social", nomeUf]}
            linhas={municipios}
            fonte={`${resumo.fonte}, ipsbrasil.org.br`}
            colunas={[
              { titulo: "Município", valor: (x) => x.nome ?? "" },
              { titulo: "Código IBGE", valor: (x) => x.codigo ?? "" },
              { titulo: "Índice de Progresso Social", valor: (x) => x.ips },
              ...resumo.estrutura.map((d, i) => ({ titulo: d.nome, valor: (x: LinhaIps) => x.d[i] })),
              ...comps.flat().map((c) => ({ titulo: c.nome, valor: (x: LinhaIps) => x.c[c.i] })),
            ]}
          />
        </div>
      )}
    </section>
  );
}
