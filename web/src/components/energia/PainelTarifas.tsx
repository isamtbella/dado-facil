"use client";

import { useMemo, useState } from "react";
import type { Bandeira, Distribuidora, Tarifas } from "@/lib/dados";
import { useUfPreferida } from "@/lib/estado";
import { dataBR, numero } from "@/lib/formato";
import { BotaoBaixar } from "@/components/BotaoBaixar";

const reais = (v: number, casas = 2) => `R$ ${numero(v, casas)}`;

export function PainelTarifas({ tarifas, bandeira }: { tarifas: Tarifas; bandeira: Bandeira | null }) {
  const lista = tarifas.distribuidoras;
  const ordenadas = useMemo(
    () => [...lista].sort((a, b) => (a.uf ?? "ZZ").localeCompare(b.uf ?? "ZZ") || a.sigla.localeCompare(b.sigla)),
    [lista],
  );
  const [sigla, setSigla] = useState("");
  const [consumo, setConsumo] = useState(150);
  const salvar = useUfPreferida((uf) => {
    const principal = lista.find((d) => d.uf === uf && d.concessionaria) ?? lista.find((d) => d.uf === uf);
    if (principal) setSigla(principal.sigla);
  });

  const sel = lista.find((d) => d.sigla === sigla);
  const tarifa = sel?.tarifa_kwh ?? tarifas.media_concessionarias_kwh ?? 0;
  const adicional = (bandeira?.adicional_100kwh ?? 0) / 100;
  const conc = lista.filter((d) => d.concessionaria).sort((a, b) => a.tarifa_kwh - b.tarifa_kwh);
  const max = Math.max(...conc.map((d) => d.tarifa_kwh), 0.01);

  return (
    <section aria-labelledby="tarifas" className="rounded-2xl border border-borda bg-white p-6 sm:p-8">
      <h2 id="tarifas" className="text-2xl font-semibold">
        Quanto custa a energia na sua distribuidora
      </h2>
      <p className="mt-1 text-base text-suave">
        Tarifa residencial definida pela ANEEL para cada distribuidora, antes dos impostos.
      </p>

      <div className="mt-5 flex flex-wrap items-end gap-x-6 gap-y-4">
        <div className="w-full min-w-0 sm:w-auto">
          <label htmlFor="distribuidora" className="block text-sm font-medium text-suave">
            Sua distribuidora
          </label>
          <select
            id="distribuidora"
            value={sigla}
            onChange={(e) => {
              setSigla(e.target.value);
              salvar(lista.find((d) => d.sigla === e.target.value)?.uf ?? null);
            }}
            className="mt-1 w-full max-w-full rounded-lg sm:w-auto border border-borda bg-white px-3 py-2 text-lg font-semibold"
          >
            <option value="">Média das concessionárias do país</option>
            {ordenadas.map((d) => (
              <option key={`${d.sigla}-${d.uf}`} value={d.sigla}>
                {d.uf ?? "—"} · {d.sigla}
                {d.concessionaria ? "" : " (cooperativa)"}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="consumo" className="block text-sm font-medium text-suave">
            Consumo no mês (kWh)
          </label>
          <input
            id="consumo"
            type="number"
            min={0}
            step={10}
            value={consumo}
            onChange={(e) => setConsumo(Math.max(0, Number(e.target.value) || 0))}
            className="mt-1 w-32 rounded-lg border border-borda bg-white px-3 py-2 text-lg font-semibold"
          />
        </div>
      </div>

      <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-5 border-y border-borda py-6 md:grid-cols-4">
        <div>
          <dt className="text-sm text-suave">Preço do kWh</dt>
          <dd className="whitespace-nowrap text-2xl font-bold tabular-nums sm:text-3xl">{reais(tarifa, 3)}</dd>
          <dd className="text-sm text-suave">sem impostos e sem bandeira</dd>
        </div>
        <div>
          <dt className="text-sm text-suave">Energia de {numero(consumo)} kWh</dt>
          <dd className="whitespace-nowrap text-2xl font-bold tabular-nums sm:text-3xl">{reais(consumo * tarifa)}</dd>
          <dd className="text-sm text-suave">sem impostos</dd>
        </div>
        <div>
          <dt className="text-sm text-suave">Com a bandeira {bandeira ? bandeira.nome.toLowerCase() : ""}</dt>
          <dd className="whitespace-nowrap text-2xl font-bold tabular-nums sm:text-3xl">{reais(consumo * (tarifa + adicional))}</dd>
          <dd className="text-sm text-suave">
            {adicional > 0 ? `+ ${reais(consumo * adicional)} de bandeira` : "sem acréscimo de bandeira"}
          </dd>
        </div>
        <div>
          <dt className="text-sm text-suave">Último reajuste</dt>
          {sel ? (
            <>
              <dd className="whitespace-nowrap text-2xl font-bold tabular-nums sm:text-3xl">
                {sel.reajuste_pct == null ? "—" : `${sel.reajuste_pct > 0 ? "+" : ""}${numero(sel.reajuste_pct, 1)}%`}
              </dd>
              <dd className="text-sm text-suave">em vigor desde {dataBR(sel.inicio)}</dd>
            </>
          ) : (
            <dd className="mt-1 text-base text-suave">Escolha a distribuidora</dd>
          )}
        </div>
      </dl>
      <p className="mt-3 text-sm text-suave">
        Na conta de verdade entram ainda ICMS, PIS/Cofins e a contribuição de iluminação pública, que variam
        por estado e município. Por isso o valor final costuma ser bem maior.
      </p>

      <details className="mt-6 rounded-xl border border-borda p-4">
        <summary className="cursor-pointer font-semibold text-marca-700">
          Comparar todas as distribuidoras ({conc.length} concessionárias)
        </summary>
        <ol className="mt-4 space-y-2">
          {conc.map((d) => (
            <li key={`${d.sigla}-${d.uf}`} className={d.sigla === sigla ? "rounded-lg bg-marca-50 p-2" : "p-2"}>
              <div className="flex items-baseline justify-between gap-3">
                <span>
                  <span className="font-medium">{d.sigla}</span> <span className="text-suave">{d.uf}</span>
                </span>
                <span className="font-semibold tabular-nums">{reais(d.tarifa_kwh, 3)}</span>
              </div>
              <span className="mt-1 block h-2 rounded-full bg-slate-100">
                <span
                  className="block h-2 rounded-full bg-marca-600"
                  style={{ width: `${(100 * d.tarifa_kwh) / max}%` }}
                />
              </span>
            </li>
          ))}
        </ol>
      </details>
      <div className="mt-5 flex flex-wrap items-center gap-3 print:hidden">
        <BotaoBaixar<Distribuidora>
          arquivo={["tarifas", "distribuidoras", tarifas.data_ref]}
          linhas={tarifas.distribuidoras}
          fonte={`ANEEL, tarifas homologadas (B1 residencial, sem impostos e sem bandeira), ${tarifas.data_ref}`}
          colunas={[
            { titulo: "Distribuidora", valor: (d) => d.sigla },
            { titulo: "UF", valor: (d) => d.uf },
            { titulo: "Tipo", valor: (d) => d.concessionaria ? "Concessionária" : "Permissionária" },
            { titulo: "Tarifa (R$/kWh, sem impostos)", valor: (d) => d.tarifa_kwh },
            { titulo: "Em vigor desde", valor: (d) => d.inicio },
            { titulo: "Último reajuste (%)", valor: (d) => d.reajuste_pct },
          ]}
        />
        <span className="text-left text-sm text-suave">Todas as distribuidoras.</span>
      </div>
    </section>
  );
}
