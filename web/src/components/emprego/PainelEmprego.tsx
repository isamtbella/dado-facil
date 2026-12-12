"use client";

import { useMemo, useState } from "react";
import type {
  LocalEmprego,
  MensalEmprego,
  MunicipioEmprego,
  PerfilEmprego,
  ResumoEmprego,
  SetorEmprego,
} from "@/lib/dados";
import { useUfPreferida } from "@/lib/estado";
import { numero } from "@/lib/formato";
import { COR_NEGATIVO, COR_POSITIVO, GraficoSaldo } from "./GraficoSaldo";
import { PerfilContratados } from "./PerfilContratados";
import { BotaoBaixar } from "@/components/BotaoBaixar";
import { corTexto } from "@/lib/cores";

const sinal = (v: number | null) => (v == null ? "—" : `${v > 0 ? "+" : ""}${numero(v)}`);
const moeda = (v: number | null) => (v == null ? "—" : `R$ ${numero(v)}`);

function Saldo({ v }: { v: number | null }) {
  const cor = v == null || v === 0 ? undefined : v > 0 ? COR_POSITIVO : COR_NEGATIVO;
  return (
    <span className="tabular-nums" style={{ color: corTexto(cor) }}>
      {sinal(v)}
    </span>
  );
}

export function PainelEmprego({
  resumo,
  mensal,
  setores,
  municipios,
  perfil = {},
}: {
  resumo: ResumoEmprego;
  mensal: MensalEmprego;
  setores: Record<string, SetorEmprego[]>;
  municipios: Record<string, MunicipioEmprego[]>;
  perfil?: PerfilEmprego;
}) {
  const [local, setLocal] = useState("BR");
  const salvar = useUfPreferida((u) => {
    if (resumo.locais.some((l) => l.local === u)) setLocal(u);
  });
  const sel = resumo.locais.find((l) => l.local === local) ?? resumo.locais[0];
  const estados = resumo.locais.filter((l) => l.local !== "BR");
  const alfabetica = useMemo(() => [...estados].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")), [estados]);
  const noLocal = local === "BR" ? "no Brasil" : `em ${sel.nome}`;
  const listaSetores = setores[local] ?? [];
  const listaMunicipios = municipios[local] ?? [];
  const maxSetor = Math.max(1, ...listaSetores.map((s) => Math.abs(s.saldo)));

  return (
    <div className="space-y-6">
      {/* Passo 1: estado e números do mês */}
      <section aria-labelledby="detalhe" className="rounded-2xl border border-borda bg-white p-6 sm:p-8">
        <label htmlFor="uf" className="block text-sm font-medium text-suave">
          Escolha o estado
        </label>
        <select
          id="uf"
          value={local}
          onChange={(e) => {
            setLocal(e.target.value);
            salvar(e.target.value === "BR" ? null : e.target.value);
          }}
          className="mt-1 rounded-lg border border-borda bg-white px-3 py-2 text-lg font-semibold"
        >
          <option value="BR">Brasil (todos os estados)</option>
          {alfabetica.map((e) => (
            <option key={e.local} value={e.local}>
              {e.nome}
            </option>
          ))}
        </select>

        <h2 id="detalhe" className="mt-6 text-2xl font-semibold">
          Empregos com carteira {noLocal}
        </h2>
        <p className="mt-1 text-lg text-suave">
          {sel.saldo_mes == null
            ? `Dados de ${resumo.mes_ref.rotulo}.`
            : sel.saldo_mes >= 0
              ? `Em ${resumo.mes_ref.rotulo}, foram abertas ${numero(sel.saldo_mes)} vagas a mais do que as fechadas.`
              : `Em ${resumo.mes_ref.rotulo}, foram fechadas ${numero(-sel.saldo_mes)} vagas a mais do que as abertas.`}
        </p>

        <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-5 border-y border-borda py-6 md:grid-cols-4">
          <div>
            <dt className="text-sm text-suave">Saldo no mês</dt>
            <dd className="text-3xl font-bold">
              <Saldo v={sel.saldo_mes} />
            </dd>
            <dd className="text-sm text-suave">
              {numero(sel.admissoes_mes)} admissões, {numero(sel.desligamentos_mes)} desligamentos
            </dd>
          </div>
          <div>
            <dt className="text-sm text-suave">Saldo em 12 meses</dt>
            <dd className="text-3xl font-bold">
              <Saldo v={sel.saldo_12m} />
            </dd>
          </div>
          <div>
            <dt className="text-sm text-suave">Admissões em 12 meses</dt>
            <dd className="text-3xl font-bold tabular-nums">{numero(sel.admissoes_12m)}</dd>
          </div>
          <div>
            <dt className="text-sm text-suave">Salário médio de admissão</dt>
            <dd className="text-3xl font-bold tabular-nums">{moeda(sel.salario_medio_admissao)}</dd>
            <dd className="text-sm text-suave">últimos 12 meses</dd>
          </div>
        </dl>

        <h3 className="mt-6 text-lg font-semibold">Saldo mês a mês</h3>
        <p className="text-sm text-suave">
          Barras para cima: mais contratações do que demissões. Para baixo: o contrário.
        </p>
        <GraficoSaldo pontos={mensal[local] ?? []} />
      </section>

      {/* Passo 2: setores e municípios */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="setores" className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 id="setores" className="text-2xl font-semibold">
            Por setor {noLocal}
          </h2>
          <p className="mt-1 text-base text-suave">Saldo e salário médio de admissão nos últimos 12 meses.</p>
          <ul className="mt-5 space-y-4">
            {listaSetores.map((s) => (
              <li key={s.grupamento}>
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-semibold">{s.grupamento}</span>
                  <span className="font-semibold">
                    <Saldo v={s.saldo} />
                  </span>
                </div>
                <span className="mt-1 block h-2 rounded-full bg-slate-100">
                  <span
                    className="block h-2 rounded-full"
                    style={{
                      width: `${(100 * Math.abs(s.saldo)) / maxSetor}%`,
                      background: s.saldo >= 0 ? COR_POSITIVO : COR_NEGATIVO,
                    }}
                  />
                </span>
                <span className="mt-1 block text-sm text-suave">
                  {numero(s.admissoes)} admissões · salário médio de {moeda(s.salario_medio_admissao)}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="municipios" className="rounded-2xl border border-borda bg-white p-6 sm:p-7">
          <h2 id="municipios" className="text-2xl font-semibold">
            Cidades que mais geraram vagas
          </h2>
          <p className="mt-1 text-base text-suave">
            Maior saldo nos últimos 12 meses {noLocal === "no Brasil" ? "no país" : noLocal}.
          </p>
          <ol className="mt-5 space-y-2">
            {listaMunicipios.map((m, i) => (
              <li key={`${m.uf}-${m.nome}`} className="flex items-baseline justify-between gap-3 border-b border-borda/70 pb-2">
                <span>
                  <span className="mr-2 text-sm font-semibold text-suave tabular-nums">{i + 1}.</span>
                  {m.nome}
                  {local === "BR" && <span className="text-suave"> ({m.uf})</span>}
                </span>
                <span className="font-semibold">
                  <Saldo v={m.saldo} />
                </span>
              </li>
            ))}
          </ol>
        </section>
      </div>

      {perfil[local] && (
        <PerfilContratados
          sexo={perfil[local].sexo ?? []}
          raca={perfil[local].raca ?? []}
          noLocal={noLocal}
          nomeLocal={local === "BR" ? "Brasil" : sel.nome}
        />
      )}

      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <BotaoBaixar<LocalEmprego>
          arquivo={["emprego", "estados", resumo.mes_ref.rotulo]}
          linhas={resumo.locais}
          fonte={`Novo Caged (Ministério do Trabalho e Emprego), ${resumo.mes_ref.rotulo}`}
          colunas={[
            { titulo: "Local", valor: (l) => l.nome },
            { titulo: `Saldo em ${resumo.mes_ref.rotulo}`, valor: (l) => l.saldo_mes },
            { titulo: "Admissões no mês", valor: (l) => l.admissoes_mes },
            { titulo: "Desligamentos no mês", valor: (l) => l.desligamentos_mes },
            { titulo: "Saldo em 12 meses", valor: (l) => l.saldo_12m },
            { titulo: "Admissões em 12 meses", valor: (l) => l.admissoes_12m },
            { titulo: "Salário médio de admissão em 12 meses (R$)", valor: (l) => l.salario_medio_admissao },
          ]}
        />
        <span className="text-left text-sm text-suave">Brasil e todos os estados.</span>
      </div>

      {/* Passo 3: todos os estados */}
      <details className="rounded-xl border border-borda bg-white p-4">
        <summary className="cursor-pointer font-semibold text-marca-700">Ver todos os estados</summary>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-base">
            <thead className="border-b border-borda text-sm text-suave">
              <tr>
                <th className="py-2 pr-4 font-medium">Estado</th>
                <th className="py-2 pr-4 text-center font-medium">Saldo no mês</th>
                <th className="py-2 pr-4 text-center font-medium">Saldo em 12 meses</th>
                <th className="py-2 pr-4 text-center font-medium">Admissões em 12 meses</th>
                <th className="py-2 text-center font-medium">Salário médio de admissão</th>
              </tr>
            </thead>
            <tbody>
              {resumo.locais.map((e) => (
                <tr key={e.local} className="border-b border-borda/70">
                  <td className={`py-2 pr-4 ${e.local === "BR" ? "font-semibold" : ""}`}>{e.nome}</td>
                  <td className="py-2 pr-4 text-center">
                    <Saldo v={e.saldo_mes} />
                  </td>
                  <td className="py-2 pr-4 text-center">
                    <Saldo v={e.saldo_12m} />
                  </td>
                  <td className="py-2 pr-4 text-center tabular-nums">{numero(e.admissoes_12m)}</td>
                  <td className="py-2 text-center tabular-nums">{moeda(e.salario_medio_admissao)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
