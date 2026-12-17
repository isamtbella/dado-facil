"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, Droplets, Recycle, Toilet } from "lucide-react";
import type { BlocoSaneamento, ColetaSeletiva, CorRaca, ResumoSaneamento, SaneamentoUf } from "@/lib/dados";
import { useUfPreferida } from "@/lib/estado";
import { ESTADOS } from "@/lib/estados";
import { numero } from "@/lib/formato";
import type { Coluna } from "@/lib/csv";
import { BotaoBaixar } from "@/components/BotaoBaixar";

const NOMES_UF = Object.fromEntries(ESTADOS);
const pct = (v: number | null | undefined) => (v == null ? "—" : `${numero(v, 1)}%`);

// Posição de cada indicador no vetor do JSON
const AGUA = 0;
const ESGOTO = 1;
const ESGOTO_ADEQUADO = 2;
const LIXO = 3;

// Marco Legal do Saneamento (Lei 14.026/2020): até 31/12/2033, 99% com água potável e 90% com coleta e
// tratamento de esgoto. O Censo mostra a ligação à rede, não o tratamento: por isso o aviso no esgoto.
const METAS_2033: Partial<Record<number, { meta: number; nota?: string }>> = {
  [AGUA]: { meta: 99 },
  [ESGOTO]: { meta: 90, nota: "a meta conta coleta e tratamento; o Censo mostra só a ligação à rede" },
};

function textoMeta(valor: number | null | undefined, meta: number): string {
  if (valor == null) return "";
  if (valor >= meta) return "já alcança a meta";
  const falta = (meta - valor).toLocaleString("pt-BR", { maximumFractionDigits: 1 });
  return `faltam ${falta} pontos`;
}

const TEMAS = [
  {
    i: AGUA,
    titulo: "Água da rede",
    icone: Droplets,
    frase: "das pessoas têm a rede geral como principal fonte de água",
  },
  {
    i: ESGOTO,
    titulo: "Rede de esgoto",
    icone: Toilet,
    frase: "das pessoas moram em casa ligada à rede de esgoto",
  },
  {
    i: LIXO,
    titulo: "Lixo coletado",
    icone: Recycle,
    frase: "das pessoas têm o lixo recolhido pelo serviço de limpeza",
  },
] as const;

const CORES: { chave: Exclude<CorRaca, "total">; nome: string }[] = [
  { chave: "branca", nome: "Brancas" },
  { chave: "preta", nome: "Pretas" },
  { chave: "parda", nome: "Pardas" },
  { chave: "indigena", nome: "Indígenas" },
  { chave: "amarela", nome: "Amarelas" },
];

const FONTES = [
  "Rede geral",
  "Poço profundo ou artesiano",
  "Poço raso ou cacimba",
  "Nascente ou mina",
  "Rio, lago ou igarapé",
  "Água da chuva",
  "Carro-pipa",
  "Outra",
];

type LinhaCsv = { nome: string; codigo: string; b: BlocoSaneamento; seletiva?: number | null };
const NOMES_INDICADORES = ["água da rede", "esgoto em rede", "esgoto em rede ou fossa séptica", "lixo coletado"];
const COLUNAS_CSV: Coluna<LinhaCsv>[] = [
  { titulo: "Local", valor: (l) => l.nome },
  { titulo: "Código IBGE", valor: (l) => l.codigo },
  { titulo: "Moradores (Censo 2022)", valor: (l) => l.b.pop },
  ...NOMES_INDICADORES.map((n, i) => ({ titulo: `% ${n}`, valor: (l: LinhaCsv) => l.b.total?.[i] })),
  { titulo: "% coleta seletiva (SINISA)", valor: (l) => l.seletiva },
  ...CORES.flatMap((c) =>
    NOMES_INDICADORES.map((n, i) => ({
      titulo: `% ${n} - ${c.nome.toLowerCase()}`,
      valor: (l: LinhaCsv) => l.b[c.chave]?.[i],
    })),
  ),
];

const CODIGO_UF: Record<string, string> = {
  RO: "11", AC: "12", AM: "13", RR: "14", PA: "15", AP: "16", TO: "17", MA: "21", PI: "22", CE: "23", RN: "24",
  PB: "25", PE: "26", AL: "27", SE: "28", BA: "29", MG: "31", ES: "32", RJ: "33", SP: "35", PR: "41", SC: "42",
  RS: "43", MS: "50", MT: "51", GO: "52", DF: "53",
}; // prettier-ignore

