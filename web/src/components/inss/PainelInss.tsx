"use client";

import { useEffect, useMemo, useState } from "react";
import { BotaoBaixar } from "@/components/BotaoBaixar";
import type { InssUf, LinhaInss, ResumoInss } from "@/lib/dados";
import { useUfPreferida } from "@/lib/estado";
import { ESTADOS } from "@/lib/estados";
import { numero } from "@/lib/formato";

const NOMES_UF = Object.fromEntries(ESTADOS);
const BRASIL = "BR";
const ESTADO = "";
const MESES = "janeiro fevereiro março abril maio junho julho agosto setembro outubro novembro dezembro".split(" ");
const mesLongo = (m: string) => `${MESES[Number(m.slice(5, 7)) - 1]} de ${m.slice(0, 4)}`;

function reais(v: number | null | undefined) {
  if (v == null) return "–";
  const a = Math.abs(v);
  if (a >= 1e9) return `R$ ${numero(v / 1e9, 1)} ${a < 2e9 ? "bilhão" : "bilhões"}`;
  if (a >= 1e6) return `R$ ${numero(v / 1e6, 1)} ${a < 2e6 ? "milhão" : "milhões"}`;
  return `R$ ${numero(v, a >= 1e4 ? 0 : 2)}`;
}

function Cartao({ rotulo, valor, detalhe }: { rotulo: string; valor: string; detalhe?: string | null }) {
  return (
    <div className="min-w-0 rounded-xl border border-borda p-4">
      <p className="text-sm text-suave">{rotulo}</p>
      <p className="mt-1 text-left text-3xl font-bold tabular-nums text-marca-800">{valor}</p>
      {detalhe && <p className="mt-1 text-sm text-suave">{detalhe}</p>}
    </div>
  );
}

function Grupos({ l }: { l: LinhaInss }) {
  const max = Math.max(...l.grupos.map((g) => g[1]), 1);
  return (
    <div className="mt-8">
      <h3 className="text-xl font-semibold">Por tipo de benefício</h3>
      <ul className="mt-3 space-y-3">
        {[...l.grupos]
          .sort((a, b) => b[1] - a[1])
          .map(([nome, q, v]) => (
            <li key={nome}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <span className="font-semibold">{nome}</span>
                <span className="text-left text-base tabular-nums text-suave">
                  {numero(q)} · {reais(v)} no mês
                </span>
              </div>
              <div className="mt-1 h-2.5 rounded-full bg-marca-50" aria-hidden="true">
                <div className="h-2.5 rounded-full bg-marca-600" style={{ width: `${(100 * q) / max}%` }} />
              </div>
            </li>
          ))}
      </ul>
    </div>
  );
}

