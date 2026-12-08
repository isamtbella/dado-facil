"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import type { ChaveCombustivel, CombustiveisUf, Produtos, ResumoCombustiveis, SerieCombustiveis } from "@/lib/dados";
import { useUfPreferida } from "@/lib/estado";
import { ESTADOS } from "@/lib/estados";
import { dataBR, numero } from "@/lib/formato";
import { COR_ETANOL, COR_GASOLINA, GraficoCombustiveis } from "./GraficoCombustiveis";
import { QuadroImpostos } from "./QuadroImpostos";

const PRODUTOS: { chave: ChaveCombustivel; nome: string; unidade: string }[] = [
  { chave: "gasolina", nome: "Gasolina comum", unidade: "por litro" },
  { chave: "etanol", nome: "Etanol", unidade: "por litro" },
  { chave: "diesel", nome: "Diesel S10", unidade: "por litro" },
  { chave: "glp", nome: "Gás de cozinha", unidade: "botijão de 13 kg" },
];
const NOMES_UF = Object.fromEntries(ESTADOS);
const LIMITE_ETANOL = 0.7;
const MARGEM_EMPATE = 0.015; // até 1,5 ponto do limite: diferença pequena demais para recomendar um dos dois

function Variacao({ v, rotulo }: { v: number | null | undefined; rotulo: string }) {
  if (v == null) return null;
  const Icone = Math.abs(v) < 0.05 ? Minus : v > 0 ? ArrowUpRight : ArrowDownRight;
  const classe = v > 0 ? "text-red-700" : v < 0 ? "text-green-700" : "text-suave";
  return (
    <span className={`inline-flex items-center gap-0.5 text-sm font-medium ${classe}`}>
      <Icone size={16} aria-hidden="true" />
      {v > 0 ? "+" : ""}
      {numero(v, 1)}% <span className="font-normal text-suave">{rotulo}</span>
    </span>
  );
}

