"use client";

import { useEffect, useMemo, useState } from "react";
import type { LinhaPcd, PcdUf, ResumoPcd } from "@/lib/dados";
import { useUfPreferida } from "@/lib/estado";
import { ESTADOS } from "@/lib/estados";
import { numero } from "@/lib/formato";

const NOMES_UF = Object.fromEntries(ESTADOS);
const ESTADO = "estado";
const pct = (v: number | undefined) => (v == null ? "—" : `${numero(v, 1)}%`);

const TIPOS: { id: keyof LinhaPcd; nome: string }[] = [
  { id: "enxergar", nome: "Enxergar, mesmo com óculos ou lentes" },
  { id: "andar", nome: "Andar ou subir degraus" },
  { id: "maos", nome: "Pegar objetos pequenos ou abrir e fechar recipientes" },
  {
    id: "comunicar",
    nome: "Comunicar-se, cuidar de si, trabalhar ou estudar (por limitação mental ou intelectual)",
  },
  { id: "ouvir", nome: "Ouvir, mesmo com aparelho" },
];

function Cartao({
  titulo,
  valor,
  detalhe,
}: {
  titulo: string;
  valor: string;
  detalhe?: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-borda p-4">
      <p className="text-sm text-suave">{titulo}</p>
      <p className="mt-1 text-3xl font-bold tabular-nums text-marca-800">
        {valor}
      </p>
      {detalhe && <div className="mt-1 space-y-1 text-sm">{detalhe}</div>}
    </div>
  );
}

function Barra({
  rotulo,
  valor,
  maximo,
  detalhe,
}: {
  rotulo: string;
  valor: number;
  maximo: number;
  detalhe?: string;
}) {
  return (
    <li>
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-medium">{rotulo}</span>
        <strong className="shrink-0 tabular-nums">{pct(valor)}</strong>
      </div>
      <div
        className="mt-1 h-2.5 w-full rounded bg-slate-100"
        aria-hidden="true"
      >
        <div
          className="h-full rounded bg-marca-700"
          style={{ width: `${Math.min(100, (100 * valor) / maximo)}%` }}
        />
      </div>
      {detalhe && <p className="mt-0.5 text-sm text-suave">{detalhe}</p>}
    </li>
  );
}

function Lugar({ l, br, nome }: { l: LinhaPcd; br: LinhaPcd; nome: string }) {
  const idades = [
    { rotulo: "De 2 a 14 anos", v: l.pct_2_14 },
    { rotulo: "De 15 a 59 anos", v: l.pct_15_59 },
    { rotulo: "60 anos ou mais", v: l.pct_60 },
  ].filter((x) => x.v != null) as { rotulo: string; v: number }[];
  const tipos = TIPOS.map((t) => ({ ...t, v: l[t.id] as number | undefined }))
    .filter((t) => t.v != null && l.pcd)
    .sort((a, b) => (b.v ?? 0) - (a.v ?? 0));
  const maxIdade = Math.max(...idades.map((x) => x.v), 1);

  return (
    <>
      <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Cartao
          titulo="Pessoas com deficiência"
          valor={pct(l.pct)}
          detalhe={
            <>
              {l.pcd != null && l.pop != null && (
                <p>
                  {numero(l.pcd)} de {numero(l.pop)} moradores de 2 anos ou mais
                </p>
              )}
              <p className="text-suave">Brasil: {pct(br.pct)}</p>
            </>
          }
        />
        <Cartao
          titulo="Entre mulheres e entre homens"
          valor={
            l.pct_mulheres != null
              ? `${pct(l.pct_mulheres)} · ${pct(l.pct_homens)}`
              : "—"
          }
          detalhe={
            <p className="text-suave">
              mulheres · homens (em parte porque as mulheres vivem mais, e a
              deficiência é mais comum com a idade)
            </p>
          }
        />
        <Cartao
          titulo="Analfabetismo, 15 anos ou mais"
          valor={pct(l.analf_pcd)}
          detalhe={
            <p>
              entre pessoas com deficiência; {pct(l.analf_sem)} entre pessoas
              sem deficiência
            </p>
          }
        />
        <Cartao
          titulo="Na escola, de 6 a 14 anos"
          valor={pct(l.escol_pcd)}
          detalhe={
            <p>
              das crianças com deficiência; {pct(l.escol_sem)} das crianças sem
              deficiência
            </p>
          }
        />
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-2">
        {idades.length > 0 && (
          <div>
            <h3 className="text-xl font-semibold">Por idade</h3>
            <p className="mt-1 text-sm text-suave">
              Porcentagem de pessoas com deficiência em cada faixa de idade, em{" "}
              {nome}.
            </p>
            <ul className="mt-4 space-y-3">
              {idades.map((x) => (
                <Barra
                  key={x.rotulo}
                  rotulo={x.rotulo}
                  valor={x.v}
                  maximo={maxIdade}
                />
              ))}
            </ul>
          </div>
        )}
        {tipos.length > 0 && (
          <div>
            <h3 className="text-xl font-semibold">Tipo de dificuldade</h3>
            <p className="mt-1 text-sm text-suave">
              Entre as pessoas com deficiência, quantas têm cada dificuldade.
              Uma pessoa pode ter mais de uma, por isso a soma passa de 100%.
            </p>
            <ul className="mt-4 space-y-3">
              {tipos.map((t) => (
                <Barra
                  key={String(t.id)}
                  rotulo={t.nome}
                  valor={(100 * (t.v ?? 0)) / (l.pcd ?? 1)}
                  maximo={100}
                  detalhe={`${numero(t.v ?? 0)} pessoas`}
                />
              ))}
            </ul>
          </div>
        )}
      </div>
    </>
  );
}

