"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeftRight } from "lucide-react";
import type { Indicador, PerfilCidade } from "@/lib/cidades";
import { numero } from "@/lib/formato";
import { BuscaCidade } from "@/components/cidade/BuscaCidade";

const valido = (s: string | null) => (s && /^[a-z]{2}\/[a-z0-9-]+$/.test(s) ? s : null);
/** "/cidade/ro/porto-velho/" -> "ro/porto-velho" */
const local = (caminho: string) => caminho.split("/").filter(Boolean).slice(1).join("/");

function usePerfil(cidade: string | null) {
  const [estado, setEstado] = useState<{ cidade: string; perfil: PerfilCidade | null; erro: boolean } | null>(null);
  useEffect(() => {
    if (!cidade) return;
    let vivo = true;
    fetch(`/cidade/${cidade}/dados.json`)
      .then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.json() as Promise<PerfilCidade>;
      })
      .then((perfil) => vivo && setEstado({ cidade, perfil, erro: false }))
      .catch(() => vivo && setEstado({ cidade, perfil: null, erro: true }));
    return () => {
      vivo = false;
    };
  }, [cidade]);
  return cidade && estado?.cidade === cidade ? estado : null;
}

/** Itens por chave de comparação (o primeiro rio de cada cidade vira "rio"). */
function porChave(p: PerfilCidade | null) {
  const m = new Map<string, Indicador>();
  for (const s of p?.secoes ?? [])
    for (const i of s.itens) {
      const k = i.id.startsWith("rio-") ? "rio" : i.id;
      if (!m.has(k)) m.set(k, i);
    }
  return m;
}

function Celula({ i, comTitulo = false }: { i: Indicador | undefined; comTitulo?: boolean }) {
  if (!i) return <p className="text-2xl font-bold text-suave">—</p>;
  return (
    <div className="min-w-0">
      {comTitulo && <p className="text-left text-sm font-semibold">{i.titulo}</p>}
      <p className="text-2xl font-bold tabular-nums text-marca-800 sm:text-3xl">{i.valor}</p>
      {i.detalhe && <p className="mt-1 whitespace-pre-line text-left text-sm text-suave sm:text-base">{i.detalhe}</p>}
    </div>
  );
}

export function CompararCidades() {
  const busca = useSearchParams();
  const router = useRouter();
  const rota = usePathname();
  const a = valido(busca.get("a"));
  const b = valido(busca.get("b"));
  const pa = usePerfil(a);
  const pb = usePerfil(b);

  // monta o endereço à mão para a barra ficar legível (?a=ro/porto-velho, sem %2F)
  const ir = (na: string | null, nb: string | null) => {
    const q = [na && `a=${na}`, nb && `b=${nb}`].filter(Boolean).join("&");
    router.replace(q ? `${rota}?${q}` : rota, { scroll: false });
  };
  const escolher = (qual: "a" | "b", caminho: string) =>
    qual === "a" ? ir(local(caminho), b) : ir(a, local(caminho));
  const trocar = () => ir(b, a);

  const linhas = useMemo(() => {
    const ma = porChave(pa?.perfil ?? null);
    const mb = porChave(pb?.perfil ?? null);
    // seções na ordem da página da cidade, com os temas das duas cidades
    const secoes = new Map<string, { titulo: string; chaves: string[] }>();
    for (const p of [pa?.perfil, pb?.perfil])
      for (const s of p?.secoes ?? []) {
        const sec = secoes.get(s.id) ?? { titulo: s.titulo, chaves: [] };
        for (const i of s.itens) {
          const k = i.id.startsWith("rio-") ? "rio" : i.id;
          if (!sec.chaves.includes(k)) sec.chaves.push(k);
        }
        secoes.set(s.id, sec);
      }
    return [...secoes.entries()].map(([id, s]) => ({
      id,
      titulo: s.titulo,
      itens: s.chaves.map((k) => ({ k, a: ma.get(k), b: mb.get(k) })),
    }));
  }, [pa, pb]);

  const nomes = [pa?.perfil, pb?.perfil];
  const carregando = (a && !pa) || (b && !pb);

  return (
    <>
      <div className="grid gap-3 rounded-2xl border border-borda bg-white p-5 md:grid-cols-[1fr_auto_1fr] md:items-center">
        <BuscaCidade
          key={`a-${a}-${pa?.perfil?.nome ?? ""}`}
          titulo="Cidade 1"
          compacta
          inicial={pa?.perfil?.nome ?? ""}
          aoEscolher={(c) => escolher("a", c)}
        />
        <button
          type="button"
          onClick={trocar}
          disabled={!a && !b}
          aria-label="Trocar as cidades de lugar"
          className="justify-self-center rounded-lg border border-borda p-2 text-marca-700 hover:bg-marca-50 disabled:opacity-40"
        >
          <ArrowLeftRight size={20} aria-hidden="true" />
        </button>
        <BuscaCidade
          key={`b-${b}-${pb?.perfil?.nome ?? ""}`}
          titulo="Cidade 2"
          compacta
          inicial={pb?.perfil?.nome ?? ""}
          aoEscolher={(c) => escolher("b", c)}
        />
      </div>

      {(pa?.erro || pb?.erro) && (
        <p className="mt-4 rounded-2xl border border-borda bg-white p-5 text-base">
          Não achamos uma das cidades do endereço. Escolha de novo nos campos acima.
        </p>
      )}
      {!a || !b ? (
        <p className="mt-6 rounded-2xl border border-borda bg-white p-6 text-lg text-suave">
          {a || b ? "Agora escolha a outra cidade." : "Escolha duas cidades para comparar."}
        </p>
      ) : carregando ? (
        <p className="mt-6 p-2 text-suave">Carregando…</p>
      ) : (
        <div className="mt-6 space-y-6">
          {/* cabeçalho com as duas cidades, fixo no topo ao rolar */}
          <div className="sticky top-0 z-10 grid grid-cols-2 gap-4 rounded-2xl border border-borda bg-white px-5 py-3 shadow-sm">
            {nomes.map((p, i) =>
              p ? (
                <div key={i} className="min-w-0">
                  <a href={p.caminho} className="text-lg font-bold text-marca-700 hover:underline sm:text-xl">
                    {p.nome} <span className="font-semibold text-suave">({p.uf})</span>
                  </a>
                  {p.pop != null && <p className="text-sm text-suave">{numero(p.pop)} moradores</p>}
                </div>
              ) : (
                <div key={i} />
              ),
            )}
          </div>
          {linhas.map((s) => (
            <section key={s.id} className="rounded-2xl border border-borda bg-white p-5 sm:p-7">
              <h2 className="text-2xl font-semibold">{s.titulo}</h2>
              <dl className="mt-3 divide-y divide-borda">
                {s.itens.map(({ k, a: ia, b: ib }) => {
                  const ref = ia ?? ib!;
                  return (
                    <div key={k} className="py-4">
                      <dt className="text-left text-base text-suave">
                        {k === "rio" ? "Nível do rio principal" : ref.titulo}{" "}
                        <Link href={ref.href} className="whitespace-nowrap text-sm font-semibold text-marca-700 hover:underline">
                          {ref.tema} →
                        </Link>
                      </dt>
                      <dd className="mt-2 grid grid-cols-2 gap-4">
                        <Celula i={ia} comTitulo={k === "rio"} />
                        <Celula i={ib} comTitulo={k === "rio"} />
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
