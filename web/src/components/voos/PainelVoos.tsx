"use client";

import { useMemo, useRef, useState } from "react";
import type { CompanhiasVoos, LocalVoos, MensalVoos, ResumoVoos } from "@/lib/dados";
import { useUfPreferida } from "@/lib/estado";
import { numero } from "@/lib/formato";
import { GraficoPontualidade } from "./GraficoPontualidade";
import { BotaoBaixar } from "@/components/BotaoBaixar";

const nomeExtra = (a: LocalVoos) => (a.cidade && a.nome !== a.cidade ? `${a.nome} ` : "");
const rotuloAeroporto = (a: LocalVoos) =>
  `${a.cidade ?? a.nome} (${a.uf ?? "?"}) · ${nomeExtra(a)}${a.iata ?? a.local}`;

function Diferenca({ pp }: { pp: number | null }) {
  if (pp == null) return <span className="text-suave">sem comparação</span>;
  const classe = pp > 0 ? "text-green-700" : pp < 0 ? "text-red-700" : "text-suave";
  const texto = pp === 0 ? "igual" : `${pp > 0 ? "+" : ""}${numero(pp, 1)} ponto${Math.abs(pp) === 1 ? "" : "s"}`;
  return <span className={`font-semibold ${classe}`}>{texto}</span>;
}

function Barra({ pct }: { pct: number | null }) {
  return (
    <span className="mt-1 block h-2 rounded-full bg-slate-100">
      <span className="block h-2 rounded-full bg-marca-600" style={{ width: `${pct ?? 0}%` }} />
    </span>
  );
}

