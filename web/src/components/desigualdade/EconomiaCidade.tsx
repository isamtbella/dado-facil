"use client";

import { useEffect, useMemo, useState } from "react";
import { BotaoBaixar } from "@/components/BotaoBaixar";
import type { LinhaPib, PibUf, ResumoPib, SetorPib } from "@/lib/dados";
import { ESTADOS } from "@/lib/estados";
import { numero } from "@/lib/formato";

const COR = "#0f766e";
const NOMES_UF: Record<string, string> = Object.fromEntries(ESTADOS);
const reais = (v: number | null | undefined) => (v == null ? "–" : `R$ ${numero(v)}`);
/** mil reais -> "R$ 25,3 bilhões" */
function total(milReais: number | null | undefined) {
  if (milReais == null) return "–";
  const v = milReais * 1000;
  if (v >= 1e12) return `R$ ${numero(v / 1e12, 2)} ${v < 2e12 ? "trilhão" : "trilhões"}`;
  if (v >= 1e9) return `R$ ${numero(v / 1e9, 1)} ${v < 2e9 ? "bilhão" : "bilhões"}`;
  return `R$ ${numero(v / 1e6, 1)} ${v < 2e6 ? "milhão" : "milhões"}`;
}
const de = (nome: string) => (nome === "Brasil" ? "do Brasil" : `de ${nome}`);

export const SETORES_PIB: { id: SetorPib; nome: string; explica: string }[] = [
  { id: "adm", nome: "Administração pública", explica: "prefeitura, estado e União: escolas, saúde, segurança, previdência" },
  { id: "agro", nome: "Agropecuária", explica: "lavouras, criação de animais, pesca, floresta" },
  { id: "industria", nome: "Indústria", explica: "fábricas, mineração, construção, energia, água e esgoto" },
  { id: "servicos", nome: "Serviços", explica: "comércio, transporte, bancos, aluguel, serviços privados" },
];

/** "23% acima de Rondônia (R$ 40.000)": diferença em %, sem dizer se é bom ou ruim. */
function contra(v: number | undefined, ref: number | undefined, nome: string) {
  if (v == null || ref == null || !ref) return null;
  const d = (100 * (v - ref)) / ref;
  if (Math.abs(d) < 1) return `perto ${de(nome)} (${reais(ref)})`;
  return `${numero(Math.abs(d))}% ${d > 0 ? "acima" : "abaixo"} ${de(nome)} (${reais(ref)})`;
}

