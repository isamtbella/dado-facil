"use client";

import { useEffect, useMemo, useState } from "react";
import { MapPin, Phone, Search } from "lucide-react";
import { BotaoBaixar } from "@/components/BotaoBaixar";
import type {
  CategoriaUbs,
  CidadeUbs,
  ResumoUbs,
  UbsUf,
  Unidade,
} from "@/lib/dados";
import { useUfPreferida } from "@/lib/estado";
import { CAPITAIS, ESTADOS } from "@/lib/estados";
import { dataBR, numero } from "@/lib/formato";

const NOMES_UF = Object.fromEntries(ESTADOS);

/** Cada categoria: nome curto (botão), título da lista e como chegar. */
const CATEGORIAS: {
  chave: CategoriaUbs;
  botao: string;
  titulo: string;
  acesso: string;
  aviso?: boolean;
}[] = [
  {
    chave: "posto",
    botao: "Posto de saúde / UBS",
    titulo: "Postos de saúde e UBS",
    acesso:
      "Porta de entrada do SUS: consultas, vacinas, pré-natal, curativos e remédios. É só chegar, de preferência na unidade do seu bairro.",
  },
  {
    chave: "urgencia",
    botao: "Urgência (UPA)",
    titulo: "Urgência: UPA e pronto-socorro",
    acesso:
      "Para urgência e emergência, em geral 24 horas, sem encaminhamento. Em risco de vida, ligue 192 (SAMU).",
  },
  {
    chave: "hospital",
    botao: "Hospitais",
    titulo: "Hospitais que atendem pelo SUS",
    acesso:
      "Internação, cirurgia e parto. Em geral se chega pela urgência ou com encaminhamento. Alguns têm pronto-socorro.",
    aviso: true,
  },
  {
    chave: "caps",
    botao: "Saúde mental (CAPS)",
    titulo: "Centros de Atenção Psicossocial (CAPS)",
    acesso:
      "Atendimento em saúde mental, álcool e outras drogas. Muitos recebem sem encaminhamento: ligue para confirmar.",
  },
  {
    chave: "especializado",
    botao: "Especialistas e exames",
    titulo: "Especialistas e exames pelo SUS",
    acesso:
      "Policlínicas, centros de especialidades, reabilitação, práticas integrativas e exames. Em geral, com encaminhamento da UBS.",
    aviso: true,
  },
  {
    chave: "sangue",
    botao: "Doar sangue",
    titulo: "Hemocentros",
    acesso:
      "Onde doar sangue. Leve documento com foto e confira os horários antes de ir.",
  },
  {
    chave: "vigilancia",
    botao: "Vigilância em saúde",
    titulo: "Vigilância em saúde, zoonoses e endemias",
    acesso:
      "Não fazem consulta. São quem procurar para denunciar foco do mosquito da dengue, mordida de animal ou caso suspeito de doença.",
  },
];

const normalizar = (t: string) =>
  t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

function linkMapa(u: Unidade, cidade: string, uf: string) {
  // Com coordenadas do CNES, o ponto é exato; sem elas, busca pelo endereço
  const q =
    u.lat != null && u.lon != null
      ? `${u.lat},${u.lon}`
      : [u.nome, u.endereco, u.bairro, `${cidade} - ${uf}`, u.cep]
          .filter(Boolean)
          .join(", ");
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}

function Cartao({ u, cidade, uf }: { u: Unidade; cidade: string; uf: string }) {
  return (
    <li className="rounded-xl border border-borda p-4">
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
      </div>
    </li>
  );
}

