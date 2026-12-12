"use client";

import { useState } from "react";
import Link from "next/link";
import type {
  BlocoCustoVida,
  ItemCustoVida,
  ResumoCustoVida,
} from "@/lib/dados";
import { useUfPreferida } from "@/lib/estado";
import { ESTADOS } from "@/lib/estados";
import { numero } from "@/lib/formato";

const NOMES_UF = Object.fromEntries(ESTADOS);
const MESES = [
  "jan",
  "fev",
  "mar",
  "abr",
  "mai",
  "jun",
  "jul",
  "ago",
  "set",
  "out",
  "nov",
  "dez",
];
const mesLongo = (m: string) =>
  `${MESES[Number(m.slice(5, 7)) - 1]}/${m.slice(0, 4)}`;

const sinal = (v: number) =>
  `${v > 0 ? "+" : v < 0 ? "−" : ""}${numero(Math.abs(v), 1)}%`;
const reais = (v: number, casas = 2) => `R$ ${numero(v, casas)}`;

function preco(i: ItemCustoVida) {
  if (i.preco == null) return "—";
  if (i.id === "imovel") return `R$ ${numero(i.preco / 1000)} mil`;
  if (i.id === "luz") return `${reais(i.preco, 3)} por kWh`;
  return `${reais(i.preco)} por ${i.unidade}`;
}

/** Barra da variação em 12 meses, com a inflação oficial marcada como referência. */
function Barra({
  v,
  escala,
  inflacao,
}: {
  v: number;
  escala: number;
  inflacao: number | null;
}) {
  const largura = (Math.min(Math.abs(v), escala) / escala) * 50;
  return (
    <div
      className="relative h-3 w-full rounded bg-slate-100"
      aria-hidden="true"
    >
      <div className="absolute inset-y-0 left-1/2 w-px bg-slate-400" />
      <div
        className="absolute inset-y-0 rounded bg-marca-700"
        style={
          v >= 0
            ? { left: "50%", width: `${largura}%` }
            : { right: "50%", width: `${largura}%` }
        }
      />
      {inflacao != null && (
        <div
          className="absolute -inset-y-1 w-0.5 bg-slate-900"
          style={{
            left: `${50 + (Math.max(-escala, Math.min(inflacao, escala)) / escala) * 50}%`,
          }}
        />
      )}
    </div>
  );
}

