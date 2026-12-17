"use client";

import { useEffect, useMemo, useState } from "react";
import { Clock, Mail, MapPin, Phone, Search } from "lucide-react";
import { BotaoBaixar } from "@/components/BotaoBaixar";
import type { CidadeSuas, EquipeSuas, MunicipioSuas, ResumoSuas, SuasUf, TipoSuas, UnidadeSuas } from "@/lib/dados";
import { useUfPreferida } from "@/lib/estado";
import { CAPITAIS, ESTADOS } from "@/lib/estados";
import { dataBR, numero } from "@/lib/formato";

const NOMES_UF = Object.fromEntries(ESTADOS);

/** Cada tipo de unidade: nome curto (botão), título da lista e o que faz, em linguagem simples. */
export const TIPOS_SUAS: { chave: TipoSuas; botao: string; titulo: string; faz: string }[] = [
  {
    chave: "cras",
    botao: "CRAS",
    titulo: "CRAS: Centros de Referência de Assistência Social",
    faz: "A porta de entrada da assistência social, para qualquer família. É onde se faz ou atualiza o Cadastro Único (Bolsa Família, Tarifa Social de energia, BPC e outros), se pede auxílio-natalidade, auxílio-funeral, cesta básica e outros benefícios da prefeitura, e se participa de grupos para crianças, jovens e idosos. É só chegar, de preferência no CRAS do seu bairro.",
  },
  {
    chave: "creas",
    botao: "CREAS",
    titulo: "CREAS: Centros de Referência Especializados de Assistência Social",
    faz: "Acompanha famílias e pessoas que tiveram direitos violados: violência contra criança, mulher, idoso ou pessoa com deficiência, abandono, trabalho infantil, situação de rua. Também acompanha adolescentes em medida socioeducativa (Liberdade Assistida e serviços à comunidade). Dá para ir direto ou ser encaminhado pelo CRAS, Conselho Tutelar, saúde ou Justiça.",
  },
  {
    chave: "centro_pop",
    botao: "Centro POP",
    titulo: "Centros POP: atendimento à população em situação de rua",
    faz: "Para quem vive na rua: acolhida durante o dia, banho, lugar para guardar pertences, tirar documentos, endereço de referência para correspondência, encaminhamento para abrigo, saúde e trabalho. Existe só nas cidades maiores.",
  },
];

const normalizar = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

function linkMapa(u: UnidadeSuas, cidade: string, uf: string) {
  const q =
    u.lat != null && u.lon != null
      ? `${u.lat},${u.lon}`
      : [u.nome, u.endereco, u.bairro, `${cidade} - ${uf}`, u.cep].filter(Boolean).join(", ");
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}

/** O que a unidade disse no Censo SUAS que oferece (só o que ajuda a decidir aonde ir). */
function oferece(u: UnidadeSuas): string[] {
  const s: string[] = [];
  if (u.tipo === "cras") {
    if (u.cadunico) s.push("Cadastro Único");
    if (u.beneficios?.length) s.push(...u.beneficios);
  } else if (u.tipo === "creas") {
    if (u.regional) s.push("CREAS regional: atende também cidades vizinhas");
    if (u.medidas_socioeducativas) s.push("medidas socioeducativas (LA e PSC)");
  } else {
    if (u.refeicao) s.push("refeição");
    if (u.banho) s.push("banho");
  }
  return s;
}

const plural = (n: number, um: string, varios: string) => `${numero(n)} ${n === 1 ? um : varios}`;

/** "10 pessoas, 5 de nível superior (2 assistentes sociais, 2 psicólogas/os), com coordenação". */
function textoEquipe(e: EquipeSuas): string {
  const prof = [
    plural(e.assistentes_sociais, "assistente social", "assistentes sociais"),
    plural(e.psicologos, "psicóloga(o)", "psicólogas(os)"),
    e.advogados != null ? plural(e.advogados, "advogada(o)", "advogadas(os)") : null,
  ].filter(Boolean);
  return `${plural(e.pessoas, "pessoa", "pessoas")}, ${numero(e.superior)} de nível superior (${prof.join(", ")}), ${
    e.coordenador ? "com coordenação" : "sem coordenação"
  }`;
}