/** Bloco "Economia da cidade" da página Renda e desigualdade: segue o estado e o município escolhidos acima. */
export function EconomiaCidade({ resumo, uf, codigo, rendaMes, censoAno }: {
  resumo: ResumoPib;
  uf: string; // "BR" = Brasil
  codigo: string; // "" = todo o estado
  rendaMes: number | undefined;
  censoAno: number;
}) {
  const [dados, setDados] = useState<PibUf | null>(null);
  useEffect(() => {
    if (uf === "BR" || !resumo.ufs[uf]) return;
    let ativo = true;
    fetch(`/dados/pib/uf/${uf}.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: PibUf | null) => {
        if (ativo && d) setDados(d);
      })
      .catch(() => {});
    return () => {
      ativo = false;
    };
  }, [uf, resumo.ufs]);

  const municipios = useMemo(() => (dados && dados.uf === uf ? dados.municipios : []), [dados, uf]);
  const m = codigo ? municipios.find((x) => x.codigo === codigo) : undefined;
  const nomeUf = uf === "BR" ? "Brasil" : (NOMES_UF[uf] ?? uf);
  const est = uf === "BR" ? undefined : resumo.ufs[uf];
  const br = resumo.brasil;
  const l: LinhaPib | undefined = codigo ? m : (est ?? br);
  if (!l) return null;
  const nome = m?.nome ?? nomeUf;
  const refs: [LinhaPib, string][] = m
    ? [
        ...(est ? ([[est, nomeUf]] as [LinhaPib, string][]) : []),
        [br, "Brasil"],
      ]
    : est
      ? [[br, "Brasil"]]
      : [];
  const ref = refs[0];
  // setores: do maior para o menor peso no lugar escolhido
  const setores = l.setores ? [...SETORES_PIB].sort((a, b) => l.setores![b.id] - l.setores![a.id]) : [];
  const porPc = [...municipios].sort((x, y) => (y.pc ?? -1) - (x.pc ?? -1));
  const estadosPorPc = ESTADOS.filter(([s]) => resumo.ufs[s])
    .map(([s, n]) => [n, resumo.ufs[s]] as [string, LinhaPib])
    .sort((x, y) => (y[1].pc ?? -1) - (x[1].pc ?? -1));
  const ordemSetores = br.setores ? [...SETORES_PIB].sort((a, b) => br.setores![b.id] - br.setores![a.id]) : SETORES_PIB;

  return (
    <section aria-labelledby="economia" className="mt-6 rounded-2xl border border-borda bg-white p-6 sm:p-8">
      <h2 id="economia" className="text-2xl font-semibold">
        Economia da cidade: {nome}
      </h2>
      <p className="mt-2 max-w-3xl text-sm text-suave">
        PIB dos Municípios (IBGE): o valor de tudo o que é produzido no lugar em um ano. Segue o estado e o município
        escolhidos acima.
      </p>
      <p className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-base" role="note">
        <strong>O PIB per capita mede o que é produzido na cidade, não o que os moradores ganham.</strong> Uma usina,
        uma mina ou uma fábrica grande aumentam o PIB do lugar mesmo que boa parte do dinheiro vá para fora. Exemplo:
        as usinas do rio Madeira (Santo Antônio e Jirau) contam no PIB de Porto Velho.
      </p>

      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <div className="min-w-0 rounded-xl border border-borda p-4">
          <p className="text-sm text-suave">PIB per capita em {resumo.ano} (por ano)</p>
          <p className="mt-1 text-3xl font-bold tabular-nums text-marca-800">{reais(l.pc)}</p>
          {refs.map(([r, n]) => (
            <p key={n} className="mt-1 text-sm text-suave">
              {contra(l.pc, r.pc, n)}
            </p>
          ))}
          <p className="mt-1 text-sm text-suave">
            PIB total: {total(l.pib)}; dividido por {l.pop != null ? numero(l.pop) : "–"} moradores ({resumo.pop_fonte}).
          </p>
        </div>
        <div className="min-w-0 rounded-xl border border-borda p-4">
          <p className="text-sm text-suave">Ao lado: renda por pessoa por mês (Censo {censoAno})</p>
          <p className="mt-1 text-3xl font-bold tabular-nums text-marca-800">{reais(rendaMes)}</p>
          <p className="mt-1 text-sm text-suave">
            O que os moradores recebem de fato (trabalho, aposentadoria, programas sociais), dividido por pessoa. É outra
            medida, de outro ano e por mês: por isso os dois números não entram na mesma conta.
          </p>
        </div>
      </div>

      {setores.length > 0 && (
        <div className="mt-8">
          <h3 className="text-xl font-semibold">Peso de cada setor em {resumo.ano_setores}</h3>
          <p className="mt-1 max-w-3xl text-sm text-suave">
            Parte de cada setor no valor adicionado (o PIB sem os impostos sobre produtos), da maior para a menor.
            {resumo.ano_setores != null && resumo.ano_setores < resumo.ano
              ? ` Para ${resumo.ano_setores + 1} em diante o IBGE ainda não publicou os setores (mudou o ano-base das contas), só o PIB total.`
              : ""}
            {ref ? ` O traço é ${de(ref[1])}.` : ""}
          </p>
          <ul className="mt-4 space-y-3">
            {setores.map((s) => {
              const v = l.setores![s.id];
              const r = ref?.[0].setores?.[s.id];
              return (
                <li key={s.id}>
                  <div className="flex justify-between gap-3 text-sm">
                    <span>
                      <span className="font-medium">{s.nome}</span>
                      <span className="text-suave"> ({s.explica})</span>
                    </span>
                    <span className="tabular-nums">{numero(v, 1)}%</span>
                  </div>
                  <div className="relative mt-1 h-2.5 rounded-full bg-slate-100" aria-hidden="true">
                    <div className="h-2.5 rounded-full" style={{ width: `${v}%`, background: COR }} />
                    {r != null && <div className="absolute -top-1 h-4.5 w-0.5 bg-slate-700" style={{ left: `calc(${r}% - 1px)` }} />}
                  </div>
                  {r != null && (
                    <p className="mt-0.5 text-xs text-suave">
                      {ref![1]}: {numero(r, 1)}%
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="mt-6 flex flex-wrap gap-x-6">
        {uf !== "BR" && municipios.length > 0 && (
          <BotaoBaixar<LinhaPib>
            arquivo={["economia da cidade", nomeUf]}
            linhas={porPc}
            fonte={resumo.fonte}
            rotulo={`PIB dos municípios de ${nomeUf} (CSV)`}
            colunas={[
              { titulo: "Município", valor: (x) => x.nome ?? "" },
              { titulo: "Código IBGE", valor: (x) => x.codigo ?? "" },
              { titulo: `PIB per capita ${resumo.ano} (R$)`, valor: (x) => x.pc ?? null },
              { titulo: `PIB ${resumo.ano} (mil R$)`, valor: (x) => x.pib ?? null },
              { titulo: `Moradores (${resumo.pop_fonte})`, valor: (x) => x.pop ?? null },
              ...ordemSetores.map((s) => ({
                titulo: `${s.nome}, % do valor adicionado ${resumo.ano_setores ?? ""}`,
                valor: (x: LinhaPib) => x.setores?.[s.id] ?? null,
              })),
            ]}
          />
        )}
        <BotaoBaixar<[string, LinhaPib]>
          arquivo={["economia da cidade", "estados"]}
          linhas={[["Brasil", br], ...estadosPorPc]}
          fonte={resumo.fonte}
          rotulo="PIB do Brasil e dos estados (CSV)"
          colunas={[
            { titulo: "Lugar", valor: ([n]) => n },
            { titulo: `PIB per capita ${resumo.ano} (R$)`, valor: ([, x]) => x.pc ?? null },
            { titulo: `PIB ${resumo.ano} (mil R$)`, valor: ([, x]) => x.pib ?? null },
            ...ordemSetores.map((s) => ({
              titulo: `${s.nome}, % do valor adicionado ${resumo.ano_setores ?? ""}`,
              valor: ([, x]: [string, LinhaPib]) => x.setores?.[s.id] ?? null,
            })),
          ]}
        />
      </div>
    </section>
  );
}
