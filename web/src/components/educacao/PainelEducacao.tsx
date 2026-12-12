"use client";

import { useEffect, useMemo, useState } from "react";
import type {
  EducacaoLugar,
  EducacaoMunicipio,
  EducacaoUf,
  EtapaIdeb,
  ResumoEducacao,
} from "@/lib/dados";
import { useUfPreferida } from "@/lib/estado";
import { ESTADOS } from "@/lib/estados";
import { numero } from "@/lib/formato";

const COR = "#0f766e";
const NOMES_UF = Object.fromEntries(ESTADOS);
const BRASIL = "BR";
const ESTADO = "";
const ETAPAS: [EtapaIdeb, string][] = [
  ["anos_iniciais", "1º ao 5º ano"],
  ["anos_finais", "6º ao 9º ano"],
  ["ensino_medio", "Ensino médio"],
];
const ESTRUTURA: [string, string][] = [
  ["internet", "Internet"],
  ["internet_alunos", "Internet para os alunos"],
  ["biblioteca", "Biblioteca ou sala de leitura"],
  ["quadra", "Quadra de esportes"],
  ["lab_informatica", "Laboratório de informática"],
  ["lab_ciencias", "Laboratório de ciências"],
  ["agua_potavel", "Água potável"],
  ["esgoto_rede", "Esgoto na rede pública"],
  ["sem_esgoto", "Sem nenhum esgoto"],
  ["acessibilidade", "Algum recurso de acessibilidade"],
  ["banheiro_pne", "Banheiro acessível"],
  ["sala_aee", "Sala de atendimento especializado"],
  ["refeitorio", "Refeitório"],
];
const MATRICULAS: [string, string][] = [
  ["infantil", "Educação infantil (creche e pré-escola)"],
  ["fundamental", "Ensino fundamental"],
  ["medio", "Ensino médio"],
  ["eja", "Educação de jovens e adultos (EJA)"],
  ["profissional", "Educação profissional"],
];

type Ideb = {
  valor: number | null;
  anterior: number | null;
  ano: number | null;
  anoAnterior: number | null;
};

function idebLugar(b: EducacaoLugar, e: EtapaIdeb): Ideb {
  const i = b.ideb[e];
  return {
    valor: i?.publica ?? i?.total ?? null,
    anterior: i?.anterior_publica ?? i?.anterior_total ?? null,
    ano: i?.ano ?? null,
    anoAnterior: i?.ano_anterior ?? null,
  };
}

function idebMunicipio(m: EducacaoMunicipio, e: EtapaIdeb): Ideb {
  const i = m.ideb[e];
  return {
    valor: i?.ideb ?? null,
    anterior: i?.anterior ?? null,
    ano: i?.ano ?? null,
    anoAnterior: i?.ano_anterior ?? null,
  };
}

function CartaoIdeb({
  titulo,
  i,
  referencia,
}: {
  titulo: string;
  i: Ideb;
  referencia?: { nome: string; valor: number | null };
}) {
  const dif =
    i.valor != null && i.anterior != null ? i.valor - i.anterior : null;
  return (
    <div className="min-w-0 rounded-xl border border-borda p-4">
      <p className="text-sm text-suave">{titulo}</p>
      <p className="mt-1 text-3xl font-bold tabular-nums text-marca-800">
        {i.valor != null ? numero(i.valor, 1) : "—"}
      </p>
      <div className="mt-1 space-y-1 text-sm">
        {dif != null && (
          <p>
            {dif > 0 ? "▲ +" : dif < 0 ? "▼ −" : "= "}
            {numero(Math.abs(dif), 1)} desde {i.anoAnterior} (
            {numero(i.anterior, 1)})
          </p>
        )}
        {referencia && referencia.valor != null && (
          <p className="text-suave">
            {referencia.nome}: {numero(referencia.valor, 1)}
          </p>
        )}
        {i.valor == null && (
          <p className="text-suave">Sem IDEB divulgado nesta etapa</p>
        )}
      </div>
    </div>
  );
}

