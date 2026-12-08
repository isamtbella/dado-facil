import type { Metadata } from "next";

export const metadata: Metadata = { title: "Sobre" };

export default function Sobre() {
  return (
    <div className="mx-auto max-w-3xl px-5 py-12">
      <h1 className="text-4xl font-bold tracking-tight">Sobre o Monitora Cidadão</h1>
      <div className="mt-6 space-y-5 text-lg">
        <p>
          O Monitora Cidadão transforma dados públicos em informação fácil de entender. Cada tema traz o dado
          oficial, a explicação do que ele significa e o link para a fonte original.
        </p>
        <p>
          Os dados são coletados automaticamente das fontes oficiais, tratados e testados antes de serem
          publicados. A data de atualização no rodapé só muda quando os dados de fato mudam.
        </p>
        <p>
          É um projeto independente, sem vínculo com órgãos públicos. Encontrou algum problema ou tem uma
          sugestão de tema? Ela é bem-vinda.
        </p>
      </div>
    </div>
  );
}
