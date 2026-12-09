"use client";

import { useMemo, useState } from "react";
import { ArrowDownRight, ArrowUpRight, Minus, Search } from "lucide-react";
import type { ItemAlimento, PontoAlimentos, ResumoAlimentos } from "@/lib/dados";
import { useUfPreferida } from "@/lib/estado";
import { numero } from "@/lib/formato";
import { COR_COMIDA, COR_GERAL, GraficoInflacao } from "./GraficoInflacao";
import { BotaoBaixar } from "@/components/BotaoBaixar";

// Itens do dia a dia, pelo começo do nome no IPCA
const CESTA = [
  "Arroz", "Feijão - carioca", "Café moído", "Leite longa vida", "Ovo de galinha", "Frango inteiro",
  "Pão francês", "Tomate", "Batata-inglesa", "Banana - prata", "Óleo de soja", "Açúcar refinado",
];

// minúsculas e sem acento, para "acucar" achar "Açúcar"
const normalizar = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

const pct = (v: number | null, casas = 1) => (v == null ? "—" : `${v > 0 ? "+" : ""}${numero(v, casas)}%`);

function Variacao({ v, grande = false }: { v: number | null; grande?: boolean }) {
  const Icone = v == null || Math.abs(v) < 0.05 ? Minus : v > 0 ? ArrowUpRight : ArrowDownRight;
  const classe = v == null ? "text-suave" : v > 0 ? "text-red-700" : v < 0 ? "text-green-700" : "text-suave";
  return (
    <span className={`inline-flex items-center gap-1 font-semibold tabular-nums ${classe}`}>
      <Icone size={grande ? 24 : 18} aria-hidden="true" />
      {pct(v)}
    </span>
  );
}

