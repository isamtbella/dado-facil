import Link from "next/link";
import { PIX_CHAVE } from "@/lib/apoio";
import { dataBR } from "@/lib/formato";
import { LinkContato } from "./contato/LinkContato";

export function Rodape({ atualizadoEm }: { atualizadoEm?: string }) {
  return (
    <footer className="mt-8 border-t border-borda bg-white">
      <div className="mx-auto max-w-6xl space-y-2 px-5 py-8 text-[0.9rem] text-suave">
        {atualizadoEm && (
          <p>
            <strong className="text-texto">Dados atualizados em {dataBR(atualizadoEm)}</strong> · atualização
            automática semanal
          </p>
        )}
        <p>
          Dado Fácil é um projeto independente de dados abertos, sem vínculo com órgãos públicos. As
          informações vêm de fontes públicas, citadas em cada página.
        </p>
        <p>
          <Link href="/laboratorio/" className="font-semibold text-marca-700 hover:underline">
            Laboratório
          </Link>
          : experimentos com modelos estatísticos a partir dos dados abertos.
        </p>
        <p>
          <Link href="/cidade/" className="font-semibold text-marca-700 hover:underline">
            Sua cidade
          </Link>
          : tudo o que o site tem sobre cada município. E veja{" "}
          <Link href="/o-que-mudou/" className="font-semibold text-marca-700 hover:underline">
            o que mudou
          </Link>{" "}
          na última atualização.
        </p>
        {PIX_CHAVE && (
          <p>
            O site é gratuito.{" "}
            <Link href="/sobre/#apoie" className="font-semibold text-marca-700 hover:underline">
              Apoie com Pix, uma vez ou todo mês
            </Link>
            .
          </p>
        )}
        <p>
          Encontrou um problema ou tem uma ideia?{" "}
          <LinkContato className="font-semibold text-marca-700 hover:underline">Fale com a gente</LinkContato>
        </p>
      </div>
    </footer>
  );
}
