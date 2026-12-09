import { Logo } from "./Logo";

/** Assinatura no fim do relatório em PDF: leva o endereço do site junto quando o arquivo circula. */
export function MarcaRelatorio() {
  return (
    <div className="mx-auto mt-6 hidden max-w-6xl items-center gap-3 border-t-2 border-marca-700 px-5 pt-3 print:flex">
      <Logo tamanho={28} />
      <p className="text-sm">
        <strong className="text-marca-700">Feito com Dado Fácil</strong> · dado-facil.vercel.app · Dados públicos
        de fontes oficiais, explicados em linguagem simples. Pode usar e compartilhar, citando a fonte.
      </p>
    </div>
  );
}
