"use client";

import { useRef, useState } from "react";
import { ArrowLeftRight, Check, Code, Copy, Download, Share2, X } from "lucide-react";
import type { PerfilCidade } from "@/lib/cidades";

/** Só o que os botões usam (o resto da página já está no HTML; não precisa ir duas vezes). */
export type PerfilAcoes = Pick<PerfilCidade, "nome" | "uf" | "estado" | "capital" | "pop" | "caminho" | "destaques"> & {
  secoes: { id: string; titulo: string; n: number }[];
};
import { desenharCartao } from "@/lib/cartao";

const SITE = "https://dado-facil.vercel.app";

const botao =
  "mt-4 inline-flex min-h-11 items-center gap-2 rounded-lg px-4 py-2 text-base font-semibold print:hidden";
const principal = `${botao} bg-marca-700 text-white hover:bg-marca-800`;
const secundario = `${botao} border border-marca-700 bg-white text-marca-800 hover:bg-marca-50`;

/** Botões "Cartão para compartilhar" e "Incorporar" da página da cidade. */
export function AcoesCidade({ perfil }: { perfil: PerfilAcoes }) {
  const cartao = useRef<HTMLDialogElement>(null);
  const incorporar = useRef<HTMLDialogElement>(null);
  const [imagem, setImagem] = useState<{ url: string; arquivo: File } | null>(null);
  const [erro, setErro] = useState(false);

  const abrirCartao = async () => {
    cartao.current?.showModal();
    if (imagem) return;
    try {
      const blob = await desenharCartao(perfil, `${SITE}${perfil.caminho}`);
      const nome = `dado-facil-${perfil.caminho.split("/").filter(Boolean).slice(1).join("-")}.png`;
      setImagem({ url: URL.createObjectURL(blob), arquivo: new File([blob], nome, { type: "image/png" }) });
    } catch {
      setErro(true);
    }
  };

  const podeCompartilhar =
    imagem != null &&
    typeof navigator !== "undefined" &&
    typeof navigator.canShare === "function" &&
    navigator.canShare({ files: [imagem.arquivo] });

  const compartilhar = async () => {
    if (!imagem) return;
    try {
      await navigator.share({
        files: [imagem.arquivo],
        title: `${perfil.nome} em números`,
        text: `${perfil.nome} (${perfil.uf}) em números, no Dado Fácil: ${SITE}${perfil.caminho}`,
      });
    } catch {
      // a pessoa fechou a janela de compartilhar: nada a fazer
    }
  };

  return (
    <>
      <button type="button" onClick={abrirCartao} className={principal}>
        <Share2 size={20} aria-hidden="true" />
        Cartão para compartilhar
      </button>
      <a
        href={`/comparar/cidades/?a=${perfil.caminho.split("/").filter(Boolean).slice(1).join("/")}`}
        className={`${secundario} no-underline`}
      >
        <ArrowLeftRight size={20} aria-hidden="true" />
        Comparar com outra cidade
      </a>
      <button type="button" onClick={() => incorporar.current?.showModal()} className={secundario}>
        <Code size={20} aria-hidden="true" />
        Incorporar no seu site
      </button>

      <dialog
        ref={cartao}
        aria-labelledby="titulo-cartao"
        className="m-auto w-[min(34rem,calc(100vw-2rem))] rounded-2xl border border-borda bg-white p-0 text-texto backdrop:bg-black/50"
      >
        <div className="p-5 sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <h2 id="titulo-cartao" className="text-2xl font-semibold">
              Cartão de {perfil.nome}
            </h2>
            <button
              type="button"
              onClick={() => cartao.current?.close()}
              aria-label="Fechar"
              className="rounded-lg p-1 text-suave hover:bg-marca-50"
            >
              <X size={24} aria-hidden="true" />
            </button>
          </div>
          <p className="mt-2 text-left text-base text-suave">
            Uma imagem com os principais números da cidade, para WhatsApp, Instagram ou onde quiser.
          </p>
          <div className="mt-4 flex aspect-[4/5] items-center justify-center overflow-hidden rounded-xl border border-borda bg-fundo">
            {imagem ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={imagem.url}
                alt={`Cartão com os números de ${perfil.nome}: ${perfil.destaques.map((d) => `${d.titulo}, ${d.valor}`).join("; ")}.`}
                className="h-full w-full object-contain"
              />
            ) : (
              <p className="text-suave">{erro ? "Não deu para montar a imagem neste navegador." : "Montando a imagem…"}</p>
            )}
          </div>
          <div className="flex flex-wrap gap-3">
            {podeCompartilhar && (
              <button type="button" onClick={compartilhar} className={principal}>
                <Share2 size={20} aria-hidden="true" />
                Compartilhar
              </button>
            )}
            {imagem && (
              <a
                href={imagem.url}
                download={imagem.arquivo.name}
                className={`${podeCompartilhar ? secundario : principal} no-underline`}
              >
                <Download size={20} aria-hidden="true" />
                Baixar imagem
              </a>
            )}
          </div>
        </div>
      </dialog>

      <DialogoIncorporar refDialogo={incorporar} perfil={perfil} />
    </>
  );
}

