"use client";

import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BotaoBaixar } from "@/components/BotaoBaixar";
import type { CidadeTarifaZero, ResumoTransportePublico } from "@/lib/dados";
import { ESTADOS } from "@/lib/estados";
import { useUfPreferida } from "@/lib/estado";
import { numero } from "@/lib/formato";
import { contraInflacao, mesSidra, variacao } from "@/lib/transporte";

const COR_ONIBUS = "#0f766e";
const COR_GERAL = "#64748b";
const nomeUf = (uf: string) => ESTADOS.find(([s]) => s === uf)?.[1] ?? uf;

function Cartao({ titulo, valor, texto }: { titulo: string; valor: string; texto?: string | null }) {
  return (
    <div className="rounded-xl border border-borda p-4">
      <p className="text-sm text-suave">{titulo}</p>
      <p className="mt-1 text-3xl font-bold tabular-nums text-marca-800">{valor}</p>
      {texto && <p className="mt-1 text-sm">{texto}</p>}
    </div>
  );
}

export function PainelTransportePublico({ resumo }: { resumo: ResumoTransportePublico }) {
  const { passagem, tarifa_zero } = resumo;
  const [localId, setLocalId] = useState("BR");
  const [ufTz, setUfTz] = useState("");
  useUfPreferida((uf) => {
    const area = passagem.locais.find((l) => l.uf === uf);
    setLocalId(area?.id ?? "BR");
    setUfTz(uf && tarifa_zero.cidades.some((c) => c.uf === uf) ? uf : "");
  });

  const local = passagem.locais.find((l) => l.id === localId) ?? passagem.locais[0];
  const on = local.itens.onibus;
  const ge = local.itens.geral;
  const outros = passagem.itens.filter((i) => !["onibus", "geral"].includes(i.chave) && local.itens[i.chave]);
  const grafico = local.indice.map(([p, onibus, geral]) => ({ p, onibus, geral }));

  const ufsTz = [...new Set(tarifa_zero.cidades.map((c) => c.uf))].sort((a, b) => nomeUf(a).localeCompare(nomeUf(b)));
  const cidades = ufTz ? tarifa_zero.cidades.filter((c) => c.uf === ufTz) : tarifa_zero.cidades;
  const habitantes = cidades.reduce((s, c) => s + (c.populacao ?? 0), 0);
  const porAno = useMemo(() => {
    const anos = new Map<number, number>();
    for (const c of cidades) if (c.inicio) anos.set(c.inicio, (anos.get(c.inicio) ?? 0) + 1);
    return [...anos.entries()].sort((a, b) => a[0] - b[0]).map(([ano, n]) => ({ ano, n }));
  }, [cidades]);

  return (
    <div className="space-y-6">
      {/* 1. Passagem */}
      <section aria-labelledby="passagem" className="rounded-2xl border border-borda bg-white p-6 sm:p-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 id="passagem" className="text-2xl font-semibold">
            Quanto subiu a passagem
          </h2>
          <label className="flex w-full flex-col text-sm font-medium text-suave sm:w-auto">
            Onde
            <select
              value={local.id}
              onChange={(e) => setLocalId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-borda bg-white px-3 py-2 text-base text-texto sm:w-auto"
            >
              {passagem.locais.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.nome}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="mt-2 max-w-3xl text-sm text-suave">
          Preço do ônibus urbano no IPCA, de {mesSidra(passagem.inicio)} a {mesSidra(passagem.fim)}. O IBGE pesquisa
          preços no Brasil todo e em {passagem.locais.length - 1} regiões metropolitanas e capitais; se a sua cidade
          não está na lista, veja a mais próxima ou o Brasil.
        </p>
        <div className="mt-5 grid gap-4 sm:grid-cols-3">
          <Cartao
            titulo={`Ônibus urbano desde ${mesSidra(passagem.inicio)}`}
            valor={variacao(on?.desde_2020)}
            texto={contraInflacao(on?.desde_2020, ge?.desde_2020)}
          />
          <Cartao titulo="Em 12 meses" valor={variacao(on?.m12)} texto={contraInflacao(on?.m12, ge?.m12)} />
          <Cartao
            titulo={`No ano (jan a ${mesSidra(passagem.fim)})`}
            valor={variacao(on?.ano)}
            texto={contraInflacao(on?.ano, ge?.ano)}
          />
        </div>

        <h3 className="mt-8 text-xl font-semibold">Ônibus urbano e inflação geral, mês a mês</h3>
        <p className="mt-1 text-sm text-suave">
          Quanto custaria hoje o que custava 100 em dezembro de 2019. Degraus na linha do ônibus costumam ser o mês
          do reajuste da tarifa.
        </p>
        <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm" aria-hidden="true">
          <li className="inline-flex items-center gap-2">
            <span className="inline-block w-5" style={{ borderTop: `2.5px solid ${COR_ONIBUS}` }} />
            Ônibus urbano
          </li>
          <li className="inline-flex items-center gap-2">
            <span className="inline-block w-5" style={{ borderTop: `2px dashed ${COR_GERAL}` }} />
            Inflação geral (IPCA)
          </li>
        </ul>
        <div
          className="mt-3 h-72 w-full"
          role="img"
          aria-label={`Índice do ônibus urbano e da inflação geral em ${local.nome}, dezembro de 2019 igual a 100.`}
        >
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={grafico} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke="#e2e8f0" />
              <XAxis
                dataKey="p"
                tickFormatter={mesSidra}
                minTickGap={40}
                tick={{ fill: "#334155", fontSize: 13 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                domain={["auto", "auto"]}
                width={44}
                tick={{ fill: "#334155", fontSize: 13 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ stroke: "#94a3b8", strokeWidth: 1 }}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const d = payload[0].payload as { p: string; onibus: number | null; geral: number | null };
                  return (
                    <div className="rounded-lg border border-borda bg-white px-3 py-2 text-sm shadow-md">
                      <p className="font-semibold">{mesSidra(d.p)}</p>
                      {d.onibus != null && <p>Ônibus urbano: {numero(d.onibus, 1)}</p>}
                      {d.geral != null && <p>Inflação geral: {numero(d.geral, 1)}</p>}
                    </div>
                  );
                }}
              />
              <Line dataKey="geral" stroke={COR_GERAL} strokeDasharray="5 4" strokeWidth={2} dot={false} isAnimationActive={false} />
              <Line dataKey="onibus" stroke={COR_ONIBUS} strokeWidth={2.5} dot={false} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
        {local.altas.length > 0 && (
          <p className="mt-3 text-sm">
            <span className="font-medium">Meses com alta de 3% ou mais no ônibus urbano:</span>{" "}
            {local.altas.map(([p, v]) => `${mesSidra(p)} (${variacao(v)})`).join(", ")}.
          </p>
        )}

        {outros.length > 0 && (
          <>
            <h3 className="mt-8 text-xl font-semibold">Outros transportes ({local.nome})</h3>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[32rem] text-left text-base">
                <thead>
                  <tr className="border-b border-borda text-sm text-suave">
                    <th className="py-2 pr-4 font-medium">Item</th>
                    <th className="py-2 pr-4 font-medium">Desde {mesSidra(passagem.inicio)}</th>
                    <th className="py-2 pr-4 font-medium">12 meses</th>
                    <th className="py-2 font-medium">No ano</th>
                  </tr>
                </thead>
                <tbody>
                  {[...outros, ...passagem.itens.filter((i) => i.chave === "geral")].map((i) => (
                    <tr key={i.chave} className="border-b border-borda/60">
                      <td className="py-2 pr-4">{i.nome}</td>
                      <td className="py-2 pr-4 tabular-nums">{variacao(local.itens[i.chave]?.desde_2020)}</td>
                      <td className="py-2 pr-4 tabular-nums">{variacao(local.itens[i.chave]?.m12)}</td>
                      <td className="py-2 tabular-nums">{variacao(local.itens[i.chave]?.ano)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-sm text-suave">
              &quot;Sem dado&quot; quando o item não existe na área ou entrou no IPCA depois de 2020 (integração e
              aplicativo).
            </p>
          </>
        )}
      </section>

      {/* 2. Tarifa zero */}
      <section aria-labelledby="tarifa-zero" className="rounded-2xl border border-borda bg-white p-6 sm:p-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 id="tarifa-zero" className="text-2xl font-semibold">
            Cidades com tarifa zero
          </h2>
          <label className="flex w-full flex-col text-sm font-medium text-suave sm:w-auto">
            Estado
            <select
              value={ufTz}
              onChange={(e) => setUfTz(e.target.value)}
              className="mt-1 w-full rounded-lg border border-borda bg-white px-3 py-2 text-base text-texto sm:w-auto"
            >
              <option value="">Todo o Brasil</option>
              {ufsTz.map((uf) => (
                <option key={uf} value={uf}>
                  {nomeUf(uf)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="mt-2 max-w-3xl text-sm text-suave">
          Cidades onde o transporte coletivo é gratuito para todos, todos os dias, no mapeamento colaborativo. A coluna
          &quot;O que é gratuito&quot; mostra quando vale só para um tipo de transporte.
        </p>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <Cartao
            titulo={ufTz ? `Cidades em ${nomeUf(ufTz)}` : "Cidades no Brasil"}
            valor={numero(cidades.length)}
          />
          <Cartao titulo="Moradores dessas cidades" valor={numero(habitantes)} texto="pela população de 2024 da planilha" />
        </div>

        {porAno.length > 1 && (
          <>
            <h3 className="mt-8 text-xl font-semibold">Ano em que a tarifa zero começou</h3>
            <div className="mt-3 h-60 w-full" role="img" aria-label="Quantas cidades começaram a tarifa zero em cada ano.">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={porAno} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                  <CartesianGrid vertical={false} stroke="#e2e8f0" />
                  <XAxis dataKey="ano" tick={{ fill: "#334155", fontSize: 13 }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} width={32} tick={{ fill: "#334155", fontSize: 13 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    cursor={{ fill: "#f1f5f9" }}
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const d = payload[0].payload as { ano: number; n: number };
                      return (
                        <div className="rounded-lg border border-borda bg-white px-3 py-2 text-sm shadow-md">
                          {d.ano}: {d.n} {d.n === 1 ? "cidade" : "cidades"}
                        </div>
                      );
                    }}
                  />
                  <Bar dataKey="n" fill={COR_ONIBUS} radius={[4, 4, 0, 0]} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </>
        )}

        <details className="mt-6">
          <summary className="cursor-pointer font-semibold text-marca-700">
            Ver a lista ({numero(cidades.length)} {cidades.length === 1 ? "cidade" : "cidades"})
          </summary>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[36rem] text-left text-base">
              <thead>
                <tr className="border-b border-borda text-sm text-suave">
                  <th className="py-2 pr-4 font-medium">Cidade</th>
                  <th className="py-2 pr-4 font-medium">Desde</th>
                  <th className="py-2 pr-4 font-medium">Moradores</th>
                  <th className="py-2 font-medium">O que é gratuito</th>
                </tr>
              </thead>
              <tbody>
                {cidades.map((c) => (
                  <tr key={c.codigo} className="border-b border-borda/60">
                    <td className="py-2 pr-4">
                      {c.nome} ({c.uf})
                    </td>
                    <td className="py-2 pr-4 tabular-nums">{c.inicio ?? "–"}</td>
                    <td className="py-2 pr-4 tabular-nums">{c.populacao != null ? numero(c.populacao) : "–"}</td>
                    <td className="py-2">{c.tipo ?? "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
        <div className="mt-6">
          <BotaoBaixar<CidadeTarifaZero>
            arquivo={["transporte publico", "tarifa zero"]}
            linhas={cidades}
            fonte={`${tarifa_zero.fonte}, ${tarifa_zero.link}`}
            colunas={[
              { titulo: "Cidade", valor: (c) => c.nome },
              { titulo: "UF", valor: (c) => c.uf },
              { titulo: "Código IBGE", valor: (c) => c.codigo },
              { titulo: "Início", valor: (c) => c.inicio },
              { titulo: "População (2024)", valor: (c) => c.populacao },
              { titulo: "O que é gratuito", valor: (c) => c.tipo },
            ]}
          />
        </div>
      </section>
    </div>
  );
}
