"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type {
  DesastresUf,
  MunicipioDesastres,
  NumerosDesastres,
  ResumoDesastres,
} from "@/lib/dados";
import { useUfPreferida } from "@/lib/estado";
import { CAPITAIS, ESTADOS } from "@/lib/estados";
import { dataBR, numero } from "@/lib/formato";
import type { Coluna } from "@/lib/csv";
import { BotaoBaixar } from "@/components/BotaoBaixar";
import { pontosParaRotular, rotulos } from "@/components/graficos/rotulos";

const NOMES_UF = Object.fromEntries(ESTADOS);
const COR = "#0f766e";

const COLUNAS_CSV: Coluna<MunicipioDesastres>[] = [
  { titulo: "Cidade", valor: (m) => m.nome },
  { titulo: "Código IBGE", valor: (m) => m.codigo },
  { titulo: "Registros desde o início da base", valor: (m) => m.total },
  { titulo: "Registros nos últimos 10 anos", valor: (m) => m.eventos },
  {
    titulo: "Com emergência reconhecida (10 anos)",
    valor: (m) => m.reconhecidos,
  },
  { titulo: "Pessoas fora de casa (10 anos)", valor: (m) => m.fora_de_casa },
  { titulo: "Mortes (10 anos)", valor: (m) => m.mortos },
  {
    titulo: "Tipo mais comum (10 anos)",
    valor: (m) => m.por_tipo?.[0]?.[0] ?? "",
  },
];

const plural = (n: number, um: string, varios: string) =>
  `${numero(n)} ${n === 1 ? um : varios}`;

/** Barras horizontais simples com os tipos mais comuns. */
function Tipos({ porTipo }: { porTipo: [string, number][] }) {
  const max = Math.max(1, ...porTipo.map(([, n]) => n));
  return (
    <ul className="mt-3 space-y-2">
      {porTipo.slice(0, 6).map(([tipo, n]) => (
        <li
          key={tipo}
          className="grid grid-cols-[minmax(8rem,12rem)_1fr_3rem] items-center gap-3 text-base"
        >
          <span>{tipo}</span>
          <span className="h-3 rounded-full bg-fundo" aria-hidden="true">
            <span
              className="block h-3 rounded-full"
              style={{ width: `${(100 * n) / max}%`, background: COR }}
            />
          </span>
          <span className="text-right tabular-nums">{numero(n)}</span>
        </li>
      ))}
    </ul>
  );
}

function Destaque({
  onde,
  n,
  anos,
}: {
  onde: string;
  n: NumerosDesastres;
  anos: [number, number];
}) {
  return (
    <dl className="mt-4 grid gap-4 sm:grid-cols-3">
      <div className="rounded-xl border border-borda p-4">
        <dt className="text-sm text-suave">
          Desastres registrados em {onde}, {anos[0]} a {anos[1]}
        </dt>
        <dd className="mt-1 text-3xl font-bold tabular-nums">
          {numero(n.eventos)}
        </dd>
        <dd className="mt-1 text-sm">
          {plural(n.reconhecidos, "teve", "tiveram")} emergência ou calamidade
          reconhecida pelo governo federal
        </dd>
      </div>
      <div className="rounded-xl border border-borda p-4">
        <dt className="text-sm text-suave">
          Pessoas que tiveram de sair de casa
        </dt>
        <dd className="mt-1 text-3xl font-bold tabular-nums">
          {numero(n.fora_de_casa)}
        </dd>
        <dd className="mt-1 text-sm">
          desabrigadas (foram para abrigo) ou desalojadas (casa de parentes,
          amigos)
        </dd>
      </div>
      <div className="rounded-xl border border-borda p-4">
        <dt className="text-sm text-suave">Mortes</dt>
        <dd className="mt-1 text-3xl font-bold tabular-nums">
          {numero(n.mortos)}
        </dd>
        <dd className="mt-1 text-sm">
          informadas pela prefeitura no registro do desastre
        </dd>
      </div>
    </dl>
  );
}

