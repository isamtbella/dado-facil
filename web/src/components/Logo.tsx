// Marca do Dado Fácil: gráfico de barras dentro de um balão de conversa (o dado que conversa com você).
export function Logo({ tamanho = 36 }: { tamanho?: number }) {
  return (
    <svg width={tamanho} height={tamanho} viewBox="0 0 64 64" aria-hidden="true">
      <path
        d="M14 6h36a10 10 0 0 1 10 10v24a10 10 0 0 1-10 10H28l-12 10v-10h-2A10 10 0 0 1 4 40V16A10 10 0 0 1 14 6z"
        fill="#0f766e"
      />
      <rect x="16" y="30" width="7" height="12" rx="2" fill="#ccfbf1" />
      <rect x="28.5" y="22" width="7" height="20" rx="2" fill="#ccfbf1" />
      <rect x="41" y="15" width="7" height="27" rx="2" fill="#ffffff" />
    </svg>
  );
}
