import type { Metadata } from "next";
import Link from "next/link";
import { FlaskConical } from "lucide-react";
import { ComoCalculamos } from "@/components/ComoCalculamos";
import { TendenciaTemperatura } from "@/components/laboratorio/TendenciaTemperatura";
import { lerModeloCalor } from "@/lib/dados";

export const metadata: Metadata = {
  title: "Laboratório: a temperatura da sua cidade está mudando?",
  description:
    "Experimento com regressão linear e teste de Mann-Kendall: quanto as temperaturas máxima e mínima mudaram em cada capital desde 1981, para cima ou para baixo, com a margem de incerteza.",
};

export default async function PaginaTendenciaTemperatura() {
  const modelo = await lerModeloCalor();

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      <header className="mb-6">
        <Link
          href="/laboratorio/"
          className="inline-flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-marca-700 no-underline hover:underline"
        >
          <FlaskConical size={18} aria-hidden="true" />
          Laboratório · experimental
        </Link>
        <h1 className="mt-2 text-4xl font-bold tracking-tight">
          A temperatura da sua cidade está mudando?
        </h1>
        <p className="mt-3 max-w-3xl text-lg text-suave">
          Quanto os dias (a máxima) e as noites (a mínima) mudaram em cada
          capital desde 1981, para mais quente ou para mais frio, com a margem
          de incerteza e um teste para separar uma mudança de verdade de uma
          variação ao acaso. Para a previsão dos próximos dias, veja a página{" "}
          <Link
            href="/meio-ambiente/temperatura/"
            className="font-semibold text-marca-700 hover:underline"
          >
            Temperatura
          </Link>
          .
        </p>
      </header>

      {modelo && modelo.capitais.length > 0 ? (
        <TendenciaTemperatura modelo={modelo} />
      ) : (
        <p className="rounded-2xl border border-borda bg-white p-6 text-lg">
          O histórico de temperatura está sendo montado, alguns anos a cada
          atualização semanal. O experimento aparece quando houver pelo menos 30
          anos completos.
        </p>
      )}

      <ComoCalculamos
        fonte="Open-Meteo: reanálise ERA5 do Copernicus, temperaturas máxima e mínima diárias nas capitais desde 1981 (só anos completos)."
        itens={[
          {
            titulo: "O que é medido",
            texto:
              "Para cada capital e cada ano: a média da máxima (os dias) e da mínima (as noites), quantos dias foram muito quentes para a época (máxima acima do percentil 90 do normal daquele dia do ano, nos 30 anos mais recentes) e quantas noites foram muito frias (mínima abaixo do percentil 10). A conta vale nos dois sentidos: se a cidade estiver esfriando, a mudança sai negativa.",
          },
          {
            titulo: "A tendência",
            texto:
              "Regressão linear simples (mínimos quadrados) da medida contra o ano, mostrada em °C (ou dias) por década, com a margem de 95% da inclinação.",
          },
          {
            titulo: "O teste",
            texto:
              'Teste de Mann-Kendall: verifica se a série sobe (ou desce) de forma consistente, sem supor uma linha reta. A mudança só conta como "clara" se o teste der p menor que 0,05 e a margem de 95% não incluir o zero.',
          },
          {
            titulo: "O que ele não sabe",
            texto:
              "O ERA5 é uma estimativa numa grade de cerca de 25 km, não o termômetro de uma rua. Anos seguidos se parecem (El Niño, por exemplo), o que deixa a margem um pouco otimista. E o crescimento da cidade em volta (ilha de calor) aparece só em parte. Por isso, mostra a direção e o tamanho aproximado da mudança, não um número exato.",
          },
        ]}
      />
    </div>
  );
}
