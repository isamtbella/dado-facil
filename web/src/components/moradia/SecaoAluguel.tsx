"use client";

import { useMemo, useState } from "react";
import type { DadosAluguel } from "@/lib/dados";
import { numero } from "@/lib/formato";

const MESES = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];
const mesCurto = (m: string) =>
  `${MESES[Number(m.slice(5, 7)) - 1].slice(0, 3)}/${m.slice(0, 4)}`;
const mesLongo = (m: string) =>
  `${MESES[Number(m.slice(5, 7)) - 1]} de ${m.slice(0, 4)}`;
const somaMes = (m: string, n: number) => {
  const t = Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7)) - 1 + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
};
const sinal = (v: number) =>
  `${v > 0 ? "+" : v < 0 ? "−" : ""}${numero(Math.abs(v), 2)}%`;

/** Variação acumulada nos 12 meses que terminam em `fim` (ou no último mês publicado antes dele). */
function acumulado(serie: [string, number][], antesDe: string) {
  const disponiveis = serie.filter(([m]) => m < antesDe);
  const ultimos = disponiveis.slice(-12);
  if (ultimos.length < 12) return null;
  const fator = ultimos.reduce((f, [, v]) => f * (1 + v / 100), 1);
  return { pct: (fator - 1) * 100, de: ultimos[0][0], ate: ultimos[11][0] };
}

type Indice = "igpm" | "ipca";
const NOMES: Record<Indice, string> = { igpm: "IGP-M", ipca: "IPCA" };

export function SecaoAluguel({ dados }: { dados: DadosAluguel }) {
  const ultimoMes =
    [dados.igpm.at(-1)?.[0], dados.ipca.at(-1)?.[0]]
      .filter(Boolean)
      .sort()
      .at(-1) ?? "2026-01";
  // meses de reajuste: do mês seguinte ao último índice publicado até 11 meses antes
  const opcoes = Array.from({ length: 12 }, (_, i) =>
    somaMes(ultimoMes, 1 - i),
  );
  const [valor, setValor] = useState(1200);
  const [indice, setIndice] = useState<Indice>(
    dados.igpm.length >= 12 ? "igpm" : "ipca",
  );
  const [mes, setMes] = useState(opcoes[0]);

  const conta = useMemo(() => {
    const r = acumulado(dados[indice], mes);
    const outro = acumulado(dados[indice === "igpm" ? "ipca" : "igpm"], mes);
    return { r, outro };
  }, [dados, indice, mes]);

  const regioes = [...dados.regioes].sort((a, b) =>
    a.local === "BR"
      ? -1
      : b.local === "BR"
        ? 1
        : a.nome.localeCompare(b.nome, "pt-BR"),
  );
  const novo = conta.r ? valor * (1 + conta.r.pct / 100) : null;

  return (
    <section
      aria-labelledby="aluguel"
      className="rounded-2xl border border-borda bg-white p-6 sm:p-8"
    >
      <h2 id="aluguel" className="text-2xl font-semibold">
        Aluguel
      </h2>
      <p className="mt-1 max-w-3xl text-base text-suave">
        Quanto o seu aluguel pode subir no reajuste e quanto os aluguéis
        subiram, em média, onde a inflação é medida.
      </p>

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-2">
        <div className="min-w-0">
          <h3 className="text-xl font-semibold">
            Calcule o reajuste do seu aluguel
          </h3>
          <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-3">
            <label className="flex flex-col text-sm font-medium text-suave">
              Aluguel hoje (R$)
              <input
                type="number"
                min={0}
                step={50}
                inputMode="decimal"
                value={valor}
                onChange={(e) =>
                  setValor(Math.max(0, Number(e.target.value) || 0))
                }
                className="mt-1 w-full min-w-0 rounded-lg border border-borda bg-white px-3 py-2 text-base text-texto"
              />
            </label>
            <label className="flex flex-col text-sm font-medium text-suave">
              Índice do contrato
              <select
                value={indice}
                onChange={(e) => setIndice(e.target.value as Indice)}
                className="mt-1 w-full min-w-0 rounded-lg border border-borda bg-white px-3 py-2 text-base text-texto"
              >
                <option value="igpm">IGP-M</option>
                <option value="ipca">IPCA</option>
              </select>
            </label>
            <label className="flex flex-col text-sm font-medium text-suave">
              Mês do reajuste
              <select
                value={mes}
                onChange={(e) => setMes(e.target.value)}
                className="mt-1 w-full min-w-0 rounded-lg border border-borda bg-white px-3 py-2 text-base text-texto"
              >
                {opcoes.map((m) => (
                  <option key={m} value={m}>
                    {mesCurto(m)}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {conta.r && novo != null ? (
            <div
              className="mt-5 rounded-xl bg-marca-50 p-5 text-base"
              aria-live="polite"
            >
              <p>
                Com o {NOMES[indice]} de {mesCurto(conta.r.de)} a{" "}
                {mesCurto(conta.r.ate)} ({sinal(conta.r.pct)}), o aluguel
                passaria de <strong>R$ {numero(valor, 2)}</strong> para{" "}
                <strong className="text-2xl">R$ {numero(novo, 2)}</strong> (
                {novo >= valor ? "+" : "−"}R${" "}
                {numero(Math.abs(novo - valor), 2)} por mês).
              </p>
              {conta.outro && (
                <p className="mt-2 text-suave">
                  Pelo {NOMES[indice === "igpm" ? "ipca" : "igpm"]} no mesmo
                  período ({sinal(conta.outro.pct)}), seria R${" "}
                  {numero(valor * (1 + conta.outro.pct / 100), 2)}.
                </p>
              )}
            </div>
          ) : (
            <p className="mt-5 text-base">
              Ainda não há 12 meses do {NOMES[indice]} publicados antes de{" "}
              {mesLongo(mes)}.
            </p>
          )}
          <p className="mt-3 text-sm text-suave">
            Vale o que está escrito no contrato: o índice, o mês e se o reajuste
            pode ser negativo. A conta usa os 12 meses publicados antes do mês
            do reajuste, como é mais comum.
          </p>
        </div>

        {regioes.length > 0 && (
          <div className="min-w-0">
            <h3 className="text-xl font-semibold">
              Quanto os aluguéis subiram em 12 meses
            </h3>
            <p className="mt-1 text-sm text-suave">
              Item &ldquo;aluguel residencial&rdquo; do IPCA, até{" "}
              {mesLongo(regioes[0].mes)}. O IBGE mede só nestes lugares; para
              Rondônia e Amazonas, a referência mais próxima é Rio Branco.
            </p>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-base">
                <thead>
                  <tr className="border-b border-borda text-sm text-suave">
                    <th scope="col" className="py-2 pr-4 font-medium">
                      Lugar
                    </th>
                    <th scope="col" className="py-2 text-right font-medium">
                      Aluguel em 12 meses
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {regioes.map((r) => (
                    <tr
                      key={r.local}
                      className="border-b border-borda last:border-0"
                    >
                      <th
                        scope="row"
                        className={`py-1.5 pr-4 ${r.local === "BR" ? "font-semibold" : "font-normal"}`}
                      >
                        {r.nome}
                      </th>
                      <td className="py-1.5 text-right tabular-nums">
                        {sinal(r.var_12m)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
