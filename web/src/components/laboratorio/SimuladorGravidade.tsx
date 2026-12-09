"use client";

import { useMemo, useState } from "react";
import type { ModeloGravidade, VariavelGravidade } from "@/lib/dados";
import { useUfPreferida } from "@/lib/estado";
import { numero } from "@/lib/formato";

const sigmoide = (z: number) => 1 / (1 + Math.exp(-z));
const mesExtenso = (aaaamm: string) =>
  new Date(`${aaaamm}-15T12:00:00`).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
const pct = (v: number) => `${numero(v, v < 10 ? 1 : 0)}%`;

export function SimuladorGravidade({ modelo }: { modelo: ModeloGravidade }) {
  const maisComum = (v: VariavelGravidade) =>
    [...modelo.opcoes[v]].sort((a, b) => b.acidentes - a.acidentes)[0]?.valor ?? "";
  const [escolha, setEscolha] = useState<Record<VariavelGravidade, string>>(() => {
    const uf = maisComum("uf");
    const daUf = modelo.rodovias_uf[uf] ?? [];
    // a rodovia com mais acidentes entre as que passam pelo estado
    const rodovia =
      [...modelo.opcoes.rodovia].filter((o) => daUf.includes(o.valor)).sort((a, b) => b.acidentes - a.acidentes)[0]
        ?.valor ?? "OUTRAS";
    return { uf, rodovia, faixa: maisComum("faixa"), dia: maisComum("dia") };
  });
  const rodoviasDaUf = (uf: string) => modelo.rodovias_uf[uf] ?? [];
  const trocarUf = (uf: string) =>
    setEscolha((e) => {
      const opcoes = rodoviasDaUf(uf);
      return { ...e, uf, rodovia: opcoes.includes(e.rodovia) ? e.rodovia : (opcoes[0] ?? "OUTRAS") };
    });
  const salvar = useUfPreferida((u) => {
    if (modelo.opcoes.uf.some((o) => o.valor === u)) trocarUf(u);
  });

  const coef = (v: VariavelGravidade, valor: string) =>
    modelo.opcoes[v].find((o) => o.valor === valor)?.coef ?? 0;
  const prob = (e: Record<VariavelGravidade, string>) =>
    100 *
    sigmoide(modelo.intercepto + (["uf", "rodovia", "faixa", "dia"] as const).reduce((s, v) => s + coef(v, e[v]), 0));
  const p = prob(escolha);
  const porHorario = useMemo(
    () => modelo.opcoes.faixa.map((o) => ({ rotulo: o.valor, p: prob({ ...escolha, faixa: o.valor }) })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [escolha, modelo],
  );
  const maxHorario = Math.max(...porHorario.map((h) => h.p), 1);
  const rodovias = modelo.opcoes.rodovia.filter(
    (o) => rodoviasDaUf(escolha.uf).includes(o.valor) || o.valor === escolha.rodovia,
  );
  const nomeUf = modelo.opcoes.uf.find((o) => o.valor === escolha.uf)?.rotulo ?? escolha.uf;
  const v = modelo.validacao;
  const ganho = Math.round(100 * (1 - v.brier / v.brier_sem_modelo));

  return (
    <div className="space-y-6">
      <section aria-labelledby="simulador" className="rounded-2xl border border-borda bg-white p-6 sm:p-8">
        <h2 id="simulador" className="text-2xl font-semibold">
          Se acontecer um acidente, qual a chance de ser grave?
        </h2>
        <p className="mt-1 text-base text-suave">
          Grave é o acidente com pelo menos uma morte ou um ferido grave. Escolha onde e quando.
        </p>
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="min-w-0">
            <label htmlFor="grav-uf" className="block text-sm font-medium text-suave">
              Estado
            </label>
            <select
              id="grav-uf"
              value={escolha.uf}
              onChange={(e) => {
                trocarUf(e.target.value);
                salvar(e.target.value);
              }}
              className="mt-1 w-full rounded-lg border border-borda bg-white px-3 py-2 text-base font-semibold"
            >
              {modelo.opcoes.uf.map((o) => (
                <option key={o.valor} value={o.valor}>
                  {o.rotulo}
                </option>
              ))}
            </select>
          </div>
          <div className="min-w-0">
            <label htmlFor="grav-rodovia" className="block text-sm font-medium text-suave">
              Rodovia
            </label>
            <select
              id="grav-rodovia"
              value={escolha.rodovia}
              onChange={(e) => setEscolha((s) => ({ ...s, rodovia: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-borda bg-white px-3 py-2 text-base font-semibold"
            >
              {rodovias.map((o) => (
                <option key={o.valor} value={o.valor}>
                  {o.rotulo}
                </option>
              ))}
            </select>
          </div>
          {(
            [
              ["faixa", "Horário"],
              ["dia", "Dia da semana"],
            ] as const
          ).map(([campo, titulo]) => (
            <div key={campo} className="min-w-0">
              <label htmlFor={`grav-${campo}`} className="block text-sm font-medium text-suave">
                {titulo}
              </label>
              <select
                id={`grav-${campo}`}
                value={escolha[campo]}
                onChange={(e) => setEscolha((s) => ({ ...s, [campo]: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-borda bg-white px-3 py-2 text-base font-semibold"
              >
                {modelo.opcoes[campo].map((o) => (
                  <option key={o.valor} value={o.valor}>
                    {o.rotulo}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>

        <div className="mt-6 rounded-xl bg-slate-50 p-5 text-left">
          <p className="text-sm font-medium text-suave">Chance estimada de o acidente ser grave</p>
          <p className="mt-1 text-5xl font-bold tabular-nums">{pct(p)}</p>
          <p className="mt-2 text-base">
            Em todo o país, {pct(modelo.taxa_media)} dos acidentes nas rodovias federais foram graves.{" "}
            {p > modelo.taxa_media * 1.15
              ? "Aqui a chance está acima da média."
              : p < modelo.taxa_media * 0.85
                ? "Aqui a chance está abaixo da média."
                : "Aqui está perto da média."}
          </p>
        </div>

        <h3 className="mt-6 text-lg font-semibold">
          A mesma rodovia em outros horários ({escolha.rodovia === "OUTRAS" ? "outras rodovias" : escolha.rodovia},{" "}
          {nomeUf})
        </h3>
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
        <p className="mt-4 text-sm text-suave">
          Não é a chance de sofrer um acidente, que depende de quantos carros passam (dado que a PRF não publica). É a
          chance de um acidente que aconteceu ter sido grave.
        </p>
      </section>

      <section aria-labelledby="qualidade" className="rounded-2xl border border-borda bg-white p-6 sm:p-8">
        <h2 id="qualidade" className="text-2xl font-semibold">
          O modelo acerta?
        </h2>
        <p className="mt-1 text-base text-suave">
          Para testar, o modelo foi treinado sem os meses de {mesExtenso(v.meses_teste[0])} a{" "}
          {mesExtenso(v.meses_teste[1])} e depois comparado com o que aconteceu nesses meses (
          {numero(v.acidentes_teste)} acidentes que ele não tinha visto).
        </p>
        <dl className="mt-5 grid gap-4 text-left sm:grid-cols-3">
          <div className="rounded-xl border border-borda p-4">
            <dt className="text-sm text-suave">Separa graves e não graves?</dt>
            <dd className="mt-1 text-3xl font-bold tabular-nums">{numero(v.auc * 100, 0)}%</dd>
            <dd className="mt-1 text-sm">
              Pegando um acidente grave e um não grave, em {numero(v.auc * 100, 0)}% das vezes o modelo deu chance
              maior ao grave (50% seria chute).
            </dd>
          </div>
          <div className="rounded-xl border border-borda p-4">
            <dt className="text-sm text-suave">Melhor que chutar a média?</dt>
            <dd className="mt-1 text-3xl font-bold tabular-nums">{ganho > 0 ? `${ganho}% menos erro` : "Não"}</dd>
            <dd className="mt-1 text-sm">
              Comparado com dizer {pct(v.taxa_teste)} para todo acidente, que foi a média nos meses de teste (erro de
              Brier {numero(v.brier, 3)} contra {numero(v.brier_sem_modelo, 3)}).
            </dd>
          </div>
          <div className="rounded-xl border border-borda p-4">
            <dt className="text-sm text-suave">Quando diz X%, são graves X%?</dt>
            <dd className="mt-2 space-y-1 text-sm tabular-nums">
              {v.calibracao.map(([previsto, real], i) => (
                <div key={i} className="flex justify-between gap-2">
                  <span>previu {pct(previsto)}</span>
                  <span className="font-semibold">foram {pct(real)}</span>
                </div>
              ))}
            </dd>
          </div>
        </dl>
        <p className="mt-5 text-left text-sm text-suave">
          O modelo só sabe onde e quando. Velocidade, álcool, cinto, tipo de veículo, chuva e condição da pista, que
          pesam muito na gravidade, ficam de fora.
        </p>
      </section>
    </div>
  );
}
