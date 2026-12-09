"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Link para o contato que leva junto a página de onde a pessoa veio (vai para o formulário). */
export function LinkContato({ className, children }: { className?: string; children: React.ReactNode }) {
  const caminho = usePathname() ?? "/";
  const href = caminho.startsWith("/contato") ? "/contato/" : `/contato/?de=${encodeURIComponent(caminho)}`;
  return (
    <Link href={href} className={className}>
      {children}
    </Link>
  );
}
