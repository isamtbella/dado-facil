"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";
import { lerUf } from "@/lib/estado";

// [nome, UF, caminho, moradores]
type Item = [string, string, string, number | null];

const normalizar = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

let promessa: Promise<Item[]> | null = null;
const carregar = () => {
  promessa ??= fetch("/cidade/indice.json")
    .then((r) => r.json() as Promise<Item[]>)
    .catch(() => {
      promessa = null;
      return [];
    });
  return promessa;
};

/**
 * Campo "Sua cidade": acha qualquer um dos 5.570 municípios pelo nome e abre a página dele.
 * Com `aoEscolher`, em vez de abrir a página, avisa quem usa o campo (comparar cidades).
 */
export function BuscaCidade({
  titulo = "Sua cidade",
  compacta = false,
  inicial = "",
  aoEscolher,
}: {
  titulo?: string;
  compacta?: boolean;
  inicial?: string;
  aoEscolher?: (caminho: string) => void;
}) {
  const id = useId();
  const [lista, setLista] = useState<Item[] | null>(null);
  const [texto, setTexto] = useState(inicial);
  const [aberta, setAberta] = useState(false);
  const [ativo, setAtivo] = useState(0);
  const [ufPreferida, setUfPreferida] = useState<string | null>(null);
  const caixa = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setUfPreferida(lerUf());
  }, []);

  const achadas = useMemo(() => {
    const q = normalizar(texto);
    if (!lista || q.length < 2) return [];
    const r = lista
      .map((it) => {
        const n = normalizar(it[0]);
        const nota = n === q ? 0 : n.startsWith(q) ? 1 : n.includes(` ${q}`) ? 2 : n.includes(q) ? 3 : 9;
        return { it, nota };
      })
      .filter((x) => x.nota < 9);
    // primeiro o nome mais parecido, depois o estado salvo, depois as cidades maiores
    r.sort(
      (a, b) =>
        a.nota - b.nota ||
        Number(b.it[1] === ufPreferida) - Number(a.it[1] === ufPreferida) ||
        (b.it[3] ?? 0) - (a.it[3] ?? 0),
    );
    return r.slice(0, 8).map((x) => x.it);
  }, [lista, texto, ufPreferida]);

  useEffect(() => {
    if (!aberta) return;
    const fora = (e: MouseEvent) => {
      if (caixa.current && !caixa.current.contains(e.target as Node)) setAberta(false);
    };
    document.addEventListener("mousedown", fora);
    return () => document.removeEventListener("mousedown", fora);
  }, [aberta]);

  const ir = (it: Item) => {
    setAberta(false);
    setTexto(it[0]);
    if (aoEscolher) aoEscolher(it[2]);
    // carregamento completo: nem toda cidade tem página pronta (as menores abrem por /cidade/ver/)
    else window.location.assign(it[2]);
  };

  const preparar = () => {
    if (!lista) carregar().then(setLista);
  };

  return (
    <div
      ref={caixa}
      className={`relative flex flex-wrap items-center gap-x-4 gap-y-2 ${compacta ? "" : "rounded-2xl border border-borda bg-white px-5 py-4"} print:hidden`}
    >
      <Search size={22} className="text-marca-700" aria-hidden="true" />
      <label htmlFor={`${id}-campo`} className="font-semibold">
        {titulo}
      </label>
      <div className="relative min-w-0 flex-1 basis-56">
        <input
          id={`${id}-campo`}
          type="search"
          role="combobox"
          aria-expanded={aberta && achadas.length > 0}
          aria-controls={`${id}-lista`}
          aria-autocomplete="list"
          aria-activedescendant={aberta && achadas[ativo] ? `${id}-op-${ativo}` : undefined}
          autoComplete="off"
          placeholder="Digite o nome da cidade"
          value={texto}
          onFocus={preparar}
          onChange={(e) => {
            preparar();
            setTexto(e.target.value);
            setAtivo(0);
            setAberta(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setAberta(true);
              setAtivo((a) => Math.min(a + 1, achadas.length - 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setAtivo((a) => Math.max(a - 1, 0));
            } else if (e.key === "Enter" && achadas[ativo]) {
              e.preventDefault();
              ir(achadas[ativo]);
            } else if (e.key === "Escape") {
              setAberta(false);
            }
          }}
          className="w-full rounded-lg border border-borda bg-white px-3 py-2 text-base"
        />
        {aberta && achadas.length > 0 && (
          <ul
            id={`${id}-lista`}
            role="listbox"
            className="absolute left-0 right-0 top-full z-30 mt-1 max-h-80 overflow-auto rounded-lg border border-borda bg-white py-1 shadow-lg"
          >
            {achadas.map((it, i) => (
              <li
                key={it[2]}
                id={`${id}-op-${i}`}
                role="option"
                aria-selected={i === ativo}
                onMouseDown={(e) => {
                  e.preventDefault();
                  ir(it);
                }}
                onMouseEnter={() => setAtivo(i)}
                className={`flex cursor-pointer items-baseline justify-between gap-3 px-3 py-2 text-left ${i === ativo ? "bg-marca-50 text-marca-800" : ""}`}
              >
                <span className="font-semibold">{it[0]}</span>
                <span className="text-sm text-suave">{it[1]}</span>
              </li>
            ))}
          </ul>
        )}
        {aberta && lista && texto.trim().length >= 2 && achadas.length === 0 && (
          <p className="absolute left-0 right-0 top-full z-30 mt-1 rounded-lg border border-borda bg-white px-3 py-2 text-sm text-suave shadow-lg">
            Nenhuma cidade com esse nome.
          </p>
        )}
      </div>
      {!compacta && (
        <span className="text-left text-sm text-suave">
          Todos os números que o site tem sobre um município, numa página só.
        </span>
      )}
    </div>
  );
}
