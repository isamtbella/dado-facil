import type { Metadata } from "next";
import { CidadeNoNavegador } from "@/components/cidade/CidadeNoNavegador";

export const metadata: Metadata = {
  title: "Sua cidade em números",
  description:
    "Tudo o que o Dado Fácil tem sobre um município, numa página: saúde, dinheiro, meio ambiente, escolas e mais, com a fonte oficial de cada número.",
  // sem endereço canônico fixo: esta página é servida no endereço de cada cidade, e o canônico certo
  // (o da cidade) é posto no navegador por CidadeNoNavegador
  alternates: { canonical: null },
  // fora do Google: o HTML desta página é igual para as ~3.900 cidades menores (os números entram depois, no
  // navegador), e o Google tratava todas como cópias sem canônico ("Cópia sem página canônica selecionada
  // pelo usuário"). Os links continuam sendo seguidos.
  robots: { index: false, follow: true },
};

/**
 * Página das cidades menores, que não têm página pronta no build. A Vercel entrega esta página no endereço
 * da cidade (/cidade/ro/cacoal/, ver vercel.json) quando não existe arquivo ali; ela lê o endereço e monta
 * a página com o dados.json da cidade, que existe para todas as 5.570.
 */
export default function PaginaCidadeNoNavegador() {
  return <CidadeNoNavegador />;
}
