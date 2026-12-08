// Rótulos seletivos nos gráficos: só o último valor e, quando importa, o pico.
// Use com <LabelList content={rotulos(...)} /> dentro de <Bar>, <Line> ou <Area>.

type Valor = number | null | undefined;

/** Índices a rotular: o último ponto com valor e, se pedido, o maior valor. */
export function pontosParaRotular(valores: Valor[], comPico = false): Set<number> {
  const indices = new Set<number>();
  let ultimo = -1;
  let pico = -1;
  valores.forEach((v, i) => {
    if (v == null || Number.isNaN(v)) return;
    ultimo = i;
    if (pico < 0 || v > (valores[pico] as number)) pico = i;
  });
  if (ultimo >= 0) indices.add(ultimo);
  // pico só quando é diferente do último e maior que zero (um "pico" de zero não diz nada)
  if (comPico && pico >= 0 && pico !== ultimo && (valores[pico] as number) > 0) indices.add(pico);
  return indices;
}

type PropsRotulo = {
  index?: number;
  x?: number | string;
  y?: number | string;
  width?: number | string;
  height?: number | string;
  value?: unknown;
};

/**
 * Conteúdo para <LabelList>. `lado` = "acima" (padrão) ou "abaixo" do ponto, para duas linhas
 * próximas não se sobreporem. Em barras negativas o rótulo vai para baixo da barra. `centro` centraliza
 * o texto no ponto (para uma linha invisível que rotula as barras por cima das outras linhas).
 */
export function rotulos(
  indices: Set<number>,
  formatar: (v: number) => string,
  {
    cor = "#1e293b",
    lado = "acima",
    centro = false,
  }: { cor?: string; lado?: "acima" | "abaixo"; centro?: boolean } = {},
) {
  function Rotulo(props: PropsRotulo) {
    const { index, value } = props;
    if (index == null || !indices.has(index) || typeof value !== "number") return null;
    const x = Number(props.x ?? 0);
    const y = Number(props.y ?? 0);
    const largura = Number(props.width ?? 0);
    const altura = Number(props.height ?? 0);
    const barra = largura > 0;
    const cx = barra ? x + largura / 2 : x;
    const topo = barra ? Math.min(y, y + altura) : y;
    const base = barra ? Math.max(y, y + altura) : y;
    const embaixo = (barra && value < 0) || lado === "abaixo";
    return (
      <text
        x={cx}
        y={embaixo ? base + 18 : topo - 8}
        textAnchor={barra || centro ? "middle" : "end"}
        fill={cor}
        fontSize={14}
        fontWeight={600}
        stroke="#ffffff"
        strokeWidth={4}
        paintOrder="stroke"
      >
        {formatar(value)}
      </text>
    );
  }
  return Rotulo;
}
