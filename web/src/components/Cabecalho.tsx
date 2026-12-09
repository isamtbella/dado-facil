"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { Logo } from "./Logo";

const LINKS = [
  { href: "/saude/arboviroses/", rotulo: "Dengue e chikungunya" },
  { href: "/meio-ambiente/queimadas/", rotulo: "Queimadas e fumaça" },
  { href: "/transporte/voos/", rotulo: "Voos" },
  { href: "/energia/reservatorios/", rotulo: "Conta de luz" },
  { href: "/trabalho/emprego/", rotulo: "Emprego" },
  { href: "/alimentacao/precos/", rotulo: "Alimentos" },
  { href: "/combustiveis/precos/", rotulo: "Combustíveis" },
  { href: "/transporte/rodovias/", rotulo: "Rodovias" },
  { href: "/saneamento/", rotulo: "Saneamento" },
  { href: "/impostos/", rotulo: "Impostos" },
  { href: "/sobre/", rotulo: "Sobre" },
];

export function Cabecalho() {
  const [aberto, setAberto] = useState(false);
  const caminho = usePathname();

  const itens = (classeLink: string) =>
    LINKS.map((l) => {
      const ativo = caminho?.startsWith(l.href.replace(/\/$/, ""));
      return (
        <li key={l.href}>
          <Link
            href={l.href}
            onClick={() => setAberto(false)}
            aria-current={ativo ? "page" : undefined}
            className={`${classeLink} ${ativo ? "bg-marca-50 text-marca-800" : "text-suave"}`}
          >
            {l.rotulo}
          </Link>
        </li>
      );
    });

  return (
    <header className="border-b border-borda bg-white">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-4">
        <Link href="/" className="flex items-center gap-3 no-underline" onClick={() => setAberto(false)}>
          <Logo />
          <span className="whitespace-nowrap text-xl leading-tight">
            <strong className="font-bold text-marca-700">Dado</strong>{" "}
            <span className="font-normal text-texto">Fácil</span>
          </span>
        </Link>

        {/* Computador: menu em linha */}
        <nav aria-label="Principal" className="hidden min-[1480px]:block">
          <ul className="flex gap-0.5 text-[0.9rem]">
            {itens("whitespace-nowrap rounded-lg px-2 py-2 font-medium hover:bg-marca-50 hover:text-marca-800")}
          </ul>
        </nav>

        {/* Celular: botão de menu */}
        <button
          type="button"
          onClick={() => setAberto((a) => !a)}
          aria-expanded={aberto}
          aria-controls="menu-celular"
          className="inline-flex items-center gap-2 rounded-lg border border-borda px-3 py-2 font-semibold text-texto min-[1480px]:hidden"
        >
          {aberto ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
          Menu
        </button>
      </div>

      {aberto && (
        <nav id="menu-celular" aria-label="Principal" className="border-t border-borda min-[1480px]:hidden">
          <ul className="mx-auto grid max-w-6xl gap-1 px-5 py-3 text-lg">
            {itens("block rounded-lg px-3 py-3 font-medium hover:bg-marca-50")}
          </ul>
        </nav>
      )}
    </header>
  );
}
