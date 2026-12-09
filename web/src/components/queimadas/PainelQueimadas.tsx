"use client";

import { useMemo, useRef, useState } from "react";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import type { LocalQueimadas, MensalQueimadas, MunicipiosQueimadas, ResumoQueimadas, SituacaoMedia } from "@/lib/dados";
import { useUfPreferida } from "@/lib/estado";
import { numero } from "@/lib/formato";
import { COR_ANTERIOR, COR_ATUAL, COR_MEDIA, GraficoMensal, type LinhaMes } from "./GraficoMensal";
import { BotaoBaixar } from "@/components/BotaoBaixar";

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

const SITUACAO: Record<SituacaoMedia, { rotulo: string; Icone: typeof ArrowUpRight; classe: string }> = {
  acima: { rotulo: "Acima da média", Icone: ArrowUpRight, classe: "text-red-700" },
  abaixo: { rotulo: "Abaixo da média", Icone: ArrowDownRight, classe: "text-green-700" },
  proximo: { rotulo: "Próximo da média", Icone: Minus, classe: "text-suave" },
  sem_base: { rotulo: "Poucos focos", Icone: Minus, classe: "text-suave" },
};

function Variacao({ v }: { v: number | null }) {
  if (v == null) return <span className="text-suave">sem comparação</span>;
  const classe = v > 0 ? "text-red-700" : v < 0 ? "text-green-700" : "text-suave";
  return (
    <span className={`font-semibold ${classe}`}>
      {v > 0 ? "+" : ""}
      {numero(v)}%
    </span>
  );
}

function SituacaoTexto({ s }: { s: SituacaoMedia }) {
  const { rotulo, Icone, classe } = SITUACAO[s];
  return (
    <span className={`inline-flex items-center gap-1 font-medium ${classe}`}>
      <Icone size={18} aria-hidden="true" />
      {rotulo}
    </span>
  );
}

