"use client";

import { useEffect, useMemo, useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BotaoBaixar } from "@/components/BotaoBaixar";
import { EconomiaCidade } from "@/components/desigualdade/EconomiaCidade";
import type { BlocoRenda, CorRenda, LinhaRenda, PontoPnad, RendaUf, ResumoPib, ResumoRenda } from "@/lib/dados";
import { useUfPreferida } from "@/lib/estado";
import { ESTADOS } from "@/lib/estados";
import { numero } from "@/lib/formato";

const COR = "#0f766e";
const COR_BRASIL = "#64748b";
const NOMES_UF: Record<string, string> = Object.fromEntries(ESTADOS);
const BRASIL = "BR";
const ESTADO = "";
const reais = (v: number | null | undefined) => (v == null ? "–" : `R$ ${numero(v)}`);
const pct = (v: number | null | undefined) => (v == null ? "–" : `${numero(v, 1)}%`);
const gini = (v: number | null | undefined) => (v == null ? "–" : numero(v, 3));
/** "de Rondônia", "do Brasil" */
const de = (nome: string) => (nome === "Brasil" ? "do Brasil" : `de ${nome}`);

export const CORES_RENDA: { id: CorRenda; nome: string }[] = [
  { id: "amarela", nome: "Amarela" },
  { id: "branca", nome: "Branca" },
  { id: "indigena", nome: "Indígena" },
  { id: "parda", nome: "Parda" },
  { id: "preta", nome: "Preta" },
];

/** "23% acima de Rondônia (R$ 1.500)": diferença em %, sem dizer se é bom ou ruim. */
function contraReais(v: number | undefined, ref: number | undefined, nome: string) {
  if (v == null || ref == null || !ref) return null;
  const d = (100 * (v - ref)) / ref;
  if (Math.abs(d) < 1) return `perto ${de(nome)} (${reais(ref)})`;
  return `${numero(Math.abs(d))}% ${d > 0 ? "acima" : "abaixo"} ${de(nome)} (${reais(ref)})`;
}
/** "2,1 pontos abaixo de Rondônia (13,0%)" */
function contraPontos(v: number | undefined, ref: number | undefined, nome: string) {
  if (v == null || ref == null) return null;
  const d = v - ref;
  if (Math.abs(d) < 0.25) return `perto ${de(nome)} (${pct(ref)})`;
  return `${numero(Math.abs(d), 1)} ${Math.abs(d) >= 1.95 ? "pontos" : "ponto"} ${d > 0 ? "acima" : "abaixo"} ${de(nome)} (${pct(ref)})`;
}
/** "0,021 acima do Brasil (0,542)" */
function contraGini(v: number | undefined | null, ref: number | undefined | null, nome: string) {
  if (v == null || ref == null) return null;
  const d = v - ref;
  if (Math.abs(d) < 0.005) return `perto ${nome} (${gini(ref)})`;
  return `${numero(Math.abs(d), 3)} ${d > 0 ? "acima" : "abaixo"} ${nome} (${gini(ref)})`;
}

function Cartao({ rotulo, valor, linhas }: { rotulo: string; valor: string; linhas: (string | null)[] }) {
  return (
    <div className="min-w-0 rounded-xl border border-borda p-4">
      <p className="text-sm text-suave">{rotulo}</p>
      <p className="mt-1 text-3xl font-bold tabular-nums text-marca-800">{valor}</p>
      {linhas.filter(Boolean).map((l) => (
        <p key={l} className="mt-1 text-sm text-suave">
          {l}
        </p>
      ))}
    </div>
  );
}

