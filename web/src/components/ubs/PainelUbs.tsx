"use client";

import { useEffect, useMemo, useState } from "react";
import { MapPin, Phone, Search } from "lucide-react";
import { BotaoBaixar } from "@/components/BotaoBaixar";
import type { ResumoUbs, UbsUf, Unidade } from "@/lib/dados";
import { useUfPreferida } from "@/lib/estado";
import { ESTADOS } from "@/lib/estados";
import { dataBR, numero } from "@/lib/formato";

const NOMES_UF = Object.fromEntries(ESTADOS);
// Capitais (código IBGE), para abrir o estado já na capital
const CAPITAIS: Record<string, string> = {
  AC: "1200401", AL: "2704302", AM: "1302603", AP: "1600303", BA: "2927408", CE: "2304400", DF: "5300108",
  ES: "3205309", GO: "5208707", MA: "2111300", MG: "3106200", MS: "5002704", MT: "5103403", PA: "1501402",
  PB: "2507507", PE: "2611606", PI: "2211001", PR: "4106902", RJ: "3304557", RN: "2408102", RO: "1100205",
  RR: "1400100", RS: "4314902", SC: "4205407", SE: "2800308", SP: "3550308", TO: "1721000",
}; // prettier-ignore

const normalizar = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

function linkMapa(u: Unidade, cidade: string, uf: string) {
  // Com coordenadas do CNES, o ponto é exato; sem elas, busca pelo endereço
  const q =
    u.lat != null && u.lon != null
      ? `${u.lat},${u.lon}`
      : [u.nome, u.endereco, u.bairro, `${cidade} - ${uf}`, u.cep].filter(Boolean).join(", ");
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}

