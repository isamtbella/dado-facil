"use client";

import { useEffect, useRef } from "react";
import { nomePagina } from "@/lib/temas";

declare global {
  interface Window {
    Tally?: { loadEmbeds: () => void };
  }
}

const SCRIPT = "https://tally.so/widgets/embed.js";

/**
 * Formulário do Tally embutido. O script do Tally ajusta a altura do quadro ao conteúdo;
 * se ele não carregar, o quadro recebe o endereço mesmo assim e fica alto o bastante para
 * o botão Enviar aparecer sem rolagem interna, inclusive no celular.
 */
export function FormularioTally({ id }: { id: string }) {
  const url = `https://tally.so/embed/${id}?alignLeft=1&hideTitle=1&transparentBackground=1&dynamicHeight=1`;

  const quadro = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    // página de onde a pessoa veio (?de=/caminho/), enviada ao campo oculto "pagina" do Tally
    const de = new URLSearchParams(window.location.search).get("de");
    if (de && quadro.current) {
      quadro.current.dataset.tallySrc = `${url}&pagina=${encodeURIComponent(nomePagina(de))}`;
    }
    const carregar = () => {
      if (window.Tally) {
        window.Tally.loadEmbeds();
        return;
      }
      document.querySelectorAll<HTMLIFrameElement>("iframe[data-tally-src]:not([src])").forEach((f) => {
        f.src = f.dataset.tallySrc ?? "";
      });
    };
    if (window.Tally) {
      carregar();
      return;
    }
    let script = document.querySelector<HTMLScriptElement>(`script[src="${SCRIPT}"]`);
    if (!script) {
      script = document.createElement("script");
      script.src = SCRIPT;
      script.async = true;
      document.body.appendChild(script);
    }
    script.addEventListener("load", carregar);
    script.addEventListener("error", carregar);
    const reserva = window.setTimeout(carregar, 4000);
    return () => {
      script?.removeEventListener("load", carregar);
      script?.removeEventListener("error", carregar);
      window.clearTimeout(reserva);
    };
  }, [url]);

  return (
    <iframe
      ref={quadro}
      data-tally-src={url}
      loading="lazy"
      width="100%"
      height="820"
      title="Formulário de contato do Dado Fácil"
      className="w-full border-0"
    />
  );
}