function Lista({ itens, titulo, id }: { itens: ItemAlimento[]; titulo: string; id: string }) {
  const max = Math.max(1, ...itens.map((i) => Math.abs(i[3] ?? 0)));
  return (
    <section aria-labelledby={id} className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
      <h2 id={id} className="text-2xl font-semibold">
        {titulo}
      </h2>
      <p className="mt-1 text-base text-suave">Variação de preço em 12 meses.</p>
      <ol className="mt-5 space-y-3">
        {itens.map(([nome, codigo, , v12]) => (
          <li key={codigo}>
            <div className="flex items-baseline justify-between gap-3">
              <span className="font-medium">{nome}</span>
              <Variacao v={v12} />
            </div>
            <span className="mt-1 block h-2 rounded-full bg-slate-100">
              <span
                className="block h-2 rounded-full"
                style={{
                  width: `${(100 * Math.abs(v12 ?? 0)) / max}%`,
                  background: (v12 ?? 0) >= 0 ? "#b91c1c" : "#15803d",
                }}
              />
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function PainelAlimentos({
  resumo,
  itens,
  serie,
}: {
  resumo: ResumoAlimentos;
  itens: Record<string, ItemAlimento[]>;
  serie: Record<string, PontoAlimentos[]>;
}) {
  const [local, setLocal] = useState("BR");
  const [busca, setBusca] = useState("");
  const [todos, setTodos] = useState(false);
  // O IPCA só cobre algumas áreas: usa a do estado salvo, se houver
  const salvar = useUfPreferida((u) => {
    const area = resumo.locais.find((l) => l.nome.endsWith(`- ${u}`));
    if (area) setLocal(area.local);
  });
  const sel = resumo.locais.find((l) => l.local === local) ?? resumo.locais[0];
  const lista = useMemo(() => itens[local] ?? [], [itens, local]);
  const subitens = lista.filter((i) => i[2] === "subitem" && i[3] != null);
  const resultados = useMemo(() => {
    const termo = normalizar(busca.trim());
    const ordenados = [...subitens].sort((a, b) => a[0].localeCompare(b[0], "pt-BR"));
    return termo ? ordenados.filter((i) => normalizar(i[0]).includes(termo)) : ordenados;
  }, [subitens, busca]);
  const subiram = subitens.filter((i) => (i[3] ?? 0) > 0).slice(0, 8);
  const cairam = [...subitens]
    .filter((i) => (i[3] ?? 0) < 0)
    .sort((a, b) => (a[3] ?? 0) - (b[3] ?? 0))
    .slice(0, 8);
  const cesta = CESTA.map((nome) => lista.find((i) => i[0].startsWith(nome))).filter((i): i is ItemAlimento => !!i);
  const noLocal = local === "BR" ? "no Brasil" : `em ${sel.nome}`;

  return (
    <div className="space-y-6">
      <section aria-labelledby="detalhe" className="rounded-2xl border border-borda bg-white p-6 sm:p-8">
        <label htmlFor="local" className="block text-sm font-medium text-suave">
          Escolha o local
        </label>
        <select
          id="local"
          value={local}
          onChange={(e) => {
            setLocal(e.target.value);
            const uf = resumo.locais.find((l) => l.local === e.target.value)?.nome.match(/- ([A-Z]{2})$/)?.[1];
            salvar(uf ?? null);
          }}
          className="mt-1 rounded-lg border border-borda bg-white px-3 py-2 text-lg font-semibold"
        >
          {resumo.locais.map((l) => (
            <option key={l.local} value={l.local}>
              {l.local === "BR" ? "Brasil" : l.nome}
            </option>
          ))}
        </select>

        <h2 id="detalhe" className="mt-6 text-2xl font-semibold">
          Preço da comida {noLocal}
        </h2>
        <p className="mt-1 text-lg text-suave">
          {sel.domicilio_12m == null
            ? `Dados até ${resumo.mes_ref.rotulo}.`
            : sel.domicilio_12m >= 0
              ? `Em 12 meses até ${resumo.mes_ref.rotulo}, a comida comprada para fazer em casa ficou ${numero(sel.domicilio_12m, 1)}% mais cara.`
              : `Em 12 meses até ${resumo.mes_ref.rotulo}, a comida comprada para fazer em casa ficou ${numero(-sel.domicilio_12m, 1)}% mais barata.`}
        </p>

        <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-5 border-y border-borda py-6 md:grid-cols-4">
          <div>
            <dt className="text-sm text-suave">Comida em casa, 12 meses</dt>
            <dd className="text-3xl">
              <Variacao v={sel.domicilio_12m} grande />
            </dd>
          </div>
          <div>
            <dt className="text-sm text-suave">Comida em casa, no mês</dt>
            <dd className="text-3xl">
              <Variacao v={sel.domicilio_mes} grande />
            </dd>
          </div>
          <div>
            <dt className="text-sm text-suave">Toda a alimentação, 12 meses</dt>
            <dd className="text-3xl">
              <Variacao v={sel.alimentos_12m} grande />
            </dd>
            <dd className="text-sm text-suave">inclui comer fora</dd>
          </div>
          <div>
            <dt className="text-sm text-suave">Inflação geral, 12 meses</dt>
            <dd className="text-3xl">
              <Variacao v={sel.geral_12m} grande />
            </dd>
            <dd className="text-sm text-suave">todos os produtos e serviços</dd>
          </div>
        </dl>

        {cesta.length > 0 && (
          <>
            <h3 className="mt-6 text-lg font-semibold">Itens do dia a dia</h3>
            <p className="text-sm text-suave">Quanto o preço mudou em 12 meses.</p>
            <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {cesta.map(([nome, codigo, , v12]) => (
                <li key={codigo} className="rounded-xl border border-borda px-4 py-3">
                  <p className="font-medium">{nome}</p>
                  <p className="mt-1 text-xl">
                    <Variacao v={v12} />
                  </p>
                </li>
              ))}
            </ul>
          </>
        )}

        <h3 className="mt-8 text-lg font-semibold">Comida em casa x inflação geral</h3>
        <ul className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm text-suave" aria-label="Legenda">
          <li className="flex items-center gap-2">
            <span className="h-1 w-5 rounded" style={{ background: COR_COMIDA }} aria-hidden="true" />
            Comida em casa
          </li>
          <li className="flex items-center gap-2">
            <span className="h-0.5 w-5" style={{ background: COR_GERAL }} aria-hidden="true" />
            Inflação geral
          </li>
        </ul>
        <GraficoInflacao pontos={serie[local] ?? []} />
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Lista itens={subiram} titulo="O que mais subiu" id="subiram" />
        <Lista itens={cairam} titulo="O que mais caiu" id="cairam" />
      </div>

      <section aria-labelledby="procurar" className="rounded-2xl border border-borda bg-white p-6 sm:p-8">
        <h2 id="procurar" className="text-2xl font-semibold">
          Procure um alimento
        </h2>
        <p className="mt-1 text-left text-base text-suave">
          São {subitens.length} itens pesquisados pelo IBGE. Digite parte do nome, como &quot;carne&quot;, &quot;leite&quot; ou
          &quot;açúcar&quot;.
        </p>
        <div className="relative mt-4 max-w-xl">
          <Search
            size={20}
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-suave"
          />
          <label htmlFor="busca-alimento" className="sr-only">
            Nome do alimento
          </label>
          <input
            id="busca-alimento"
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Ex.: carne, leite, açúcar"
            autoComplete="off"
            className="w-full rounded-lg border border-borda bg-white py-3 pl-10 pr-3 text-lg"
          />
        </div>

        {busca.trim() !== "" || todos ? (
          resultados.length === 0 ? (
            <p className="mt-4 text-left text-base">
              Nenhum alimento com &quot;{busca.trim()}&quot;. Tente outra palavra, como o nome mais comum do produto.
            </p>
          ) : (
            <>
              <p className="mt-4 text-left text-sm text-suave" aria-live="polite">
                {busca.trim() !== ""
                  ? `${resultados.length} ${resultados.length === 1 ? "alimento encontrado" : "alimentos encontrados"}`
                  : `Todos os ${resultados.length} alimentos`}
              </p>
              <div className="mt-2 overflow-x-auto">
                <table className="w-full text-left text-base">
                  <thead className="border-b border-borda text-sm text-suave">
                    <tr>
                      <th className="py-2 pr-4 font-medium">Alimento</th>
                      <th className="px-4 py-2 text-center font-medium">No mês</th>
                      <th className="py-2 pl-4 text-center font-medium">Em 12 meses</th>
                    </tr>
                  </thead>
                  <tbody>
                    {resultados.map(([nome, codigo, , v12, vmes]) => (
                      <tr key={codigo} className="border-b border-borda/70">
                        <td className="py-2 pr-4">{nome}</td>
                        <td className="px-4 py-2 text-center tabular-nums">{pct(vmes, 2)}</td>
                        <td className="py-2 pl-4 text-center tabular-nums">{pct(v12, 2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )
        ) : null}

        {busca.trim() === "" && (
          <button
            type="button"
            onClick={() => setTodos((t) => !t)}
            className="mt-4 min-h-11 font-semibold text-marca-700 hover:underline"
          >
            {todos ? "Esconder a lista" : `Ver todos os ${subitens.length} alimentos`}
          </button>
        )}
      </section>
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <BotaoBaixar<ItemAlimento>
          arquivo={["alimentos", sel.nome, resumo.mes_ref.rotulo]}
          linhas={lista}
          fonte={`IBGE, IPCA (tabela 7060), ${resumo.mes_ref.rotulo}`}
          colunas={[
            { titulo: "Local", valor: () => sel.nome },
            { titulo: "Alimento", valor: (i) => i[0] },
            { titulo: "Código IPCA", valor: (i) => i[1] },
            { titulo: "Nível", valor: (i) => i[2] },
            { titulo: "Variação em 12 meses (%)", valor: (i) => i[3] },
            { titulo: `Variação em ${resumo.mes_ref.rotulo} (%)`, valor: (i) => i[4] },
          ]}
        />
        <span className="text-left text-sm text-suave">Todos os alimentos do lugar escolhido.</span>
      </div>
    </div>
  );
}
