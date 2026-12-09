"use client";

import { useEffect, useMemo, useState } from "react";
import { MapPin, Search } from "lucide-react";
import { BotaoBaixar } from "@/components/BotaoBaixar";
import type { Farmacia, FarmaciaUf, ResumoFarmacia } from "@/lib/dados";
import { rotuloListaFarmacia } from "@/lib/farmacia";
import { useUfPreferida } from "@/lib/estado";
import { ESTADOS } from "@/lib/estados";
import { numero } from "@/lib/formato";

const NOMES_UF = Object.fromEntries(ESTADOS);
// Capitais (código IBGE), para abrir o estado já na capital
const CAPITAIS: Record<string, string> = {
  AC: "1200401", AL: "2704302", AM: "1302603", AP: "1600303", BA: "2927408", CE: "2304400", DF: "5300108",
  ES: "3205309", GO: "5208707", MA: "2111300", MG: "3106200", MS: "5002704", MT: "5103403", PA: "1501402",
  PB: "2507507", PE: "2611606", PI: "2211001", PR: "4106902", RJ: "3304557", RN: "2408102", RO: "1100205",
  RR: "1400100", RS: "4314902", SC: "4205407", SE: "2800308", SP: "3550308", TO: "1721000",
}; // prettier-ignore

const normalizar = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

function linkMapa(f: Farmacia, cidade: string, uf: string) {
  const q = [f.endereco, f.bairro, `${cidade} - ${uf}`, f.cep].filter(Boolean).join(", ");
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}