/** Frase da coleta seletiva: a cobertura na cidade, ou quantas cidades do estado (ou do país) têm. */
function textoSeletiva(s: ColetaSeletiva, cidade: string | null, uf: string | null, codigosUf: string[]) {
  if (cidade) {
    const v = s.municipios[cidade];
    if (v == null) return `Coleta seletiva: a prefeitura não informou ao SINISA (${s.ano}).`;
    if (v === 0) return `Coleta seletiva: a prefeitura informou que não tem (${s.ano}).`;
    return `Coleta seletiva atende ${numero(v, 1)}% da população, segundo a prefeitura (${s.ano}).`;
  }
  const codigos = uf
    ? codigosUf.length
      ? codigosUf
      : Object.keys(s.municipios).filter((c) => c.startsWith(CODIGO_UF[uf]))
    : Object.keys(s.municipios);
  const responderam = codigos.filter((c) => s.municipios[c] != null);
  const tem = responderam.filter((c) => s.municipios[c] > 0).length;
  if (!responderam.length) return "Coleta seletiva: nenhuma prefeitura informou ao SINISA.";
  return `Coleta seletiva: ${numero(tem)} de ${numero(responderam.length)} cidades que responderam ao SINISA (${s.ano}) têm.`;
}

type Ordenavel = "nome" | typeof AGUA | typeof ESGOTO | typeof LIXO;

