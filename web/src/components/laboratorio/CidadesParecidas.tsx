"use client";

import { useEffect, useState } from "react";
import type { CidadesUf, ResumoCidades, ValoresCidade } from "@/lib/dados";
import { useUfPreferida } from "@/lib/estado";
import { CAPITAIS, ESTADOS } from "@/lib/estados";
import { numero } from "@/lib/formato";

const NOMES_UF = Object.fromEntries(ESTADOS);
const COLUNAS = [
  { titulo: "Moradores", curto: "Moradores", fmt: (v: number) => numero(v) },
  {
    titulo: "Água da rede",
    curto: "Água",
    fmt: (v: number) => `${numero(v, 0)}%`,
  },
  {
    titulo: "Esgoto adequado",
    curto: "Esgoto",
    fmt: (v: number) => `${numero(v, 0)}%`,
  },
  {
    titulo: "Lixo coletado",
    curto: "Lixo",
    fmt: (v: number) => `${numero(v, 0)}%`,
  },
  {
    titulo: "Postos de saúde por 10 mil moradores",
    curto: "Postos/10 mil",
    fmt: (v: number) => numero(v, 1),
  },
];
const parecida = (d: number) =>
  d <= 0.8 ? "muito parecida" : d <= 1.3 ? "parecida" : "um pouco parecida";

