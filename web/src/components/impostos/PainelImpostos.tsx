"use client";

import { useState } from "react";
import { useUfPreferida } from "@/lib/estado";
import { ESTADOS } from "@/lib/estados";
import { dataBR, numero } from "@/lib/formato";
import { ICMS_COMBUSTIVEIS, ICMS_CONFERIDO, ICMS_GERAL, IPVA, KG_BOTIJAO, icmsEm } from "@/lib/impostos";
import { BotaoBaixar } from "@/components/BotaoBaixar";

const NOMES_UF = Object.fromEntries(ESTADOS);
const pct = (v: number) => `${numero(v, v % 1 ? 1 : 0)}%`;

export function PainelImpostos() {
  const [uf, setUf] = useState("");
  const salvar = useUfPreferida((u) => {
    if (u && ICMS_GERAL[u]) setUf(u);
  });
  const icms = ICMS_GERAL[uf] as (typeof ICMS_GERAL)[string] | undefined;
  const ipva = IPVA[uf] as (typeof IPVA)[string] | undefined;
  const ranking = Object.entries(ICMS_GERAL).sort((a, b) => b[1].aliquota - a[1].aliquota || a[0].localeCompare(b[0]));
  const maiores = icms ? ranking.filter(([, v]) => v.aliquota > icms.aliquota).length : 0;
  const iguais = icms ? ranking.filter(([, v]) => v.aliquota === icms.aliquota).length : 0;
  const combustivel = icmsEm(new Date().toISOString().slice(0, 10)) ?? ICMS_COMBUSTIVEIS[ICMS_COMBUSTIVEIS.length - 1];

  return (
    <div className="space-y-6">
      <section aria-labelledby="seu-estado" className="rounded-2xl border border-borda bg-white p-6 sm:p-8">
        <div className="w-full min-w-0 sm:w-auto">
          <label htmlFor="uf-impostos" className="block text-sm font-medium text-suave">
            Estado
          </label>
          <select
            id="uf-impostos"
            value={uf}
            onChange={(e) => {
              setUf(e.target.value);
              salvar(e.target.value || null);
            }}
            className="mt-1 w-full max-w-full rounded-lg border border-borda bg-white px-3 py-2 text-lg font-semibold sm:w-auto"
          >
            <option value="">Escolha o estado</option>
            {ESTADOS.map(([s, nome]) => (
              <option key={s} value={s}>
                {nome}
              </option>
            ))}
          </select>
        </div>

        {!icms || !ipva ? (
          <p id="seu-estado" className="mt-6 text-lg text-suave">
            Escolha um estado para ver o ICMS geral, o IPVA e como ele se compara com os outros. A tabela abaixo mostra
            todos.
          </p>
        ) : (
          <>
            <h2 id="seu-estado" className="mt-6 text-2xl font-semibold">
              Impostos estaduais em {NOMES_UF[uf]}
            </h2>
            <dl className="mt-4 grid grid-cols-1 gap-4 text-left sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-borda p-4">
                <dt className="font-semibold">ICMS geral</dt>
                <dd className="mt-1 text-3xl font-bold tabular-nums">{pct(icms.aliquota)}</dd>
                <dd className="text-sm text-suave">
                  {maiores === 0
                    ? iguais > 1
                      ? "empatado com o mais alto do país"
                      : "o mais alto do país"
                    : `${maiores} ${maiores === 1 ? "estado cobra" : "estados cobram"} mais`}
                </dd>
                <dd className="text-sm text-suave">
                  {icms.lei}
                  {icms.desde ? `, desde ${dataBR(icms.desde)}` : ""}
                </dd>
              </div>
              <div className="rounded-xl border border-borda p-4">
                <dt className="font-semibold">IPVA do carro</dt>
                <dd className={`mt-1 font-bold ${/^\d/.test(ipva.carro) ? "text-3xl tabular-nums" : "text-lg"}`}>
                  {ipva.carro}
                </dd>
                <dd className="text-sm text-suave">do valor na Tabela Fipe, por ano</dd>
              </div>
              <div className="rounded-xl border border-borda p-4">
                <dt className="font-semibold">IPVA da moto</dt>
                <dd className={`mt-1 font-bold ${/^\d/.test(ipva.moto) ? "text-3xl tabular-nums" : "text-lg"}`}>
                  {ipva.moto}
                </dd>
                <dd className="text-sm text-suave">do valor na Tabela Fipe, por ano</dd>
              </div>
              <div className="rounded-xl border border-borda p-4">
                <dt className="font-semibold">ICMS da gasolina</dt>
                <dd className="mt-1 text-3xl font-bold tabular-nums">R$ {numero(combustivel.gasolina, 2)}</dd>
                <dd className="text-sm text-suave">
                  por litro, igual em todo o país. Diesel: R$ {numero(combustivel.diesel, 2)}; botijão: R${" "}
                  {numero(combustivel.glpKg * KG_BOTIJAO, 2)}
                </dd>
              </div>
            </dl>
            <p className="mt-4 text-sm text-suave">
              O ICMS geral vale para a maioria dos produtos e serviços. Combustíveis, energia elétrica, itens da cesta
              básica e outros produtos têm alíquotas próprias, maiores ou menores.
            </p>
          </>
        )}
      </section>

      <section aria-labelledby="ranking-icms" className="rounded-2xl border border-borda bg-white p-6 sm:p-8">
        <h2 id="ranking-icms" className="text-2xl font-semibold">
          ICMS geral e IPVA em todos os estados
        </h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-base">
            <thead className="border-b border-borda text-sm text-suave">
              <tr>
                <th className="py-2 pr-4 font-medium">Estado</th>
                <th className="px-4 py-2 text-center font-medium">ICMS geral</th>
                <th className="px-4 py-2 text-center font-medium">IPVA do carro</th>
                <th className="py-2 pl-4 text-center font-medium">IPVA da moto</th>
              </tr>
            </thead>
            <tbody>
              {ranking.map(([s, v]) => (
                <tr
                  key={s}
                  className={`border-b border-borda/70 ${s === uf ? "bg-marca-50 font-semibold" : ""}`}
                  aria-current={s === uf ? "true" : undefined}
                >
                  <td className="py-2 pr-4">{NOMES_UF[s]}</td>
                  <td className="px-4 py-2 text-center tabular-nums">{pct(v.aliquota)}</td>
                  <td className="px-4 py-2 text-center">{IPVA[s].carro}</td>
                  <td className="py-2 pl-4 text-center">{IPVA[s].moto}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <BotaoBaixar<readonly [string, string]>
          arquivo={["impostos", "todos os estados", ICMS_CONFERIDO]}
          linhas={ESTADOS}
          fonte={`Leis estaduais e Confaz, conferidos à mão em ${ICMS_CONFERIDO}`}
          colunas={[
            { titulo: "Estado", valor: ([, nome]) => nome },
            { titulo: "UF", valor: ([s]) => s },
            { titulo: "ICMS geral (%)", valor: ([s]) => ICMS_GERAL[s]?.aliquota },
            { titulo: "Lei do ICMS", valor: ([s]) => ICMS_GERAL[s]?.lei },
            { titulo: "ICMS em vigor desde", valor: ([s]) => ICMS_GERAL[s]?.desde },
            { titulo: "IPVA carro", valor: ([s]) => IPVA[s]?.carro },
            { titulo: "IPVA moto", valor: ([s]) => IPVA[s]?.moto },
          ]}
        />
        <span className="text-left text-sm text-suave">ICMS geral e IPVA de todos os estados.</span>
      </div>
    </div>
  );
}