function DialogoIncorporar({
  refDialogo,
  perfil,
}: {
  refDialogo: React.RefObject<HTMLDialogElement | null>;
  perfil: PerfilAcoes;
}) {
  const opcoes = [
    { id: "resumo", titulo: "Principais números", altura: 560 },
    ...perfil.secoes.map((s) => ({ id: s.id, titulo: s.titulo, altura: 140 + 270 * Math.ceil(s.n / 2) })),
  ];
  const [secao, setSecao] = useState("resumo");
  const [copiado, setCopiado] = useState(false);
  const escolhida = opcoes.find((o) => o.id === secao) ?? opcoes[0];
  const local = perfil.caminho.split("/").filter(Boolean).slice(1).join("/");
  const endereco = `${SITE}/incorporar/?cidade=${local}&secao=${escolhida.id}`;
  const codigo = `<iframe src="${endereco}" title="${perfil.nome} em números (Dado Fácil)" width="100%" height="${escolhida.altura}" style="border:0;max-width:720px" loading="lazy"></iframe>`;

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(codigo);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2500);
    } catch {
      // sem permissão para a área de transferência: o código continua selecionável na caixa
    }
  };

  return (
    <dialog
      ref={refDialogo}
      aria-labelledby="titulo-incorporar"
      className="m-auto w-[min(40rem,calc(100vw-2rem))] rounded-2xl border border-borda bg-white p-0 text-texto backdrop:bg-black/50"
    >
      <div className="p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <h2 id="titulo-incorporar" className="text-2xl font-semibold">
            Incorporar no seu site
          </h2>
          <button
            type="button"
            onClick={() => refDialogo.current?.close()}
            aria-label="Fechar"
            className="rounded-lg p-1 text-suave hover:bg-marca-50"
          >
            <X size={24} aria-hidden="true" />
          </button>
        </div>
        <p className="mt-2 text-left text-base text-suave">
          Cole o código no seu site, blog ou matéria. Os números se atualizam sozinhos, junto com o Dado Fácil, e
          o quadro leva um link para a página completa.
        </p>
        <label htmlFor="secao-incorporar" className="mt-4 block font-semibold">
          O que mostrar
        </label>
        <select
          id="secao-incorporar"
          value={secao}
          onChange={(e) => setSecao(e.target.value)}
          className="mt-1 rounded-lg border border-borda bg-white px-3 py-2 text-base font-semibold"
        >
          {opcoes.map((o) => (
            <option key={o.id} value={o.id}>
              {o.titulo}
            </option>
          ))}
        </select>
        <label htmlFor="codigo-incorporar" className="mt-4 block font-semibold">
          Código
        </label>
        <textarea
          id="codigo-incorporar"
          readOnly
          rows={4}
          value={codigo}
          onFocus={(e) => e.currentTarget.select()}
          className="mt-1 w-full rounded-lg border border-borda bg-fundo p-3 font-mono text-sm"
        />
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={copiar} className={principal}>
            {copiado ? <Check size={20} aria-hidden="true" /> : <Copy size={20} aria-hidden="true" />}
            {copiado ? "Copiado" : "Copiar código"}
          </button>
          <a href={endereco.replace(SITE, "")} target="_blank" rel="noopener" className={`${secundario} no-underline`}>
            Ver como fica
          </a>
        </div>
      </div>
    </dialog>
  );
}
