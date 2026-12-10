"use client";

import { useEffect, useMemo, useState } from "react";
import { MapPin, Phone, Search } from "lucide-react";
import { BotaoBaixar } from "@/components/BotaoBaixar";
import type { MunicipioUbs, ResumoUbs, UbsUf, Unidade } from "@/lib/dados";
import { useUfPreferida } from "@/lib/estado";
import { CAPITAIS, ESTADOS } from "@/lib/estados";
import { dataBR, numero } from "@/lib/formato";

const NOMES_UF = Object.fromEntries(ESTADOS);

const normalizar = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

function linkMapa(u: Unidade, cidade: string, uf: string) {
  // Com coordenadas do CNES, o ponto é exato; sem elas, busca pelo endereço
  const q =
    u.lat != null && u.lon != null
      ? `${u.lat},${u.lon}`
      : [u.nome, u.endereco, u.bairro, `${cidade} - ${uf}`, u.cep].filter(Boolean).join(", ");
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}

function Cartao({ u, cidadeNome, uf }: { u: Unidade; cidadeNome: string; uf: string }) {
  return (
                <li className="rounded-xl border border-borda p-4">
                  <p className="font-semibold">{u.nome}</p>
                  <p className="text-sm text-suave">{u.especializado ? "Serviço especializado" : u.tipo}</p>
                  {u.especializado && (
                    <p className="mt-1 inline-block rounded-md bg-amber-50 px-2 py-0.5 text-sm text-amber-900">
                      Em geral atende com encaminhamento da UBS. Ligue antes.
                    </p>
                  )}
                  <p className="mt-1 text-base">
                    {u.endereco}
                    {u.bairro && <> · {u.bairro}</>}
                    {u.cep && <span className="text-suave"> · CEP {u.cep}</span>}
                  </p>
                  {u.turno && <p className="mt-1 text-sm">{u.turno}</p>}
                  <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
                    <a
                      href={linkMapa(u, cidadeNome, uf)}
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
  );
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
  const abertas = lista.filter((u) => !u.especializado);
  const especializados = lista.filter((u) => u.especializado);
  const nAbertas = (m: MunicipioUbs) => m.unidades.filter((u) => !u.especializado).length;
  const semUnidade = municipios.filter((m) => !nAbertas(m));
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
                    {m.nome} ({nAbertas(m)})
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
              {nAbertas(cidade) ? (
                <>
                  <strong>{numero(nAbertas(cidade))}</strong>{" "}
                  {nAbertas(cidade) === 1 ? "unidade de saúde de porta aberta" : "unidades de saúde de porta aberta"}{" "}
                  em {cidade.nome}
                  {cidade.unidades.length > nAbertas(cidade) &&
                    `, e ${numero(cidade.unidades.length - nAbertas(cidade))} ${
                      cidade.unidades.length - nAbertas(cidade) === 1 ? "serviço especializado" : "serviços especializados"
                    }`}
                  .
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
              {abertas.map((u) => (
                <Cartao key={`${u.nome}-${u.endereco}`} u={u} cidadeNome={cidade.nome} uf={uf} />
              ))}
            </ul>
            {especializados.length > 0 && (
              <>
                <h3 className="mt-8 text-left text-xl font-semibold">Serviços especializados em {cidade.nome}</h3>
                <p className="mt-1 text-left text-base text-suave">
                  Estão no cadastro como atenção primária, mas são serviços especializados (como práticas integrativas,
                  reabilitação ou centro de especialidades). Em geral, o atendimento começa com um encaminhamento da UBS.
                </p>
                <ul className="mt-4 grid gap-3 text-left md:grid-cols-2">
                  {especializados.map((u) => (
                    <Cartao key={`${u.nome}-${u.endereco}`} u={u} cidadeNome={cidade.nome} uf={uf} />
                  ))}
                </ul>
              </>
            )}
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
            {numero(est.unidades)} unidades de saúde de porta aberta
            {est.especializados ? ` e ${numero(est.especializados)} serviços especializados` : ""}.{" "}
            <strong>{numero(est.municipios_com)}</strong> de{" "}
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
                {
                  titulo: "Acesso",
                  valor: (u) => (u.especializado ? "Serviço especializado (em geral com encaminhamento)" : "Porta aberta"),
                },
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
