"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Send } from "lucide-react";
import { useUfPreferida } from "@/lib/estado";

// O "cérebro" fica no back-end da IsA (Render), que guarda a chave do Gemini longe do navegador
const BACKEND = "https://isa-back-xkm5.onrender.com";
const SITE = "https://dado-facil.vercel.app";

const EXEMPLOS = [
  "A dengue está subindo em Porto Velho?",
  "Quanto está a gasolina em Cuiabá?",
  "A gasolina vai subir em Rondônia?",
  "Vem bandeira vermelha na conta de luz?",
  "Teve enchente em Ariquemes nos últimos anos?",
  "Quanto está o dólar?",
  "Qual estado é mais parecido com Rondônia?",
  "Desmatamento tem relação com queimadas?",
  "O rio Madeira vai subir?",
  "A temperatura de Porto Velho está mudando?",
  "Qual estado tem a gasolina mais cara?",
  "Quanto foi desmatado em Rondônia este ano?",
  "Onde tem posto de saúde em Ji-Paraná?",
  "Onde tem Farmácia Popular em Rio Branco?",
  "Quanto vai subir meu aluguel pelo IGP-M?",
  "Tem muita casa vazia em Porto Velho?",
];
const MOSTRAR = 6;

type Mensagem = { de: "pessoa" | "site"; texto: string; erro?: boolean };
type Estado = "acordando" | "pronto" | "fora";

/** Texto da resposta com os endereços virando links (os do próprio site abrem aqui mesmo). */
function ComLinks({ texto }: { texto: string }) {
  const partes = texto.split(/(https?:\/\/[^\s)]+)/g);
  return (
    <>
      {partes.map((p, i) => {
        if (!/^https?:\/\//.test(p)) return <span key={i}>{p}</span>;
        const url = p.replace(/[.,;:]+$/, "");
        const resto = p.slice(url.length);
        if (url.startsWith(SITE)) {
          const caminho = url.slice(SITE.length) || "/";
          return (
            <span key={i}>
              <Link
                href={caminho}
                className="font-medium text-marca-700 underline"
              >
                {caminho}
              </Link>
              {resto}
            </span>
          );
        }
        return (
          <span key={i}>
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-marca-700 underline"
            >
              {url}
            </a>
            {resto}
          </span>
        );
      })}
    </>
  );
}

