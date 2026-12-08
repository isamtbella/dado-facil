import Link from "next/link";
import { Logo } from "./Logo";

const LINKS = [
  { href: "/saude/arboviroses/", rotulo: "Dengue" },
  { href: "/meio-ambiente/queimadas/", rotulo: "Queimadas" },
  { href: "/transporte/voos/", rotulo: "Voos" },
  { href: "/energia/reservatorios/", rotulo: "Energia" },
  { href: "/trabalho/emprego/", rotulo: "Emprego" },
  { href: "/alimentacao/precos/", rotulo: "Alimentos" },
  { href: "/sobre/", rotulo: "Sobre" },
];

export function Cabecalho() {
  return (
    <header className="border-b border-borda bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-4">
        <Link href="/" className="flex items-center gap-3 no-underline">
          <Logo />
          <span className="text-xl leading-tight">
            <strong className="font-bold text-marca-700">Dado</strong>{" "}
            <span className="font-normal text-texto">Fácil</span>
          </span>
        </Link>
        <nav aria-label="Principal">
          <ul className="flex flex-wrap gap-1 text-[0.95rem]">
            {LINKS.map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  className="rounded-lg px-3 py-2 font-medium text-suave hover:bg-marca-50 hover:text-marca-800"
                >
                  {l.rotulo}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </header>
  );
}