export function PainelFarmacia({ resumo }: { resumo: ResumoFarmacia }) {
  const [uf, setUf] = useState("");
  const [dados, setDados] = useState<FarmaciaUf | null>(null);
  const [codigo, setCodigo] = useState("");
  const [busca, setBusca] = useState("");
  const salvar = useUfPreferida((u) => {
    if (resumo.ufs[u]) setUf(u);
  });

  useEffect(() => {
    if (!uf) return;
    let ativo = true;
    fetch(`/dados/farmacia/uf/${uf}.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: FarmaciaUf | null) => {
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
    const fs = cidade?.farmacias ?? [];
    return termo ? fs.filter((f) => normalizar(`${f.nome} ${f.endereco} ${f.bairro}`).includes(termo)) : fs;
  }, [cidade, busca]);
  const semFarmacia = municipios.filter((m) => !m.farmacias.length);
  const est = uf ? resumo.ufs[uf] : null;

  return (
    <div className="space-y-6">
      <section aria-labelledby="busca-farmacia" className="rounded-2xl border border-borda bg-white p-6 sm:p-8">
        <h2 id="busca-farmacia" className="text-2xl font-semibold">
          Ache uma farmácia credenciada
        </h2>
        <div className="mt-4 flex flex-wrap gap-4">
          <div className="w-full min-w-0 sm:w-auto">
            <label htmlFor="uf-farmacia" className="block text-sm font-medium text-suave">
              Estado
            </label>
            <select
              id="uf-farmacia"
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
              <label htmlFor="cidade-farmacia" className="block text-sm font-medium text-suave">
                Cidade
              </label>
              <select
                id="cidade-farmacia"
                value={codigo}
                onChange={(e) => {
                  setCodigo(e.target.value);
                  setBusca("");
                }}
                className="mt-1 w-full max-w-full rounded-lg border border-borda bg-white px-3 py-2 text-lg font-semibold sm:w-auto"
              >
                {municipios.map((m) => (
                  <option key={m.codigo} value={m.codigo}>
                    {m.nome} ({m.farmacias.length})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {!uf && (
          <p className="mt-5 text-lg">
            {numero(resumo.total)} farmácias e drogarias credenciadas no país. Escolha o estado para ver os endereços.
          </p>
        )}

        {cidade && (
          <>
            <p className="mt-5 text-lg">
              {cidade.farmacias.length ? (
                <>
                  <strong>{numero(cidade.farmacias.length)}</strong>{" "}
                  {cidade.farmacias.length === 1 ? "farmácia credenciada" : "farmácias credenciadas"} em {cidade.nome}.
                </>
              ) : (
                <>
                  {cidade.nome} não tem farmácia credenciada na lista do ministério. Os remédios do programa também são
                  entregues nas Unidades Básicas de Saúde (postos de saúde).
                </>
              )}
            </p>
            {cidade.farmacias.length > 6 && (
              <div className="mt-4 max-w-md">
                <label htmlFor="busca-bairro" className="block text-sm font-medium text-suave">
                  Procure pelo bairro, rua ou nome
                </label>
                <div className="relative mt-1">
                  <Search
                    size={18}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-suave"
                    aria-hidden="true"
                  />
                  <input
                    id="busca-bairro"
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
              {lista.map((f) => (
                <li key={`${f.cnpj}-${f.endereco}`} className="rounded-xl border border-borda p-4">
                  <p className="font-semibold">{f.nome}</p>
                  {f.razao && <p className="text-sm text-suave">{f.razao}</p>}
                  <p className="mt-1 text-base">
                    {f.endereco}
                    {f.bairro && <> · {f.bairro}</>}
                    {f.cep && <span className="text-suave"> · CEP {f.cep}</span>}
                  </p>
                  <a
                    href={linkMapa(f, cidade.nome, uf)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2 inline-flex items-center gap-1.5 font-semibold text-marca-700 hover:underline print:hidden"
                  >
                    <MapPin size={18} aria-hidden="true" />
                    Ver no mapa
                  </a>
                </li>
              ))}
            </ul>
            {busca && !lista.length && <p className="mt-4 text-base">Nenhuma farmácia encontrada com “{busca}”.</p>}
          </>
        )}
        <p className="mt-5 text-left text-sm text-suave">
          Fonte: Ministério da Saúde, {rotuloListaFarmacia(resumo)}. Farmácias entram e saem do programa: confirme na
          farmácia ou pelo Disque Saúde 136 antes de ir.
        </p>
      </section>

      {est && (
        <section aria-labelledby="no-estado" className="rounded-2xl border border-borda bg-white p-6 sm:p-8">
          <h2 id="no-estado" className="text-2xl font-semibold">
            Em {NOMES_UF[uf]}
          </h2>
          <p className="mt-2 text-lg">
            {numero(est.farmacias)} farmácias credenciadas. <strong>{numero(est.municipios_com)}</strong> de{" "}
            {numero(est.municipios)} cidades têm pelo menos uma.
          </p>
          {semFarmacia.length > 0 && (
            <details className="mt-4">
              <summary className="cursor-pointer font-semibold text-marca-700">
                Cidades sem farmácia credenciada ({semFarmacia.length})
              </summary>
              <p className="mt-3 text-left text-base">{semFarmacia.map((m) => m.nome).join(", ")}.</p>
            </details>
          )}
          <div className="mt-5 print:hidden">
            <BotaoBaixar<Farmacia & { cidade: string }>
              arquivo={["farmacia popular", NOMES_UF[uf]]}
              linhas={municipios.flatMap((m) => m.farmacias.map((f) => ({ ...f, cidade: m.nome })))}
              fonte={`Ministério da Saúde, farmácias participantes do Programa Farmácia Popular (${rotuloListaFarmacia(resumo)})`}
              colunas={[
                { titulo: "Cidade", valor: (f) => f.cidade },
                { titulo: "Farmácia", valor: (f) => f.nome },
                { titulo: "Razão social", valor: (f) => f.razao ?? f.nome },
                { titulo: "Endereço", valor: (f) => f.endereco },
                { titulo: "Bairro", valor: (f) => f.bairro },
                { titulo: "CEP", valor: (f) => f.cep },
                { titulo: "CNPJ", valor: (f) => f.cnpj },
              ]}
            />
          </div>
        </section>
      )}
    </div>
  );
}
