"use client";

import { useEffect, useState } from "react";
import type { EntornoUf, LinhaEntorno, ResumoEntorno } from "@/lib/dados";
import { useUfPreferida } from "@/lib/estado";
import { ESTADOS } from "@/lib/estados";
import { numero } from "@/lib/formato";

const NOMES_UF = Object.fromEntries(ESTADOS);
const BRASIL = "BR";
const ESTADO = "";

type Campo = keyof Omit<LinhaEntorno, "codigo" | "nome" | "moradores">;

const RUAS: { campo: Campo; nome: string; nota?: string }[] = [
  { campo: "iluminacao", nome: "Iluminação pública" },
  {
    campo: "pavimentada",
    nome: "Rua pavimentada (asfalto, bloco ou paralelepípedo)",
  },
  { campo: "calcada", nome: "Calçada" },
  { campo: "bueiro", nome: "Bueiro ou boca de lobo" },
  {
    campo: "rampa",
    nome: "Rampa para cadeirante na calçada",
  },
  {
    campo: "sem_obstaculo",
    nome: "Calçada sem obstáculos",
    nota: "Sem degrau, buraco, poste, lixeira ou outro objeto que atrapalhe passar.",
  },
  { campo: "onibus", nome: "Ponto de ônibus ou van na rua" },
  { campo: "bicicleta", nome: "Ciclovia ou ciclofaixa sinalizada" },
];

const ARVORES: { campo: Campo; nome: string }[] = [
  { campo: "arvores_5", nome: "5 ou mais árvores" },
  { campo: "arvores_3_4", nome: "3 ou 4 árvores" },
  { campo: "arvores_1_2", nome: "1 ou 2 árvores" },
  { campo: "arvores_0", nome: "Nenhuma árvore" },
];

function Barra({
  nome,
  valor,
  refs,
  nota,
}: {
  nome: string;
  valor: number | undefined;
  refs: [string, number | undefined][];
  nota?: string;
}) {
  if (valor == null) return null;
  return (
    <li className="py-3">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-base">{nome}</span>
        <span className="shrink-0 text-lg font-semibold tabular-nums text-marca-800">
          {numero(valor, 1)}%
        </span>
      </div>
      <div
        className="mt-1 h-2.5 w-full overflow-hidden rounded-full bg-slate-100"
        aria-hidden="true"
      >
        <div
          className="h-full rounded-full bg-marca-700"
          style={{ width: `${Math.min(100, valor)}%` }}
        />
      </div>
      {refs.some(([, v]) => v != null) && (
        <p className="mt-1 text-sm text-suave">
          {refs
            .filter(([, v]) => v != null)
            .map(([onde, v]) => `${onde}: ${numero(v!, 1)}%`)
            .join(" · ")}
        </p>
      )}
      {nota && <p className="mt-1 text-sm text-suave">{nota}</p>}
    </li>
  );
}

export function PainelEntorno({ resumo }: { resumo: ResumoEntorno }) {
  const ufs = ESTADOS.filter(([s]) => resumo.ufs[s]);
  const [uf, setUf] = useState(resumo.ufs.RO ? "RO" : BRASIL);
  const [dados, setDados] = useState<EntornoUf | null>(null);
  const [codigo, setCodigo] = useState(ESTADO);
  const salvar = useUfPreferida((u) => {
    if (u && resumo.ufs[u]) setUf(u);
  });

  useEffect(() => {
    if (uf === BRASIL) return;
    let ativo = true;
    fetch(`/dados/entorno/uf/${uf}.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: EntornoUf | null) => {
        if (ativo && d) setDados(d);
      })
      .catch(() => {});
    return () => {
      ativo = false;
    };
  }, [uf]);

  const nomeUf = uf === BRASIL ? "Brasil" : (NOMES_UF[uf] ?? uf);
  const municipios = dados && dados.uf === uf ? dados.municipios : [];
  const m = municipios.find((x) => x.codigo === codigo);
  const linha: LinhaEntorno | undefined =
    m ?? (uf === BRASIL ? resumo.brasil : resumo.ufs[uf]);
  const onde = m?.nome ?? nomeUf;
  const refs = (campo: Campo): [string, number | undefined][] => {
    const r: [string, number | undefined][] = [];
    if (m) r.push([nomeUf, resumo.ufs[uf]?.[campo]]);
    if (uf !== BRASIL) r.push(["Brasil", resumo.brasil[campo]]);
    return r;
  };
  if (!linha) return null;

  return (
    <section
      aria-labelledby="entorno"
      className="rounded-2xl border border-borda bg-white p-6 sm:p-8"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h2 id="entorno" className="text-2xl font-semibold">
          {uf === BRASIL && !m ? "No Brasil" : `Em ${onde}`}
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
      {linha.moradores != null && (
        <p className="mt-2 max-w-3xl text-sm text-suave">
          Porcentagem dos {numero(linha.moradores)} moradores das áreas urbanas
          {m ? " do município" : uf === BRASIL ? " do país" : " do estado"} que
          vivem em ruas com cada item, no Censo 2022.
        </p>
      )}

      <div className="mt-6 grid gap-8 lg:grid-cols-2">
        <div className="min-w-0">
          <h3 className="text-xl font-semibold">Árvores na rua</h3>
          {linha.arvores_1 != null && (
            <p className="mt-2 text-base">
              <strong>{numero(linha.arvores_1, 1)}%</strong> moram em ruas com
              pelo menos uma árvore.
            </p>
          )}
          <ul className="mt-2 divide-y divide-borda">
            {ARVORES.map((i) => (
              <Barra
                key={i.campo}
                nome={i.nome}
                valor={linha[i.campo]}
                refs={refs(i.campo)}
              />
            ))}
          </ul>
          <p className="mt-2 text-sm text-suave">
            Árvores no trecho da rua em frente à casa, observadas pelos
            recenseadores do IBGE.
          </p>
        </div>
        <div className="min-w-0">
          <h3 className="text-xl font-semibold">Rua e calçada</h3>
          <ul className="mt-2 divide-y divide-borda">
            {RUAS.map((i) => (
              <Barra
                key={i.campo}
                nome={i.nome}
                valor={linha[i.campo]}
                refs={refs(i.campo)}
                nota={i.nota}
              />
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
