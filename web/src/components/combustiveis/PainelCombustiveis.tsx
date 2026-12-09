"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowDownRight, ArrowUp, ArrowUpDown, ArrowUpRight, Minus } from "lucide-react";
import type { ChaveCombustivel, CombustiveisUf, Produtos, ResumoCombustiveis, SerieCombustiveis } from "@/lib/dados";
import { useUfPreferida } from "@/lib/estado";
import { ESTADOS } from "@/lib/estados";
import { dataBR, numero } from "@/lib/formato";
import { COR_ETANOL, COR_GASOLINA, GraficoCombustiveis } from "./GraficoCombustiveis";
import { QuadroImpostos } from "./QuadroImpostos";
import { BotaoBaixar } from "@/components/BotaoBaixar";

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
  const [ordem, setOrdem] = useState<{ coluna: ChaveCombustivel | "nome"; desc: boolean }>({
    coluna: "gasolina",
    desc: true,
  });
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

  const linhasEstados = useMemo(() => {
    const linhas = ESTADOS.filter(([s]) => resumo.ufs[s]);
    const valor = ([s, nome]: readonly [string, string]) =>
      ordem.coluna === "nome" ? nome : (resumo.ufs[s][ordem.coluna]?.preco ?? null);
    return [...linhas].sort((a, b) => {
      const va = valor(a);
      const vb = valor(b);
      if (va == null) return 1; // sem preço vai para o fim
      if (vb == null) return -1;
      const c = typeof va === "string" ? va.localeCompare(vb as string, "pt-BR") : va - (vb as number);
      return ordem.desc ? -c : c;
    });
  }, [resumo, ordem]);

  const gasolina = produtos.gasolina?.preco;
  const etanol = produtos.etanol?.preco;
  const razao = gasolina && etanol ? etanol / gasolina : null;
  const limite = gasolina ? gasolina * LIMITE_ETANOL : null;
  // quanto o etanol sai mais barato (+) ou mais caro (-) por km, considerando que rende 70% da gasolina
  const economia = razao != null ? 100 * (1 - razao / LIMITE_ETANOL) : null;
  const empate = razao != null && Math.abs(razao - LIMITE_ETANOL) <= MARGEM_EMPATE;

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

        {razao != null && gasolina != null && etanol != null && limite != null && economia != null && (
          <section aria-labelledby="qual-compensa" className="mt-6 rounded-xl border border-borda bg-slate-50 p-5">
            <h3 id="qual-compensa" className="text-lg font-semibold">
              Etanol ou gasolina: qual compensa {onde === "Brasil" ? "no Brasil" : `em ${onde}`}?
            </h3>
            <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-left">
              <span
                className={`rounded-full px-3 py-1 text-base font-bold ${
                  empate
                    ? "bg-slate-200 text-texto"
                    : economia > 0
                      ? "bg-green-100 text-green-800"
                      : "bg-orange-100 text-orange-900"
                }`}
              >
                {empate ? "Tanto faz" : economia > 0 ? "Etanol" : "Gasolina"}
              </span>
              <span className="text-base">
                {empate
                  ? `os dois saem quase pelo mesmo custo (diferença de cerca de ${numero(Math.abs(economia), 0)}% por km)`
                  : economia > 0
                    ? `sai cerca de ${numero(economia, 0)}% mais barato por quilômetro`
                    : `sai cerca de ${numero(-economia, 0)}% mais barata por quilômetro`}
              </span>
            </p>
            <dl className="mt-4 grid grid-cols-1 gap-3 text-left sm:grid-cols-3">
              <div className="rounded-lg bg-white p-3">
                <dt className="text-sm text-suave">Gasolina</dt>
                <dd className="text-2xl font-bold tabular-nums">R$ {numero(gasolina, 2)}</dd>
              </div>
              <div className="rounded-lg bg-white p-3">
                <dt className="text-sm text-suave">Etanol compensa até (70% da gasolina)</dt>
                <dd className="text-2xl font-bold tabular-nums">R$ {numero(limite, 2)}</dd>
              </div>
              <div className="rounded-lg bg-white p-3">
                <dt className="text-sm text-suave">Etanol está</dt>
                <dd className="text-2xl font-bold tabular-nums">R$ {numero(etanol, 2)}</dd>
                <dd className="text-sm text-suave">
                  {Math.abs(etanol - limite) < 0.005
                    ? "exatamente no limite"
                    : `R$ ${numero(Math.abs(etanol - limite), 2)} ${etanol < limite ? "abaixo" : "acima"} do limite`}
                </dd>
              </div>
            </dl>
            <p className="mt-4 text-sm text-suave">
              Por que 70%? O etanol rende menos: com o mesmo litro, um carro flex anda cerca de 30% a menos. É uma regra
              prática; o rendimento exato do seu carro está no manual ou no computador de bordo.
            </p>
          </section>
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

          {(() => {
            const acima = PRODUTOS.flatMap(({ chave, nome }) =>
              (dadosCidade.acima?.[chave] ?? []).map((p) => ({ ...p, nome, chave })),
            );
            return (
              <div className="mt-8 border-t border-borda pt-6">
                <h3 className="text-xl font-semibold">Preço bem acima do normal em {cidade}</h3>
                <p className="mt-1 text-left text-base text-suave">
                  Postos que cobravam muito mais que o preço típico (a mediana) da cidade, na mesma pesquisa. Vale
                  comparar antes de abastecer.
                </p>
                {acima.length === 0 ? (
                  <p className="mt-3 text-base">
                    Nenhum posto muito fora do padrão na pesquisa. Os preços da cidade estavam parecidos entre si.
                  </p>
                ) : (
                  <ul className="mt-3 grid gap-3 md:grid-cols-2">
                    {acima.map((p, i) => (
                      <li key={`${p.chave}-${p.revenda}-${i}`} className="rounded-lg border border-borda p-3">
                        <p className="flex items-baseline justify-between gap-2">
                          <span className="font-medium">
                            {p.revenda} <span className="text-sm font-normal text-suave">· {p.nome}</span>
                          </span>
                          <span className="font-semibold tabular-nums">R$ {numero(p.preco, 2)}</span>
                        </p>
                        <p className="text-sm text-suave">
                          {p.endereco}
                          {p.bairro ? ` · ${p.bairro}` : ""}
                        </p>
                        <p className="mt-1 text-left text-sm">
                          <strong className="tabular-nums">R$ {numero(p.preco - p.mediana, 2)} acima</strong> do
                          preço típico da cidade (R$ {numero(p.mediana, 2)}) · coletado em {dataBR(p.data)}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })()}
        </section>
      )}

      <details className="rounded-xl border border-borda bg-white p-4">
        <summary className="cursor-pointer font-semibold text-marca-700">Comparar todos os estados</summary>
        <p className="mt-3 text-left text-sm text-suave">
          Toque no nome de uma coluna para ordenar. Começa do estado com a gasolina mais cara para a mais barata.
        </p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-base">
            <thead className="border-b border-borda text-sm text-suave">
              <tr>
                {[{ chave: "nome" as const, nome: "Estado" }, ...PRODUTOS].map((col, i) => {
                  const ativa = ordem.coluna === col.chave;
                  const Seta = !ativa ? ArrowUpDown : ordem.desc ? ArrowDown : ArrowUp;
                  return (
                    <th
                      key={col.chave}
                      aria-sort={ativa ? (ordem.desc ? "descending" : "ascending") : "none"}
                      className={`py-2 font-medium ${i === 0 ? "pr-4" : "px-2 text-center"}`}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setOrdem((o) =>
                            o.coluna === col.chave
                              ? { ...o, desc: !o.desc }
                              : { coluna: col.chave, desc: col.chave !== "nome" },
                          )
                        }
                        className={`inline-flex min-h-11 items-center gap-1 rounded-md px-2 hover:bg-marca-50 ${
                          ativa ? "font-semibold text-texto" : ""
                        }`}
                      >
                        {col.nome}
                        <Seta size={16} aria-hidden="true" className={ativa ? "text-marca-700" : "opacity-50"} />
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {linhasEstados.map(([s, nome]) => (
                <tr key={s} className={`border-b border-borda/70 ${s === uf ? "bg-marca-50 font-semibold" : ""}`}>
                  <td className="py-2 pr-4">{nome}</td>
                  {PRODUTOS.map((p) => (
                    <td
                      key={p.chave}
                      className={`px-2 py-2 text-center tabular-nums ${ordem.coluna === p.chave ? "font-semibold" : ""}`}
                    >
                      {resumo.ufs[s][p.chave] ? `R$ ${numero(resumo.ufs[s][p.chave]!.preco, 2)}` : "—"}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <BotaoBaixar<{ nome: string; produtos: Produtos }>
          arquivo={["combustiveis", uf && dadosUf ? NOMES_UF[uf] : "estados", resumo.mes_ref.rotulo]}
          linhas={
            uf && dadosUf
              ? Object.entries(dadosUf.cidades)
                  .map(([nome, c]) => ({ nome, produtos: c.produtos }))
                  .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
              : [
                  { nome: "Brasil", produtos: resumo.brasil },
                  ...ESTADOS.filter(([s]) => resumo.ufs[s]).map(([s, nome]) => ({ nome, produtos: resumo.ufs[s] })),
                ]
          }
          fonte={`ANP, Levantamento de Preços de Combustíveis, ${resumo.mes_ref.rotulo}`}
          colunas={[
            { titulo: uf && dadosUf ? "Cidade" : "Local", valor: (l) => l.nome },
            ...PRODUTOS.flatMap((p) => [
              {
                titulo: `${p.nome} - preço médio (R$ ${p.unidade})`,
                valor: (l: { produtos: Produtos }) => l.produtos[p.chave]?.preco,
              },
              {
                titulo: `${p.nome} - postos pesquisados`,
                valor: (l: { produtos: Produtos }) => l.produtos[p.chave]?.postos,
              },
              {
                titulo: `${p.nome} - variação no mês (%)`,
                valor: (l: { produtos: Produtos }) => l.produtos[p.chave]?.var_mes,
              },
              {
                titulo: `${p.nome} - variação em 12 meses (%)`,
                valor: (l: { produtos: Produtos }) => l.produtos[p.chave]?.var_12m,
              },
            ]),
          ]}
        />
        <span className="text-left text-sm text-suave">
          {uf && dadosUf ? `Todas as cidades pesquisadas em ${NOMES_UF[uf]}.` : "Brasil e todos os estados."}
        </span>
      </div>
    </div>
  );
}