export function PainelVoos({
  resumo,
  mensal,
  companhias,
}: {
  resumo: ResumoVoos;
  mensal: MensalVoos;
  companhias: CompanhiasVoos;
}) {
  const [local, setLocal] = useState("BR");
  // Com estado salvo, abre no aeroporto com mais voos desse estado
  const salvar = useUfPreferida((u) => {
    const principal = resumo.locais.filter((l) => l.uf === u).sort((a, b) => b.voos - a.voos)[0];
    if (principal) setLocal(principal.local);
  });
  const detalheRef = useRef<HTMLElement>(null);
  const { mes_ref, tolerancia_min } = resumo;

  const sel = resumo.locais.find((l) => l.local === local) ?? resumo.locais[0];
  const aeroportos = resumo.locais.filter((l) => l.local !== "BR");
  const porCidade = useMemo(
    () => [...aeroportos].sort((a, b) => (a.cidade ?? a.nome).localeCompare(b.cidade ?? b.nome, "pt-BR")),
    [aeroportos],
  );
  const ranking = useMemo(
    () => [...aeroportos].sort((a, b) => (b.pct_no_horario ?? 0) - (a.pct_no_horario ?? 0)),
    [aeroportos],
  );
  const listaCias = companhias[local] ?? [];
  const titulo =
    local === "BR" ? "no Brasil" : `em ${sel.cidade ?? sel.nome}${nomeExtra(sel) ? ` (${sel.nome})` : ""}`;

  const escolher = (novo: string) => {
    setLocal(novo);
    detalheRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="space-y-6">
      {/* Passo 1: aeroporto e números do mês */}
      <section
        ref={detalheRef}
        aria-labelledby="detalhe"
        className="scroll-mt-6 rounded-2xl border border-borda bg-white p-6 sm:p-8"
      >
        <label htmlFor="aeroporto" className="block text-sm font-medium text-suave">
          Escolha o aeroporto de partida
        </label>
        <select
          id="aeroporto"
          value={local}
          onChange={(e) => {
            setLocal(e.target.value);
            const a = resumo.locais.find((l) => l.local === e.target.value);
            salvar(a?.uf ?? null);
          }}
          className="mt-1 w-full max-w-xl rounded-lg border border-borda bg-white px-3 py-2 text-lg font-semibold"
        >
          <option value="BR">Todos os aeroportos do Brasil</option>
          {porCidade.map((a) => (
            <option key={a.local} value={a.local}>
              {rotuloAeroporto(a)}
            </option>
          ))}
        </select>

        <h2 id="detalhe" className="mt-6 text-2xl font-semibold">
          Decolagens {titulo}
        </h2>
        <p className="mt-1 text-lg text-suave">Voos domésticos regulares em {mes_ref.rotulo}.</p>

        <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-5 border-y border-borda py-6 md:grid-cols-4">
          <div>
            <dt className="text-sm text-suave">No horário</dt>
            <dd className="text-3xl font-bold tabular-nums">{numero(sel.pct_no_horario, 1)}%</dd>
            <dd className="text-sm text-suave">
              vs. {mes_ref.ano - 1}: <Diferenca pp={sel.dif_ano_anterior_pp} />
            </dd>
          </div>
          <div>
            <dt className="text-sm text-suave">Atrasados (mais de {tolerancia_min} min)</dt>
            <dd className="text-3xl font-bold tabular-nums">{numero(sel.pct_atrasados, 1)}%</dd>
          </div>
          <div>
            <dt className="text-sm text-suave">Cancelados</dt>
            <dd className="text-3xl font-bold tabular-nums">{numero(sel.pct_cancelados, 1)}%</dd>
          </div>
          <div>
            <dt className="text-sm text-suave">Voos programados</dt>
            <dd className="text-3xl font-bold tabular-nums">{numero(sel.voos)}</dd>
          </div>
        </dl>

        <h3 className="mt-6 text-lg font-semibold">Voos no horário, mês a mês</h3>
        <p className="text-sm text-suave">Passe o mouse ou toque no gráfico para ver cada mês.</p>
        <GraficoPontualidade pontos={mensal[local] ?? []} />
      </section>

      {/* Passo 2: companhias */}
      <section aria-labelledby="companhias" className="rounded-2xl border border-borda bg-white p-6 sm:p-8">
        <h2 id="companhias" className="text-2xl font-semibold">
          Por companhia aérea {titulo}
        </h2>
        <p className="mt-1 text-base text-suave">Decolagens em {mes_ref.rotulo}.</p>
        {listaCias.length === 0 ? (
          <p className="mt-4 text-suave">Sem companhias com voos suficientes para comparar.</p>
        ) : (
          <div className="mt-5 overflow-x-auto">
            <table className="w-full text-left text-base">
              <thead className="border-b border-borda text-sm text-suave">
                <tr>
                  <th className="py-2 pr-4 font-medium">Companhia</th>
                  <th className="py-2 pr-4 text-center font-medium">Voos</th>
                  <th className="text-center w-2/5 py-2 pr-4 font-medium">No horário</th>
                  <th className="py-2 text-center font-medium">Cancelados</th>
                </tr>
              </thead>
              <tbody>
                {listaCias.map((c) => (
                  <tr key={c.empresa} className="border-b border-borda/70">
                    <td className="py-3 pr-4 font-medium">{c.companhia}</td>
                    <td className="py-3 pr-4 text-center tabular-nums">{numero(c.voos)}</td>
                    <td className="text-center py-3 pr-4">
                      <span className="font-semibold tabular-nums">{numero(c.pct_no_horario, 1)}%</span>
                      <Barra pct={c.pct_no_horario} />
                    </td>
                    <td className="py-3 text-center tabular-nums">{numero(c.pct_cancelados, 1)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Passo 3: ranking dos aeroportos */}
      <section aria-labelledby="aeroportos">
        <h2 id="aeroportos" className="text-2xl font-semibold">
          Todos os aeroportos
        </h2>
        <p className="mb-4 text-base text-suave">
          Do mais pontual para o menos pontual em {mes_ref.rotulo}. Só entram aeroportos com pelo menos 100
          decolagens no mês. Clique para ver os detalhes.
        </p>
        <ul className="grid gap-3 md:grid-cols-2">
          {ranking.map((a) => (
            <li key={a.local}>
              <button
                onClick={() => escolher(a.local)}
                aria-pressed={a.local === local}
                className={`w-full rounded-xl border bg-white px-4 py-3 text-left transition hover:shadow-md ${
                  a.local === local ? "border-marca-600 ring-2 ring-marca-600" : "border-borda"
                }`}
              >
                <span className="flex items-baseline justify-between gap-2">
                  <span>
                    <span className="text-lg font-semibold">{a.cidade ?? a.nome}</span>{" "}
                    <span className="text-suave">
                      {a.uf} · {a.iata ?? a.local}
                    </span>
                  </span>
                  <span className="font-semibold tabular-nums">{numero(a.pct_no_horario, 1)}%</span>
                </span>
                <Barra pct={a.pct_no_horario} />
                <span className="mt-2 flex justify-between text-sm text-suave">
                  <span>{a.nome !== a.cidade ? a.nome : ""}</span>
                  <span>
                    {numero(a.voos)} voos · {numero(a.pct_cancelados, 1)}% cancelados
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <BotaoBaixar<LocalVoos>
          arquivo={["voos", "aeroportos", resumo.mes_ref.rotulo]}
          linhas={resumo.locais}
          fonte={`ANAC, Voo Regular Ativo (VRA), ${resumo.mes_ref.rotulo}`}
          colunas={[
            { titulo: "Local", valor: (l) => l.nome },
            { titulo: "IATA", valor: (l) => l.iata },
            { titulo: "Cidade", valor: (l) => l.cidade },
            { titulo: "UF", valor: (l) => l.uf },
            { titulo: "Voos no mês", valor: (l) => l.voos },
            { titulo: `% no horário (até ${resumo.tolerancia_min} min)`, valor: (l) => l.pct_no_horario },
            { titulo: "% atrasados", valor: (l) => l.pct_atrasados },
            { titulo: "% cancelados", valor: (l) => l.pct_cancelados },
            { titulo: "% no horário no mesmo mês do ano anterior", valor: (l) => l.pct_ano_anterior },
          ]}
        />
        <span className="text-left text-sm text-suave">Brasil e todos os aeroportos.</span>
      </div>
    </div>
  );
}