export function PainelQueimadas({
  resumo,
  mensal,
  municipios,
}: {
  resumo: ResumoQueimadas;
  mensal: MensalQueimadas;
  municipios: MunicipiosQueimadas;
}) {
  const [uf, setUf] = useState("BR");
  const salvar = useUfPreferida((u) => {
    if (resumo.locais.some((l) => l.uf === u)) setUf(u);
  });
  const detalheRef = useRef<HTMLElement>(null);
  const { ano, mes_fim } = resumo.periodo;
  const andamento = resumo.mes_andamento;

  const local = resumo.locais.find((l) => l.uf === uf) ?? resumo.locais[0];
  const estados = resumo.locais.filter((l) => l.uf !== "BR");
  const alfabetica = useMemo(() => [...estados].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")), [estados]);
  const maxFocos = Math.max(1, ...estados.map((e) => e.focos_periodo));

  const dadosGrafico: LinhaMes[] = useMemo(() => {
    const porAno = mensal[uf] ?? {};
    const anosHist = Object.keys(porAno)
      .map(Number)
      .filter((a) => a < ano);
    return MESES.map((m, i) => {
      const valores = anosHist.map((a) => porAno[a]?.[i]).filter((v): v is number => v != null);
      return {
        mes: m,
        atual: porAno[ano]?.[i] ?? null,
        parcial: andamento?.ano === ano && andamento.mes === i + 1,
        anterior: porAno[ano - 1]?.[i] ?? null,
        media: valores.length ? Math.round(valores.reduce((s, v) => s + v, 0) / valores.length) : null,
      };
    });
  }, [mensal, uf, ano, andamento]);

  const listaMunicipios = municipios[uf] ?? [];
  const maxMunicipio = Math.max(1, ...listaMunicipios.map((m) => m.focos));
  const noLocal = uf === "BR" ? "no Brasil" : `em ${local.nome}`;

  const escolher = (novo: string) => {
    setUf(novo);
    detalheRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="space-y-6">
      {/* Passo 1: escolha do local e números principais */}
      <section
        ref={detalheRef}
        aria-labelledby="detalhe"
        className="scroll-mt-6 rounded-2xl border border-borda bg-white p-6 sm:p-8"
      >
        <label htmlFor="local" className="block text-sm font-medium text-suave">
          Escolha o estado
        </label>
        <select
          id="local"
          value={uf}
          onChange={(e) => {
            setUf(e.target.value);
            salvar(e.target.value === "BR" ? null : e.target.value);
          }}
          className="mt-1 rounded-lg border border-borda bg-white px-3 py-2 text-lg font-semibold"
        >
          <option value="BR">Brasil (todos os estados)</option>
          {alfabetica.map((e) => (
            <option key={e.uf} value={e.uf}>
              {e.nome}
            </option>
          ))}
        </select>

        <h2 id="detalhe" className="mt-6 text-2xl font-semibold">
          Focos de queimadas {noLocal}
        </h2>
        <p className="mt-1 text-lg text-suave">De {resumo.periodo.rotulo}, comparado com anos anteriores.</p>

        <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-5 border-y border-borda py-6 md:grid-cols-4">
          <div>
            <dt className="text-sm text-suave">Focos de jan. a {MESES[mes_fim - 1]}.</dt>
            <dd className="text-3xl font-bold tabular-nums">{numero(local.focos_periodo)}</dd>
          </div>
          <div>
            <dt className="text-sm text-suave">Contra o mesmo período de {ano - 1}</dt>
            <dd className="mt-1 text-xl">
              <Variacao v={local.var_ano_anterior_pct} />
            </dd>
            <dd className="text-sm text-suave">{numero(local.focos_ano_anterior)} focos</dd>
          </div>
          <div>
            <dt className="text-sm text-suave">Contra a média histórica</dt>
            <dd className="mt-1 text-lg">
              <SituacaoTexto s={local.situacao} />
            </dd>
            <dd className="text-sm text-suave">
              média de {numero(local.media_historica)} focos (<Variacao v={local.var_media_pct} />)
            </dd>
          </div>
          {andamento && (
            <div>
              <dt className="text-sm text-suave">Em {andamento.rotulo}, até agora</dt>
              <dd className="text-3xl font-bold tabular-nums">{numero(local.focos_mes_andamento ?? 0)}</dd>
              <dd className="text-sm text-suave">mês ainda em andamento</dd>
            </div>
          )}
        </dl>

        <h3 className="mt-6 text-lg font-semibold">Focos por mês</h3>
        <ul className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm text-suave" aria-label="Legenda">
          <li className="flex items-center gap-2">
            <span className="h-3 w-4 rounded-sm" style={{ background: COR_ATUAL }} aria-hidden="true" />
            {ano}
            {andamento?.ano === ano && " (barra clara: mês em andamento)"}
          </li>
          <li className="flex items-center gap-2">
            <span className="h-0.5 w-5" style={{ background: COR_ANTERIOR }} aria-hidden="true" />
            {ano - 1}
          </li>
          <li className="flex items-center gap-2">
            <span className="w-5 border-t-2 border-dashed" style={{ borderColor: COR_MEDIA }} aria-hidden="true" />
            Média histórica
          </li>
        </ul>
        <GraficoMensal dados={dadosGrafico} ano={ano} />
      </section>

      {/* Passo 2: municípios do local escolhido */}
      <section aria-labelledby="municipios" className="rounded-2xl border border-borda bg-white p-6 sm:p-8">
        <h2 id="municipios" className="text-2xl font-semibold">
          Municípios com mais focos {noLocal}
        </h2>
        <p className="mt-1 text-base text-suave">De {resumo.periodo.rotulo}.</p>
        {listaMunicipios.length === 0 ? (
          <p className="mt-4 text-suave">Nenhum foco registrado no período.</p>
        ) : (
          <ol className="mt-5 space-y-3">
            {listaMunicipios.map((m, i) => (
              <li key={`${m.uf}-${m.municipio}`} className="grid grid-cols-[2rem_1fr] items-center gap-2">
                <span className="text-right text-sm font-semibold text-suave tabular-nums">{i + 1}.</span>
                <div>
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="font-medium">
                      {m.municipio}
                      {uf === "BR" && <span className="text-suave"> ({m.uf})</span>}
                    </span>
                    <span className="font-semibold tabular-nums">{numero(m.focos)}</span>
                  </div>
                  <div className="mt-1 h-2 rounded-full bg-slate-100">
                    <div
                      className="h-2 rounded-full"
                      style={{ width: `${(100 * m.focos) / maxMunicipio}%`, background: COR_ATUAL }}
                    />
                  </div>
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>

      {/* Passo 3: todos os estados */}
      <section aria-labelledby="estados">
        <h2 id="estados" className="text-2xl font-semibold">
          Todos os estados
        </h2>
        <p className="mb-4 text-base text-suave">
          Do estado com mais focos para o com menos, de {resumo.periodo.rotulo}. Clique para ver os detalhes.
        </p>
        <ul className="grid gap-3 md:grid-cols-2">
          {estados.map((e) => (
            <li key={e.uf}>
              <button
                onClick={() => escolher(e.uf)}
                aria-pressed={e.uf === uf}
                className={`w-full rounded-xl border bg-white px-4 py-3 text-left transition hover:shadow-md ${
                  e.uf === uf ? "border-marca-600 ring-2 ring-marca-600" : "border-borda"
                }`}
              >
                <span className="flex items-baseline justify-between gap-2">
                  <span className="text-lg font-semibold">{e.nome}</span>
                  <span className="font-semibold tabular-nums">{numero(e.focos_periodo)}</span>
                </span>
                <span className="mt-2 block h-2 rounded-full bg-slate-100">
                  <span
                    className="block h-2 rounded-full"
                    style={{ width: `${(100 * e.focos_periodo) / maxFocos}%`, background: COR_ATUAL }}
                  />
                </span>
                <span className="mt-2 flex justify-between text-sm">
                  <SituacaoTexto s={e.situacao} />
                  <span className="text-suave">
                    vs. {ano - 1}: <Variacao v={e.var_ano_anterior_pct} />
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>

        <details className="mt-6 rounded-xl border border-borda bg-white p-4">
          <summary className="cursor-pointer font-semibold text-marca-700">Ver como tabela</summary>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-base">
              <thead className="border-b border-borda text-sm text-suave">
                <tr>
                  <th className="py-2 pr-4 font-medium">Estado</th>
                  <th className="py-2 pr-4 text-center font-medium">Focos {ano}</th>
                  <th className="py-2 pr-4 text-center font-medium">Focos {ano - 1}</th>
                  <th className="py-2 pr-4 text-center font-medium">Média histórica</th>
                  <th className="text-center py-2 font-medium">Situação</th>
                </tr>
              </thead>
              <tbody>
                {resumo.locais.map((e) => (
                  <tr key={e.uf} className="border-b border-borda/70">
                    <td className={`py-2 pr-4 ${e.uf === "BR" ? "font-semibold" : ""}`}>{e.nome}</td>
                    <td className="py-2 pr-4 text-center tabular-nums">{numero(e.focos_periodo)}</td>
                    <td className="py-2 pr-4 text-center tabular-nums">{numero(e.focos_ano_anterior)}</td>
                    <td className="py-2 pr-4 text-center tabular-nums">{numero(e.media_historica)}</td>
                    <td className="text-center py-2">{SITUACAO[e.situacao].rotulo}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </section>
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <BotaoBaixar<LocalQueimadas>
          arquivo={["queimadas", "estados", resumo.periodo.rotulo]}
          linhas={resumo.locais}
          fonte={`Programa Queimadas (INPE), satélite de referência, ${resumo.periodo.rotulo}`}
          colunas={[
            { titulo: "Local", valor: (l) => l.nome },
            { titulo: "UF", valor: (l) => l.uf },
            { titulo: `Focos em ${resumo.periodo.rotulo}`, valor: (l) => l.focos_periodo },
            { titulo: "Focos no mesmo período do ano anterior", valor: (l) => l.focos_ano_anterior },
            { titulo: "Variação contra o ano anterior (%)", valor: (l) => l.var_ano_anterior_pct },
            { titulo: "Média do período nos 10 anos anteriores", valor: (l) => l.media_historica },
            { titulo: "Variação contra a média (%)", valor: (l) => l.var_media_pct },
            {
              titulo: "Situação",
              valor: (l) =>
                ({
                  acima: "Acima da média",
                  abaixo: "Abaixo da média",
                  proximo: "Perto da média",
                  sem_base: "Sem base",
                })[l.situacao],
            },
            { titulo: "Focos no mês em andamento", valor: (l) => l.focos_mes_andamento },
          ]}
        />
        <span className="text-left text-sm text-suave">Brasil e todos os estados.</span>
      </div>
    </div>
  );
}