type Medida = "gini" | "rdpc" | "razao";
const MEDIDAS: { id: Medida; nome: string; i: 1 | 2 | 3; formato: (v: number) => string; explica: string }[] = [
  {
    id: "gini",
    nome: "Índice de Gini",
    i: 1,
    formato: (v) => numero(v, 3),
    explica: "De 0 a 1: quanto mais perto de 1, mais a renda se concentra em poucas pessoas.",
  },
  {
    id: "rdpc",
    nome: "Renda por pessoa",
    i: 2,
    formato: (v) => `R$ ${numero(v)}`,
    explica: "Renda média de todas as fontes por morador, por mês, já corrigida pela inflação (reais do último ano).",
  },
  {
    id: "razao",
    nome: "10% com mais renda ÷ 40% com menos",
    i: 3,
    formato: (v) => `${numero(v, 1)} vezes`,
    explica: "Quantas vezes a renda média dos 10% com mais renda é maior que a dos 40% com menos renda.",
  },
];

function Serie({ local, nome, br, inicio, fim }: {
  local: PontoPnad[] | undefined;
  nome: string;
  br: PontoPnad[] | undefined;
  inicio: number;
  fim: number;
}) {
  const [medida, setMedida] = useState<Medida>("gini");
  const m = MEDIDAS.find((x) => x.id === medida)!;
  const dados = useMemo(() => {
    const anos = new Map<number, { ano: number; local?: number | null; brasil?: number | null }>();
    for (const p of br ?? []) anos.set(p[0], { ano: p[0], brasil: p[m.i] });
    if (local && local !== br) for (const p of local) anos.set(p[0], { ...(anos.get(p[0]) ?? { ano: p[0] }), local: p[m.i] });
    return [...anos.values()].sort((a, b) => a.ano - b.ano);
  }, [local, br, m.i]);
  if (dados.length < 3) return null;
  const soBrasil = !local || local === br;
  return (
    <div className="mt-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="text-xl font-semibold">
            {soBrasil ? "Brasil" : nome} de {inicio} a {fim}
          </h3>
          <p className="mt-1 max-w-3xl text-sm text-suave">
            PNAD Contínua (IBGE). {m.explica}
            {!soBrasil && " A linha cinza é o Brasil, como régua."}
          </p>
        </div>
        <div role="group" aria-label="O que mostrar no gráfico" className="flex flex-wrap gap-2">
          {MEDIDAS.map((x) => (
            <button
              key={x.id}
              type="button"
              aria-pressed={x.id === medida}
              onClick={() => setMedida(x.id)}
              className={`min-h-11 rounded-lg border px-3 text-sm font-medium ${
                x.id === medida ? "border-marca-700 bg-marca-700 text-white" : "border-borda bg-white text-texto"
              }`}
            >
              {x.nome}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-3 h-72 w-full" role="img" aria-label={`${m.nome} por ano, ${soBrasil ? "Brasil" : `${nome} e Brasil`}.`}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={dados} margin={{ top: 8, right: 16, bottom: 4, left: 8 }}>
            <CartesianGrid stroke="#e2e8f0" vertical={false} />
            <XAxis dataKey="ano" minTickGap={16} tick={{ fill: "#334155", fontSize: 13 }} />
            <YAxis
              width={72}
              domain={["auto", "auto"]}
              tick={{ fill: "#334155", fontSize: 13 }}
              tickFormatter={(v: number) => (m.id === "gini" ? numero(v, 2) : m.id === "rdpc" ? numero(v) : numero(v, 0))}
            />
            <Tooltip
              formatter={(v, n) => [m.formato(Number(v)), n === "brasil" ? "Brasil" : nome]}
              labelFormatter={(a) => String(a)}
            />
            <Line type="monotone" dataKey="brasil" stroke={COR_BRASIL} strokeDasharray={soBrasil ? undefined : "5 4"} strokeWidth={2} dot={false} isAnimationActive={false} connectNulls />
            {!soBrasil && (
              <Line type="monotone" dataKey="local" stroke={COR} strokeWidth={2.5} dot={false} isAnimationActive={false} connectNulls />
            )}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <ul className="mt-2 flex flex-wrap gap-4 text-sm text-suave">
        {!soBrasil && (
          <li className="flex items-center gap-2">
            <span className="inline-block h-0.5 w-4" style={{ background: COR }} /> {nome}
          </li>
        )}
        <li className="flex items-center gap-2">
          <span className="inline-block h-0.5 w-4" style={{ background: COR_BRASIL }} /> Brasil
        </li>
      </ul>
      <p className="mt-2 text-sm text-suave">
        Em 2020 e 2021 a coleta foi por telefone (pandemia) e o IBGE refez os pesos da pesquisa: compare esses anos
        com cuidado.
      </p>
    </div>
  );
}

function PorCor({ l, base, nomeRef }: { l: LinhaRenda; base: LinhaRenda | null; nomeRef: string }) {
  // da maior para a menor renda
  const cores = CORES_RENDA.filter((c) => l.cor?.[c.id] != null).sort((a, b) => l.cor![b.id]! - l.cor![a.id]!);
  if (cores.length < 2) return null;
  const max = Math.max(...cores.map((c) => l.cor![c.id]!), l.rdpc ?? 0, 1);
  return (
    <div className="min-w-0">
      <h3 className="text-xl font-semibold">Renda por pessoa, por cor ou raça</h3>
      <p className="mt-1 text-sm text-suave">
        Média por morador, Censo 2022. O traço é a média de todos os moradores ({reais(l.rdpc)}).
      </p>
      <ul className="mt-4 space-y-3">
        {cores.map((c) => {
          const v = l.cor![c.id]!;
          const r = base?.cor?.[c.id];
          return (
            <li key={c.id}>
              <div className="flex justify-between gap-3 text-sm">
                <span className="font-medium">{c.nome}</span>
                <span className="tabular-nums">{reais(v)}</span>
              </div>
              <div className="relative mt-1 h-2.5 rounded-full bg-slate-100" aria-hidden="true">
                <div className="h-2.5 rounded-full" style={{ width: `${(100 * v) / max}%`, background: COR }} />
                {l.rdpc != null && (
                  <div className="absolute -top-1 h-4.5 w-0.5 bg-slate-700" style={{ left: `calc(${(100 * l.rdpc) / max}% - 1px)` }} />
                )}
              </div>
              {r != null && <p className="mt-0.5 text-xs text-suave">{nomeRef}: {reais(r)}</p>}
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-xs text-suave">
        Onde há poucos moradores de um grupo (por exemplo, amarelos ou indígenas numa cidade pequena), a média vem de
        poucas pessoas da amostra e pode variar bastante.
      </p>
    </div>
  );
}

export function PainelRenda({ resumo, pib }: { resumo: ResumoRenda; pib?: ResumoPib | null }) {
  const ufs = ESTADOS.filter(([s]) => resumo.ufs[s]);
  const [uf, setUf] = useState(resumo.ufs.RO ? "RO" : BRASIL);
  const [dados, setDados] = useState<RendaUf | null>(null);
  const [codigo, setCodigo] = useState(ESTADO);
  const salvar = useUfPreferida((u) => {
    if (u && resumo.ufs[u]) setUf(u);
  });

  useEffect(() => {
    if (uf === BRASIL) return;
    let ativo = true;
    fetch(`/dados/desigualdade/uf/${uf}.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: RendaUf | null) => {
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
  const b: BlocoRenda | undefined = uf === BRASIL ? resumo.brasil : resumo.ufs[uf];
  if (!b) return null;
  const br = resumo.brasil;
  // planilhas: da maior para a menor renda por pessoa (as listas de escolha continuam em ordem alfabética)
  const porRenda = [...municipios].sort((x, y) => (y.rdpc ?? -1) - (x.rdpc ?? -1));
  const estadosPorRenda = ufs
    .map(([s, n]) => [n, resumo.ufs[s]] as [string, BlocoRenda])
    .sort((x, y) => (y[1].censo.rdpc ?? -1) - (x[1].censo.rdpc ?? -1));
  const coresPorRenda = [...CORES_RENDA].sort((a, b) => (br.censo.cor?.[b.id] ?? -1) - (br.censo.cor?.[a.id] ?? -1));
  const l: LinhaRenda = m ?? b.censo;
  const sm = resumo.salario_minimo;
  // referências: município -> estado e Brasil; estado -> Brasil; Brasil -> nenhuma
  const refs: [LinhaRenda, string][] = m
    ? [
        [b.censo, nomeUf],
        [br.censo, "Brasil"],
      ]
    : uf === BRASIL
      ? []
      : [[br.censo, "Brasil"]];

  return (
    <>
    <section aria-labelledby="renda" className="rounded-2xl border border-borda bg-white p-6 sm:p-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h2 id="renda" className="text-2xl font-semibold">
          {m ? m.nome : nomeUf}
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
        Censo {resumo.censo_ano}, em reais de julho de {resumo.censo_ano} (salário mínimo de R$ {numero(sm)}). Renda de
        todas as fontes (trabalho, aposentadoria, Bolsa Família, aluguel...) da casa, dividida pelos moradores.
      </p>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Cartao
          rotulo="Renda por pessoa (média, por mês)"
          valor={reais(l.rdpc)}
          linhas={refs.map(([r, n]) => contraReais(l.rdpc, r.rdpc, n))}
        />
        <Cartao
          rotulo="Metade dos moradores tem até (mediana)"
          valor={reais(l.mediana)}
          linhas={[
            l.mediana != null && l.rdpc != null && l.rdpc > 0
              ? `a mediana é ${numero((100 * l.mediana) / l.rdpc)}% da média: poucas rendas altas puxam a média para cima`
              : null,
            ...refs.map(([r, n]) => contraReais(l.mediana, r.mediana, n)),
          ]}
        />
        <Cartao
          rotulo={`Moradores com até 1/4 de salário mínimo por pessoa (R$ ${numero(sm / 4)})`}
          valor={pct(l.quarto)}
          linhas={["inclui quem mora em casa sem renda", ...refs.map(([r, n]) => contraPontos(l.quarto, r.quarto, n))]}
        />
        <Cartao
          rotulo="Índice de Gini (0 a 1)"
          valor={m ? "–" : gini(l.gini)}
          linhas={
            m
              ? [`O IBGE não publicou o Gini por município no Censo 2022. ${nomeUf}: ${gini(b.censo.gini)}; Brasil: ${gini(br.censo.gini)}.`]
              : ["quanto mais perto de 1, mais concentrada a renda", ...refs.map(([r, n]) => contraGini(l.gini, r.gini, de(n)))]
          }
        />
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-2">
        <PorCor l={l} base={m ? b.censo : uf === BRASIL ? null : br.censo} nomeRef={m ? nomeUf : "Brasil"} />
        {b.pnad && (
          <div className="min-w-0">
            <h3 className="text-xl font-semibold">
              {nomeUf} em {b.pnad.ano} (PNAD Contínua)
            </h3>
            <p className="mt-1 text-sm text-suave">
              Pesquisa anual do IBGE, só para o Brasil e os estados. É outra pesquisa, com outro jeito de perguntar a
              renda: os números não batem com os do Censo e não devem ser misturados.
            </p>
            <dl className="mt-4 grid gap-3 sm:grid-cols-3">
              {[
                ["Índice de Gini", gini(b.pnad.gini), uf !== BRASIL ? `Brasil: ${gini(br.pnad?.gini)}` : null],
                ["Renda por pessoa", reais(b.pnad.rdpc), uf !== BRASIL ? `Brasil: ${reais(br.pnad?.rdpc)}` : null],
                [
                  "10% com mais renda ÷ 40% com menos",
                  b.pnad.razao == null ? "–" : `${numero(b.pnad.razao, 1)} vezes`,
                  uf !== BRASIL && br.pnad?.razao != null ? `Brasil: ${numero(br.pnad.razao, 1)} vezes` : null,
                ],
              ].map(([t, v, d]) => (
                <div key={t} className="rounded-xl border border-borda p-3">
                  <dt className="text-sm text-suave">{t}</dt>
                  <dd className="mt-1 text-2xl font-bold tabular-nums text-marca-800">{v}</dd>
                  {d && <dd className="mt-0.5 text-sm text-suave">{d}</dd>}
                </div>
              ))}
            </dl>
            {m && <p className="mt-2 text-sm text-suave">A PNAD não tem números por município: aqui aparece o estado.</p>}
          </div>
        )}
      </div>

      <Serie
        local={uf === BRASIL ? undefined : b.serie}
        br={br.serie}
        nome={nomeUf}
        inicio={resumo.pnad_inicio}
        fim={resumo.pnad_ano}
      />

      <div className="mt-6 flex flex-wrap gap-x-6">
        {uf !== BRASIL && municipios.length > 0 && (
          <BotaoBaixar<LinhaRenda>
            arquivo={["renda e desigualdade", nomeUf]}
            linhas={porRenda}
            fonte={resumo.fonte_censo}
            rotulo={`Municípios de ${nomeUf} (CSV)`}
            colunas={[
              { titulo: "Município", valor: (x) => x.nome ?? "" },
              { titulo: "Código IBGE", valor: (x) => x.codigo ?? "" },
              { titulo: "Moradores considerados", valor: (x) => x.pop ?? null },
              { titulo: "Renda por pessoa, média (R$)", valor: (x) => x.rdpc ?? null },
              { titulo: "Renda por pessoa, mediana (R$)", valor: (x) => x.mediana ?? null },
              { titulo: "Até 1/4 de salário mínimo por pessoa (%)", valor: (x) => x.quarto ?? null },
              ...coresPorRenda.map((c) => ({ titulo: `Renda por pessoa, cor ${c.nome.toLowerCase()} (R$)`, valor: (x: LinhaRenda) => x.cor?.[c.id] ?? null })),
            ]}
          />
        )}
        <BotaoBaixar<[string, BlocoRenda]>
          arquivo={["renda e desigualdade", "estados"]}
          linhas={[["Brasil", br], ...estadosPorRenda]}
          fonte={`${resumo.fonte_censo}; ${resumo.fonte_pnad}`}
          rotulo="Brasil e estados (CSV)"
          colunas={[
            { titulo: "Lugar", valor: ([n]) => n },
            { titulo: `Censo ${resumo.censo_ano}: renda por pessoa, média (R$)`, valor: ([, x]) => x.censo.rdpc ?? null },
            { titulo: `Censo ${resumo.censo_ano}: mediana (R$)`, valor: ([, x]) => x.censo.mediana ?? null },
            { titulo: `Censo ${resumo.censo_ano}: até 1/4 de salário mínimo (%)`, valor: ([, x]) => x.censo.quarto ?? null },
            { titulo: `Censo ${resumo.censo_ano}: Gini`, valor: ([, x]) => x.censo.gini ?? null },
            { titulo: `PNAD ${resumo.pnad_ano}: Gini`, valor: ([, x]) => x.pnad?.gini ?? null },
            { titulo: `PNAD ${resumo.pnad_ano}: renda por pessoa (R$)`, valor: ([, x]) => x.pnad?.rdpc ?? null },
            { titulo: `PNAD ${resumo.pnad_ano}: 10% com mais ÷ 40% com menos renda`, valor: ([, x]) => x.pnad?.razao ?? null },
          ]}
        />
      </div>
    </section>
    {pib && <EconomiaCidade resumo={pib} uf={uf} codigo={codigo} rendaMes={l.rdpc} censoAno={resumo.censo_ano} />}
    </>
  );
}