export function PainelUbs({ resumo }: { resumo: ResumoUbs }) {
  const [uf, setUf] = useState("");
  const [estado, setEstado] = useState<UbsUf | null>(null);
  const [codigo, setCodigo] = useState("");
  const [cidade, setCidade] = useState<CidadeUbs | null>(null);
  const [categoria, setCategoria] = useState<CategoriaUbs>("posto");
  const [busca, setBusca] = useState("");
  const salvar = useUfPreferida((u) => {
    if (resumo.ufs[u]) setUf(u);
  });

  // Estado: só a lista de cidades e as contagens
  useEffect(() => {
    if (!uf) return;
    let ativo = true;
    fetch(`/dados/ubs/uf/${uf}.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: UbsUf | null) => {
        if (!ativo || !d) return;
        setEstado(d);
        setCodigo(CAPITAIS[uf] ?? d.municipios[0]?.codigo ?? "");
        setBusca("");
      })
      .catch(() => {});
    return () => {
      ativo = false;
    };
  }, [uf]);

  // Cidade: as unidades (arquivo próprio, para o celular baixar pouco)
  useEffect(() => {
    if (!codigo) return;
    let ativo = true;
    fetch(`/dados/ubs/m/${codigo}.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: CidadeUbs | null) => {
        if (ativo)
          setCidade(
            d ?? { codigo, nome: "", uf, baixado_em: "", unidades: [] },
          );
      })
      .catch(() => {});
    return () => {
      ativo = false;
    };
  }, [codigo, uf]);

  const municipios = useMemo(
    () => (uf && estado?.uf === uf ? estado.municipios : []),
    [uf, estado],
  );
  const municipio = municipios.find((m) => m.codigo === codigo);
  const unidades = useMemo(
    () => (cidade?.codigo === codigo ? cidade.unidades : []),
    [cidade, codigo],
  );
  const daCategoria = unidades.filter((u) => u.categoria === categoria);
  const lista = useMemo(() => {
    const termo = normalizar(busca.trim());
    return termo
      ? daCategoria.filter((u) =>
          normalizar(`${u.nome} ${u.endereco} ${u.bairro}`).includes(termo),
        )
      : daCategoria;
  }, [daCategoria, busca]);
  const atual = CATEGORIAS.find((c) => c.chave === categoria)!;
  const semPosto = municipios.filter((m) => !m.contagem.posto);
  const est = uf ? resumo.ufs[uf] : null;

  return (
    <div className="space-y-6">
      <section
        aria-labelledby="busca-ubs"
        className="rounded-2xl border border-borda bg-white p-6 sm:p-8"
      >
        <h2 id="busca-ubs" className="text-2xl font-semibold">
          Ache uma unidade de saúde
        </h2>
        <div className="mt-4 flex flex-wrap gap-4">
          <div className="w-full min-w-0 sm:w-auto">
            <label
              htmlFor="uf-ubs"
              className="block text-sm font-medium text-suave"
            >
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
              <label
                htmlFor="cidade-ubs"
                className="block text-sm font-medium text-suave"
              >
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
                    {m.nome}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {municipio && (
          <>
            <div
              className="mt-5 flex flex-wrap gap-2"
              role="group"
              aria-label="Tipo de unidade"
            >
              {CATEGORIAS.map((c) => {
                const n = municipio.contagem[c.chave] ?? 0;
                return (
                  <button
                    key={c.chave}
                    type="button"
                    onClick={() => {
                      setCategoria(c.chave);
                      setBusca("");
                    }}
                    aria-pressed={categoria === c.chave}
                    disabled={!n}
                    className={`rounded-full border px-3.5 py-1.5 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-40 ${
                      categoria === c.chave
                        ? "border-marca-700 bg-marca-700 text-white"
                        : "border-borda bg-white hover:border-marca-600"
                    }`}
                  >
                    {c.botao}{" "}
                    <span className="tabular-nums">({numero(n)})</span>
                  </button>
                );
              })}
            </div>

            <h3 className="mt-6 text-left text-xl font-semibold">
              {atual.titulo} em {municipio.nome}
            </h3>
            <p
              className={`mt-1 text-left text-base ${atual.aviso ? "rounded-md bg-amber-50 px-3 py-2 text-amber-900" : "text-suave"}`}
            >
              {atual.acesso}
            </p>

            {daCategoria.length > 6 && (
              <div className="mt-4 max-w-md">
                <label
                  htmlFor="busca-bairro-ubs"
                  className="block text-sm font-medium text-suave"
                >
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

            {cidade?.codigo === codigo ? (
              daCategoria.length ? (
                <ul className="mt-5 grid gap-3 text-left md:grid-cols-2">
                  {lista.map((u) => (
                    <Cartao
                      key={`${u.nome}-${u.endereco}`}
                      u={u}
                      cidade={municipio.nome}
                      uf={uf}
                    />
                  ))}
                </ul>
              ) : (
                <p className="mt-4 text-left text-base">
                  {municipio.nome} não tem unidade desse tipo no cadastro do
                  CNES.
                </p>
              )
            ) : (
              <p className="mt-4 text-left text-base text-suave">
                Carregando...
              </p>
            )}
            {busca && !lista.length && (
              <p className="mt-4 text-base">
                Nenhuma unidade encontrada com “{busca}”.
              </p>
            )}
          </>
        )}
        <p className="mt-5 text-left text-sm text-suave">
          Fonte: CNES, do Ministério da Saúde, baixado em{" "}
          {dataBR(resumo.baixado_em)}. Horários e serviços mudam: confirme com a
          unidade ou pelo Disque Saúde 136 antes de ir.
        </p>
      </section>

      {est && (
        <section
          aria-labelledby="no-estado"
          className="rounded-2xl border border-borda bg-white p-6 sm:p-8"
        >
          <h2 id="no-estado" className="text-2xl font-semibold">
            Em {NOMES_UF[uf]}
          </h2>
          <ul className="mt-3 grid gap-x-6 gap-y-1 text-base sm:grid-cols-2">
            {CATEGORIAS.map((c) => (
              <li
                key={c.chave}
                className="flex justify-between gap-4 border-b border-borda py-1.5"
              >
                <span>{c.titulo}</span>
                <strong className="tabular-nums">
                  {numero(est.por_categoria?.[c.chave] ?? 0)}
                </strong>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-lg">
            <strong>{numero(est.municipios_com)}</strong> de{" "}
            {numero(est.municipios)} cidades têm pelo menos um posto de saúde no
            cadastro.
          </p>
          {semPosto.length > 0 && (
            <details className="mt-3">
              <summary className="cursor-pointer text-left font-medium text-marca-700">
                Ver as {semPosto.length} cidades sem posto no cadastro
              </summary>
              <p className="mt-3 text-left text-base">
                {semPosto.map((m) => m.nome).join(", ")}.
              </p>
            </details>
          )}
          {cidade?.codigo === codigo && unidades.length > 0 && municipio && (
            <div className="mt-5 print:hidden">
              <BotaoBaixar<Unidade>
                arquivo={["unidades de saude", municipio.nome]}
                linhas={unidades}
                fonte={`Ministério da Saúde, CNES (baixado em ${dataBR(resumo.baixado_em)})`}
                colunas={[
                  { titulo: "Unidade", valor: (u) => u.nome },
                  {
                    titulo: "Categoria",
                    valor: (u) =>
                      CATEGORIAS.find((c) => c.chave === u.categoria)?.titulo ??
                      u.categoria,
                  },
                  { titulo: "Tipo no CNES", valor: (u) => u.tipo },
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
          )}
        </section>
      )}
    </div>
  );
}