export function PainelUbs({ resumo }: { resumo: ResumoUbs }) {
  const [uf, setUf] = useState("");
  const [dados, setDados] = useState<UbsUf | null>(null);
  const [codigo, setCodigo] = useState("");
  const [busca, setBusca] = useState("");
  const salvar = useUfPreferida((u) => {
    if (resumo.ufs[u]) setUf(u);
  });

  useEffect(() => {
    if (!uf) return;
    let ativo = true;
    fetch(`/dados/ubs/uf/${uf}.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: UbsUf | null) => {
        if (!ativo || !d) return;
        setDados(d);
        setCodigo(CAPITAIS[uf] ?? d.municipios[0]?.codigo ?? "");
        setBusca("");
      })
      .catch(() => {});
    return () => {
      ativo = false;
    };
  }, [uf]);

  const municipios = useMemo(() => (uf && dados?.uf === uf ? dados.municipios : []), [uf, dados]);
  const cidade = municipios.find((m) => m.codigo === codigo);
  const lista = useMemo(() => {
    const termo = normalizar(busca.trim());
    const us = cidade?.unidades ?? [];
    return termo ? us.filter((u) => normalizar(`${u.nome} ${u.endereco} ${u.bairro}`).includes(termo)) : us;
  }, [cidade, busca]);
  const semUnidade = municipios.filter((m) => !m.unidades.length);
  const est = uf ? resumo.ufs[uf] : null;

  return (
    <div className="space-y-6">
      <section aria-labelledby="busca-ubs" className="rounded-2xl border border-borda bg-white p-6 sm:p-8">
        <h2 id="busca-ubs" className="text-2xl font-semibold">
          Ache um posto de saúde
        </h2>
        <div className="mt-4 flex flex-wrap gap-4">
          <div className="w-full min-w-0 sm:w-auto">
            <label htmlFor="uf-ubs" className="block text-sm font-medium text-suave">
              Estado
            </label>
            <select
              id="uf-ubs"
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
              <label htmlFor="cidade-ubs" className="block text-sm font-medium text-suave">
                Cidade
              </label>
              <select
                id="cidade-ubs"
                value={codigo}
                onChange={(e) => {
                  setCodigo(e.target.value);
                  setBusca("");
                }}
                className="mt-1 w-full max-w-full rounded-lg border border-borda bg-white px-3 py-2 text-lg font-semibold sm:w-auto"
              >
                {municipios.map((m) => (
                  <option key={m.codigo} value={m.codigo}>
                    {m.nome} ({m.unidades.length})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {!uf && (
          <p className="mt-5 text-lg">
            {numero(resumo.total)} postos de saúde e Unidades Básicas de Saúde no país. Escolha o estado para ver os
            endereços.
          </p>
        )}

        {cidade && (
          <>
            <p className="mt-5 text-lg">
              {cidade.unidades.length ? (
                <>
                  <strong>{numero(cidade.unidades.length)}</strong>{" "}
                  {cidade.unidades.length === 1 ? "unidade de atenção primária" : "unidades de atenção primária"} em{" "}
                  {cidade.nome}.
                </>
              ) : (
                <>{cidade.nome} não tem unidade de atenção primária no cadastro do CNES.</>
              )}
            </p>
            {cidade.unidades.length > 6 && (
              <div className="mt-4 max-w-md">
                <label htmlFor="busca-bairro-ubs" className="block text-sm font-medium text-suave">
                  Procure pelo bairro, rua ou nome
                </label>
                <div className="relative mt-1">
                  <Search
                    size={18}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-suave"
                    aria-hidden="true"
                  />
                  <input
                    id="busca-bairro-ubs"
                    type="search"
                    value={busca}
                    onChange={(e) => setBusca(e.target.value)}
                    placeholder="Ex.: Centro"
                    className="w-full rounded-lg border border-borda bg-white py-2 pl-10 pr-3 text-base"
                  />
                </div>
              </div>
            )}
            <ul className="mt-5 grid gap-3 text-left md:grid-cols-2">
              {lista.map((u) => (
                <li key={`${u.nome}-${u.endereco}`} className="rounded-xl border border-borda p-4">
                  <p className="font-semibold">{u.nome}</p>
                  <p className="text-sm text-suave">{u.tipo}</p>
                  <p className="mt-1 text-base">
                    {u.endereco}
                    {u.bairro && <> · {u.bairro}</>}
                    {u.cep && <span className="text-suave"> · CEP {u.cep}</span>}
                  </p>
                  {u.turno && <p className="mt-1 text-sm">{u.turno}</p>}
                  <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
                    <a
                      href={linkMapa(u, cidade.nome, uf)}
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
                  </div>
                </li>
              ))}
            </ul>
            {busca && !lista.length && <p className="mt-4 text-base">Nenhuma unidade encontrada com “{busca}”.</p>}
          </>
        )}
        <p className="mt-5 text-left text-sm text-suave">
          Fonte: CNES, do Ministério da Saúde, baixado em {dataBR(resumo.baixado_em)}. Horários e serviços mudam:
          confirme com a unidade ou pelo Disque Saúde 136 antes de ir.
        </p>
      </section>

      {est && (
        <section aria-labelledby="no-estado" className="rounded-2xl border border-borda bg-white p-6 sm:p-8">
          <h2 id="no-estado" className="text-2xl font-semibold">
            Em {NOMES_UF[uf]}
          </h2>
          <p className="mt-2 text-lg">
            {numero(est.unidades)} unidades de atenção primária. <strong>{numero(est.municipios_com)}</strong> de{" "}
            {numero(est.municipios)} cidades têm pelo menos uma no cadastro.
          </p>
          {semUnidade.length > 0 && (
            <details className="mt-4">
              <summary className="cursor-pointer font-semibold text-marca-700">
                Cidades sem unidade no cadastro ({semUnidade.length})
              </summary>
              <p className="mt-3 text-left text-base">{semUnidade.map((m) => m.nome).join(", ")}.</p>
            </details>
          )}
          <div className="mt-5 print:hidden">
            <BotaoBaixar<Unidade & { cidade: string }>
              arquivo={["postos de saude", NOMES_UF[uf]]}
              linhas={municipios.flatMap((m) => m.unidades.map((u) => ({ ...u, cidade: m.nome })))}
              fonte={`Ministério da Saúde, CNES (baixado em ${dataBR(resumo.baixado_em)})`}
              colunas={[
                { titulo: "Cidade", valor: (u) => u.cidade },
                { titulo: "Unidade", valor: (u) => u.nome },
                { titulo: "Tipo", valor: (u) => u.tipo },
                { titulo: "Endereço", valor: (u) => u.endereco },
                { titulo: "Bairro", valor: (u) => u.bairro },
                { titulo: "CEP", valor: (u) => u.cep },
                { titulo: "Telefone", valor: (u) => u.telefone },
                { titulo: "Turno de atendimento", valor: (u) => u.turno },
                { titulo: "Latitude", valor: (u) => u.lat },
                { titulo: "Longitude", valor: (u) => u.lon },
              ]}
            />
          </div>
        </section>
      )}
    </div>
  );
}