function Variacoes({
  bloco,
  inflacao,
  rotuloInflacao,
}: {
  bloco: BlocoCustoVida;
  inflacao: number | null;
  rotuloInflacao: string;
}) {
  const valores = [...bloco.itens.map((i) => i.var_12m ?? 0), inflacao ?? 0];
  const escala = Math.max(5, ...valores.map((v) => Math.abs(v))) * 1.1;
  return (
    <ul className="mt-4 divide-y divide-borda">
      {bloco.itens.map((i) => (
        <li
          key={i.id}
          className="grid gap-2 py-3 sm:grid-cols-[1fr_10rem_14rem] sm:items-center sm:gap-4"
        >
          <div>
            <Link
              href={i.href}
              className="font-semibold text-texto hover:text-marca-700 hover:underline"
            >
              {i.nome}
            </Link>
            <p className="text-sm text-suave">
              {[i.preco != null ? preco(i) : null, i.nota]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
          <p className="text-lg font-bold tabular-nums sm:text-right">
            {i.var_12m == null ? "—" : sinal(i.var_12m)}
            {i.periodo && (
              <span className="block text-sm font-normal text-suave">
                {i.periodo}
              </span>
            )}
          </p>
          {i.var_12m != null && (
            <Barra v={i.var_12m} escala={escala} inflacao={inflacao} />
          )}
        </li>
      ))}
      {inflacao != null && (
        <li className="grid gap-2 py-3 sm:grid-cols-[1fr_10rem_14rem] sm:items-center sm:gap-4">
          <div>
            <p className="font-semibold">Inflação oficial (IPCA)</p>
            <p className="text-sm text-suave">
              {rotuloInflacao} · a linha escura nas barras
            </p>
          </div>
          <p className="text-lg font-bold tabular-nums sm:text-right">
            {sinal(inflacao)}
          </p>
          <Barra v={inflacao} escala={escala} inflacao={null} />
        </li>
      )}
    </ul>
  );
}

type Consumo = {
  gasolina: number;
  etanol: number;
  glp: number;
  luz: number;
  mercado: number;
};
const PADRAO: Consumo = {
  gasolina: 40,
  etanol: 0,
  glp: 1,
  luz: 150,
  mercado: 800,
};
const CAMPOS: {
  id: keyof Consumo;
  rotulo: string;
  unidade: string;
  passo: number;
}[] = [
  { id: "gasolina", rotulo: "Gasolina", unidade: "litros por mês", passo: 5 },
  { id: "etanol", rotulo: "Etanol", unidade: "litros por mês", passo: 5 },
  {
    id: "glp",
    rotulo: "Gás de cozinha",
    unidade: "botijões por mês",
    passo: 0.5,
  },
  {
    id: "luz",
    rotulo: "Energia elétrica",
    unidade: "kWh por mês, está na conta de luz",
    passo: 10,
  },
  { id: "mercado", rotulo: "Mercado", unidade: "R$ por mês", passo: 50 },
];

function Calculadora({
  bloco,
  inflacao,
  salario,
}: {
  bloco: BlocoCustoVida;
  inflacao: number | null;
  salario: ResumoCustoVida["salario_minimo"];
}) {
  const [consumo, setConsumo] = useState<Consumo>(PADRAO);
  const itens = Object.fromEntries(bloco.itens.map((i) => [i.id, i]));
  const linhas = CAMPOS.filter((c) => itens[c.id]).map((c) => {
    const item = itens[c.id];
    const qtd = consumo[c.id] || 0;
    const hoje = c.id === "mercado" ? qtd : qtd * (item.preco ?? 0);
    const antes = item.var_12m != null ? hoje / (1 + item.var_12m / 100) : hoje;
    return { ...c, hoje, antes };
  });
  const itensCurtos = bloco.itens.filter((i) => i.periodo);
  const curtos = itensCurtos.map((i) => i.nome.split(" (")[0]);
  const totalHoje = linhas.reduce((s, l) => s + l.hoje, 0);
  const totalAntes = linhas.reduce((s, l) => s + l.antes, 0);
  const variacao = totalAntes > 0 ? (totalHoje / totalAntes - 1) * 100 : null;

  return (
    <section
      aria-labelledby="calculadora"
      className="rounded-2xl border border-borda bg-white p-6 sm:p-8"
    >
      <h2 id="calculadora" className="text-2xl font-semibold">
        Quanto o seu consumo custa hoje e custava há um ano
      </h2>
      <p className="mt-1 max-w-3xl text-base text-suave">
        Digite quanto você usa por mês. A conta usa os preços do seu estado e a
        variação de cada item em 12 meses. Nada do que você digita sai do seu
        aparelho.
      </p>
      <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-2">
        <div className="min-w-0 space-y-4">
          {linhas.map((l) => (
            <label
              key={l.id}
              className="flex flex-col text-sm font-medium text-suave"
            >
              {l.rotulo} <span className="font-normal">({l.unidade})</span>
              <input
                type="number"
                min={0}
                step={l.passo}
                inputMode="decimal"
                value={consumo[l.id]}
                onChange={(e) =>
                  setConsumo((c) => ({
                    ...c,
                    [l.id]: Math.max(0, Number(e.target.value) || 0),
                  }))
                }
                className="mt-1 w-full rounded-lg border border-borda bg-white px-3 py-2 text-base text-texto sm:w-48"
              />
            </label>
          ))}
        </div>
        <div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm sm:text-base">
              <thead>
                <tr className="border-b border-borda text-sm text-suave">
                  <th scope="col" className="py-2 pr-4 font-medium">
                    Item
                  </th>
                  <th scope="col" className="py-2 pr-4 text-right font-medium">
                    Há 12 meses
                  </th>
                  <th scope="col" className="py-2 text-right font-medium">
                    Hoje
                  </th>
                </tr>
              </thead>
              <tbody>
                {linhas.map((l) => (
                  <tr key={l.id} className="border-b border-borda">
                    <th scope="row" className="py-2 pr-4 font-medium">
                      {l.rotulo}
                    </th>
                    <td className="py-2 pr-4 text-right tabular-nums">
                      {reais(l.antes)}
                    </td>
                    <td className="py-2 text-right tabular-nums">
                      {reais(l.hoje)}
                    </td>
                  </tr>
                ))}
                <tr>
                  <th scope="row" className="py-3 pr-4 text-lg font-semibold">
                    Total por mês
                  </th>
                  <td className="py-3 pr-4 text-right text-lg font-semibold tabular-nums">
                    {reais(totalAntes)}
                  </td>
                  <td className="py-3 text-right text-lg font-bold tabular-nums">
                    {reais(totalHoje)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          {variacao != null && (
            <div className="mt-4 rounded-xl bg-marca-50 p-4 text-base">
              <p>
                O mesmo consumo custa{" "}
                <strong>{reais(Math.abs(totalHoje - totalAntes))}</strong>{" "}
                {totalHoje >= totalAntes ? "a mais" : "a menos"} por mês (
                <strong>{sinal(variacao)}</strong>).
              </p>
              <p className="mt-1 text-suave">
                {inflacao != null &&
                  `Inflação oficial no período: ${sinal(inflacao)}. `}
                {salario?.var_12m != null &&
                  `Salário mínimo: ${sinal(salario.var_12m)} (R$ ${numero(salario.valor_12m)} para R$ ${numero(salario.valor)}).`}
              </p>
            </div>
          )}
          <p className="mt-3 text-sm text-suave">
            {curtos.length > 0 &&
              `${curtos.join(", ")}: variação ${itensCurtos[0].periodo}, quando o site começou a guardar esses preços. `}
            A luz usa a tarifa sem impostos e sem bandeira: a conta de verdade é
            maior. Mercado usa a variação média da comida comprada para casa,
            não a da sua lista de compras.
          </p>
        </div>
      </div>
    </section>
  );
}

export function PainelCustoVida({ resumo }: { resumo: ResumoCustoVida }) {
  const ufs = ESTADOS.filter(([s]) => resumo.ufs[s]?.itens.length);
  const [uf, setUf] = useState(resumo.ufs.RO ? "RO" : (ufs[0]?.[0] ?? ""));
  const salvar = useUfPreferida((u) => {
    if (u && resumo.ufs[u]) setUf(u);
  });
  const bloco = resumo.ufs[uf];
  if (!bloco) return null;
  const nome = NOMES_UF[uf] ?? uf;
  const ipca = bloco.ipca;
  const inflacao = ipca?.geral_12m ?? resumo.inflacao_brasil.var_12m;
  const rotuloInflacao = ipca
    ? ipca.proprio
      ? `${ipca.regiao}, 12 meses até ${resumo.referencias.ipca}`
      : `${ipca.regiao}, a região pesquisada mais próxima de ${nome}`
    : `Brasil, 12 meses até ${resumo.inflacao_brasil.mes}`;
  const sm = resumo.salario_minimo;

  return (
    <div className="space-y-6">
      <section
        aria-labelledby="estado"
        className="rounded-2xl border border-borda bg-white p-6 sm:p-8"
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 id="estado" className="text-2xl font-semibold">
            Quanto subiu em {nome}, em 12 meses
          </h2>
          <label className="flex w-full flex-col text-sm font-medium text-suave sm:w-auto">
            Estado
            <select
              value={uf}
              onChange={(e) => {
                setUf(e.target.value);
                salvar(e.target.value);
              }}
              className="mt-1 w-full rounded-lg border border-borda bg-white px-3 py-2 text-base text-texto sm:w-auto"
            >
              {ufs.map(([s, n]) => (
                <option key={s} value={s}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        </div>
        <Variacoes
          bloco={bloco}
          inflacao={inflacao}
          rotuloInflacao={rotuloInflacao}
        />
        {ipca && !ipca.proprio && (
          <p className="mt-3 text-sm text-suave">
            O IBGE não mede a inflação em {nome}: o IPCA só é calculado em 16
            regiões. Usamos a de {ipca.regiao}, a mais próxima, como referência.
          </p>
        )}
        {sm && (
          <p className="mt-3 text-base">
            <strong>Salário mínimo:</strong> R$ {numero(sm.valor)} desde{" "}
            {mesLongo(sm.desde)}
            {sm.var_12m != null &&
              `, ${sinal(sm.var_12m)} contra 12 meses antes (R$ ${numero(sm.valor_12m)})`}
            .
          </p>
        )}
      </section>

      <Calculadora bloco={bloco} inflacao={inflacao} salario={sm} />
    </div>
  );
}
