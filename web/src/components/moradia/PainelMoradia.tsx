"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type {
  DomiciliosUf,
  LinhaDomicilios,
  MoradiaLocal,
  ResumoDomicilios,
  ResumoMoradia,
} from "@/lib/dados";
import { useUfPreferida } from "@/lib/estado";
import { ESTADOS } from "@/lib/estados";
import { numero } from "@/lib/formato";

const COR = "#0f766e";
const COR_BRASIL = "#94a3b8";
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

const mesCurto = (m: string) =>
  `${MESES[Number(m.slice(5, 7)) - 1]}/${m.slice(2, 4)}`;
const mesLongo = (m: string) =>
  `${MESES[Number(m.slice(5, 7)) - 1]}/${m.slice(0, 4)}`;

function reais(v: number | null | undefined, casas = 0) {
  if (v == null) return "—";
  if (Math.abs(v) >= 1e9)
    return `R$ ${numero(v / 1e9, 1)} ${v >= 2e9 ? "bilhões" : "bilhão"}`;
  if (Math.abs(v) >= 1e6)
    return `R$ ${numero(v / 1e6, 1)} ${v >= 2e6 ? "milhões" : "milhão"}`;
  if (Math.abs(v) >= 1e4 && casas === 0) return `R$ ${numero(v / 1e3)} mil`;
  return `R$ ${numero(v, casas)}`;
}

function Variacao({
  v,
  texto,
}: {
  v: number | null | undefined;
  texto: string;
}) {
  if (v == null) return null;
  return (
    <>
      <span className="font-semibold">
        {v > 0 ? "▲ +" : v < 0 ? "▼ −" : ""}
        {numero(Math.abs(v), 1)}%
      </span>{" "}
      {texto}
    </>
  );
}

function Cartao({
  titulo,
  valor,
  detalhe,
}: {
  titulo: string;
  valor: string;
  detalhe: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-borda p-4">
      <p className="text-sm text-suave">{titulo}</p>
      <p className="mt-1 text-3xl font-bold tabular-nums text-marca-800">
        {valor}
      </p>
      <div className="mt-1 space-y-1 text-sm">{detalhe}</div>
    </div>
  );
}

