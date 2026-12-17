"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, X } from "lucide-react";
import type {
  BlocoCultura,
  CulturaUf,
  MunicipioCultura,
  ResumoCultura,
} from "@/lib/dados";
import { useUfPreferida } from "@/lib/estado";
import { ESTADOS } from "@/lib/estados";
import { numero } from "@/lib/formato";

const NOMES_UF = Object.fromEntries(ESTADOS);
const BRASIL = "BR";
const ESTADO = "";

function Cartao({
  rotulo,
  valor,
  detalhe,
}: {
  rotulo: string;
  valor: string;
  detalhe?: string;
}) {
  return (
    <div className="min-w-0 rounded-xl border border-borda p-4">
      <p className="text-sm text-suave">{rotulo}</p>
      <p className="mt-1 text-3xl font-bold tabular-nums text-marca-800">
        {valor}
      </p>
      {detalhe && <p className="mt-1 text-sm text-suave">{detalhe}</p>}
    </div>
  );
}

function Equipamentos({
  b,
  nomes,
  onde,
}: {
  b: BlocoCultura;
  nomes: Record<string, string>;
  onde: string;
}) {
  const itens = Object.entries(nomes)
    .map(([k, nome]) => [nome, b.equipamentos_pct[k]] as const)
    .filter(([, p]) => p != null)
    .sort((x, y) => (y[1] ?? 0) - (x[1] ?? 0));
  return (
    <div className="min-w-0">
      <h3 className="text-xl font-semibold">
        Cidades de {onde} que têm cada lugar
      </h3>
      <p className="mt-1 text-sm text-suave">
        % dos municípios, pelo que as prefeituras declararam em 2021 (IBGE)
      </p>
      <ul className="mt-2 divide-y divide-borda">
        {itens.map(([nome, p]) => (
          <li key={nome} className="py-3">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-base">{nome}</span>
              <span className="shrink-0 text-base font-semibold tabular-nums text-marca-800">
                {numero(p!, 0)}%
              </span>
            </div>
            <div
              className="mt-1 h-2.5 w-full overflow-hidden rounded-full bg-slate-100"
              aria-hidden="true"
            >
              <div
                className="h-full rounded-full bg-marca-700"
                style={{ width: `${p}%` }}
              />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Municipio({
  m,
  nomes,
}: {
  m: MunicipioCultura;
  nomes: Record<string, string>;
}) {
  return (
    <>
      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <Cartao
          rotulo="Salas de cinema"
          valor={m.salas ? numero(m.salas) : "Nenhuma"}
          detalhe={
            m.salas
              ? m.salas_por_100mil != null
                ? `${numero(m.salas_por_100mil, 1)} por 100 mil moradores`
                : undefined
              : "Nenhuma sala em funcionamento registrada na ANCINE"
          }
        />
        <Cartao
          rotulo="Cinemas (endereços)"
          valor={numero(m.complexos)}
          detalhe={m.complexos ? "Um shopping com várias salas conta 1" : undefined}
        />
        <Cartao rotulo="Lugares nas salas" valor={numero(m.assentos)} />
      </div>
      <div className="mt-8">
        <h3 className="text-xl font-semibold">O que tem em {m.nome}</h3>
        {m.tem ? (
          <>
            <p className="mt-1 text-sm text-suave">
              Pelo que a prefeitura declarou em 2021 (IBGE). Conta lugares
              públicos e particulares.
            </p>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {Object.entries(nomes).map(([k, nome]) => {
                const tem = m.tem!.includes(k);
                return (
                  <li key={k} className="flex items-center gap-2 text-base">
                    {tem ? (
                      <Check
                        size={20}
                        className="shrink-0 text-marca-700"
                        aria-label="tem"
                      />
                    ) : (
                      <X
                        size={20}
                        className="shrink-0 text-slate-400"
                        aria-label="não tem"
                      />
                    )}
                    <span className={tem ? "" : "text-suave"}>{nome}</span>
                  </li>
                );
              })}
            </ul>
          </>
        ) : (
          <p className="mt-2 text-base text-suave">
            A prefeitura não respondeu a esta parte da pesquisa do IBGE em 2021.
          </p>
        )}
      </div>
    </>
  );
}

export function PainelCultura({ resumo }: { resumo: ResumoCultura }) {
  const ufs = ESTADOS.filter(([s]) => resumo.ufs[s]);
  const [uf, setUf] = useState(resumo.ufs.RO ? "RO" : BRASIL);
  const [dados, setDados] = useState<CulturaUf | null>(null);
  const [codigo, setCodigo] = useState(ESTADO);
  const salvar = useUfPreferida((u) => {
    if (u && resumo.ufs[u]) setUf(u);
  });

  useEffect(() => {
    if (uf === BRASIL) return;
    let ativo = true;
    fetch(`/dados/cultura/uf/${uf}.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: CulturaUf | null) => {
        if (ativo && d) setDados(d);
      })
      .catch(() => {});
    return () => {
      ativo = false;
    };
  }, [uf]);

  const municipios = useMemo(
    () => (dados && dados.uf === uf ? dados.municipios : []),
    [dados, uf],
  );
  const top = useMemo(
    () =>
      municipios
        .filter((x) => x.salas)
        .sort((a, b) => b.salas - a.salas)
        .slice(0, 8),
    [municipios],
  );
  const m = municipios.find((x) => x.codigo === codigo);
  const nomeUf = uf === BRASIL ? "Brasil" : (NOMES_UF[uf] ?? uf);
  const b = uf === BRASIL ? resumo.brasil : resumo.ufs[uf];
  if (!b) return null;
  const br = resumo.brasil;

  return (
    <section
      aria-labelledby="cultura"
      className="rounded-2xl border border-borda bg-white p-6 sm:p-8"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h2 id="cultura" className="text-2xl font-semibold">
          {m ? `Em ${m.nome}` : uf === BRASIL ? "No Brasil" : `Em ${nomeUf}`}
        </h2>
        <div className="flex w-full flex-wrap gap-3 sm:w-auto">
          <label className="flex w-full flex-col text-sm font-medium text-suave sm:w-auto">
            Estado
            <select
              value={uf}
              onChange={(e) => {
                setUf(e.target.value);
                setCodigo(ESTADO);
                if (e.target.value !== BRASIL) salvar(e.target.value);
              }}
              className="mt-1 w-full rounded-lg border border-borda bg-white px-3 py-2 text-base text-texto sm:w-auto"
            >
              <option value={BRASIL}>Brasil</option>
              {ufs.map(([s, n]) => (
                <option key={s} value={s}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          {uf !== BRASIL && municipios.length > 0 && (
            <label className="flex w-full flex-col text-sm font-medium text-suave sm:w-auto">
              Município
              <select
                value={codigo}
                onChange={(e) => setCodigo(e.target.value)}
                className="mt-1 w-full rounded-lg border border-borda bg-white px-3 py-2 text-base text-texto sm:w-auto"
              >
                <option value={ESTADO}>Todo o estado</option>
                {municipios.map((x) => (
                  <option key={x.codigo} value={x.codigo}>
                    {x.nome}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      </div>

      {m ? (
        <Municipio m={m} nomes={resumo.equipamentos} />
      ) : (
        <>
          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            <Cartao
              rotulo="Salas de cinema"
              valor={numero(b.salas)}
              detalhe={
                b.salas_por_100mil != null
                  ? `${numero(b.salas_por_100mil, 1)} por 100 mil moradores${uf !== BRASIL && br.salas_por_100mil != null ? ` (Brasil: ${numero(br.salas_por_100mil, 1)})` : ""}`
                  : undefined
              }
            />
            <Cartao
              rotulo="Cidades com cinema"
              valor={`${numero(b.com_cinema)} de ${numero(b.municipios)}`}
              detalhe={
                b.pop_com_cinema_pct != null
                  ? `${numero(b.pop_com_cinema_pct, 0)}% dos moradores vivem numa cidade com cinema`
                  : undefined
              }
            />
            <Cartao
              rotulo="Lugares nas salas"
              valor={numero(b.assentos)}
              detalhe={`em ${numero(b.complexos)} cinemas (endereços)`}
            />
          </div>
          <div className="mt-8 grid gap-8 lg:grid-cols-2">
            <Equipamentos
              b={b}
              nomes={resumo.equipamentos}
              onde={uf === BRASIL ? "todo o Brasil" : nomeUf}
            />
            {top.length > 0 && (
              <div className="min-w-0">
                <h3 className="text-xl font-semibold">
                  Cidades de {nomeUf} com mais salas de cinema
                </h3>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full min-w-[22rem] text-left text-base">
                    <caption className="sr-only">
                      Municípios com mais salas de cinema
                    </caption>
                    <thead>
                      <tr className="border-b border-borda text-sm text-suave">
                        <th scope="col" className="py-2 pr-3 font-medium">
                          Município
                        </th>
                        <th
                          scope="col"
                          className="py-2 pr-3 text-right font-medium"
                        >
                          Salas
                        </th>
                        <th scope="col" className="py-2 text-right font-medium">
                          Por 100 mil moradores
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {top.map((x) => (
                        <tr key={x.codigo} className="border-b border-borda">
                          <td className="py-2 pr-3">{x.nome}</td>
                          <td className="py-2 pr-3 text-right tabular-nums">
                            {numero(x.salas)}
                          </td>
                          <td className="py-2 text-right tabular-nums">
                            {x.salas_por_100mil != null
                              ? numero(x.salas_por_100mil, 1)
                              : "–"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {uf === BRASIL && (
                  <p className="mt-2 text-sm text-suave">
                    Escolha um estado para ver as cidades.
                  </p>
                )}
              </div>
            )}
            {uf === BRASIL && top.length === 0 && (
              <p className="text-base text-suave">
                Escolha um estado para ver as cidades com mais salas de cinema e
                o que tem em cada uma.
              </p>
            )}
          </div>
        </>
      )}
    </section>
  );
}
