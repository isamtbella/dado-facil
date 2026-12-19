"use client";

import { useState } from "react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type {
  ContagemGasolina,
  ModeloGasolina,
  TendenciaGasolina,
} from "@/lib/dados";
import { useUfPreferida } from "@/lib/estado";
import { dataBR, numero } from "@/lib/formato";

const COR_REAL = "#0f766e";
const COR_PREVISTO = "#1e293b";
const COR_FAIXA = "#94a3b8";

const reais = (v: number | null | undefined) =>
  v == null ? "—" : `R$\u00a0${numero(v, 2)}`;
const diaMes = (iso: string) => dataBR(iso).slice(0, 5);
const fimDaSemana = (iso: string) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 6);
  return d.toISOString().slice(0, 10);
};
const semanaRotulo = (iso: string) =>
  `${diaMes(iso)} a ${diaMes(fimDaSemana(iso))}`;
const mesCurto = (iso: string) =>
  new Date(`${iso}T12:00:00Z`)
    .toLocaleDateString("pt-BR", {
      month: "short",
      year: "2-digit",
      timeZone: "UTC",
    })
    .replace(". de ", "/")
    .replace(" de ", "/");
const pct = (v: number, casas = 1) =>
  `${v > 0 ? "+" : v < 0 ? "−" : ""}${numero(Math.abs(v), casas)}%`;

const TENDENCIA: Record<
  TendenciaGasolina,
  { frase: string; cor: string; fundo: string }
> = {
  sobe: { frase: "tende a subir", cor: "text-red-800", fundo: "bg-red-50" },
  estavel: {
    frase: "deve ficar parecida",
    cor: "text-slate-800",
    fundo: "bg-slate-100",
  },
  desce: {
    frase: "tende a cair",
    cor: "text-emerald-800",
    fundo: "bg-emerald-50",
  },
};
const ROTULO_DISSE: Record<TendenciaGasolina, string> = {
  sobe: "Quando disse “tende a subir”",
  estavel: "Quando disse “deve ficar parecida”",
  desce: "Quando disse “tende a cair”",
};

/** Movimento em palavras, com o limite de 1% que o modelo usa. */
const movimento = (v: number) =>
  Math.abs(v) <= 1
    ? "ficou praticamente igual"
    : v > 0
      ? `subiu ${numero(v, 1)}%`
      : `caiu ${numero(-v, 1)}%`;

function LinhaContagem({ rotulo, c }: { rotulo: string; c: ContagemGasolina }) {
  const partes: [TendenciaGasolina, string, string][] = [
    ["sobe", "subiu mais de 1%", "bg-red-400"],
    ["estavel", "ficou parecido", "bg-slate-300"],
    ["desce", "caiu mais de 1%", "bg-emerald-400"],
  ];
  return (
    <tr className="border-t border-borda">
      <th
        scope="row"
        className="min-w-[7rem] py-3 pr-2 text-left font-medium sm:pr-4"
      >
        {rotulo}
        <span className="block text-sm font-normal text-suave">
          {numero(c.n)} previsões
        </span>
      </th>
      {partes.map(([k]) => (
        <td key={k} className="py-3 pr-2 text-right tabular-nums sm:pr-4">
          {c[k] == null ? "—" : `${numero(c[k], 0)}%`}
        </td>
      ))}
      <td className="hidden w-48 py-3 sm:table-cell" aria-hidden="true">
        <div className="flex h-3 w-full overflow-hidden rounded-full">
          {partes.map(([k, , cor]) => (
            <div key={k} className={cor} style={{ width: `${c[k] ?? 0}%` }} />
          ))}
        </div>
      </td>
    </tr>
  );
}