/** O que falta para a equipe mínima da NOB-RH/SUAS ("1 psicóloga(o), coordenação"). */
function faltaEquipe(e: EquipeSuas): string {
  const f: string[] = [];
  if (!e.coordenador) f.push("coordenação");
  if (e.ref.superior != null && e.superior < e.ref.superior)
    f.push(plural(e.ref.superior - e.superior, "técnico(a) de nível superior", "técnicos(as) de nível superior"));
  if (e.assistentes_sociais < e.ref.assistentes_sociais)
    f.push(plural(e.ref.assistentes_sociais - e.assistentes_sociais, "assistente social", "assistentes sociais"));
  if (e.psicologos < e.ref.psicologos)
    f.push(plural(e.ref.psicologos - e.psicologos, "psicóloga(o)", "psicólogas(os)"));
  if (e.ref.advogados && (e.advogados ?? 0) < e.ref.advogados)
    f.push(plural(e.ref.advogados - (e.advogados ?? 0), "advogada(o)", "advogadas(os)"));
  return f.join(", ");
}

function Cartao({ u, cidade, uf }: { u: UnidadeSuas; cidade: string; uf: string }) {
  const lista = oferece(u);
  return (
    <li className="rounded-xl border border-borda p-4">
      <p className="font-semibold">{u.nome}</p>
      <p className="mt-1 text-base">
        {u.endereco}
        {u.bairro && <> · {u.bairro}</>}
        {u.cep && <span className="text-suave"> · CEP {u.cep}</span>}
      </p>
      {u.referencia && <p className="text-sm text-suave">Referência: {u.referencia}</p>}
      {u.horario && (
        <p className="mt-1 inline-flex items-center gap-1.5 text-sm">
          <Clock size={16} aria-hidden="true" /> Abre {u.horario}
        </p>
      )}
      {lista.length > 0 && (
        <p className="mt-1 text-sm">
          <span className="text-suave">Diz oferecer: </span>
          {lista.join(", ")}
        </p>
      )}
      {u.familias ? (
        <p className="mt-1 text-sm">
          <span className="text-suave">Capacidade: </span>até {numero(u.familias)} famílias referenciadas
        </p>
      ) : null}
      {u.equipe && (
        <p className="mt-1 text-sm">
          <span className="text-suave">Equipe: </span>
          {textoEquipe(u.equipe)}.{" "}
          {u.equipe.minima ? (
            <span className="text-green-700">Tem a equipe mínima da norma.</span>
          ) : (
            <span className="text-amber-900">Abaixo da equipe mínima da norma (falta: {faltaEquipe(u.equipe)}).</span>
          )}
        </p>
      )}
      <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
        <a
          href={linkMapa(u, cidade, uf)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 font-semibold text-marca-700 hover:underline print:hidden"
        >
          <MapPin size={18} aria-hidden="true" />
          Ver no mapa
        </a>
        {u.telefone && (
          <a
            href={`tel:+55${u.telefone.replace(/\D/g, "")}`}
            className="inline-flex items-center gap-1.5 font-semibold text-marca-700 hover:underline"
          >
            <Phone size={18} aria-hidden="true" />
            {u.telefone}
          </a>
        )}
        {u.email && (
          <a
            href={`mailto:${u.email}`}
            className="inline-flex items-center gap-1.5 break-all font-semibold text-marca-700 hover:underline"
          >
            <Mail size={18} aria-hidden="true" />
            {u.email}
          </a>
        )}
      </div>
    </li>
  );
}

/** Régua: quantos CRAS e CREAS a cidade tem perto da referência para o porte dela. */
function Regua({ m, bolsaFamilia }: { m: MunicipioSuas; bolsaFamilia: { familias: number; mes: string } | null }) {
  if (!m.ref || !m.porte) return null;
  const eq = m.equipe_minima;
  const cras = m.contagem.cras ?? 0;
  const creas = m.contagem.creas ?? 0;
  const linha = (nome: string, tem: number, ref: number) =>
    tem >= ref ? (
      <span className="text-green-700">
        {nome}: {numero(tem)}, dentro da referência ({numero(ref)} ou mais)
      </span>
    ) : (
      <span className="text-amber-900">
        {nome}: {numero(tem)}, abaixo da referência ({numero(ref)})
      </span>
    );
  return (
    <div className="mt-4 rounded-md bg-slate-50 px-4 py-3 text-left text-base">
      <p>
        {m.nome} é de <strong>{m.porte}</strong> ({numero(m.pop ?? 0)} moradores no Censo 2022).
      </p>
      <ul className="mt-1 list-disc pl-5">
        <li>{linha("CRAS", cras, m.ref.cras)}</li>
        {m.ref.creas > 0 ? (
          <li>{linha("CREAS", creas, m.ref.creas)}</li>
        ) : (
          <li className="text-suave">
            CREAS: em cidades de até 20 mil moradores, a referência pode ser um CREAS regional ou o da cidade-polo.
          </li>
        )}
        {eq?.cras && (
          <li>
            Equipe: {numero(eq.cras[0])} de {plural(eq.cras[1], "CRAS tem", "CRAS têm")} a equipe mínima da norma
            {eq.creas ? `; ${numero(eq.creas[0])} de ${plural(eq.creas[1], "CREAS", "CREAS")}` : ""}.
          </li>
        )}
        {m.capacidade_cras ? (
          <li>
            Os CRAS da cidade dizem poder referenciar até <strong>{numero(m.capacidade_cras)} famílias</strong>
            {bolsaFamilia ? (
              <>
                . Só no Bolsa Família são {numero(bolsaFamilia.familias)} famílias ({bolsaFamilia.mes.slice(5)}/
                {bolsaFamilia.mes.slice(0, 4)}),{" "}
                <strong>{numero((100 * bolsaFamilia.familias) / m.capacidade_cras, 0)}%</strong> da capacidade.
              </>
            ) : (
              "."
            )}
          </li>
        ) : null}
      </ul>
      {m.capacidade_cras && bolsaFamilia ? (
        <p className="mt-2 text-sm text-suave">
          A capacidade vale para todas as famílias do território do CRAS, não só as do Bolsa Família. Acima de 100%, só essas
          famílias já passam da capacidade informada.
        </p>
      ) : null}
    </div>
  );
}

export function PainelSuas({ resumo }: { resumo: ResumoSuas }) {
  const [uf, setUf] = useState("");
  const [estado, setEstado] = useState<SuasUf | null>(null);
  const [codigo, setCodigo] = useState("");
  const [cidade, setCidade] = useState<CidadeSuas | null>(null);
  const [tipo, setTipo] = useState<TipoSuas>("cras");
  const [busca, setBusca] = useState("");
  const [bf, setBf] = useState<{ uf: string; mes: string; municipios: { codigo: string; familias: number }[] } | null>(
    null,
  );
  const salvar = useUfPreferida((u) => {
    if (resumo.ufs[u]) setUf(u);
  });

  useEffect(() => {
    if (!uf) return;
    let ativo = true;
    fetch(`/dados/suas/uf/${uf}.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: SuasUf | null) => {
        if (!ativo || !d) return;
        setEstado(d);
        setCodigo(CAPITAIS[uf] ?? d.municipios[0]?.codigo ?? "");
        setBusca("");
      })
      .catch(() => {});
    // famílias no Bolsa Família, para comparar com a capacidade dos CRAS
    fetch(`/dados/bolsa-familia/uf/${uf}.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (ativo && d) setBf({ ...d, uf });
      })
      .catch(() => {});
    return () => {
      ativo = false;
    };
  }, [uf]);

  useEffect(() => {
    if (!codigo) return;
    let ativo = true;
    fetch(`/dados/suas/m/${codigo}.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: CidadeSuas | null) => {
        if (ativo) setCidade(d ?? { codigo, nome: "", uf, ano: resumo.ano, unidades: [] });
      })
      .catch(() => {});
    return () => {
      ativo = false;
    };
  }, [codigo, uf, resumo.ano]);

  const municipios = useMemo(() => (uf && estado?.uf === uf ? estado.municipios : []), [uf, estado]);
  const municipio = municipios.find((m) => m.codigo === codigo);
  const unidades = useMemo(() => (cidade?.codigo === codigo ? cidade.unidades : []), [cidade, codigo]);
  const doTipo = unidades.filter((u) => u.tipo === tipo);
  const lista = useMemo(() => {
    const termo = normalizar(busca.trim());
    return termo ? doTipo.filter((u) => normalizar(`${u.nome} ${u.endereco} ${u.bairro}`).includes(termo)) : doTipo;
  }, [doTipo, busca]);
  const atual = TIPOS_SUAS.find((c) => c.chave === tipo)!;
  const bfCidade = bf?.uf === uf ? bf.municipios.find((m) => String(m.codigo) === codigo) : undefined;
  const bolsaFamilia = bfCidade && bf ? { familias: bfCidade.familias, mes: bf.mes } : null;
  const est = uf ? resumo.ufs[uf] : null;
  const br = resumo.brasil;
  // cidades do estado com mais CRAS por morador (só as com mais de 20 mil moradores, para não premiar as minúsculas)
  const porMorador = useMemo(
    () =>
      [...municipios]
        .filter((m) => (m.pop ?? 0) > 20_000)
        .sort((a, b) => (b.por_100mil?.cras ?? 0) - (a.por_100mil?.cras ?? 0)),
    [municipios],
  );

  return (
    <div className="space-y-6">
      <section aria-labelledby="busca-suas" className="rounded-2xl border border-borda bg-white p-6 sm:p-8">
        <h2 id="busca-suas" className="text-2xl font-semibold">
          Ache um CRAS, CREAS ou Centro POP
        </h2>
        <div className="mt-4 flex flex-wrap gap-4">
          <div className="w-full min-w-0 sm:w-auto">
            <label htmlFor="uf-suas" className="block text-sm font-medium text-suave">
              Estado
            </label>
            <select
              id="uf-suas"
              value={uf}
              onChange={(e) => {
                setUf(e.target.value);
                salvar(e.target.value || null);
              }}
              className="mt-1 w-full max-w-full rounded-lg border border-borda bg-white px-3 py-2 text-lg font-semibold sm:w-auto"
            >
              <option value="">Escolha o estado</option>
              {ESTADOS.filter(([s]) => resumo.ufs[s]).map(([s, nome]) => (
                <option key={s} value={s}>
                  {nome}
                </option>
              ))}
            </select>
          </div>
          {municipios.length > 0 && (
            <div className="w-full min-w-0 sm:w-auto">
              <label htmlFor="cidade-suas" className="block text-sm font-medium text-suave">
                Cidade
              </label>
              <select
                id="cidade-suas"
                value={codigo}
                onChange={(e) => {
                  setCodigo(e.target.value);
                  setBusca("");
                }}
                className="mt-1 w-full max-w-full rounded-lg border border-borda bg-white px-3 py-2 text-lg font-semibold sm:w-auto"
              >
                {municipios.map((m) => (
                  <option key={m.codigo} value={m.codigo}>
                    {m.nome}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {municipio && (
          <>
            <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Tipo de unidade">
              {TIPOS_SUAS.map((c) => {
                const n = municipio.contagem[c.chave] ?? 0;
                return (
                  <button
                    key={c.chave}
                    type="button"
                    onClick={() => {
                      setTipo(c.chave);
                      setBusca("");
                    }}
                    aria-pressed={tipo === c.chave}
                    disabled={!n}
                    className={`rounded-full border px-3.5 py-1.5 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-40 ${
                      tipo === c.chave
                        ? "border-marca-700 bg-marca-700 text-white"
                        : "border-borda bg-white hover:border-marca-600"
                    }`}
                  >
                    {c.botao} <span className="tabular-nums">({numero(n)})</span>
                  </button>
                );
              })}
            </div>

            <h3 className="mt-6 text-left text-xl font-semibold">
              {atual.titulo} em {municipio.nome}
            </h3>
            <p className="mt-1 text-left text-base text-suave">{atual.faz}</p>

            {doTipo.length > 6 && (
              <div className="mt-4 max-w-md">
                <label htmlFor="busca-bairro-suas" className="block text-sm font-medium text-suave">
                  Procure pelo bairro, rua ou nome
                </label>
                <div className="relative mt-1">
                  <Search
                    size={18}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-suave"
                    aria-hidden="true"
                  />
                  <input
                    id="busca-bairro-suas"
                    type="search"
                    value={busca}
                    onChange={(e) => setBusca(e.target.value)}
                    placeholder="Ex.: Centro"
                    className="w-full rounded-lg border border-borda bg-white py-2 pl-10 pr-3 text-base"
                  />
                </div>
              </div>
            )}

            {cidade?.codigo === codigo ? (
              doTipo.length ? (
                <ul className="mt-5 grid gap-3 text-left md:grid-cols-2">
                  {lista.map((u) => (
                    <Cartao key={`${u.nome}-${u.endereco}`} u={u} cidade={municipio.nome} uf={uf} />
                  ))}
                </ul>
              ) : (
                <p className="mt-4 text-left text-base">
                  {tipo === "creas"
                    ? `${municipio.nome} não tem CREAS próprio no Censo SUAS. Quem atende é o CREAS regional ou a equipe de proteção especial da prefeitura: pergunte no CRAS.`
                    : tipo === "centro_pop"
                      ? `${municipio.nome} não tem Centro POP. O atendimento a quem está na rua é feito pelo CRAS ou CREAS.`
                      : `${municipio.nome} não aparece com CRAS no Censo SUAS. Procure a secretaria de assistência social da prefeitura.`}
                </p>
              )
            ) : (
              <p className="mt-4 text-left text-base text-suave">Carregando...</p>
            )}
            {busca && !lista.length && <p className="mt-4 text-base">Nenhuma unidade encontrada com “{busca}”.</p>}

            <Regua m={municipio} bolsaFamilia={bolsaFamilia} />
          </>
        )}
        <p className="mt-5 text-left text-sm text-suave">
          Fonte: MDS, Censo SUAS {resumo.ano} (endereços do CadSUAS), baixado em {dataBR(resumo.baixado_em)}.
          Endereços, telefones e horários mudam: confirme com a prefeitura ou pelo Disque Social 121 antes de ir.
        </p>
      </section>

      {est && (
        <section aria-labelledby="no-estado-suas" className="rounded-2xl border border-borda bg-white p-6 sm:p-8">
          <h2 id="no-estado-suas" className="text-2xl font-semibold">
            Em {NOMES_UF[uf]}
          </h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[28rem] text-left text-base">
              <thead>
                <tr className="border-b border-borda text-sm text-suave">
                  <th className="py-2 pr-4 font-medium" />
                  <th className="py-2 pr-4 text-right font-medium">Unidades</th>
                  <th className="py-2 pr-4 text-right font-medium">Por 100 mil moradores</th>
                  <th className="py-2 text-right font-medium">Brasil, por 100 mil</th>
                </tr>
              </thead>
              <tbody>
                {TIPOS_SUAS.map((c) => (
                  <tr key={c.chave} className="border-b border-borda">
                    <th className="py-2 pr-4 font-medium">{c.botao}</th>
                    <td className="py-2 pr-4 text-right tabular-nums font-semibold">{numero(est[c.chave])}</td>
                    <td className="py-2 pr-4 text-right tabular-nums">
                      {est.por_100mil ? numero(est.por_100mil[c.chave], 1) : "–"}
                    </td>
                    <td className="py-2 text-right tabular-nums text-suave">
                      {br.por_100mil ? numero(br.por_100mil[c.chave], 1) : "–"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="mt-4 list-disc space-y-1 pl-5 text-base">
            {est.cras_no_minimo_pct != null && (
              <li>
                <strong>{numero(est.cras_no_minimo_pct, 1)}%</strong> das cidades têm pelo menos o número de CRAS de
                referência para o seu porte (Brasil: {numero(br.cras_no_minimo_pct ?? 0, 1)}%).
              </li>
            )}
            {est.creas_acima_20mil_pct != null && (
              <li>
                <strong>{numero(est.creas_acima_20mil_pct, 1)}%</strong> das cidades com mais de 20 mil moradores têm
                CREAS próprio (Brasil: {numero(br.creas_acima_20mil_pct ?? 0, 1)}%).
              </li>
            )}
            {est.cras_equipe_pct != null && (
              <li>
                <strong>{numero(est.cras_equipe_pct, 1)}%</strong> dos CRAS e{" "}
                <strong>{numero(est.creas_equipe_pct ?? 0, 1)}%</strong> dos CREAS têm a equipe mínima de nível superior
                e a coordenação da NOB-RH/SUAS (Brasil: {numero(br.cras_equipe_pct ?? 0, 1)}% e{" "}
                {numero(br.creas_equipe_pct ?? 0, 1)}%).
              </li>
            )}
            <li>
              <strong>{numero(est.municipios_com.centro_pop)}</strong>{" "}
              {est.municipios_com.centro_pop === 1 ? "cidade tem" : "cidades têm"} Centro POP.
            </li>
          </ul>

          {porMorador.length > 0 && (
            <details className="mt-4">
              <summary className="cursor-pointer text-left font-medium text-marca-700">
                Ver as cidades com mais de 20 mil moradores ({porMorador.length})
              </summary>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[38rem] text-left text-sm">
                  <thead>
                    <tr className="border-b border-borda text-suave">
                      <th className="py-1.5 pr-3 font-medium">Cidade</th>
                      <th className="py-1.5 pr-3 text-right font-medium">CRAS</th>
                      <th className="py-1.5 pr-3 text-right font-medium">CRAS por 100 mil</th>
                      <th className="py-1.5 pr-3 text-right font-medium">CRAS com equipe mínima</th>
                      <th className="py-1.5 pr-3 text-right font-medium">CREAS</th>
                      <th className="py-1.5 text-right font-medium">Centro POP</th>
                    </tr>
                  </thead>
                  <tbody>
                    {porMorador.map((m) => (
                      <tr key={m.codigo} className="border-b border-borda">
                        <td className="py-1.5 pr-3">{m.nome}</td>
                        <td className="py-1.5 pr-3 text-right tabular-nums">
                          {numero(m.contagem.cras ?? 0)}
                          {m.ref && (m.contagem.cras ?? 0) < m.ref.cras && (
                            <span className="text-amber-900" title={`Referência para o porte: ${m.ref.cras}`}>
                              {" "}
                              ↓
                            </span>
                          )}
                        </td>
                        <td className="py-1.5 pr-3 text-right tabular-nums">{numero(m.por_100mil?.cras ?? 0, 1)}</td>
                        <td className="py-1.5 pr-3 text-right tabular-nums">
                          {m.equipe_minima?.cras ? `${m.equipe_minima.cras[0]} de ${m.equipe_minima.cras[1]}` : "–"}
                        </td>
                        <td className="py-1.5 pr-3 text-right tabular-nums">{numero(m.contagem.creas ?? 0)}</td>
                        <td className="py-1.5 text-right tabular-nums">{numero(m.contagem.centro_pop ?? 0)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="mt-2 text-sm text-suave">↓ abaixo do número de CRAS de referência para o porte da cidade.</p>
              </div>
            </details>
          )}

          {cidade?.codigo === codigo && unidades.length > 0 && municipio && (
            <div className="mt-5 print:hidden">
              <BotaoBaixar<UnidadeSuas>
                arquivo={["assistencia social", municipio.nome]}
                linhas={unidades}
                fonte={`MDS, Censo SUAS ${resumo.ano} (baixado em ${dataBR(resumo.baixado_em)})`}
                colunas={[
                  { titulo: "Unidade", valor: (u) => u.nome },
                  { titulo: "Tipo", valor: (u) => TIPOS_SUAS.find((c) => c.chave === u.tipo)?.botao ?? u.tipo },
                  { titulo: "Endereço", valor: (u) => u.endereco },
                  { titulo: "Bairro", valor: (u) => u.bairro },
                  { titulo: "Referência", valor: (u) => u.referencia },
                  { titulo: "CEP", valor: (u) => u.cep },
                  { titulo: "Telefone", valor: (u) => u.telefone },
                  { titulo: "E-mail", valor: (u) => u.email },
                  { titulo: "Horário", valor: (u) => u.horario },
                  { titulo: "Diz oferecer", valor: (u) => oferece(u).join("; ") },
                  { titulo: "Capacidade (famílias referenciadas)", valor: (u) => u.familias ?? null },
                  { titulo: "Equipe (pessoas)", valor: (u) => u.equipe?.pessoas ?? null },
                  { titulo: "Nível superior", valor: (u) => u.equipe?.superior ?? null },
                  { titulo: "Assistentes sociais", valor: (u) => u.equipe?.assistentes_sociais ?? null },
                  { titulo: "Psicólogas(os)", valor: (u) => u.equipe?.psicologos ?? null },
                  { titulo: "Advogadas(os)", valor: (u) => u.equipe?.advogados ?? null },
                  { titulo: "Coordenação", valor: (u) => (u.equipe ? (u.equipe.coordenador ? "sim" : "não") : null) },
                  {
                    titulo: "Equipe mínima (NOB-RH/SUAS)",
                    valor: (u) => (u.equipe ? (u.equipe.minima ? "sim" : `não (falta: ${faltaEquipe(u.equipe)})`) : null),
                  },
                  { titulo: "Latitude", valor: (u) => u.lat },
                  { titulo: "Longitude", valor: (u) => u.lon },
                ]}
              />
            </div>
          )}
        </section>
      )}

      <section aria-labelledby="por-estado-suas" className="rounded-2xl border border-borda bg-white p-6 sm:p-8">
        <h2 id="por-estado-suas" className="text-2xl font-semibold">
          No Brasil: {numero(br.cras)} CRAS, {numero(br.creas)} CREAS e {numero(br.centro_pop)} Centros POP
        </h2>
        <details className="mt-3">
          <summary className="cursor-pointer text-left font-medium text-marca-700">Ver por estado</summary>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[32rem] text-left text-sm">
              <thead>
                <tr className="border-b border-borda text-suave">
                  <th className="py-1.5 pr-3 font-medium">Estado</th>
                  <th className="py-1.5 pr-3 text-right font-medium">CRAS</th>
                  <th className="py-1.5 pr-3 text-right font-medium">por 100 mil</th>
                  <th className="py-1.5 pr-3 text-right font-medium">CREAS</th>
                  <th className="py-1.5 pr-3 text-right font-medium">por 100 mil</th>
                  <th className="py-1.5 text-right font-medium">Centro POP</th>
                </tr>
              </thead>
              <tbody>
                {ESTADOS.filter(([s]) => resumo.ufs[s]).map(([s, nome]) => {
                  const e = resumo.ufs[s];
                  return (
                    <tr key={s} className={`border-b border-borda ${s === uf ? "bg-marca-50 font-semibold" : ""}`}>
                      <td className="py-1.5 pr-3">{nome}</td>
                      <td className="py-1.5 pr-3 text-right tabular-nums">{numero(e.cras)}</td>
                      <td className="py-1.5 pr-3 text-right tabular-nums">{numero(e.por_100mil?.cras ?? 0, 1)}</td>
                      <td className="py-1.5 pr-3 text-right tabular-nums">{numero(e.creas)}</td>
                      <td className="py-1.5 pr-3 text-right tabular-nums">{numero(e.por_100mil?.creas ?? 0, 1)}</td>
                      <td className="py-1.5 text-right tabular-nums">{numero(e.centro_pop)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </details>
      </section>
    </div>
  );
}