export function PainelCombustiveis({ resumo }: { resumo: ResumoCombustiveis }) {
  const [uf, setUf] = useState("");
  const [cidade, setCidade] = useState("");
  const [dadosUf, setDadosUf] = useState<CombustiveisUf | null>(null);
  const salvar = useUfPreferida((u) => {
    if (!u || resumo.ufs[u]) {
      setUf(u);
      setCidade("");
    }
  });

  // Ao escolher o estado, carrega as cidades dele e abre na cidade com mais postos pesquisados
  useEffect(() => {
    if (!uf) return;
    let ativo = true;
    fetch(`/dados/combustiveis/uf/${uf}.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: CombustiveisUf | null) => {
        if (!ativo || !d) return;
        setDadosUf(d);
        const principal = Object.entries(d.cidades).sort(
          (a, b) => (b[1].produtos.gasolina?.postos ?? 0) - (a[1].produtos.gasolina?.postos ?? 0),
        )[0]?.[0];
        setCidade((atual) => (atual && d.cidades[atual] ? atual : (principal ?? "")));
      });
    return () => {
      ativo = false;
    };
  }, [uf]);

  const cidades = useMemo(
    () => (uf && dadosUf ? Object.keys(dadosUf.cidades).sort((a, b) => a.localeCompare(b, "pt-BR")) : []),
    [uf, dadosUf],
  );
  const dadosCidade = uf && cidade ? dadosUf?.cidades[cidade] : undefined;
  const produtos: Produtos = dadosCidade?.produtos ?? (uf ? resumo.ufs[uf] : resumo.brasil) ?? {};
  const serie: SerieCombustiveis = dadosCidade?.serie ?? (uf ? dadosUf?.serie_uf : resumo.serie_brasil) ?? {};
  const onde = dadosCidade ? `${cidade} (${uf})` : uf ? NOMES_UF[uf] : "Brasil";

  const gasolina = produtos.gasolina?.preco;
  const etanol = produtos.etanol?.preco;
  const razao = gasolina && etanol ? etanol / gasolina : null;

  return (
    <div className="space-y-6">
      <section aria-labelledby="detalhe" className="rounded-2xl border border-borda bg-white p-6 sm:p-8">
        <div className="flex flex-wrap gap-x-6 gap-y-4">
          <div>
            <label htmlFor="uf" className="block text-sm font-medium text-suave">
              Estado
            </label>
            <select
              id="uf"
              value={uf}
              onChange={(e) => {
                setUf(e.target.value);
                setCidade("");
                salvar(e.target.value || null);
              }}
              className="mt-1 rounded-lg border border-borda bg-white px-3 py-2 text-lg font-semibold"
            >
              <option value="">Brasil (todos)</option>
              {ESTADOS.filter(([s]) => resumo.ufs[s]).map(([s, nome]) => (
                <option key={s} value={s}>
                  {nome}
                </option>
              ))}
            </select>
          </div>
          {uf && (
            <div>
              <label htmlFor="cidade" className="block text-sm font-medium text-suave">
                Cidade
              </label>
              <select
                id="cidade"
                value={cidade}
                onChange={(e) => setCidade(e.target.value)}
                className="mt-1 rounded-lg border border-borda bg-white px-3 py-2 text-lg font-semibold"
              >
                <option value="">Média do estado</option>
                {cidades.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <h2 id="detalhe" className="mt-6 text-2xl font-semibold">
          Preços {onde === "Brasil" ? "no Brasil" : `em ${onde}`}
        </h2>
        <p className="mt-1 text-lg text-suave">Preço médio pesquisado pela ANP em {resumo.mes_ref.rotulo}.</p>

        <ul className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
          {PRODUTOS.map(({ chave, nome, unidade }) => {
            const p = produtos[chave];
            return (
              <li key={chave} className="rounded-xl border border-borda p-4">
                <p className="font-semibold">{nome}</p>
                <p className="mt-1 text-3xl font-bold tabular-nums">{p ? `R$ ${numero(p.preco, 2)}` : "—"}</p>
                <p className="text-sm text-suave">{unidade}</p>
                {p && (
                  <div className="mt-2 flex flex-col">
                    <Variacao v={p.var_mes} rotulo="no mês" />
                    <Variacao v={p.var_12m} rotulo="em 12 meses" />
                  </div>
                )}
              </li>
            );
          })}
        </ul>

        {razao != null && gasolina != null && etanol != null && (
          <div className="mt-6 rounded-xl bg-slate-50 p-5">
            <p className="text-lg font-semibold">
              {Math.abs(razao - LIMITE_ETANOL) <= MARGEM_EMPATE
                ? "Tanto faz: etanol e gasolina saem quase pelo mesmo custo"
                : razao < LIMITE_ETANOL
                  ? "Compensa abastecer com etanol"
                  : "Compensa abastecer com gasolina"}
            </p>
            <p className="mt-1 text-base">
              Aqui, o etanol custa {numero(100 * razao, 0)}% do preço da gasolina. O etanol rende menos por litro,
              então só compensa se custar até 70% da gasolina: com a gasolina a R$ {numero(gasolina, 2)}, o etanol
              precisa sair por até R$ {numero(gasolina * LIMITE_ETANOL, 2)}, e está R$ {numero(etanol, 2)}.
            </p>
            <p className="mt-2 text-sm text-suave">
              Os 70% são uma regra prática para carro flex. O rendimento exato varia de carro para carro: o manual ou o
              computador de bordo mostram o do seu.
            </p>
          </div>
        )}

        <h3 className="mt-8 text-lg font-semibold">Gasolina e etanol, mês a mês</h3>
        <ul className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm text-suave" aria-label="Legenda">
          <li className="flex items-center gap-2">
            <span className="h-1 w-5 rounded" style={{ background: COR_GASOLINA }} aria-hidden="true" />
            Gasolina
          </li>
          <li className="flex items-center gap-2">
            <span className="h-1 w-5 rounded" style={{ background: COR_ETANOL }} aria-hidden="true" />
            Etanol
          </li>
        </ul>
        <GraficoCombustiveis serie={serie} />
      </section>

      <QuadroImpostos produtos={produtos} mesRef={resumo.mes_ref} onde={onde} />

      {dadosCidade && (
        <section aria-labelledby="postos" className="rounded-2xl border border-borda bg-white p-6 sm:p-8">
          <h2 id="postos" className="text-2xl font-semibold">
            Menores preços encontrados em {cidade}
          </h2>
          <p className="mt-1 text-base text-suave">
            Na pesquisa da ANP de {resumo.mes_ref.rotulo}. O preço pode ter mudado desde a coleta.
          </p>
          <div className="mt-5 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            {PRODUTOS.map(({ chave, nome }) => {
              const lista = dadosCidade.postos[chave] ?? [];
              return (
                <div key={chave}>
                  <h3 className="font-semibold">{nome}</h3>
                  {lista.length === 0 ? (
                    <p className="mt-2 text-sm text-suave">Sem coleta nesta cidade.</p>
                  ) : (
                    <ol className="mt-2 space-y-3">
                      {lista.map((p, i) => (
                        <li key={`${p.revenda}-${i}`} className="border-b border-borda/70 pb-2">
                          <p className="flex items-baseline justify-between gap-2">
                            <span className="font-medium">{p.revenda}</span>
                            <span className="font-semibold tabular-nums">R$ {numero(p.preco, 2)}</span>
                          </p>
                          <p className="text-sm text-suave">
                            {p.endereco}
                            {p.bairro ? ` · ${p.bairro}` : ""}
                          </p>
                          <p className="text-xs text-suave">
                            {p.bandeira} · coletado em {dataBR(p.data)}
                          </p>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      <details className="rounded-xl border border-borda bg-white p-4">
        <summary className="cursor-pointer font-semibold text-marca-700">Comparar todos os estados</summary>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-base">
            <thead className="border-b border-borda text-sm text-suave">
              <tr>
                <th className="py-2 pr-4 font-medium">Estado</th>
                {PRODUTOS.map((p) => (
                  <th key={p.chave} className="py-2 pr-4 text-center font-medium">
                    {p.nome}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ESTADOS.filter(([s]) => resumo.ufs[s]).map(([s, nome]) => (
                <tr key={s} className="border-b border-borda/70">
                  <td className="py-2 pr-4">{nome}</td>
                  {PRODUTOS.map((p) => (
                    <td key={p.chave} className="py-2 pr-4 text-center tabular-nums">
                      {resumo.ufs[s][p.chave] ? `R$ ${numero(resumo.ufs[s][p.chave]!.preco, 2)}` : "—"}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
