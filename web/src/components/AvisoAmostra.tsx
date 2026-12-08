// Faixa exibida quando um tema ainda está com dados de exemplo (antes da primeira coleta real)
export function AvisoAmostra() {
  return (
    <div role="note" className="mb-6 rounded-xl border border-amber-300 bg-amber-50 px-5 py-4 text-base text-amber-900">
      <strong>Dados de demonstração:</strong> os números desta página são fictícios, gerados só para testar o site.
      Os dados oficiais entram na próxima atualização automática.
    </div>
  );
}