function Barras({
  titulo,
  itens,
  sufixo,
  nota,
}: {
  titulo: string;
  itens: [string, number][];
  sufixo?: string;
  nota?: string;
}) {
  if (!itens.length) return null;
  const maior = sufixo ? 100 : Math.max(...itens.map(([, v]) => v), 1);
  return (
    <div className="min-w-0">
      <h3 className="text-xl font-semibold">{titulo}</h3>
      <ul className="mt-3 space-y-2.5">
        {itens.map(([nome, v]) => (
          <li key={nome}>
            <div className="flex flex-col text-base sm:flex-row sm:justify-between sm:gap-3">
              <span className="min-w-0">{nome}</span>
              <span className="tabular-nums text-suave sm:shrink-0">
                {sufixo ? `${numero(v, 0)}${sufixo}` : numero(v)}
              </span>
            </div>
            <div className="mt-1 h-2 rounded-full bg-slate-100">
              <div
                className="h-2 rounded-full"
                style={{
                  width: `${Math.max(1, (100 * v) / maior)}%`,
                  background: COR,
                }}
              />
            </div>
          </li>
        ))}
      </ul>
      {nota && <p className="mt-2 text-sm text-suave">{nota}</p>}
    </div>
  );
}

export function PainelEducacao({ resumo }: { resumo: ResumoEducacao }) {
  const ufs = ESTADOS.filter(([s]) => resumo.ufs[s]);
  const [uf, setUf] = useState(resumo.ufs.RO ? "RO" : BRASIL);
  const [escolha, setEscolha] = useState(ESTADO);
  const [dadosUf, setDadosUf] = useState<EducacaoUf | null>(null);
  const salvar = useUfPreferida((u) => {
    if (u && resumo.ufs[u]) setUf(u);
  });

  useEffect(() => {
    if (uf === BRASIL) return;
    let ativo = true;
    fetch(`/dados/educacao/uf/${uf}.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: EducacaoUf | null) => {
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
  const municipio =
    uf === BRASIL || escolha === ESTADO
      ? null
      : (municipios.find((m) => m.codigo === escolha) ?? null);
  const lugar = uf === BRASIL ? resumo.brasil : resumo.ufs[uf];
  const b = municipio ?? lugar;
  const nomeUf = uf === BRASIL ? "Brasil" : (NOMES_UF[uf] ?? uf);
  const nome = municipio?.nome ?? nomeUf;
  if (!b) return null;

  const estrutura = ESTRUTURA.filter(
    ([k]) => b.estrutura_publicas[k] != null,
  ).map(([k, r]) => [r, b.estrutura_publicas[k]] as [string, number]);
  const etapas = MATRICULAS.filter(([k]) => b.matriculas[k as "total"]).map(
    ([k, r]) => [r, b.matriculas[k as "total"] ?? 0] as [string, number],
  );
  const total = b.matriculas.total ?? 0;

  return (
    <section
      aria-labelledby="lugar"
      className="rounded-2xl border border-borda bg-white p-6 sm:p-8"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h2 id="lugar" className="text-2xl font-semibold">
          Escolas {uf === BRASIL ? "do Brasil" : `em ${nome}`}
        </h2>
        <div className="flex w-full flex-wrap gap-3 sm:w-auto">
          <label className="flex w-full flex-col text-sm font-medium text-suave sm:w-auto">
            Estado
            <select
              value={uf}
              onChange={(e) => {
                setUf(e.target.value);
                setEscolha(ESTADO);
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
          {uf !== BRASIL && (
            <label className="flex w-full flex-col text-sm font-medium text-suave sm:w-auto">
              Município
              <select
                value={escolha}
                onChange={(e) => setEscolha(e.target.value)}
                className="mt-1 w-full rounded-lg border border-borda bg-white px-3 py-2 text-base text-texto sm:w-auto"
              >
                <option value={ESTADO}>Todo o estado</option>
                {municipios.map((m) => (
                  <option key={m.codigo} value={m.codigo}>
                    {m.nome}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      </div>
      <p className="mt-2 text-sm text-suave">
        Censo Escolar {resumo.ano_censo}
        {resumo.ano_ideb ? ` e IDEB ${resumo.ano_ideb}` : ""}.
      </p>

      <div className="mt-5 grid gap-4 sm:grid-cols-3">
        <div className="min-w-0 rounded-xl border border-borda p-4">
          <p className="text-sm text-suave">Escolas em funcionamento</p>
          <p className="mt-1 text-3xl font-bold tabular-nums text-marca-800">
            {numero(b.escolas)}
          </p>
          <p className="mt-1 text-sm">
            {numero(b.por_rede.municipal)} municipais,{" "}
            {numero(b.por_rede.estadual)} estaduais
            {b.por_rede.federal
              ? `, ${numero(b.por_rede.federal)} federais`
              : ""}{" "}
            e {numero(b.por_rede.privada)} particulares
          </p>
        </div>
        <div className="min-w-0 rounded-xl border border-borda p-4">
          <p className="text-sm text-suave">Alunos matriculados</p>
          <p className="mt-1 text-3xl font-bold tabular-nums text-marca-800">
            {numero(total)}
          </p>
          {b.matriculas_publicas != null && total > 0 && (
            <p className="mt-1 text-sm">
              {numero((100 * b.matriculas_publicas) / total)}% em escolas
              públicas
            </p>
          )}
        </div>
        <div className="min-w-0 rounded-xl border border-borda p-4">
          <p className="text-sm text-suave">Escolas na zona rural</p>
          <p className="mt-1 text-3xl font-bold tabular-nums text-marca-800">
            {b.escolas ? `${numero((100 * b.rurais) / b.escolas)}%` : "—"}
          </p>
          <p className="mt-1 text-sm">{numero(b.rurais)} escolas</p>
        </div>
      </div>

      <div className="mt-8">
        <h3 className="text-xl font-semibold">IDEB da rede pública</h3>
        <p className="mt-1 text-sm text-suave">
          De 0 a 10: junta a nota dos alunos nas provas do Saeb com a taxa de
          aprovação.
        </p>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          {ETAPAS.map(([e, rotulo]) => (
            <CartaoIdeb
              key={e}
              titulo={rotulo}
              i={municipio ? idebMunicipio(municipio, e) : idebLugar(lugar, e)}
              referencia={
                municipio
                  ? { nome: nomeUf, valor: idebLugar(lugar, e).valor }
                  : uf !== BRASIL
                    ? {
                        nome: "Brasil",
                        valor: idebLugar(resumo.brasil, e).valor,
                      }
                    : undefined
              }
            />
          ))}
        </div>
      </div>

      <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-2">
        <Barras
          titulo="O que as escolas públicas têm"
          itens={estrutura}
          sufixo="%"
          nota={`Porcentagem das ${numero(b.publicas)} escolas públicas (federais, estaduais e municipais).`}
        />
        <div className="min-w-0 space-y-8">
          <Barras titulo="Alunos por etapa" itens={etapas} />
          {(b.matriculas.especial || b.matriculas.integral) && (
            <ul className="space-y-1 text-base">
              {b.matriculas.integral ? (
                <li>
                  <strong>{numero(b.matriculas.integral)}</strong> alunos em
                  tempo integral (
                  {numero((100 * b.matriculas.integral) / (total || 1))}%)
                </li>
              ) : null}
              {b.matriculas.especial ? (
                <li>
                  <strong>{numero(b.matriculas.especial)}</strong> alunos da
                  educação especial (com deficiência, autismo ou altas
                  habilidades)
                </li>
              ) : null}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
