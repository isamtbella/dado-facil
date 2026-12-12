"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, Menu, X } from "lucide-react";
import { BotaoTema } from "@/components/BotaoTema";
import { GRUPOS, TEMAS } from "@/lib/temas";
import { Logo } from "./Logo";

const AVULSOS = [
  { href: "/comparar/", rotulo: "Comparar" },
  { href: "/pergunte/", rotulo: "Pergunte" },
  { href: "/laboratorio/", rotulo: "Laboratório" },
  { href: "/sobre/", rotulo: "Sobre" },
];

const temasDo = (grupo: string) => TEMAS.filter((t) => t.grupo === grupo);

export function Cabecalho() {
  const [aberto, setAberto] = useState(false); // menu do celular
  const [grupoAberto, setGrupoAberto] = useState<string | null>(null); // menu suspenso do computador
  const nav = useRef<HTMLElement>(null);
  const caminho = usePathname() ?? "";

  const ativo = (href: string) => caminho.startsWith(href.replace(/\/$/, ""));
  const fechar = () => {
    setAberto(false);
    setGrupoAberto(null);
  };

  // Fecha o menu suspenso ao clicar fora ou apertar Esc
  useEffect(() => {
    if (!grupoAberto) return;
    const fora = (e: MouseEvent) => {
      if (nav.current && !nav.current.contains(e.target as Node))
        setGrupoAberto(null);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // devolve o foco ao botão do grupo (o link focado some com o menu)
      const id = `grupo-${grupoAberto.replace(/\W+/g, "-")}`;
      nav.current
        ?.querySelector<HTMLElement>(`[aria-controls="${id}"]`)
        ?.focus();
      setGrupoAberto(null);
    };
    document.addEventListener("mousedown", fora);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", fora);
      document.removeEventListener("keydown", esc);
    };
  }, [grupoAberto]);

  const classeAtivo = (sim: boolean) =>
    sim ? "bg-marca-50 text-marca-800" : "text-suave";

  return (
    <header className="border-b border-borda bg-white print:hidden">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4 xl:max-w-7xl">
        <Link
          href="/"
          className="flex items-center gap-3 no-underline"
          onClick={fechar}
        >
          <Logo />
          <span className="whitespace-nowrap text-xl leading-tight xl:max-[1439px]:sr-only">
            <strong className="font-bold text-marca-700">Dado</strong>{" "}
            <span className="font-normal text-texto">Fácil</span>
          </span>
        </Link>

        {/* Computador: grupos com menu suspenso */}
        <nav ref={nav} aria-label="Principal" className="hidden xl:block">
          <ul className="flex items-center gap-0.5 text-[0.95rem]">
            {GRUPOS.map((g) => {
              const temas = temasDo(g);
              const algumAtivo = temas.some((t) => ativo(t.href));
              const estaAberto = grupoAberto === g;
              const id = `grupo-${g.replace(/\W+/g, "-")}`;
              return (
                <li key={g} className="relative">
                  <button
                    type="button"
                    aria-expanded={estaAberto}
                    aria-controls={id}
                    onClick={() => setGrupoAberto(estaAberto ? null : g)}
                    className={`inline-flex items-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-2 font-medium hover:bg-marca-50 hover:text-marca-800 ${classeAtivo(algumAtivo)}`}
                  >
                    {g}
                    <ChevronDown
                      size={16}
                      aria-hidden="true"
                      className={`transition-transform ${estaAberto ? "rotate-180" : ""}`}
                    />
                  </button>
                  {estaAberto && (
                    <ul
                      id={id}
                      className="absolute left-0 top-full z-20 mt-1 min-w-56 rounded-xl border border-borda bg-white p-1.5 shadow-lg"
                    >
                      {temas.map((t) => (
                        <li key={t.href}>
                          <Link
                            href={t.href}
                            onClick={fechar}
                            aria-current={ativo(t.href) ? "page" : undefined}
                            className={`block rounded-lg px-3 py-2 font-medium hover:bg-marca-50 hover:text-marca-800 ${classeAtivo(ativo(t.href))}`}
                          >
                            {t.rotulo}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
            {AVULSOS.map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  onClick={fechar}
                  aria-current={ativo(l.href) ? "page" : undefined}
                  className={`whitespace-nowrap rounded-lg px-2.5 py-2 font-medium hover:bg-marca-50 hover:text-marca-800 ${classeAtivo(ativo(l.href))}`}
                >
                  {l.rotulo}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex items-center gap-2">
          <BotaoTema />
          {/* Celular: botão de menu */}
          <button
            type="button"
            onClick={() => setAberto((a) => !a)}
            aria-expanded={aberto}
            aria-controls="menu-celular"
            className="inline-flex items-center gap-2 rounded-lg border border-borda px-3 py-2 font-semibold text-texto xl:hidden"
          >
            {aberto ? (
              <X size={20} aria-hidden="true" />
            ) : (
              <Menu size={20} aria-hidden="true" />
            )}
            <span className="max-[359px]:sr-only">Menu</span>
          </button>
        </div>
      </div>

      {aberto && (
        <nav
          id="menu-celular"
          aria-label="Principal"
          className="border-t border-borda xl:hidden"
        >
          <div className="mx-auto max-w-6xl space-y-4 px-5 py-4">
            {GRUPOS.map((g) => (
              <div key={g}>
                <p className="px-3 text-sm font-semibold uppercase tracking-wider text-marca-700">
                  {g}
                </p>
                <ul className="mt-1 grid gap-1 text-lg sm:grid-cols-2">
                  {temasDo(g).map((t) => (
                    <li key={t.href}>
                      <Link
                        href={t.href}
                        onClick={fechar}
                        aria-current={ativo(t.href) ? "page" : undefined}
                        className={`block rounded-lg px-3 py-2.5 font-medium hover:bg-marca-50 ${classeAtivo(ativo(t.href))}`}
                      >
                        {t.rotulo}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            <ul className="grid gap-1 border-t border-borda pt-3 text-lg sm:grid-cols-2">
              {AVULSOS.map((l) => (
                <li key={l.href}>
                  <Link
                    href={l.href}
                    onClick={fechar}
                    aria-current={ativo(l.href) ? "page" : undefined}
                    className={`block rounded-lg px-3 py-2.5 font-medium hover:bg-marca-50 ${classeAtivo(ativo(l.href))}`}
                  >
                    {l.rotulo}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </nav>
      )}
    </header>
  );
}