function GraficoAnos({
  serie,
  onde,
}: {
  serie: [number, number][];
  onde: string;
}) {
  const dados = serie.map(([ano, n]) => ({ ano, n }));
  const marcados = pontosParaRotular(
    dados.map((d) => d.n),
    true,
  );
  return (
    <div
      className="mt-4 h-64 w-full"
      role="img"
      aria-label={`Desastres registrados por ano em ${onde}`}
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={dados}
          margin={{ top: 28, right: 8, bottom: 8, left: 0 }}
          barCategoryGap="18%"
        >
          <CartesianGrid vertical={false} stroke="#e2e8f0" />
          <XAxis
            dataKey="ano"
            minTickGap={16}
            tick={{ fill: "#334155", fontSize: 14 }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            tickFormatter={(v: number) => numero(v)}
            width={56}
            tick={{ fill: "#334155", fontSize: 14 }}
            axisLine={false}
            tickLine={false}
            allowDecimals={false}
          />
          <Tooltip
            cursor={{ fill: "#f1f5f9" }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const p = payload[0].payload as { ano: number; n: number };
              return (
                <div className="rounded-lg border border-borda bg-white px-3 py-2 text-sm shadow-md">
                  <p className="font-semibold">{p.ano}</p>
                  <p>{plural(p.n, "registro", "registros")}</p>
                </div>
              );
            }}
          />
          <Bar
            dataKey="n"
            fill={COR}
            radius={[4, 4, 0, 0]}
            isAnimationActive={false}
          >
            <LabelList
              dataKey="n"
              content={rotulos(marcados, (v) => numero(v))}
            />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function PainelDesastres({ resumo }: { resumo: ResumoDesastres }) {
  const [uf, setUf] = useState("");
  const [dadosUf, setDadosUf] = useState<DesastresUf | null>(null);
  const [codigo, setCodigo] = useState("");
  const salvar = useUfPreferida((u) => {
    if (u === "" || resumo.ufs[u]) setUf(u);
  });

  useEffect(() => {
    if (!uf) return;
    let ativo = true;
    fetch(`/dados/desastres/uf/${uf}.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: DesastresUf | null) => {
        if (!ativo || !d) return;
        setDadosUf(d);
        setCodigo(
          d.municipios.some((m) => m.codigo === CAPITAIS[uf])
            ? CAPITAIS[uf]
            : "",
        );
      })
      .catch(() => {});
    return () => {
      ativo = false;
    };
  }, [uf]);

  const municipios = useMemo(
    () => (uf && dadosUf?.uf === uf ? dadosUf.municipios : []),
    [uf, dadosUf],
  );
  const cidade = municipios.find((m) => m.codigo === codigo);
  const ranking = useMemo(
    () =>
      [...municipios]
        .sort(
          (a, b) => b.eventos - a.eventos || b.fora_de_casa - a.fora_de_casa,
        )
        .slice(0, 10),
    [municipios],
  );
  const anos = resumo.anos_recentes;
  const nomeUf = uf ? NOMES_UF[uf] : "";
  const estado = uf && dadosUf?.uf === uf ? dadosUf.estado : null;
  const onde = cidade ? cidade.nome : estado ? nomeUf : "Brasil";
  const numeros: NumerosDesastres = cidade ?? estado ?? resumo.brasil;
  const serie = estado?.serie ?? resumo.brasil.serie;

  return (
    <div className="space-y-6">
      <section
        aria-labelledby="escolha"
        className="rounded-2xl border border-borda bg-white p-6 sm:p-7"
      >
        <h2 id="escolha" className="sr-only">
          Escolha o lugar
        </h2>
        <div className="flex flex-wrap gap-4">
          <label className="flex flex-col text-sm font-medium text-suave">
            Estado
            <select
              value={uf}
              onChange={(e) => {
                setUf(e.target.value);
                setCodigo("");
                salvar(e.target.value);
              }}
              className="mt-1 rounded-lg border border-borda bg-white px-3 py-2 text-base text-texto"
            >
              <option value="">Brasil</option>
              {ESTADOS.filter(([s]) => resumo.ufs[s]).map(([s, nome]) => (
                <option key={s} value={s}>
                  {nome}
                </option>
              ))}
            </select>
          </label>
          {uf && municipios.length > 0 && (
            <label className="flex flex-col text-sm font-medium text-suave">
              Cidade
              <select
                value={codigo}
                onChange={(e) => setCodigo(e.target.value)}
                className="mt-1 rounded-lg border border-borda bg-white px-3 py-2 text-base text-texto"
              >
                <option value="">Todo o estado</option>
                {municipios.map((m) => (
                  <option key={m.codigo} value={m.codigo}>
                    {m.nome}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        <Destaque onde={onde} n={numeros} anos={anos} />

        {cidade && cidade.eventos === 0 && (
          <p className="mt-4 text-base">
            Nenhum desastre registrado em {cidade.nome} nos últimos 10 anos.{" "}
            {cidade.total > 0 &&
              `Desde ${resumo.ano_inicio}, foram ${plural(cidade.total, "registro", "registros")}.`}
          </p>
        )}

        {numeros.por_tipo && numeros.por_tipo.length > 0 && (
          <div className="mt-6">
            <h3 className="text-lg font-semibold">
              O que mais acontece em {onde} ({anos[0]} a {anos[1]})
            </h3>
            <Tipos porTipo={numeros.por_tipo} />
          </div>
        )}
      </section>

      {cidade && cidade.ultimos.length > 0 && (
        <section
          aria-labelledby="ultimos"
          className="rounded-2xl border border-borda bg-white p-6 sm:p-7"
        >
          <h2 id="ultimos" className="text-2xl font-semibold">
            Últimos registros em {cidade.nome}
          </h2>
          <ul className="mt-4 grid gap-3 md:grid-cols-2">
            {cidade.ultimos.map(
              ([data, tipo, reconhecido, afetados, fora, mortos], i) => (
                <li
                  key={`${data}-${tipo}-${i}`}
                  className="rounded-lg border border-borda p-3"
                >
                  <p className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-semibold">{tipo}</span>
                    <span className="text-sm text-suave">{dataBR(data)}</span>
                  </p>
                  <p className="mt-1 text-sm">
                    {reconhecido
                      ? "Emergência ou calamidade reconhecida pelo governo federal"
                      : "Registrado pela prefeitura, sem reconhecimento federal"}
                  </p>
                  {(afetados > 0 || fora > 0 || mortos > 0) && (
                    <p className="mt-1 text-sm text-suave">
                      {[
                        afetados > 0 &&
                          plural(
                            afetados,
                            "pessoa afetada",
                            "pessoas afetadas",
                          ),
                        fora > 0 && `${numero(fora)} fora de casa`,
                        mortos > 0 && plural(mortos, "morte", "mortes"),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  )}
                </li>
              ),
            )}
          </ul>
          {cidade.total > cidade.ultimos.length && (
            <p className="mt-3 text-sm text-suave">
              {plural(cidade.total, "registro", "registros")} em {cidade.nome}{" "}
              desde {resumo.ano_inicio}. A planilha abaixo traz o resumo de
              todas as cidades do estado.
            </p>
          )}
        </section>
      )}

      <section
        aria-labelledby="anos"
        className="rounded-2xl border border-borda bg-white p-6 sm:p-7"
      >
        <h2 id="anos" className="text-2xl font-semibold">
          Registros por ano {estado ? `em ${nomeUf}` : "no Brasil"}
        </h2>
        <p className="mt-1 text-base text-suave">
          Quantos desastres as prefeituras registraram em cada ano, de{" "}
          {resumo.ano_inicio} a {resumo.ano_fim}. Os registros aumentaram com o
          S2iD, a partir de 2013: parte da subida é mais registro, não só mais
          desastre.
        </p>
        <GraficoAnos serie={serie} onde={estado ? nomeUf : "Brasil"} />
      </section>

      {uf && ranking.length > 0 && (
        <section
          aria-labelledby="ranking"
          className="rounded-2xl border border-borda bg-white p-6 sm:p-7"
        >
          <h2 id="ranking" className="text-2xl font-semibold">
            Cidades de {nomeUf} com mais registros ({anos[0]} a {anos[1]})
          </h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[36rem] text-left text-base">
              <thead className="text-sm text-suave">
                <tr className="border-b border-borda">
                  <th className="py-2 pr-3 font-medium">Cidade</th>
                  <th className="py-2 pr-3 text-right font-medium">
                    Registros
                  </th>
                  <th className="py-2 pr-3 font-medium">Mais comum</th>
                  <th className="py-2 pr-3 text-right font-medium">
                    Fora de casa
                  </th>
                  <th className="py-2 text-right font-medium">Mortes</th>
                </tr>
              </thead>
              <tbody>
                {ranking.map((m) => (
                  <tr
                    key={m.codigo}
                    className="border-b border-borda last:border-0"
                  >
                    <td className="py-2 pr-3">
                      <button
                        type="button"
                        onClick={() => setCodigo(m.codigo)}
                        className="text-left font-medium text-marca-700 hover:underline"
                      >
                        {m.nome}
                      </button>
                    </td>
                    <td className="py-2 pr-3 text-right tabular-nums">
                      {numero(m.eventos)}
                    </td>
                    <td className="py-2 pr-3">{m.por_tipo?.[0]?.[0] ?? "—"}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">
                      {numero(m.fora_de_casa)}
                    </td>
                    <td className="py-2 text-right tabular-nums">
                      {numero(m.mortos)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-4">
            <BotaoBaixar
              arquivo={["desastres", uf]}
              colunas={COLUNAS_CSV}
              linhas={municipios}
              fonte={`${resumo.fonte} (${resumo.versao})`}
            />
          </div>
        </section>
      )}
    </div>
  );
}
