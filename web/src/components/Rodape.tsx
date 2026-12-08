import { dataBR } from "@/lib/formato";

export function Rodape({ atualizadoEm }: { atualizadoEm?: string }) {
  return (
    <footer className="mt-16 border-t border-borda bg-white">
      <div className="mx-auto max-w-6xl space-y-2 px-5 py-8 text-[0.9rem] text-suave">
        {atualizadoEm && (
          <p>
            <strong className="text-texto">Dados atualizados em {dataBR(atualizadoEm)}</strong> · atualização
            automática semanal
          </p>
        )}
        <p>
          Monitora Cidadão é um projeto independente de dados abertos, sem vínculo com órgãos públicos. As
          informações vêm de fontes públicas, citadas em cada página.
        </p>
      </div>
    </footer>
  );
}
