"use client";

import { useState } from "react";
import { Check, X } from "lucide-react";
import type { ModeloBandeira } from "@/lib/dados";
import { dataBR, mesAno, numero } from "@/lib/formato";
import { corTexto } from "@/lib/cores";

const CORES: Record<string, { fundo: string; texto: string; nome: string }> = {
  verde: { fundo: "#16a34a", texto: "#14532d", nome: "Verde" },
  amarela: { fundo: "#eab308", texto: "#713f12", nome: "Amarela" },
  vermelha: { fundo: "#dc2626", texto: "#7f1d1d", nome: "Vermelha" },
};
const ATUAIS = [
  { valor: 0, rotulo: "Verde" },
  { valor: 1, rotulo: "Amarela" },
  { valor: 2, rotulo: "Vermelha" },
];
const ORDEM: Record<string, number> = {
  verde: 0,
  amarela: 1,
  vermelha1: 2,
  vermelha2: 2,
  escassez: 2,
};
const NOME_ATUAL: Record<string, string> = {
  verde: "verde",
  amarela: "amarela",
  vermelha1: "vermelha (patamar 1)",
  vermelha2: "vermelha (patamar 2)",
  escassez: "de escassez hídrica",
};

/** Como descrever o custo de gerar energia (CMO) em palavras. */
function nivelCmo(v: number): string {
  if (v < 60) return "muito baixo: sobra energia barata";
  if (v < 150) return "baixo";
  if (v < 300) return "médio";
  if (v < 500) return "alto";
  return "muito alto";
}

/** O modelo usa o log do CMO limitado à faixa de R$ 50 a R$ 800 (perto do piso e do teto do PLD). */
const logCmo = (v: number) => Math.log(Math.min(Math.max(v, 50), 800));

/** Mesma conta do modelo: padroniza, soma pontos de cada classe e transforma em probabilidade (softmax). */
function probabilidades(
  m: ModeloBandeira,
  valores: Record<string, number>,
): number[] {
  const x = m.variaveis.map((v, i) => (valores[v] - m.media[i]) / m.desvio[i]);
  const z = m.coef.map(
    (linha, k) => m.intercepto[k] + linha.reduce((s, c, i) => s + c * x[i], 0),
  );
  const topo = Math.max(...z);
  const e = z.map((v) => Math.exp(v - topo));
  const soma = e.reduce((a, b) => a + b, 0);
  return e.map((v) => (100 * v) / soma);
}

function Barras({ p, classes }: { p: number[]; classes: string[] }) {
  return (
    <ul className="space-y-2">
      {classes.map((c, i) => (
        <li
          key={c}
          className="grid grid-cols-[6rem_1fr_3.5rem] items-center gap-3"
        >
          <span className="font-medium">{CORES[c].nome}</span>
          <span
            className="h-5 overflow-hidden rounded-md bg-slate-100"
            aria-hidden="true"
          >
            <span
              className="block h-full rounded-md"
              style={{
                width: `${Math.max(p[i], 0.5)}%`,
                background: CORES[c].fundo,
              }}
            />
          </span>
          <span className="text-right font-semibold tabular-nums">
            {numero(p[i], 0)}%
          </span>
        </li>
      ))}
    </ul>
  );
}

