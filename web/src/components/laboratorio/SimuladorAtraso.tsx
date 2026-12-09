"use client";

import { useMemo, useState } from "react";
import type { ModeloAtraso, VariavelModelo } from "@/lib/dados";
import { numero } from "@/lib/formato";

const CAMPOS: { v: VariavelModelo; titulo: string }[] = [
  { v: "aeroporto", titulo: "Aeroporto de saída" },
  { v: "companhia", titulo: "Companhia" },
  { v: "faixa", titulo: "Horário previsto" },
  { v: "dia", titulo: "Dia da semana" },
  { v: "mes_ano", titulo: "Mês" },
];

const sigmoide = (z: number) => 1 / (1 + Math.exp(-z));
const mesExtenso = (aaaamm: string) =>
  new Date(`${aaaamm}-15T12:00:00`).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
const pct = (v: number) => `${numero(v, v < 10 ? 1 : 0)}%`;

export function SimuladorAtraso({ modelo }: { modelo: ModeloAtraso }) {
  // Começa no voo "mais comum": a opção com mais voos em cada variável
  const [escolha, setEscolha] = useState<Record<VariavelModelo, string>>(() => {
    const inicial = {} as Record<VariavelModelo, string>;
    for (const { v } of CAMPOS) {
      inicial[v] = [...modelo.opcoes[v]].sort((a, b) => b.voos - a.voos)[0]?.valor ?? "";
    }
    return inicial;
  });

  const coef = (v: VariavelModelo, valor: string) => modelo.opcoes[v].find((o) => o.valor === valor)?.coef ?? 0;
  const prob = (e: Record<VariavelModelo, string>) =>
    100 * sigmoide(modelo.intercepto + CAMPOS.reduce((s, { v }) => s + coef(v, e[v]), 0));
  const p = prob(escolha);
  const porHorario = useMemo(
    () => modelo.opcoes.faixa.map((o) => ({ rotulo: o.valor, p: prob({ ...escolha, faixa: o.valor }) })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [escolha, modelo],
  );
  const maxHorario = Math.max(...porHorario.map((h) => h.p), 1);
  const v = modelo.validacao;
  const ganho = Math.round(100 * (1 - v.brier / v.brier_sem_modelo));

  return (
    <div className="space-y-6">
      <section aria-labelledby="simulador" className="rounded-2xl border border-borda bg-white p-6 sm:p-8">
        <h2 id="simulador" className="text-2xl font-semibold">
          Qual a chance do seu voo atrasar?
        </h2>
        <p className="mt-1 text-base text-suave">
          Escolha o voo. O modelo estima a chance de decolar mais de {modelo.tolerancia_min} minutos depois do previsto.
        </p>
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {CAMPOS.map(({ v: campo, titulo }) => (
            <div key={campo} className="min-w-0">
              <label htmlFor={`lab-${campo}`} className="block text-sm font-medium text-suave">
                {titulo}
              </label>
              <select
                id={`lab-${campo}`}
                value={escolha[campo]}
                onChange={(e) => setEscolha((s) => ({ ...s, [campo]: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-borda bg-white px-3 py-2 text-base font-semibold"
              >
                {modelo.opcoes[campo].map((o) => (
                  <option key={o.valor} value={o.valor}>
                    {o.rotulo ?? o.valor}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>

        <div className="mt-6 rounded-xl bg-slate-50 p-5 text-left">
          <p className="text-sm font-medium text-suave">Chance estimada de atraso</p>
          <p className="mt-1 text-5xl font-bold tabular-nums">{pct(p)}</p>
          <p className="mt-2 text-base">
            Na média de todos os voos, {pct(modelo.taxa_media)} decolaram atrasados.{" "}
            {p > modelo.taxa_media * 1.15
              ? "Este voo tem chance acima da média."
              : p < modelo.taxa_media * 0.85
                ? "Este voo tem chance abaixo da média."
                : "Este voo está perto da média."}
          </p>
        </div>

        <h3 className="mt-6 text-lg font-semibold">O mesmo voo em outros horários</h3>
        <ul className="mt-3 space-y-2">
          {porHorario.map((h) => (
            <li key={h.rotulo}>
              <div className="flex justify-between gap-3 text-base">
                <span className={h.rotulo === escolha.faixa ? "font-semibold" : ""}>{h.rotulo}</span>
                <span className="font-semibold tabular-nums">{pct(h.p)}</span>
              </div>
              <div className="mt-1 h-2.5 rounded-full bg-slate-100" aria-hidden="true">
                <div
                  className={`h-2.5 rounded-full ${h.rotulo === escolha.faixa ? "bg-marca-700" : "bg-marca-600/60"}`}
                  style={{ width: `${(100 * h.p) / maxHorario}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="qualidade" className="rounded-2xl border border-borda bg-white p-6 sm:p-8">
        <h2 id="qualidade" className="text-2xl font-semibold">
          O modelo acerta?
        </h2>
        <p className="mt-1 text-base text-suave">
          Para testar, o modelo foi treinado sem os meses de {mesExtenso(v.meses_teste[0])} e{" "}
          {mesExtenso(v.meses_teste[1])} e depois comparado com o que aconteceu nesses meses ({numero(v.voos_teste)}{" "}
          voos que ele não tinha visto).
        </p>
        <dl className="mt-5 grid gap-4 text-left sm:grid-cols-3">
          <div className="rounded-xl border border-borda p-4">
            <dt className="text-sm text-suave">Separa bem atrasados e pontuais?</dt>
            <dd className="mt-1 text-3xl font-bold tabular-nums">{numero(v.auc * 100, 0)}%</dd>
            <dd className="mt-1 text-sm">
              Pegando um voo que atrasou e um que não atrasou, em {numero(v.auc * 100, 0)}% das vezes o modelo deu
              chance maior ao que atrasou (50% seria chute).
            </dd>
          </div>
          <div className="rounded-xl border border-borda p-4">
            <dt className="text-sm text-suave">Melhor que chutar a média?</dt>
            <dd className="mt-1 text-3xl font-bold tabular-nums">{ganho > 0 ? `${ganho}% menos erro` : "Não"}</dd>
            <dd className="mt-1 text-sm">
              Comparado com dizer {pct(v.taxa_teste)} para todo voo, que foi a média de atraso nos meses de teste
              (erro de Brier {numero(v.brier, 3)} contra {numero(v.brier_sem_modelo, 3)}).
            </dd>
          </div>
          <div className="rounded-xl border border-borda p-4">
            <dt className="text-sm text-suave">Quando diz X%, atrasam X%?</dt>
            <dd className="mt-2 space-y-1 text-sm tabular-nums">
              {v.calibracao.map(([previsto, real], i) => (
                <div key={i} className="flex justify-between gap-2">
                  <span>previu {pct(previsto)}</span>
                  <span className="font-semibold">atrasaram {pct(real)}</span>
                </div>
              ))}
            </dd>
          </div>
        </dl>
        <p className="mt-5 text-left text-sm text-suave">
          O modelo é uma estimativa a partir do histórico. Ele não sabe do clima do dia, de greves ou de problemas no
          aeroporto, que são as maiores causas de atraso.
        </p>
      </section>
    </div>
  );
}
