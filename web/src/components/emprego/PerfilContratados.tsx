import type { ReactNode } from "react";
import type { GrupoEmprego } from "@/lib/dados";
import { numero } from "@/lib/formato";
import { COR_NEGATIVO, COR_POSITIVO } from "./GraficoSaldo";
import { BotaoBaixar } from "@/components/BotaoBaixar";
import { corTexto } from "@/lib/cores";

const NOMES: Record<string, string> = {
  homem: "Homens",
  mulher: "Mulheres",
  nao_informado: "Sexo não informado",
  branca: "Brancas",
  preta: "Pretas",
  parda: "Pardas",
  amarela: "Amarelas",
  indigena: "Indígenas",
  nao_informada: "Não informada",
};
const ORDEM = ["homem", "mulher", "branca", "preta", "parda", "indigena", "amarela"];

const moeda = (v: number | null) => (v == null ? "—" : `R$ ${numero(v)}`);
const sinal = (v: number) => `${v > 0 ? "+" : ""}${numero(v)}`;

function Grupos({ grupos, titulo, extra }: { grupos: GrupoEmprego[]; titulo: string; extra?: ReactNode }) {
  const total = grupos.reduce((s, g) => s + g.admissoes, 0) || 1;
  const visiveis = grupos
    .filter((g) => ORDEM.includes(g.grupo))
    .sort((a, b) => ORDEM.indexOf(a.grupo) - ORDEM.indexOf(b.grupo));
  const maxSalario = Math.max(1, ...visiveis.map((g) => g.salario_medio_admissao ?? 0));
  const semInfo = grupos.filter((g) => !ORDEM.includes(g.grupo)).reduce((s, g) => s + g.admissoes, 0);
  return (
    <div className="text-left">
      <h3 className="text-lg font-semibold">{titulo}</h3>
      <ul className="mt-3 space-y-4">
        {visiveis.map((g) => (
          <li key={g.grupo}>
            <div className="flex items-baseline justify-between gap-3">
              <span className="font-semibold">{NOMES[g.grupo]}</span>
              <span className="font-semibold tabular-nums">{moeda(g.salario_medio_admissao)}</span>
            </div>
            <span className="mt-1 block h-2 rounded-full bg-slate-100" aria-hidden="true">
              <span
                className="block h-2 rounded-full bg-marca-600"
                style={{ width: `${(100 * (g.salario_medio_admissao ?? 0)) / maxSalario}%` }}
              />
            </span>
            <span className="mt-1 block text-sm text-suave">
              {numero((100 * g.admissoes) / total, 1)}% das contratações · saldo{" "}
              <span
                className="tabular-nums"
                style={{ color: corTexto(g.saldo > 0 ? COR_POSITIVO : g.saldo < 0 ? COR_NEGATIVO : undefined) }}
              >
                {sinal(g.saldo)}
              </span>
            </span>
          </li>
        ))}
      </ul>
      {(100 * semInfo) / total >= 0.05 && (
        <p className="mt-3 text-sm text-suave">
          {numero((100 * semInfo) / total, 1)}% das contratações vieram sem essa informação e ficam fora da lista.
        </p>
      )}
      {extra}
    </div>
  );
}

export function PerfilContratados({
  sexo,
  raca,
  noLocal,
  nomeLocal,
}: {
  sexo: GrupoEmprego[];
  raca: GrupoEmprego[];
  noLocal: string;
  nomeLocal: string;
}) {
  const h = sexo.find((g) => g.grupo === "homem")?.salario_medio_admissao;
  const m = sexo.find((g) => g.grupo === "mulher")?.salario_medio_admissao;
  const diferenca = h && m ? Math.round((100 * (h - m)) / h) : null;
  return (
    <section aria-labelledby="perfil" className="rounded-2xl border border-borda bg-white p-6 sm:p-8">
      <h2 id="perfil" className="text-2xl font-semibold">
        Quem foi contratado {noLocal}
      </h2>
      <p className="mt-1 text-base text-suave">
        Salário médio de admissão, parte das contratações e saldo nos últimos 12 meses, por sexo e por cor ou raça.
      </p>
      <div className="mt-5 grid gap-8 md:grid-cols-2">
        {sexo.length > 0 && (
          <Grupos
            grupos={sexo}
            titulo="Por sexo"
            extra={
              diferenca != null && h && m ? (
                <div className="mt-5 rounded-xl border border-borda bg-slate-50 p-4">
                  <p className="text-sm font-medium text-suave">Diferença no salário de entrada</p>
                  <p className="mt-1 text-2xl font-bold">
                    {diferenca === 0
                      ? "Praticamente igual"
                      : `Mulheres: ${Math.abs(diferenca)}% ${diferenca > 0 ? "a menos" : "a mais"}`}
                  </p>
                  <p className="mt-1 text-base">
                    Em média, mulheres foram contratadas com {moeda(m)} e homens com {moeda(h)}.
                  </p>
                </div>
              ) : null
            }
          />
        )}
        {raca.length > 0 && <Grupos grupos={raca} titulo="Por cor ou raça" />}
      </div>
      <div className="mt-5 print:hidden">
        <BotaoBaixar<GrupoEmprego & { dimensao: string }>
          arquivo={["emprego", "sexo e cor ou raca", nomeLocal]}
          linhas={[
            ...sexo.map((g) => ({ ...g, dimensao: "Sexo" })),
            ...raca.map((g) => ({ ...g, dimensao: "Cor ou raça" })),
          ]}
          fonte="Novo Caged (Ministério do Trabalho e Emprego), últimos 12 meses"
          colunas={[
            { titulo: "Local", valor: () => nomeLocal },
            { titulo: "Recorte", valor: (g) => g.dimensao },
            { titulo: "Grupo", valor: (g) => NOMES[g.grupo] ?? g.grupo },
            { titulo: "Admissões em 12 meses", valor: (g) => g.admissoes },
            { titulo: "Desligamentos em 12 meses", valor: (g) => g.desligamentos },
            { titulo: "Saldo em 12 meses", valor: (g) => g.saldo },
            { titulo: "Salário médio de admissão (R$)", valor: (g) => g.salario_medio_admissao },
          ]}
        />
      </div>
      <p className="mt-5 text-left text-sm text-suave">
        A média compara quem entrou no emprego, não pessoas na mesma função: parte da diferença vem dos cargos e setores
        em que cada grupo é contratado.
      </p>
    </section>
  );
}