export function PainelSaneamento({ resumo }: { resumo: ResumoSaneamento }) {
  const [uf, setUf] = useState("");
  const [dadosUf, setDadosUf] = useState<SaneamentoUf | null>(null);
  const [municipio, setMunicipio] = useState("");
  const [seletiva, setSeletiva] = useState<ColetaSeletiva | null>(null);
  useEffect(() => {
    fetch("/dados/saneamento/coleta_seletiva.json")
      .then((r) => (r.ok ? r.json() : null))
      .then(setSeletiva)
      .catch(() => {});
  }, []);
  const [ordem, setOrdem] = useState<{ coluna: Ordenavel; desc: boolean }>({ coluna: ESGOTO, desc: false });
  const salvar = useUfPreferida((u) => {
    if (u === "" || resumo.ufs[u]) setUf(u);
  });

  useEffect(() => {
    if (!uf) return;
    let ativo = true;
    fetch(`/dados/saneamento/uf/${uf}.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: SaneamentoUf | null) => {
        if (!ativo || !d) return;
        setDadosUf(d);
        setMunicipio(d.capital ?? "");
      })
      .catch(() => {});
    return () => {
      ativo = false;
    };
  }, [uf]);

  const municipios = useMemo(() => (uf && dadosUf?.uf === uf ? dadosUf.municipios : []), [uf, dadosUf]);
  const cidade = municipios.find((m) => m.codigo === municipio);
  const blocoUf = uf ? resumo.ufs[uf] : undefined;
  // O que aparece em destaque: a cidade escolhida, senão o estado, senão o Brasil
  const [onde, b]: [string, BlocoSaneamento] = cidade
    ? [cidade.nome, cidade]
    : blocoUf
      ? [NOMES_UF[uf], blocoUf]
      : ["Brasil", resumo.brasil];
  const comparacoes = [
    ...(cidade && blocoUf ? [[NOMES_UF[uf], blocoUf] as const] : []),
    ...(uf ? [["Brasil", resumo.brasil] as const] : []),
  ];

  const linhas = useMemo(() => {
    const valor = (m: (typeof municipios)[number]) =>
      ordem.coluna === "nome" ? null : (m.total?.[ordem.coluna] ?? null);
    return [...municipios].sort((a, b) => {
      if (ordem.coluna === "nome") return a.nome.localeCompare(b.nome, "pt-BR") * (ordem.desc ? -1 : 1);
      const va = valor(a);
      const vb = valor(b);
      if (va == null) return 1;
      if (vb == null) return -1;
      return (va - vb) * (ordem.desc ? -1 : 1) || a.nome.localeCompare(b.nome, "pt-BR");
    });
  }, [municipios, ordem]);

  const linhasCsv: LinhaCsv[] = uf
    ? municipios.map((m) => ({ nome: m.nome, codigo: m.codigo, b: m, seletiva: seletiva?.municipios[m.codigo] }))
    : [
        { nome: "Brasil", codigo: "1", b: resumo.brasil },
        ...ESTADOS.filter(([s]) => resumo.ufs[s]).map(([s, nome]) => ({
          nome,
          codigo: CODIGO_UF[s],
          b: resumo.ufs[s],
        })),
      ];
  const coresComDado = CORES.filter((c) => b[c.chave]);
  // Fontes com pelo menos 0,5% das pessoas, da maior para a menor
  const fontes = (b.fontes ?? [])
    .map((v, i) => ({ nome: FONTES[i], v: v ?? 0 }))
    .filter((f) => f.v >= 0.5)
    .sort((x, y) => y.v - x.v);

  return (
    <div className="space-y-6">
      <section aria-labelledby="no-lugar" className="rounded-2xl border border-borda bg-white p-6 sm:p-8">
        <div className="flex flex-wrap gap-4">
          <div className="w-full min-w-0 sm:w-auto">
            <label htmlFor="uf-saneamento" className="block text-sm font-medium text-suave">
              Estado
            </label>
            <select
              id="uf-saneamento"
              value={uf}
              onChange={(e) => {
                setUf(e.target.value);
                setMunicipio("");
                salvar(e.target.value || null);
              }}
              className="mt-1 w-full max-w-full rounded-lg border border-borda bg-white px-3 py-2 text-lg font-semibold sm:w-auto"
            >
              <option value="">Brasil</option>
              {ESTADOS.filter(([s]) => resumo.ufs[s]).map(([s, nome]) => (
                <option key={s} value={s}>
                  {nome}
                </option>
              ))}
            </select>
          </div>
          {municipios.length > 0 && (
            <div className="w-full min-w-0 sm:w-auto">
              <label htmlFor="municipio-saneamento" className="block text-sm font-medium text-suave">
                Cidade
              </label>
              <select
                id="municipio-saneamento"
                value={municipio}
                onChange={(e) => setMunicipio(e.target.value)}
                className="mt-1 w-full max-w-full rounded-lg border border-borda bg-white px-3 py-2 text-lg font-semibold sm:w-auto"
              >
                <option value="">Estado inteiro</option>
                {municipios.map((m) => (
                  <option key={m.codigo} value={m.codigo}>
                    {m.nome}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <h2 id="no-lugar" className="mt-6 text-2xl font-semibold">
          {onde}
        </h2>
        {b.pop != null && (
          <p className="mt-1 text-base text-suave">{numero(b.pop)} moradores em casas e apartamentos no Censo 2022.</p>
        )}

        <div className="mt-5 grid gap-4 text-left md:grid-cols-3">
          {TEMAS.map((t) => {
            const Icone = t.icone;
            return (
              <article key={t.titulo} className="rounded-xl border border-borda p-5">
                <h3 className="flex items-center gap-2 text-lg font-semibold">
                  <Icone size={22} className="text-marca-700" aria-hidden="true" />
                  {t.titulo}
                </h3>
                <p className="mt-3 text-4xl font-bold tabular-nums">{pct(b.total?.[t.i])}</p>
                <p className="mt-1 text-base text-suave">{t.frase}.</p>
                {METAS_2033[t.i] && (
                  <p className="mt-2 text-base">
                    Meta da lei para 2033: <strong>{METAS_2033[t.i]!.meta}%</strong> (
                    {textoMeta(b.total?.[t.i], METAS_2033[t.i]!.meta)})
                    {METAS_2033[t.i]!.nota && (
                      <span className="block text-sm text-suave">{METAS_2033[t.i]!.nota}.</span>
                    )}
                  </p>
                )}
                {t.i === ESGOTO && (
                  <p className="mt-2 text-base">
                    Contando também a fossa séptica: <strong>{pct(b.total?.[ESGOTO_ADEQUADO])}</strong>
                  </p>
                )}
                {t.i === LIXO && seletiva && (
                  <p className="mt-2 text-base">
                    {textoSeletiva(
                      seletiva,
                      cidade?.codigo ?? null,
                      uf ? uf : null,
                      municipios.map((m) => m.codigo),
                    )}
                  </p>
                )}
                {comparacoes.length > 0 && (
                  <ul className="mt-3 space-y-1 border-t border-borda pt-3 text-base text-suave">
                    {comparacoes.map(([nome, c]) => (
                      <li key={nome} className="flex justify-between gap-3">
                        <span>{nome}</span>
                        <span className="font-semibold tabular-nums text-texto">{pct(c.total?.[t.i])}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </article>
            );
          })}
        </div>

        {fontes.length > 0 && (
          <div className="mt-6 text-left">
            <h3 className="text-lg font-semibold">De onde vem a água em {onde}</h3>
            <p className="mt-1 text-base text-suave">Principal fonte de água da casa, em % das pessoas.</p>
            <ul className="mt-3 grid gap-x-8 gap-y-3 md:grid-cols-2">
              {fontes.map((f) => (
                <li key={f.nome}>
                  <div className="flex justify-between gap-3 text-base">
                    <span>{f.nome}</span>
                    <span className="font-semibold tabular-nums">{pct(f.v)}</span>
                  </div>
                  <div className="mt-1 h-2.5 rounded-full bg-slate-100" aria-hidden="true">
                    <div className="h-2.5 rounded-full bg-marca-600" style={{ width: `${f.v}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <BotaoBaixar
          arquivo={["saneamento", uf ? NOMES_UF[uf] : "estados"]}
          colunas={COLUNAS_CSV}
          linhas={linhasCsv}
          fonte="IBGE, Censo Demográfico 2022; coleta seletiva: SINISA (Ministério das Cidades)"
        />
        <span className="text-left text-sm text-suave">
          {uf ? `Todas as cidades de ${NOMES_UF[uf]}` : "Todos os estados e o Brasil"}, com os números por cor ou raça.
        </span>
      </div>

      <section aria-labelledby="cor-raca" className="rounded-2xl border border-borda bg-white p-6 sm:p-8">
        <h2 id="cor-raca" className="text-2xl font-semibold">
          Por cor ou raça, em {onde}
        </h2>
        <p className="mt-1 text-base text-suave">
          O Censo pergunta a cor ou raça de cada morador. Aqui dá para ver se o acesso muda de um grupo para outro.
        </p>
        {coresComDado.length === 0 ? (
          <p className="mt-4 text-base">Não há moradores suficientes em cada grupo para comparar neste lugar.</p>
        ) : (
          <div className="mt-5 grid gap-6 text-left md:grid-cols-3">
            {TEMAS.map((t) => (
              <div key={t.titulo}>
                <h3 className="text-lg font-semibold">{t.titulo}</h3>
                <ul className="mt-3 space-y-3">
                  {[{ chave: "total" as const, nome: "Todas as pessoas" }, ...coresComDado].map((c) => {
                    const v = b[c.chave]?.[t.i] ?? null;
                    return (
                      <li key={c.chave}>
                        <div className="flex justify-between gap-3 text-base">
                          <span className={c.chave === "total" ? "font-semibold" : ""}>{c.nome}</span>
                          <span className="font-semibold tabular-nums">{pct(v)}</span>
                        </div>
                        <div className="mt-1 h-2.5 rounded-full bg-slate-100" aria-hidden="true">
                          <div
                            className={`h-2.5 rounded-full ${c.chave === "total" ? "bg-slate-500" : "bg-marca-600"}`}
                            style={{ width: `${v ?? 0}%` }}
                          />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        )}
        <p className="mt-5 text-left text-sm text-suave">
          Grupos com menos de 100 moradores no lugar escolhido não aparecem, porque o percentual fica instável.
        </p>
      </section>

      {municipios.length > 0 && (
        <details className="rounded-xl border border-borda bg-white p-4">
          <summary className="cursor-pointer font-semibold text-marca-700">
            Comparar todas as cidades de {NOMES_UF[uf]}
          </summary>
          <p className="mt-3 text-left text-sm text-suave">
            Toque no nome de uma coluna para ordenar. Começa pelas cidades com menos rede de esgoto.
          </p>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-base">
              <thead className="border-b border-borda text-sm text-suave">
                <tr>
                  {[
                    { chave: "nome" as const, nome: "Cidade" },
                    ...TEMAS.map((t) => ({ chave: t.i, nome: t.titulo })),
                  ].map((col, i) => {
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
                              o.coluna === col.chave ? { ...o, desc: !o.desc } : { coluna: col.chave, desc: false },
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
                {linhas.map((m) => (
                  <tr
                    key={m.codigo}
                    className={`border-b border-borda/70 ${m.codigo === municipio ? "bg-marca-50 font-semibold" : ""}`}
                  >
                    <td className="py-2 pr-4">{m.nome}</td>
                    {TEMAS.map((t) => (
                      <td
                        key={t.i}
                        className={`px-2 py-2 text-center tabular-nums ${ordem.coluna === t.i ? "font-semibold" : ""}`}
                      >
                        {pct(m.total?.[t.i])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </div>
  );
}
