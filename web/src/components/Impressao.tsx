"use client";

import { useEffect, useState } from "react";
import { Logo } from "./Logo";

/**
 * Versão para PDF/impressão: um cabeçalho que só aparece no papel (título da página, data e endereço)
 * e o bloco "Como calculamos" aberto durante a impressão, para o relatório levar a explicação junto.
 */
export function Impressao() {
  const [info, setInfo] = useState({ endereco: "", data: "" });

  useEffect(() => {
    let abertos: HTMLDetailsElement[] = [];
    const antes = () => {
      setInfo({
        endereco: window.location.href.replace(/^https?:\/\//, ""),
        data: new Date().toLocaleDateString("pt-BR"),
      });
      abertos = [...document.querySelectorAll<HTMLDetailsElement>("details[data-imprimir]")].filter((d) => !d.open);
      abertos.forEach((d) => (d.open = true));
    };
    const depois = () => {
      abertos.forEach((d) => (d.open = false));
      abertos = [];
    };
    window.addEventListener("beforeprint", antes);
    window.addEventListener("afterprint", depois);
    return () => {
      window.removeEventListener("beforeprint", antes);
      window.removeEventListener("afterprint", depois);
    };
  }, []);

  return (
    <div className="hidden items-center gap-3 border-b-2 border-marca-700 pb-3 print:flex">
      <Logo tamanho={32} />
      <div>
        <p className="text-sm font-semibold uppercase tracking-wider text-marca-700">Relatório · Dado Fácil</p>
        <p className="mt-1 text-sm text-suave">
          Gerado em {info.data} · {info.endereco}
        </p>
      </div>
    </div>
  );
}
