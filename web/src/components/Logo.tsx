// Marca do Dado Fácil: um dado cujos pontos sobem como um gráfico, com um "i" de informação no canto.
export function Logo({ tamanho = 36 }: { tamanho?: number }) {
  return (
    <svg data-logo width={tamanho} height={tamanho} viewBox="0 0 64 64" aria-hidden="true">
      <rect x="4" y="4" width="56" height="56" rx="14" fill="#0f766e" />
      <circle cx="18" cy="46" r="5" fill="#ffffff" />
      <circle cx="32" cy="46" r="5" fill="#ffffff" />
      <circle cx="32" cy="33" r="5" fill="#ffffff" />
      <circle cx="46" cy="46" r="5" fill="#ffffff" />
      <circle cx="46" cy="33" r="5" fill="#ffffff" />
      <circle cx="46" cy="20" r="5" fill="#ffffff" />
      <circle cx="18" cy="15" r="4.5" fill="#f59e0b" />
      <rect x="15" y="23" width="6" height="13" rx="3" fill="#f59e0b" />
    </svg>
  );
}
