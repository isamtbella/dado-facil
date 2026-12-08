"use client";

// Estado (UF) preferido da pessoa: escolhido uma vez, usado para abrir todas as páginas já nele.
// Fica só no navegador de quem visita (localStorage); nada é enviado a lugar nenhum.
import { useCallback, useEffect } from "react";

const CHAVE = "dadofacil:uf";
const EVENTO = "dadofacil:uf";

export function lerUf(): string | null {
  try {
    return window.localStorage.getItem(CHAVE);
  } catch {
    return null;
  }
}

export function salvarUf(uf: string | null) {
  try {
    if (uf) window.localStorage.setItem(CHAVE, uf);
    else window.localStorage.removeItem(CHAVE);
  } catch {
    // navegação privada ou armazenamento bloqueado: segue sem lembrar
  }
  window.dispatchEvent(new CustomEvent(EVENTO, { detail: uf }));
}

/** Chama `aplicar(uf)` ao abrir a página (se houver estado salvo) e quando ele mudar. */
export function useUfPreferida(aplicar: (uf: string) => void) {
  useEffect(() => {
    const uf = lerUf();
    if (uf) aplicar(uf);
    const ouvir = (e: Event) => {
      // "" = voltou para o Brasil; cada página decide o que fazer
      aplicar((e as CustomEvent<string | null>).detail ?? "");
    };
    window.addEventListener(EVENTO, ouvir);
    return () => window.removeEventListener(EVENTO, ouvir);
    // aplicar muda a cada render; só queremos rodar ao montar
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return useCallback((uf: string | null) => salvarUf(uf), []);
}
