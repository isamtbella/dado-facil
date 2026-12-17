// Cartão para compartilhar (1080 x 1350, o formato de post do Instagram), desenhado no navegador.
// Sai sempre claro, independente da tela escura, para ficar igual em qualquer lugar onde for postado.
import type { PerfilCidade } from "@/lib/cidades";

type Dados = Pick<PerfilCidade, "nome" | "estado" | "capital" | "pop" | "destaques">;

const L = 1080;
const A = 1350;
const M = 80; // margem
const FONTE = '"Inter Variable", "Inter", system-ui, sans-serif';
const COR = { marca: "#0f766e", marcaEscura: "#115e59", claro: "#ccfbf1", fundo: "#f8fafc", texto: "#0f172a", suave: "#334155", borda: "#cbd5e1" };

function quebrar(ctx: CanvasRenderingContext2D, texto: string, largura: number): string[] {
  const linhas: string[] = [];
  let atual = "";
  for (const p of texto.split(/\s+/)) {
    const t = atual ? `${atual} ${p}` : p;
    if (ctx.measureText(t).width > largura && atual) {
      linhas.push(atual);
      atual = p;
    } else atual = t;
  }
  if (atual) linhas.push(atual);
  return linhas;
}

/** Escreve o maior tamanho de letra (até `max`) em que o texto cabe em `linhas` linhas. */
function ajustar(ctx: CanvasRenderingContext2D, texto: string, largura: number, max: number, peso: number, linhas: number) {
  let t = max;
  for (; t > 28; t -= 4) {
    ctx.font = `${peso} ${t}px ${FONTE}`;
    if (quebrar(ctx, texto, largura).length <= linhas) break;
  }
  return { tamanho: t, linhas: quebrar(ctx, texto, largura) };
}

export async function desenharCartao(p: Dados, endereco: string): Promise<Blob> {
  await document.fonts?.ready;
  const canvas = document.createElement("canvas");
  canvas.width = L;
  canvas.height = A;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas indisponível");
  ctx.textBaseline = "alphabetic";

  // fundo e faixa de cima
  ctx.fillStyle = COR.fundo;
  ctx.fillRect(0, 0, L, A);
  const faixa = 360;
  ctx.fillStyle = COR.marca;
  ctx.fillRect(0, 0, L, faixa);

  ctx.fillStyle = COR.claro;
  ctx.font = `700 30px ${FONTE}`;
  ctx.fillText("DADO FÁCIL", M, M + 20);
  ctx.font = `500 30px ${FONTE}`;
  ctx.textAlign = "right";
  ctx.fillText(p.capital ? `Capital de ${p.estado}` : p.estado, L - M, M + 20);
  ctx.textAlign = "left";

  ctx.fillStyle = "#ffffff";
  const nome = ajustar(ctx, p.nome, L - 2 * M, 104, 800, 2);
  nome.linhas.forEach((l, i) => ctx.fillText(l, M, 210 + i * nome.tamanho * 1.05 - (nome.linhas.length - 1) * nome.tamanho * 0.5));
  ctx.font = `500 34px ${FONTE}`;
  ctx.fillStyle = COR.claro;
  ctx.fillText(
    p.pop ? `${p.pop.toLocaleString("pt-BR")} moradores · em números` : "em números",
    M,
    faixa - 50,
  );

  // números
  const itens = p.destaques.slice(0, 5);
  const topo = faixa + 40;
  const base = A - 150;
  const passo = (base - topo) / Math.max(itens.length, 1);
  itens.forEach((it, i) => {
    const y = topo + i * passo;
    if (i > 0) {
      ctx.fillStyle = COR.borda;
      ctx.fillRect(M, y, L - 2 * M, 2);
    }
    const valorY = y + Math.min(passo * 0.52, 96);
    ctx.fillStyle = COR.marcaEscura;
    ctx.font = `800 ${Math.min(78, passo * 0.42)}px ${FONTE}`;
    ctx.fillText(it.valor, M, valorY);
    const largValor = ctx.measureText(it.valor).width;

    ctx.fillStyle = COR.marca;
    ctx.font = `700 24px ${FONTE}`;
    ctx.textAlign = "right";
    ctx.fillText(it.tema.toUpperCase(), L - M, y + 44);
    ctx.textAlign = "left";

    ctx.fillStyle = COR.suave;
    const tit = ajustar(ctx, it.titulo, L - 2 * M - Math.max(0, largValor - 520), 34, 500, 2);
    tit.linhas.slice(0, 2).forEach((l, j) => ctx.fillText(l, M, valorY + 46 + j * tit.tamanho * 1.2));
  });

  // rodapé
  ctx.fillStyle = COR.marca;
  ctx.fillRect(0, A - 110, L, 110);
  ctx.fillStyle = "#ffffff";
  const curto = endereco.replace(/^https?:\/\//, "").replace(/\/$/, "");
  const rod = ajustar(ctx, curto, L - 2 * M, 34, 700, 1);
  ctx.font = `700 ${rod.tamanho}px ${FONTE}`;
  ctx.fillText(rod.linhas[0], M, A - 46);

  return new Promise((ok, falha) => canvas.toBlob((b) => (b ? ok(b) : falha(new Error("imagem vazia"))), "image/png"));
}