const IDADES_TEA: [string, string][] = [
  ["0_9", "Até 9 anos"],
  ["10_19", "De 10 a 19 anos"],
  ["20_39", "De 20 a 39 anos"],
  ["40_59", "De 40 a 59 anos"],
  ["60", "60 anos ou mais"],
];

function Autismo({ l, br, nome }: { l: LinhaPcd; br: LinhaPcd; nome: string }) {
  if (l.tea_pct == null) return null;
  const idades = IDADES_TEA.filter(([k]) => l.tea_idades?.[k] != null).map(
    ([k, r]) => ({ rotulo: r, v: l.tea_idades![k] }),
  );
  const max = Math.max(...idades.map((x) => x.v), 0.1);
  return (
    <div className="mt-10 border-t border-borda pt-8">
      <h3 className="text-2xl font-semibold">
        Pessoas com diagnóstico de autismo
      </h3>
      <p className="mt-1 max-w-3xl text-base text-suave">
        O Censo 2022 perguntou, pela primeira vez, se a pessoa já recebeu de um
        profissional de saúde o diagnóstico de transtorno do espectro autista
        (TEA). É um tema à parte da deficiência, e conta quem tem o diagnóstico,
        não quantas pessoas são autistas: muita gente, principalmente adulta,
        nunca foi diagnosticada.
      </p>
      <div className="mt-5 grid gap-4 sm:grid-cols-3">
        <Cartao
          titulo="Com diagnóstico de autismo"
          valor={pct(l.tea_pct)}
          detalhe={
            <>
              {l.tea != null && <p>{numero(l.tea)} pessoas</p>}
              <p className="text-suave">Brasil: {pct(br.tea_pct)}</p>
            </>
          }
        />
        <Cartao
          titulo="Entre homens e entre mulheres"
          valor={
            l.tea_pct_homens != null
              ? `${pct(l.tea_pct_homens)} · ${pct(l.tea_pct_mulheres)}`
              : "—"
          }
          detalhe={
            <p className="text-suave">
              homens · mulheres (há estudos que apontam diagnóstico mais tardio
              em meninas)
            </p>
          }
        />
        <Cartao
          titulo="Na escola, de 6 a 14 anos"
          valor={pct(l.tea_escol)}
          detalhe={
            <p>
              das crianças com diagnóstico de autismo; {pct(l.escol_total)} de
              todas as crianças
            </p>
          }
        />
      </div>
      {idades.length > 0 && (
        <div className="mt-8 max-w-2xl">
          <h4 className="text-xl font-semibold">Por idade</h4>
          <p className="mt-1 text-sm text-suave">
            Porcentagem de pessoas com diagnóstico em cada faixa de idade, em{" "}
            {nome}. É maior entre crianças porque o diagnóstico ficou mais comum
            nos últimos anos.
          </p>
          <ul className="mt-4 space-y-3">
            {idades.map((x) => (
              <Barra
                key={x.rotulo}
                rotulo={x.rotulo}
                valor={x.v}
                maximo={max}
              />
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export function PainelPcd({ resumo }: { resumo: ResumoPcd }) {
  const ufs = ESTADOS.filter(([s]) => resumo.ufs[s]);
  const [uf, setUf] = useState(resumo.ufs.RO ? "RO" : (ufs[0]?.[0] ?? ""));
  const [escolha, setEscolha] = useState(ESTADO);
  const [dadosUf, setDadosUf] = useState<PcdUf | null>(null);
  const salvar = useUfPreferida((u) => {
    if (u && resumo.ufs[u]) setUf(u);
  });

  useEffect(() => {
    let ativo = true;
    fetch(`/dados/pcd/uf/${uf}.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: PcdUf | null) => {
        if (ativo) setDadosUf(d);
      })
      .catch(() => {});
    return () => {
      ativo = false;
    };
  }, [uf]);

  const municipios = useMemo(
    () => (dadosUf?.uf === uf ? dadosUf.municipios : []),
    [dadosUf, uf],
  );
  const nomeUf = NOMES_UF[uf] ?? uf;
  const municipio =
    escolha === ESTADO ? null : municipios.find((m) => m.codigo === escolha);
  const l = municipio ?? resumo.ufs[uf];
  const nome = municipio?.nome ?? nomeUf;

  return (
    <section
      aria-labelledby="lugar"
      className="rounded-2xl border border-borda bg-white p-6 sm:p-8"
    >
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex w-full flex-col text-sm font-medium text-suave sm:w-auto">
          Estado
          <select
            value={uf}
            onChange={(e) => {
              setUf(e.target.value);
              setEscolha(ESTADO);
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
        <label className="flex w-full flex-col text-sm font-medium text-suave sm:w-auto">
          Município
          <select
            value={escolha}
            onChange={(e) => setEscolha(e.target.value)}
            className="mt-1 w-full rounded-lg border border-borda bg-white px-3 py-2 text-base text-texto sm:w-72"
          >
            <option value={ESTADO}>Todo o estado</option>
            {municipios.map((m) => (
              <option key={m.codigo} value={m.codigo}>
                {m.nome}
              </option>
            ))}
          </select>
        </label>
      </div>
      <h2 id="lugar" className="mt-6 text-2xl font-semibold">
        Pessoas com deficiência em {nome}
      </h2>
      {l ? (
        <>
          <Lugar l={l} br={resumo.brasil} nome={nome} />
          <Autismo l={l} br={resumo.brasil} nome={nome} />
        </>
      ) : (
        <p className="mt-4">Sem dados.</p>
      )}
    </section>
  );
}