export function PainelInss({ resumo }: { resumo: ResumoInss }) {
  const ufs = ESTADOS.filter(([s]) => resumo.ufs[s]);
  const [uf, setUf] = useState(resumo.ufs.RO ? "RO" : BRASIL);
  const [dados, setDados] = useState<InssUf | null>(null);
  const [codigo, setCodigo] = useState(ESTADO);
  const salvar = useUfPreferida((u) => {
    if (u && resumo.ufs[u]) setUf(u);
  });

  useEffect(() => {
    if (uf === BRASIL) return;
    let ativo = true;
    fetch(`/dados/inss/uf/${uf}.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: InssUf | null) => {
        if (ativo && d) setDados(d);
      })
      .catch(() => {});
    return () => {
      ativo = false;
    };
  }, [uf]);

  const municipios = useMemo(() => (dados && dados.uf === uf ? dados.municipios : []), [dados, uf]);
  const m = municipios.find((x) => x.codigo === codigo);
  const nomeUf = uf === BRASIL ? "Brasil" : (NOMES_UF[uf] ?? uf);
  const l = m ?? (uf === BRASIL ? resumo.brasil : resumo.ufs[uf]);
  if (!l) return null;
  const br = resumo.brasil;
  const comparar = l !== br;

  return (
    <section aria-labelledby="inss" className="rounded-2xl border border-borda bg-white p-6 sm:p-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h2 id="inss" className="text-2xl font-semibold">
          {m ? `Em ${m.nome}` : uf === BRASIL ? "No Brasil" : `Em ${nomeUf}`}
        </h2>
        <div className="flex w-full flex-wrap gap-3 sm:w-auto">
          <label className="flex w-full flex-col text-sm font-medium text-suave sm:w-auto">
            Estado
            <select
              value={uf}
              onChange={(e) => {
                setUf(e.target.value);
                setCodigo(ESTADO);
                if (e.target.value !== BRASIL) salvar(e.target.value);
              }}
              className="mt-1 w-full rounded-lg border border-borda bg-white px-3 py-2 text-base text-texto sm:w-auto"
            >
              <option value={BRASIL}>Brasil</option>
              {ufs.map(([s, n]) => (
                <option key={s} value={s}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          {uf !== BRASIL && municipios.length > 0 && (
            <label className="flex w-full flex-col text-sm font-medium text-suave sm:w-auto">
              Município
              <select
                value={codigo}
                onChange={(e) => setCodigo(e.target.value)}
                className="mt-1 w-full rounded-lg border border-borda bg-white px-3 py-2 text-base text-texto sm:w-auto"
              >
                <option value={ESTADO}>Todo o estado</option>
                {municipios.map((x) => (
                  <option key={x.codigo} value={x.codigo}>
                    {x.nome}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      </div>
      <p className="mt-2 max-w-3xl text-sm text-suave">
        Benefícios pagos em {mesLongo(resumo.mes)}, contados pelo município{" "}
        {resumo.base === "residencia" ? "onde a pessoa mora" : "da agência que paga"}.
      </p>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Cartao
          rotulo="Benefícios pagos no mês"
          valor={numero(l.beneficios)}
          detalhe={
            l.por100 != null
              ? `${numero(l.por100, 1)} por 100 moradores${comparar && br.por100 != null ? ` (Brasil: ${numero(br.por100, 1)})` : ""}`
              : null
          }
        />
        <Cartao
          rotulo="Valor pago no mês"
          valor={reais(l.valor)}
          detalhe={l.valor_por_morador != null ? `${reais(l.valor_por_morador)} por morador` : null}
        />
        <Cartao
          rotulo="Aposentadorias"
          valor={numero(l.aposentadorias)}
          detalhe={l.beneficios ? `${numero((100 * l.aposentadorias) / l.beneficios, 0)}% dos benefícios` : null}
        />
        <Cartao
          rotulo="Valor médio do benefício"
          valor={reais(l.medio)}
          detalhe={comparar ? `Brasil: ${reais(br.medio)}` : null}
        />
      </div>

      <Grupos l={l} />

      {uf !== BRASIL && municipios.length > 0 && (
        <div className="mt-6">
          <BotaoBaixar<LinhaInss>
            arquivo={["inss beneficios", nomeUf]}
            linhas={municipios}
            fonte={`${resumo.fonte}, ${mesLongo(resumo.mes)}`}
            colunas={[
              { titulo: "Município", valor: (x) => x.nome ?? "" },
              { titulo: "Benefícios pagos no mês", valor: (x) => x.beneficios },
              { titulo: "Valor pago no mês (R$)", valor: (x) => x.valor },
              { titulo: "Benefícios por 100 moradores", valor: (x) => x.por100 },
              { titulo: "Valor por morador (R$)", valor: (x) => x.valor_por_morador },
              { titulo: "Valor médio (R$)", valor: (x) => x.medio },
              { titulo: "Aposentadorias", valor: (x) => x.aposentadorias },
              { titulo: "BPC (idoso e pessoa com deficiência)", valor: (x) => x.bpc },
            ]}
          />
        </div>
      )}
    </section>
  );
}