export function CidadesParecidas({ resumo }: { resumo: ResumoCidades }) {
  const [uf, setUf] = useState("");
  const [dados, setDados] = useState<CidadesUf | null>(null);
  const [codigo, setCodigo] = useState("");
  const salvar = useUfPreferida((u) => {
    if (resumo.ufs.includes(u)) setUf(u);
  });

  useEffect(() => {
    if (!uf) return;
    let ativo = true;
    fetch(`/dados/laboratorio/cidades/uf/${uf}.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: CidadesUf | null) => {
        if (!ativo || !d) return;
        setDados(d);
        setCodigo(
          d.cidades[CAPITAIS[uf]]
            ? CAPITAIS[uf]
            : (Object.keys(d.cidades)[0] ?? ""),
        );
      })
      .catch(() => {});
    return () => {
      ativo = false;
    };
  }, [uf]);

  const cidades = uf && dados?.uf === uf ? dados.cidades : {};
  const ordem = Object.keys(cidades).sort((a, b) =>
    cidades[a].nome.localeCompare(cidades[b].nome, "pt-BR"),
  );
  const c = cidades[codigo];
  const grupo = c ? resumo.grupos.find((g) => g.id === c.grupo) : undefined;

  // tabela: a cidade escolhida e as 5 mais parecidas; destaca quem vai melhor em cada coluna (menos "Moradores")
  const linhas: {
    nome: string;
    uf: string;
    valores: ValoresCidade;
    distancia?: number;
    propria?: boolean;
  }[] = c
    ? [
        { nome: c.nome, uf, valores: c.valores, propria: true },
        ...c.parecidas.map(([, nome, u, dist, ...valores]) => ({
          nome,
          uf: u,
          distancia: dist,
          valores: valores as unknown as ValoresCidade,
        })),
      ]
    : [];
  const melhor = COLUNAS.map((_, i) =>
    i === 0 ? null : Math.max(...linhas.map((l) => l.valores[i])),
  );
  const destaques = c
    ? COLUNAS.slice(1, 4)
        .map((col, k) => {
          const i = k + 1;
          const lider = linhas
            .slice(1)
            .reduce((a, b) => (b.valores[i] > a.valores[i] ? b : a), linhas[1]);
          return lider && lider.valores[i] - c.valores[i] >= 10
            ? `${lider.nome} (${lider.uf}) tem ${col.titulo.toLowerCase()} para ${col.fmt(lider.valores[i])} dos moradores, contra ${col.fmt(c.valores[i])} em ${c.nome}`
            : null;
        })
        .filter(Boolean)
    : [];

  return (
    <div className="space-y-6">
      <section
        aria-labelledby="busca"
        className="rounded-2xl border border-borda bg-white p-6 sm:p-8"
      >
        <h2 id="busca" className="text-2xl font-semibold">
          Escolha a cidade
        </h2>
        <div className="mt-4 flex flex-wrap gap-4">
          <div className="w-full min-w-0 sm:w-auto">
            <label
              htmlFor="uf-cid"
              className="block text-sm font-medium text-suave"
            >
              Estado
            </label>
            <select
              id="uf-cid"
              value={uf}
              onChange={(e) => {
                setUf(e.target.value);
                salvar(e.target.value || null);
              }}
              className="mt-1 w-full max-w-full rounded-lg border border-borda bg-white px-3 py-2 text-lg font-semibold sm:w-auto"
            >
              <option value="">Escolha o estado</option>
              {ESTADOS.filter(([s]) => resumo.ufs.includes(s)).map(
                ([s, nome]) => (
                  <option key={s} value={s}>
                    {nome}
                  </option>
                ),
              )}
            </select>
          </div>
          {ordem.length > 0 && (
            <div className="w-full min-w-0 sm:w-auto">
              <label
                htmlFor="cidade-cid"
                className="block text-sm font-medium text-suave"
              >
                Cidade
              </label>
              <select
                id="cidade-cid"
                value={codigo}
                onChange={(e) => setCodigo(e.target.value)}
                className="mt-1 w-full max-w-full rounded-lg border border-borda bg-white px-3 py-2 text-lg font-semibold sm:w-auto"
              >
                {ordem.map((k) => (
                  <option key={k} value={k}>
                    {cidades[k].nome}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
        {!uf && (
          <p className="mt-5 text-lg">
            {numero(resumo.cidades)} cidades organizadas em {resumo.k} grupos de
            perfil parecido. Escolha o estado e a cidade.
          </p>
        )}

        {c && grupo && (
          <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_22rem]">
            <div>
              <p className="text-sm font-semibold uppercase tracking-wider text-marca-700">
                Grupo {grupo.id + 1} de {resumo.k}
              </p>
              <p className="mt-1 text-left text-2xl font-semibold">{grupo.nome}</p>
              <p className="mt-2 text-base text-suave">
                {c.nome} ({NOMES_UF[uf]}) está num grupo de{" "}
                {numero(grupo.cidades)} cidades. Algumas das maiores:{" "}
                {grupo.exemplos.join(", ")}.
              </p>
            </div>
            <table className="w-full text-left text-sm">
              <caption className="sr-only">
                {c.nome} comparada com o grupo e com o Brasil (medianas das
                cidades)
              </caption>
              <thead>
                <tr className="border-b border-borda text-suave">
                  <th scope="col" className="py-1.5 pr-2 font-medium" />
                  <th
                    scope="col"
                    className="py-1.5 pr-2 text-right font-medium"
                  >
                    {c.nome}
                  </th>
                  <th
                    scope="col"
                    className="py-1.5 pr-2 text-right font-medium"
                  >
                    Grupo
                  </th>
                  <th scope="col" className="py-1.5 text-right font-medium">
                    Brasil
                  </th>
                </tr>
              </thead>
              <tbody>
                {COLUNAS.map((col, i) => (
                  <tr
                    key={col.titulo}
                    className="border-b border-borda last:border-0"
                  >
                    <th scope="row" className="py-1.5 pr-2 font-medium">
                      {col.curto}
                    </th>
                    <td className="py-1.5 pr-2 text-right font-semibold tabular-nums">
                      {col.fmt(c.valores[i])}
                    </td>
                    <td className="py-1.5 pr-2 text-right tabular-nums">
                      {col.fmt(grupo.mediana[i])}
                    </td>
                    <td className="py-1.5 text-right tabular-nums">
                      {col.fmt(resumo.mediana_brasil[i])}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {c && (
        <section
          aria-labelledby="parecidas"
          className="rounded-2xl border border-borda bg-white p-6 sm:p-8"
        >
          <h2 id="parecidas" className="text-2xl font-semibold">
            As 5 cidades mais parecidas com {c.nome}
          </h2>
          <p className="mt-1 text-base text-suave">
            Do país todo, pelo tamanho, pelo saneamento e pelos postos de saúde.
            Em negrito, quem vai melhor em cada coluna.
          </p>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[44rem] text-left text-base">
              <thead>
                <tr className="border-b border-borda text-sm text-suave">
                  <th scope="col" className="py-2 pr-3 font-medium">
                    Cidade
                  </th>
                  {COLUNAS.map((col) => (
                    <th
                      key={col.titulo}
                      scope="col"
                      className="py-2 pr-3 text-right font-medium"
                    >
                      {col.curto}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {linhas.map((l) => (
                  <tr
                    key={`${l.nome}-${l.uf}`}
                    className={`border-b border-borda last:border-0 ${l.propria ? "bg-marca-50" : ""}`}
                  >
                    <th scope="row" className="py-2 pr-3 font-medium">
                      {l.nome} <span className="text-suave">({l.uf})</span>
                      {l.distancia != null && (
                        <span className="block text-xs font-normal text-suave">
                          {parecida(l.distancia)}
                        </span>
                      )}
                    </th>
                    {COLUNAS.map((col, i) => (
                      <td
                        key={col.titulo}
                        className={`py-2 pr-3 text-right tabular-nums ${melhor[i] != null && l.valores[i] === melhor[i] ? "font-bold" : ""}`}
                      >
                        {col.fmt(l.valores[i])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {destaques.length > 0 && (
            <div className="mt-4 rounded-xl bg-marca-50 p-4">
              <p className="font-semibold">
                O que dá para aprender com cidades parecidas
              </p>
              <ul className="mt-1 list-disc space-y-1 pl-5">
                {destaques.map((d) => (
                  <li key={d}>{d}.</li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      <section
        aria-labelledby="grupos"
        className="rounded-2xl border border-borda bg-white p-6 sm:p-8"
      >
        <h2 id="grupos" className="text-2xl font-semibold">
          Os {resumo.k} grupos
        </h2>
        <p className="mt-1 text-base text-suave">
          Valores típicos (mediana) das cidades de cada grupo.
        </p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[44rem] text-left text-base">
            <thead>
              <tr className="border-b border-borda text-sm text-suave">
                <th scope="col" className="py-2 pr-3 font-medium">
                  Grupo
                </th>
                <th scope="col" className="py-2 pr-3 text-right font-medium">
                  Cidades
                </th>
                {COLUNAS.map((col) => (
                  <th
                    key={col.titulo}
                    scope="col"
                    className="py-2 pr-3 text-right font-medium"
                  >
                    {col.curto}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {resumo.grupos.map((g) => (
                <tr
                  key={g.id}
                  className={`border-b border-borda last:border-0 ${grupo?.id === g.id ? "bg-marca-50" : ""}`}
                >
                  <th scope="row" className="py-2 pr-3 font-medium">
                    {g.id + 1}. {g.nome}
                  </th>
                  <td className="py-2 pr-3 text-right tabular-nums">
                    {numero(g.cidades)}
                  </td>
                  {COLUNAS.map((col, i) => (
                    <td
                      key={col.titulo}
                      className="py-2 pr-3 text-right tabular-nums"
                    >
                      {col.fmt(g.mediana[i])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section
        aria-labelledby="bom"
        className="rounded-2xl border border-borda bg-white p-6 sm:p-8"
      >
        <h2 id="bom" className="text-2xl font-semibold">
          Os grupos fazem sentido?
        </h2>
        <p className="mt-1 text-base text-suave">
          Num agrupamento não existe resposta certa para conferir, então medimos
          duas coisas.
        </p>
        <dl className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-borda p-4">
            <dt className="text-sm text-suave">Separação (silhueta)</dt>
            <dd className="mt-1 text-3xl font-bold tabular-nums">
              {numero(resumo.silhueta, 2)}
            </dd>
            <dd className="mt-1 text-sm">
              Vai de −1 a 1: quanto cada cidade está mais perto do próprio grupo
              do que do grupo vizinho. A partir de 0,25, os grupos são
              razoavelmente separados; cidades na fronteira entre dois grupos
              são normais. Testamos de {resumo.silhueta_por_k[0][0]} a{" "}
              {resumo.silhueta_por_k.at(-1)![0]} grupos e ficamos com {resumo.k}
              , o de maior silhueta (
              {resumo.silhueta_por_k
                .map(([k, s]) => `${k}: ${numero(s, 2)}`)
                .join(" · ")}
              ).
            </dd>
          </div>
          <div className="rounded-xl border border-borda p-4">
            <dt className="text-sm text-suave">Estabilidade</dt>
            <dd className="mt-1 text-3xl font-bold tabular-nums">
              {numero(resumo.estabilidade, 2)}
            </dd>
            <dd className="mt-1 text-sm">
              Refizemos o agrupamento 5 vezes, cada uma com 80% das cidades
              sorteadas. O índice de Rand ajustado mede quanto os grupos se
              repetem: 1 é igual, 0 seria ao acaso.
            </dd>
          </div>
        </dl>
        <p className="mt-5 text-sm text-suave">
          O perfil usa só o que o site já publica: tamanho, saneamento e postos
          de saúde. Renda, emprego, escolaridade e outros fatores ficam de fora,
          então duas cidades &quot;parecidas&quot; aqui podem ser bem diferentes
          em outras coisas.
        </p>
      </section>
    </div>
  );
}