function Grafico({
  titulo,
  descricao,
  uf,
  local,
  brasil,
  formato,
}: {
  titulo: string;
  descricao: string;
  uf: string;
  local: [string, number | null][];
  brasil: [string, number | null][];
  formato: (v: number) => string;
}) {
  const porMes = new Map<
    string,
    { mes: string; uf?: number | null; br?: number | null }
  >();
  for (const [m, v] of local) porMes.set(m, { mes: m, uf: v });
  for (const [m, v] of brasil)
    porMes.set(m, { ...(porMes.get(m) ?? { mes: m }), br: v });
  const dados = [...porMes.values()].sort((a, b) => a.mes.localeCompare(b.mes));
  if (dados.length < 6) return null;
  return (
    <div>
      <h3 className="text-xl font-semibold">{titulo}</h3>
      <p className="mt-1 text-sm text-suave">{descricao}</p>
      <div
        className="mt-3 h-72 w-full"
        role="img"
        aria-label={`${titulo}: ${NOMES_UF[uf] ?? uf} e Brasil, por mês.`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={dados}
            margin={{ top: 8, right: 16, bottom: 4, left: 8 }}
          >
            <CartesianGrid stroke="#e2e8f0" vertical={false} />
            <XAxis
              dataKey="mes"
              tickFormatter={mesCurto}
              minTickGap={40}
              tick={{ fill: "#334155", fontSize: 13 }}
            />
            <YAxis
              width={84}
              tick={{ fill: "#334155", fontSize: 13 }}
              tickFormatter={formato}
              domain={["auto", "auto"]}
            />
            <Tooltip
              labelFormatter={(m) => mesLongo(String(m))}
              formatter={(v, nome) => [
                formato(Number(v)),
                nome === "uf" ? (NOMES_UF[uf] ?? uf) : "Brasil",
              ]}
            />
            <Line
              type="monotone"
              dataKey="br"
              stroke={COR_BRASIL}
              strokeWidth={2}
              dot={false}
              isAnimationActive={false}
              connectNulls={false}
            />
            <Line
              type="monotone"
              dataKey="uf"
              stroke={COR}
              strokeWidth={2}
              dot={false}
              isAnimationActive={false}
              connectNulls={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <ul className="mt-2 flex flex-wrap gap-4 text-sm text-suave">
        <li className="flex items-center gap-2">
          <span
            className="inline-block h-0.5 w-4"
            style={{ background: COR }}
          />{" "}
          {NOMES_UF[uf] ?? uf}
        </li>
        <li className="flex items-center gap-2">
          <span
            className="inline-block h-0.5 w-4"
            style={{ background: COR_BRASIL }}
          />{" "}
          Brasil
        </li>
      </ul>
    </div>
  );
}

// [particulares, ocupados, vagos, uso ocasional] de 2010 (0 a 3) e de 2022 (4 a 7)
const pct = (
  parte: number | null | undefined,
  total: number | null | undefined,
) => (parte != null && total ? (100 * parte) / total : null);
const vagos = (l: LinhaDomicilios, ano: 2010 | 2022) =>
  ano === 2010 ? pct(l[2], l[0]) : pct(l[6], l[4]);
const ocasional = (l: LinhaDomicilios, ano: 2010 | 2022) =>
  ano === 2010 ? pct(l[3], l[0]) : pct(l[7], l[4]);
const crescimento = (
  a: number | null | undefined,
  b: number | null | undefined,
) => (a && b != null ? (100 * b) / a - 100 : null);
const porcento = (v: number | null) => (v == null ? "—" : `${numero(v, 1)}%`);

function CasasVazias({ uf, resumo }: { uf: string; resumo: ResumoDomicilios }) {
  const [dados, setDados] = useState<DomiciliosUf | null>(null);
  const [busca, setBusca] = useState("");
  useEffect(() => {
    let ativo = true;
    fetch(`/dados/moradia/domicilios/uf/${uf}.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: DomiciliosUf | null) => {
        if (ativo) setDados(d);
      })
      .catch(() => {});
    return () => {
      ativo = false;
    };
  }, [uf]);

  const linhaUf = resumo.ufs[uf];
  const municipios = useMemo(
    () => (dados?.uf === uf ? dados.municipios : []),
    [dados, uf],
  );
  const lista = useMemo(() => {
    const termo = busca
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .trim();
    const achados = termo
      ? municipios.filter((m) =>
          m[1]
            .normalize("NFD")
            .replace(/[̀-ͯ]/g, "")
            .toLowerCase()
            .includes(termo),
        )
      : [...municipios].sort(
          (a, b) => (Number(b[6]) || 0) - (Number(a[6]) || 0),
        );
    return achados.slice(0, 10);
  }, [municipios, busca]);
  if (!linhaUf) return null;
  const nome = NOMES_UF[uf] ?? uf;
  const br = resumo.brasil;

  return (
    <section
      aria-labelledby="vazias"
      className="rounded-2xl border border-borda bg-white p-6 sm:p-8"
    >
      <h2 id="vazias" className="text-2xl font-semibold">
        Casas vazias em {nome}
      </h2>
      <p className="mt-1 max-w-3xl text-base text-suave">
        No Censo, &ldquo;vago&rdquo; é o domicílio sem ninguém morando no dia da
        visita: à venda, para alugar, esperando reforma, de herança ou fechado
        por outro motivo. Os de uso ocasional (casa de fim de semana, de
        temporada) são contados à parte.
      </p>
      <div className="mt-5 grid gap-4 sm:grid-cols-3">
        <Cartao
          titulo="Domicílios vagos em 2022"
          valor={porcento(vagos(linhaUf, 2022))}
          detalhe={
            <>
              <p>
                {numero(linhaUf[6] ?? 0)} de {numero(linhaUf[4] ?? 0)}{" "}
                domicílios
              </p>
              <p className="text-suave">
                2010: {porcento(vagos(linhaUf, 2010))} · Brasil em 2022:{" "}
                {porcento(vagos(br, 2022))}
              </p>
            </>
          }
        />
        <Cartao
          titulo="De uso ocasional em 2022"
          valor={porcento(ocasional(linhaUf, 2022))}
          detalhe={
            <p className="text-suave">
              2010: {porcento(ocasional(linhaUf, 2010))} · Brasil em 2022:{" "}
              {porcento(ocasional(br, 2022))}
            </p>
          }
        />
        <Cartao
          titulo="Domicílios com morador, de 2010 a 2022"
          valor={`${(crescimento(linhaUf[1], linhaUf[5]) ?? 0) >= 0 ? "+" : "−"}${numero(Math.abs(crescimento(linhaUf[1], linhaUf[5]) ?? 0), 1)}%`}
          detalhe={
            <p className="text-suave">
              Domicílios vagos no mesmo período:{" "}
              {(crescimento(linhaUf[2], linhaUf[6]) ?? 0) >= 0 ? "+" : "−"}
              {numero(Math.abs(crescimento(linhaUf[2], linhaUf[6]) ?? 0), 1)}%
            </p>
          }
        />
      </div>

      {municipios.length > 0 && (
        <div className="mt-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h3 className="text-xl font-semibold">Por município</h3>
            <label className="flex w-full flex-col text-sm font-medium text-suave sm:w-72">
              Procurar município
              <input
                type="search"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Digite o nome"
                className="mt-1 rounded-lg border border-borda bg-white px-3 py-2 text-base text-texto"
              />
            </label>
          </div>
          <p className="mt-1 text-sm text-suave">
            {busca
              ? "Municípios com esse nome."
              : "Os 10 municípios com mais domicílios no estado."}
          </p>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[40rem] text-left text-base">
              <thead>
                <tr className="border-b border-borda text-sm text-suave">
                  <th scope="col" className="py-2 pr-4 font-medium">
                    Município
                  </th>
                  <th scope="col" className="py-2 pr-4 text-right font-medium">
                    Vagos em 2022
                  </th>
                  <th scope="col" className="py-2 pr-4 text-right font-medium">
                    Vagos em 2010
                  </th>
                  <th scope="col" className="py-2 pr-4 text-right font-medium">
                    Uso ocasional 2022
                  </th>
                  <th scope="col" className="py-2 text-right font-medium">
                    Com morador, 2010 a 2022
                  </th>
                </tr>
              </thead>
              <tbody>
                {lista.map((m) => {
                  const l = m.slice(2) as LinhaDomicilios;
                  const c = crescimento(l[1], l[5]);
                  return (
                    <tr
                      key={m[0]}
                      className="border-b border-borda last:border-0"
                    >
                      <th scope="row" className="py-2 pr-4 font-medium">
                        {m[1]}
                      </th>
                      <td className="py-2 pr-4 text-right tabular-nums">
                        <span className="font-semibold">
                          {porcento(vagos(l, 2022))}
                        </span>{" "}
                        <span className="text-sm text-suave">
                          ({numero(l[6] ?? 0)})
                        </span>
                      </td>
                      <td className="py-2 pr-4 text-right tabular-nums">
                        {porcento(vagos(l, 2010))}
                      </td>
                      <td className="py-2 pr-4 text-right tabular-nums">
                        {porcento(ocasional(l, 2022))}
                      </td>
                      <td className="py-2 text-right tabular-nums">
                        {c == null
                          ? "—"
                          : `${c >= 0 ? "+" : "−"}${numero(Math.abs(c), 1)}%`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}

function Estado({
  nome,
  u,
  br,
}: {
  nome: string;
  u: MoradiaLocal;
  br: MoradiaLocal;
}) {
  const im = u.imoveis;
  const cr = u.credito;
  const co = u.construcao;
  return (
    <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {im && (
        <Cartao
          titulo={`Valor típico do imóvel financiado, 12 meses até ${mesLongo(im.ate)}`}
          valor={reais(im.valor)}
          detalhe={
            <>
              <p>
                <Variacao
                  v={im.variacao}
                  texto={`contra os 12 meses anteriores (${reais(im.valor_antes)})`}
                />
              </p>
              <p className="text-suave">Brasil: {reais(br.imoveis?.valor)}</p>
            </>
          }
        />
      )}
      {im && (
        <Cartao
          titulo="Imóveis financiados em 12 meses"
          valor={numero(im.financiados ?? 0)}
          detalhe={
            <>
              <p>
                <Variacao
                  v={crescimento(im.financiados_antes, im.financiados)}
                  texto={`contra os 12 meses anteriores (${numero(im.financiados_antes ?? 0)})`}
                />
              </p>
              <p className="text-suave">
                {im.apartamentos_pct != null &&
                  `${numero(im.apartamentos_pct)}% apartamentos`}
                {im.area != null && ` · área típica de ${numero(im.area)} m²`}
              </p>
            </>
          }
        />
      )}
      {cr && (
        <Cartao
          titulo={`Crédito imobiliário contratado, 12 meses até ${mesLongo(cr.ate)}`}
          valor={reais(cr.total)}
          detalhe={
            <>
              <p>
                <Variacao
                  v={cr.variacao}
                  texto="contra os 12 meses anteriores"
                />
              </p>
              <p className="text-suave">
                Juros médios:{" "}
                {cr.juros_fgts != null
                  ? `${numero(cr.juros_fgts, 1)}% ao ano com FGTS`
                  : ""}
                {cr.juros_sfh != null
                  ? `, ${numero(cr.juros_sfh, 1)}% no SFH`
                  : ""}
              </p>
            </>
          }
        />
      )}
      {co && (
        <Cartao
          titulo={`Custo de construção do m², ${mesLongo(co.mes)}`}
          valor={reais(co.valor, 2)}
          detalhe={
            <>
              <p>
                <Variacao v={co.variacao} texto="em 12 meses" />
              </p>
              <p className="text-suave">
                Brasil: {reais(br.construcao?.valor, 2)}
              </p>
            </>
          }
        />
      )}
      {!im && !cr && !co && (
        <p className="text-base">Ainda sem dados para {nome}.</p>
      )}
    </div>
  );
}

export function PainelMoradia({
  resumo,
  domicilios,
}: {
  resumo: ResumoMoradia | null;
  domicilios: ResumoDomicilios | null;
}) {
  const ufs = ESTADOS.filter(([s]) => resumo?.ufs[s] || domicilios?.ufs[s]);
  const [uf, setUf] = useState(
    ufs.some(([s]) => s === "RO") ? "RO" : (ufs[0]?.[0] ?? ""),
  );
  const salvar = useUfPreferida((u) => {
    if (u && ufs.some(([s]) => s === u)) setUf(u);
  });
  if (!uf) return null;
  const nome = NOMES_UF[uf] ?? uf;
  const u = resumo?.ufs[uf];
  const br = resumo?.brasil ?? {};

  return (
    <div className="space-y-6">
      <section
        aria-labelledby="estado"
        className="rounded-2xl border border-borda bg-white p-6 sm:p-8"
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 id="estado" className="text-2xl font-semibold">
            Moradia em {nome}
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
        {u ? (
          <>
            <Estado nome={nome} u={u} br={br} />
            <div className="mt-8 grid gap-8 lg:grid-cols-2">
              {u.imoveis && (
                <Grafico
                  titulo="Valor típico do imóvel financiado"
                  descricao="Valor de compra do meio da lista (mediana) dos imóveis financiados em cada mês, em reais da época."
                  uf={uf}
                  local={u.imoveis.serie.slice(-72).map(([m, v]) => [m, v])}
                  brasil={(br.imoveis?.serie ?? [])
                    .slice(-72)
                    .map(([m, v]) => [m, v])}
                  formato={(v) => (v >= 1e6 ? `${numero(v / 1e6, 1)} mi` : `${numero(v / 1000)} mil`)}
                />
              )}
              {u.construcao && (
                <Grafico
                  titulo="Custo de construção do m²"
                  descricao="Custo médio de materiais e mão de obra para construir 1 m², em reais da época (SINAPI)."
                  uf={uf}
                  local={u.construcao.serie}
                  brasil={br.construcao?.serie ?? []}
                  formato={(v) => `R$ ${numero(v)}`}
                />
              )}
            </div>
          </>
        ) : (
          <p className="mt-4 text-base">
            Os dados do Banco Central e do SINAPI aparecem depois da próxima
            atualização.
          </p>
        )}
      </section>

      {domicilios && <CasasVazias uf={uf} resumo={domicilios} />}
    </div>
  );
}