export function SimuladorBandeira({ modelo }: { modelo: ModeloBandeira }) {
  const p = modelo.previsao;
  const alvo = Number(p.mes.slice(5, 7));
  const base = {
    ear: p.ear,
    ear_var30: p.ear_var30,
    anterior: ORDEM[p.bandeira_atual] ?? 0,
    mes_sen: Math.sin((2 * Math.PI * alvo) / 12),
    mes_cos: Math.cos((2 * Math.PI * alvo) / 12),
    cmo: logCmo(p.cmo ?? 100),
  };
  const usaCmo = modelo.variaveis.includes("cmo") && p.cmo != null;
  const [ear, setEar] = useState(Math.round(p.ear));
  const [anterior, setAnterior] = useState(base.anterior);
  const [cmo, setCmo] = useState(Math.round((p.cmo ?? 100) / 10) * 10);

  const probs = modelo.classes.map((c) => p.probabilidades[c]);
  const maisProvavel = modelo.classes[probs.indexOf(Math.max(...probs))];
  const simulado = probabilidades(modelo, {
    ...base,
    ear,
    anterior,
    ...(usaCmo ? { cmo: logCmo(cmo) } : {}),
  });
  const v = modelo.validacao;
  const diferenca = p.ear_normal != null ? p.ear - p.ear_normal : null;
  const refBrier = v.brier_repetir ?? v.brier_frequencia;

  return (
    <div className="space-y-6">
      <section
        aria-labelledby="previsao"
        className="rounded-2xl border border-borda bg-white p-6 sm:p-8"
      >
        <h2 id="previsao" className="text-2xl font-semibold">
          Bandeira de {p.rotulo}
        </h2>
        <div className="mt-5 grid gap-6 lg:grid-cols-2">
          <div>
            <p className="text-lg">
              A mais provável é a{" "}
              <strong style={{ color: corTexto(CORES[maisProvavel].texto) }}>
                {CORES[maisProvavel].nome.toLowerCase()}
              </strong>
              .
            </p>
            <div className="mt-4">
              <Barras p={probs} classes={modelo.classes} />
            </div>
          </div>
          <div className="rounded-xl border border-borda p-5">
            <p className="text-sm font-medium text-suave">
              Por que esse resultado
            </p>
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-base">
              <li>
                Os reservatórios do país estavam com{" "}
                <strong>{numero(p.ear, 0)}%</strong> em {dataBR(p.ear_data)}
                {diferenca != null &&
                  (Math.abs(diferenca) < 3
                    ? ", perto do normal para a época"
                    : `, ${numero(Math.abs(diferenca), 0)} pontos ${diferenca > 0 ? "acima" : "abaixo"} do normal para a época (${numero(p.ear_normal, 0)}%)`)}
                .
              </li>
              <li>
                Nos 30 dias anteriores,{" "}
                {Math.abs(p.ear_var30) < 1
                  ? "ficaram estáveis"
                  : p.ear_var30 > 0
                    ? `subiram ${numero(p.ear_var30, 0)} pontos`
                    : `caíram ${numero(-p.ear_var30, 0)} pontos`}
                .
              </li>
              {usaCmo && p.cmo != null && (
                <li>
                  O custo de gerar mais energia (CMO, calculado pelo ONS) estava
                  em <strong>R$ {numero(p.cmo, 0)} por MWh</strong> nas semanas
                  anteriores, {nivelCmo(p.cmo)}. Quanto mais caro gerar energia,
                  mais a bandeira tende a subir.
                </li>
              )}
              <li>
                A bandeira de {mesAno(`${p.bandeira_atual_mes}-01`)} é{" "}
                {NOME_ATUAL[p.bandeira_atual] ?? p.bandeira_atual}. A ANEEL
                costuma mudar um degrau por vez.
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-6 rounded-xl border border-borda p-5">
          <h3 className="font-semibold">
            {usaCmo
              ? "E se os reservatórios ou o custo da energia estivessem diferentes?"
              : "E se os reservatórios estivessem diferentes?"}
          </h3>
          <div className="mt-3 grid gap-6 lg:grid-cols-2">
            <div className="space-y-4">
              <div>
                <label
                  htmlFor="sim-ear"
                  className="block text-sm font-medium text-suave"
                >
                  Nível dos reservatórios do país:{" "}
                  <strong className="text-texto">{ear}%</strong>
                </label>
                <input
                  id="sim-ear"
                  type="range"
                  min={10}
                  max={95}
                  step={1}
                  value={ear}
                  onChange={(e) => setEar(Number(e.target.value))}
                  className="mt-2 w-full accent-marca-700"
                />
                <div
                  className="flex justify-between text-xs text-suave"
                  aria-hidden="true"
                >
                  <span>quase vazios</span>
                  <span>cheios</span>
                </div>
              </div>
              {usaCmo && (
                <div>
                  <label
                    htmlFor="sim-cmo"
                    className="block text-sm font-medium text-suave"
                  >
                    Custo de gerar energia (CMO):{" "}
                    <strong className="text-texto">R$ {cmo} por MWh</strong>
                  </label>
                  <input
                    id="sim-cmo"
                    type="range"
                    min={0}
                    max={800}
                    step={10}
                    value={cmo}
                    onChange={(e) => setCmo(Number(e.target.value))}
                    className="mt-2 w-full accent-marca-700"
                  />
                  <div
                    className="flex justify-between text-xs text-suave"
                    aria-hidden="true"
                  >
                    <span>barato</span>
                    <span>caro</span>
                  </div>
                </div>
              )}
              <fieldset>
                <legend className="text-sm font-medium text-suave">
                  Bandeira do mês anterior
                </legend>
                <div className="mt-2 flex flex-wrap gap-2">
                  {ATUAIS.map((a) => (
                    <button
                      key={a.valor}
                      type="button"
                      aria-pressed={anterior === a.valor}
                      onClick={() => setAnterior(a.valor)}
                      className={`rounded-lg border px-3 py-1.5 text-sm font-semibold ${anterior === a.valor ? "border-marca-700 bg-marca-700 text-white" : "border-borda hover:bg-marca-50"}`}
                    >
                      {a.rotulo}
                    </button>
                  ))}
                </div>
              </fieldset>
            </div>
            <div aria-live="polite">
              <p className="mb-3 text-sm text-suave">
                Chance de cada bandeira em {p.rotulo.split(" de ")[0]}
              </p>
              <Barras p={simulado} classes={modelo.classes} />
            </div>
          </div>
        </div>
      </section>

      <section
        aria-labelledby="acerta"
        className="rounded-2xl border border-borda bg-white p-6 sm:p-8"
      >
        <h2 id="acerta" className="text-2xl font-semibold">
          O modelo acerta?
        </h2>
        <p className="mt-1 text-base text-suave">
          Cada mês de {mesAno(`${v.meses_teste[0]}-01`)} a{" "}
          {mesAno(`${v.meses_teste[1]}-01`)} foi previsto por um modelo treinado
          só com os meses anteriores a ele, sabendo só o que se sabia no fim do
          mês anterior. É o mesmo jeito que o site usa o modelo.
        </p>
        <dl className="mt-4 grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-borda p-4">
            <dt className="text-sm text-suave">Acertou a bandeira</dt>
            <dd className="mt-1 text-3xl font-bold tabular-nums">
              {numero(v.acerto_modelo, 0)}%
            </dd>
            <dd className="mt-1 text-sm">
              dos {v.meses.length} meses de teste, contando a cor mais provável.
            </dd>
          </div>
          <div className="rounded-xl border border-borda p-4">
            <dt className="text-sm text-suave">
              Repetir a bandeira do mês anterior
            </dt>
            <dd className="mt-1 text-3xl font-bold tabular-nums">
              {numero(v.acerto_repetir, 0)}%
            </dd>
            <dd className="mt-1 text-sm">
              Dizer sempre {v.mais_comum}, a mais comum, acertaria{" "}
              {numero(v.acerto_mais_comum, 0)}%.
            </dd>
          </div>
          <div className="rounded-xl border border-borda p-4">
            <dt className="text-sm text-suave">As chances fazem sentido?</dt>
            <dd className="mt-1 text-3xl font-bold tabular-nums">
              {v.brier_modelo < refBrier
                ? `${numero(100 * (1 - v.brier_modelo / refBrier), 0)}% menos erro`
                : "Não"}
            </dd>
            <dd className="mt-1 text-sm">
              Erro de Brier {numero(v.brier_modelo, 2)} contra{" "}
              {numero(refBrier, 2)} de{" "}
              {v.brier_repetir != null
                ? "repetir a bandeira com 100% de certeza"
                : "usar só a frequência de cada cor"}
              . Quanto menor, mais as chances batem com o que aconteceu.
            </dd>
          </div>
        </dl>

        <p className="mt-4 text-base">
          {v.acerto_modelo >= v.acerto_repetir
            ? "O modelo acertou a cor tanto ou mais que simplesmente repetir a bandeira do mês anterior."
            : `Repetir a bandeira do mês anterior acertou mais a cor (${numero(v.acerto_repetir, 0)}% contra ${numero(v.acerto_modelo, 0)}%).`}{" "}
          {v.acerto_modelo < v.acerto_repetir &&
            v.mudancas_pct != null &&
            `A bandeira mudou em ${numero(v.mudancas_pct, 0)}% dos meses de teste, e as viradas dão pouco aviso: acertar a cor mais que "repetir" é muito difícil com dados públicos. `}
          {v.brier_modelo < refBrier
            ? "Onde o modelo ajuda é nas chances: elas batem bem mais com o que aconteceu do que apostar tudo em repetir, e sobem antes das viradas."
            : "Neste período, nem as chances dele foram melhores."}
        </p>

        <h3 className="mt-6 text-lg font-semibold">Mês a mês</h3>
        <ul className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6 lg:grid-cols-8">
          {v.meses.map(([mes, real, previsto]) => {
            const acertou = real === previsto;
            return (
              <li
                key={mes}
                className="rounded-lg border border-borda p-2 text-center text-sm"
              >
                <span className="block font-medium">{mesAno(`${mes}-01`)}</span>
                <span className="mt-1 flex items-center justify-center gap-1.5">
                  <span
                    className="inline-block h-3.5 w-3.5 rounded-full"
                    style={{ background: CORES[real].fundo }}
                    title={`Real: ${CORES[real].nome}`}
                  />
                  {acertou ? (
                    <Check
                      size={16}
                      className="text-green-700"
                      aria-label="acertou"
                    />
                  ) : (
                    <X
                      size={16}
                      className="text-red-700"
                      aria-label={`previu ${CORES[previsto].nome.toLowerCase()}`}
                    />
                  )}
                </span>
                <span className="sr-only">
                  Bandeira {CORES[real].nome.toLowerCase()};{" "}
                  {acertou
                    ? "o modelo acertou"
                    : `o modelo previu ${CORES[previsto].nome.toLowerCase()}`}
                </span>
              </li>
            );
          })}
        </ul>
        <p className="mt-2 text-sm text-suave">
          A bolinha mostra a bandeira que veio de verdade. ✓ o modelo acertou, ✗
          errou.
        </p>
        <p className="mt-5 text-sm text-suave">
          O modelo não sabe da previsão de chuva, das decisões do governo sobre
          as térmicas nem de mudanças nas regras da ANEEL. Ele mostra o padrão
          do histórico, não o que a ANEEL vai decidir.
        </p>
      </section>
    </div>
  );
}
