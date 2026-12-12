"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

const CHAVE = "dadofacil:tema";

/** Troca entre tela clara e escura. Sem escolha salva, segue o aparelho (ver o script em layout.tsx). */
export function BotaoTema() {
  const [escuro, setEscuro] = useState<boolean | null>(null);
  useEffect(() => {
    const t = setTimeout(
      () => setEscuro(document.documentElement.dataset.tema === "escuro"),
      0,
    );
    return () => clearTimeout(t);
  }, []);

  const trocar = () => {
    const novo = !escuro;
    document.documentElement.dataset.tema = novo ? "escuro" : "claro";
    try {
      localStorage.setItem(CHAVE, novo ? "escuro" : "claro");
    } catch {}
    setEscuro(novo);
  };

  return (
    <button
      type="button"
      onClick={trocar}
      aria-label={escuro ? "Usar tela clara" : "Usar tela escura"}
      title={escuro ? "Usar tela clara" : "Usar tela escura"}
      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-borda text-texto hover:bg-slate-50"
    >
      {escuro ? (
        <Sun size={20} aria-hidden="true" />
      ) : (
        <Moon size={20} aria-hidden="true" />
      )}
    </button>
  );
}
