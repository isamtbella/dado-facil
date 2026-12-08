// Marca do Monitora Cidadão: lupa com sinal de batimento (monitorar + cuidar).
export function Logo({ tamanho = 36 }: { tamanho?: number }) {
  return (
    <svg width={tamanho} height={tamanho} viewBox="0 0 64 64" aria-hidden="true">
      <circle cx="27" cy="27" r="19" fill="#ccfbf1" stroke="#0f766e" strokeWidth="5" />
      <polyline
        points="13,28 20,28 24,19 30,37 34,24 37,28 41,28"
        fill="none"
        stroke="#0f766e"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <line x1="41" y1="41" x2="56" y2="56" stroke="#0f766e" strokeWidth="7" strokeLinecap="round" />
    </svg>
  );
}