export function PrevisaoGasolina({ modelo }: { modelo: ModeloGasolina }) {
  const ufs = Object.keys(modelo.estados).sort((a, b) =>
    modelo.estados[a].nome.localeCompare(modelo.estados[b].nome, "pt-BR"),
  );
  const [uf, setUf] = useState(modelo.estados.RO ? "RO" : ufs[0]);
  const salvar = useUfPreferida((u) => {
    if (modelo.estados[u]) setUf(u);
  });

  const e = modelo.estados[uf];
  const p = e.previsao;
  const t = TENDENCIA[p.tendencia];
  const v = modelo.validacao;
  const s = e.sinais;
  const b = modelo.sinais_brasil;

  const serie = e.serie.map(([semana, real, previsto, baixo, alto]) => ({
    semana,
    real,
    previsto,
    faixa:
      baixo != null && alto != null
        ? ([baixo, alto] as [number, number])
        : null,
  }));
  // uma marca por mês no eixo (a primeira semana de cada mês)
  const marcas = serie
    .map((x) => x.semana)
    .filter((d, i) => i === 0 || Number(d.slice(8, 10)) <= 7);
  const comPrevisao = serie.filter((x) => x.real != null && x.faixa);
  const dentro = comPrevisao.filter(
    (x) => x.real! >= x.faixa![0] - 0.005 && x.real! <= x.faixa![1] + 0.005,
  ).length;
  // atalho honesto para o sentido: dizer sempre o que mais aconteceu (subir ou cair) nas semanas de teste
  const moveu = (v.geral.sobe ?? 0) + (v.geral.desce ?? 0);
  const sempreSobe = (v.geral.sobe ?? 0) >= (v.geral.desce ?? 0);
  const acertoSempre = moveu
    ? (100 * Math.max(v.geral.sobe ?? 0, v.geral.desce ?? 0)) / moveu
    : 50;
  const ganhoCentavos = Math.round(
    100 * (v.erro_fica_igual_rs - v.erro_modelo_rs),
  );

  return (
    <div className="space-y-6">
      <section
        aria-labelledby="previsao"
        className="rounded-2xl border border-borda bg-white p-6 sm:p-8"
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 id="previsao" className="text-2xl font-semibold">
            Para onde vai a gasolina até {diaMes(fimDaSemana(p.semana))}?
          </h2>
          <div>
            <label
              htmlFor="lab-uf"
              className="block text-sm font-medium text-suave"
            >
              Estado
            </label>
            <select
              id="lab-uf"
              value={uf}
              onChange={(ev) => {
                setUf(ev.target.value);
                salvar(ev.target.value);
              }}
              className="mt-1 rounded-lg border border-borda bg-white px-3 py-2 text-lg font-semibold"
            >
              {ufs.map((u) => (
                <option key={u} value={u}>
                  {modelo.estados[u].nome}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div className={`rounded-xl p-5 ${t.fundo}`}>
            <p className="text-sm font-medium text-suave">
              {e.nome} · semana de {semanaRotulo(p.semana)}
            </p>
            <p className={`mt-1 text-4xl font-bold ${t.cor}`}>
              {t.frase.charAt(0).toUpperCase() + t.frase.slice(1)}
            </p>
            <p className="mt-2 text-base">
              Hoje o litro custa em média{" "}
              <strong>{reais(e.atual.preco)}</strong> (semana de{" "}
              {semanaRotulo(e.atual.semana)}). Daqui a 4 semanas, o mais
              provável é perto de <strong>{reais(p.preco)}</strong> (
              {pct(p.variacao_pct)}), e provavelmente entre{" "}
              <strong>{reais(p.baixo)}</strong> e{" "}
              <strong>{reais(p.alto)}</strong>.
            </p>
          </div>
          <div className="rounded-xl border border-borda p-5">
            <p className="text-sm font-medium text-suave">
              O que o modelo está vendo
            </p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-base">
              <li>
                Em {e.nome}, o preço {movimento(s.var4_pct)} nas últimas 4
                semanas e {movimento(s.var12_pct)} em 12 semanas.
              </li>
              <li>
                Na média dos estados, o preço {movimento(b.media4_pct)} em 4
                semanas.
              </li>
              {modelo.usa_petroleo && b.brent12_pct != null && (
                <li>
                  O petróleo Brent em reais {movimento(b.brent12_pct)} em 12
                  semanas
                  {b.defasagem_pct != null && Math.abs(b.defasagem_pct) > 2
                    ? b.defasagem_pct > 0
                      ? ", e está caro em relação ao preço na bomba (pressão de alta)"
                      : ", e está barato em relação ao preço na bomba (pressão de baixa)"
                    : ""}
                  .
                </li>
              )}
              {Math.abs(s.relativo_pct) > 1 && (
                <li>
                  {e.nome} está {numero(Math.abs(s.relativo_pct), 1)}%{" "}
                  {s.relativo_pct > 0 ? "mais caro" : "mais barato"} que o
                  normal em relação aos outros estados, e quem se afasta muito
                  costuma voltar.
                </li>
              )}
            </ul>
          </div>
        </div>
        <p className="mt-4 text-sm text-suave">
          Reajuste anunciado pela Petrobras ou mudança de imposto não entram na
          conta: se sair um anúncio, ele vale mais que esta estimativa.
        </p>
      </section>

      <section
        aria-labelledby="acerta"
        className="rounded-2xl border border-borda bg-white p-6 sm:p-8"
      >
        <h2 id="acerta" className="text-2xl font-semibold">
          O modelo acerta?
        </h2>
        <p className="mt-1 text-base text-suave">
          De {dataBR(v.semanas_teste[0])} a {dataBR(v.semanas_teste[1])}, o
          modelo previu cada semana 4 semanas antes, sabendo só o que já tinha
          acontecido até ali.
        </p>

        <h3 className="mt-5 text-lg font-semibold">{e.nome}, no último ano</h3>
        <ul
          className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm"
          aria-hidden="true"
        >
          <li className="inline-flex items-center gap-2">
            <span
              className="inline-block h-1 w-5 rounded"
              style={{ background: COR_REAL }}
            />{" "}
            Preço que aconteceu
          </li>
          <li className="inline-flex items-center gap-2">
            <span
              className="inline-block h-0.5 w-5"
              style={{ background: COR_PREVISTO }}
            />{" "}
            Previsão feita 4 semanas antes
          </li>
          <li className="inline-flex items-center gap-2">
            <span
              className="inline-block h-3 w-5 rounded-sm"
              style={{ background: COR_FAIXA, opacity: 0.35 }}
            />{" "}
            Faixa provável
          </li>
        </ul>
        <div
          className="mt-3 h-80 w-full"
          role="img"
          aria-label={`Preço médio da gasolina em ${e.nome} nas últimas ${serie.length} semanas, com a previsão feita 4 semanas antes e a faixa provável. Em ${dentro} de ${comPrevisao.length} semanas o preço real ficou dentro da faixa.`}
        >
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={serie}
              margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
            >
              <CartesianGrid vertical={false} stroke="#e2e8f0" />
              <XAxis
                dataKey="semana"
                ticks={marcas}
                tickFormatter={mesCurto}
                interval="preserveStartEnd"
                minTickGap={8}
                tick={{ fill: "#334155", fontSize: 13 }}
                axisLine={{ stroke: "#cbd5e1" }}
                tickLine={false}
              />
              <YAxis
                domain={["auto", "auto"]}
                tickFormatter={(n: number) => numero(n, 2)}
                width={52}
                tick={{ fill: "#334155", fontSize: 13 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const d = payload[0].payload as (typeof serie)[number];
                  return (
                    <div className="rounded-lg border border-borda bg-white px-3 py-2 text-sm shadow-md">
                      <p className="font-semibold">
                        Semana de {semanaRotulo(d.semana)}
                      </p>
                      <p>Preço: {reais(d.real)}</p>
                      {d.previsto != null && (
                        <p className="text-suave">
                          Previsão: {reais(d.previsto)}
                        </p>
                      )}
                      {d.faixa && (
                        <p className="text-suave">
                          Faixa: {reais(d.faixa[0])} a {reais(d.faixa[1])}
                        </p>
                      )}
                    </div>
                  );
                }}
              />
              <Area
                dataKey="faixa"
                stroke="none"
                fill={COR_FAIXA}
                fillOpacity={0.35}
                isAnimationActive={false}
                activeDot={false}
                connectNulls
              />
              <Line
                dataKey="previsto"
                stroke={COR_PREVISTO}
                strokeWidth={1.5}
                strokeDasharray="5 4"
                dot={false}
                isAnimationActive={false}
                connectNulls
              />
              <Line
                dataKey="real"
                stroke={COR_REAL}
                strokeWidth={2.5}
                dot={false}
                isAnimationActive={false}
                connectNulls
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        {comPrevisao.length > 0 && (
          <p className="mt-2 text-sm text-suave">
            Em {e.nome}, o preço real ficou dentro da faixa provável em {dentro}{" "}
            de {comPrevisao.length} semanas.
          </p>
        )}

        <h3 className="mt-6 text-lg font-semibold">Todos os estados</h3>
        <dl className="mt-3 grid gap-4 text-left sm:grid-cols-3">
          <div className="rounded-xl border border-borda p-4">
            <dt className="text-sm text-suave">Erro médio por litro</dt>
            <dd className="mt-1 text-3xl font-bold tabular-nums">
              {reais(v.erro_modelo_rs)}
            </dd>
            <dd className="mt-1 text-sm">
              Dizer que o preço “fica igual” errou {reais(v.erro_fica_igual_rs)}
              .{" "}
              {ganhoCentavos >= 1
                ? `O modelo erra cerca de ${numero(ganhoCentavos)} centavo${ganhoCentavos > 1 ? "s" : ""} a menos.`
                : "Na prática, os dois erram quase o mesmo: o preço da gasolina é difícil de prever."}
            </dd>
          </div>
          <div className="rounded-xl border border-borda p-4">
            <dt className="text-sm text-suave">Acerta se sobe ou cai?</dt>
            <dd className="mt-1 text-3xl font-bold tabular-nums">
              {numero(v.acerto_direcao, 0)}%
            </dd>
            <dd className="mt-1 text-sm">
              das vezes em que o preço mudou mais de 1% (
              {numero(v.semanas_com_mudanca, 0)}% das previsões), o modelo tinha
              apontado o sentido certo. Dizer sempre “
              {sempreSobe ? "sobe" : "cai"}” acertaria {numero(acertoSempre, 0)}
              %.
            </dd>
          </div>
          <div className="rounded-xl border border-borda p-4">
            <dt className="text-sm text-suave">A faixa provável funciona?</dt>
            <dd className="mt-1 text-3xl font-bold tabular-nums">
              {numero(v.cobertura_faixa, 0)}%
            </dd>
            <dd className="mt-1 text-sm">
              das {numero(v.previsoes_teste)} previsões de teste (cada estado em
              cada semana) caíram dentro da faixa. Ela foi feita para acertar 8
              em cada 10 (80%).
            </dd>
          </div>
        </dl>

        <h3 className="mt-6 text-lg font-semibold">
          O que aconteceu depois de cada tendência
        </h3>
        <p className="mt-1 text-base text-suave">
          Em 4 semanas, o preço subiu, ficou parecido ou caiu (subir ou cair =
          mudar mais de 1%).
        </p>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full text-sm sm:text-base">
            <thead>
              <tr className="text-sm text-suave">
                <th scope="col" className="pb-2 text-left font-medium">
                  <span className="sr-only">Tendência</span>
                </th>
                <th
                  scope="col"
                  className="pb-2 pr-2 text-right font-medium sm:pr-4"
                >
                  Subiu
                </th>
                <th
                  scope="col"
                  className="pb-2 pr-2 text-right font-medium sm:pr-4"
                >
                  Parecido
                </th>
                <th
                  scope="col"
                  className="pb-2 pr-2 text-right font-medium sm:pr-4"
                >
                  Caiu
                </th>
                <th className="hidden sm:table-cell" aria-hidden="true" />
              </tr>
            </thead>
            <tbody>
              {(["sobe", "estavel", "desce"] as TendenciaGasolina[])
                .filter((k) => v.quando_disse[k].n > 0)
                .map((k) => (
                  <LinhaContagem
                    key={k}
                    rotulo={ROTULO_DISSE[k]}
                    c={v.quando_disse[k]}
                  />
                ))}
              <LinhaContagem rotulo="Todas as semanas" c={v.geral} />
            </tbody>
          </table>
        </div>
        <p className="mt-4 text-sm text-suave">
          Compare cada linha com “Todas as semanas”: se o modelo não soubesse
          nada, as linhas seriam iguais. A diferença mostra o quanto a tendência
          ajuda, e o quanto ela ainda erra.
        </p>
      </section>
    </div>
  );
}