export function ChatDadoFacil() {
  const [mensagens, setMensagens] = useState<Mensagem[]>([]);
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [estado, setEstado] = useState<Estado>("acordando");
  const [uf, setUf] = useState("");
  // os exemplos mudam a cada visita (sorteados depois de carregar, para não diferir do HTML do servidor)
  const [exemplos, setExemplos] = useState(EXEMPLOS.slice(0, MOSTRAR));
  useEffect(() => {
    const t = setTimeout(() => {
      const embaralhados = [...EXEMPLOS].sort(() => Math.random() - 0.5);
      setExemplos(embaralhados.slice(0, MOSTRAR));
    }, 0);
    return () => clearTimeout(t);
  }, []);
  const fim = useRef<HTMLDivElement>(null);
  useUfPreferida(setUf);

  // Acorda o servidor assim que a página abre: enquanto a pessoa lê e digita, ele vai ligando
  useEffect(() => {
    let ativo = true;
    (async () => {
      for (let i = 0; i < 3 && ativo; i++) {
        try {
          const r = await fetch(`${BACKEND}/`, {
            cache: "no-store",
            signal: AbortSignal.timeout(60000),
          });
          if (r.ok) {
            if (ativo) setEstado("pronto");
            return;
          }
        } catch {
          // tenta de novo
        }
      }
      if (ativo) setEstado("fora");
    })();
    return () => {
      ativo = false;
    };
  }, []);

  useEffect(() => {
    fim.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [mensagens, enviando]);

  async function perguntar(pergunta: string) {
    const p = pergunta.trim();
    if (!p || enviando) return;
    setMensagens((m) => [...m, { de: "pessoa", texto: p }]);
    setTexto("");
    setEnviando(true);
    try {
      const r = await fetch(`${BACKEND}/api/dado-facil/perguntar`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pergunta: p, uf }),
        signal: AbortSignal.timeout(90000),
      });
      const d = (await r.json()) as { ok?: boolean; resposta?: string };
      setMensagens((m) => [
        ...m,
        {
          de: "site",
          texto: d.resposta || "Não consegui responder agora.",
          erro: !d.ok,
        },
      ]);
      setEstado("pronto");
    } catch {
      setMensagens((m) => [
        ...m,
        {
          de: "site",
          texto:
            "Não consegui falar com o servidor. Tente de novo em instantes.",
          erro: true,
        },
      ]);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section
      aria-labelledby="chat"
      className="rounded-2xl border border-borda bg-white p-6 sm:p-7"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="chat" className="text-2xl font-semibold">
          Faça sua pergunta
        </h2>
        <p
          className="flex items-center gap-2 text-sm text-suave"
          aria-live="polite"
        >
          <span
            className={`h-2.5 w-2.5 rounded-full ${
              estado === "pronto"
                ? "bg-marca-600"
                : estado === "fora"
                  ? "bg-red-600"
                  : "animate-pulse bg-amber-500"
            }`}
            aria-hidden="true"
          />
          {estado === "pronto"
            ? "Pronto para responder"
            : estado === "fora"
              ? "Servidor fora do ar agora"
              : "Ligando o servidor (pode levar até um minuto)"}
        </p>
      </div>

      <div
        className="mt-4 max-h-[28rem] space-y-3 overflow-y-auto"
        aria-live="polite"
      >
        {mensagens.length === 0 && (
          <div>
            <p className="text-base text-suave">
              Alguns exemplos para começar:
            </p>
            <ul className="mt-2 flex flex-wrap gap-2">
              {exemplos.map((e) => (
                <li key={e}>
                  <button
                    type="button"
                    onClick={() => perguntar(e)}
                    className="rounded-full border border-borda px-3 py-1.5 text-left text-sm hover:border-marca-600 hover:bg-marca-50"
                  >
                    {e}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        {mensagens.map((m, i) => (
          <div
            key={i}
            className={
              m.de === "pessoa" ? "flex justify-end" : "flex justify-start"
            }
          >
            <p
              className={`max-w-[85%] whitespace-pre-line rounded-2xl px-4 py-2.5 text-left text-base ${
                m.de === "pessoa"
                  ? "bg-marca-700 text-white"
                  : m.erro
                    ? "border border-borda bg-fundo text-suave"
                    : "border border-borda bg-white"
              }`}
            >
              {m.de === "site" ? <ComLinks texto={m.texto} /> : m.texto}
            </p>
          </div>
        ))}
        {enviando && (
          <p className="text-sm text-suave" role="status">
            {estado === "pronto"
              ? "Procurando nos dados..."
              : "Ligando o servidor e procurando nos dados..."}
          </p>
        )}
        <div ref={fim} />
      </div>

      <form
        className="mt-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          perguntar(texto);
        }}
      >
        <label htmlFor="pergunta" className="sr-only">
          Sua pergunta
        </label>
        <input
          id="pergunta"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          maxLength={400}
          placeholder="Ex.: a dengue está subindo na minha cidade?"
          className="min-w-0 flex-1 rounded-lg border border-borda px-3 py-2.5 text-base"
          autoComplete="off"
        />
        <button
          type="submit"
          disabled={enviando || !texto.trim()}
          className="inline-flex items-center gap-2 rounded-lg bg-marca-700 px-4 py-2.5 font-semibold text-white hover:bg-marca-800 disabled:opacity-50"
        >
          <Send size={18} aria-hidden="true" />
          <span className="hidden sm:inline">Perguntar</span>
        </button>
      </form>
      <p className="mt-3 text-sm text-suave">
        As respostas são escritas por uma IA (Gemini) a partir dos números do
        site e podem errar: confira na página indicada. Não escreva dados
        pessoais.
      </p>
    </section>
  );
}
