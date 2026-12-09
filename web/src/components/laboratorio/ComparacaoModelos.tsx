import type { ComparacaoModelos as Dados } from "@/lib/dados";
import { numero } from "@/lib/formato";

const COR_LOG = "#0f766e";
const COR_ARV = "#b45309";

/** Dois modelos nos mesmos meses de teste e o peso de cada fator (importância por permutação). */
export function ComparacaoModelos({ dados }: { dados: Dados }) {
  const [log, arv] = dados.modelos;
  const ganhoBrier = Math.round(100 * (1 - arv.brier / log.brier));
  const difAuc = (arv.auc - log.auc) * 100;
  const veredito =
    Math.abs(difAuc) < 0.5 && Math.abs(ganhoBrier) < 2
      ? "As árvores acertaram praticamente o mesmo que a regressão logística. Nesse caso vale ficar com o modelo mais simples, que dá para explicar e calcular no navegador."
      : difAuc > 0
        ? `As árvores acertaram um pouco mais (${numero(difAuc, 1)} pontos de AUC${ganhoBrier > 0 ? ` e ${ganhoBrier}% menos erro de Brier` : ""}), em troca de um modelo que não dá para mostrar como uma conta simples.`
        : "A regressão logística acertou mais que as árvores. Modelo mais complexo nem sempre é melhor.";
  const maximo = Math.max(...dados.importancia.flatMap((i) => [i.logistica, i.arvores]), 0.1);

  return (
    <section aria-labelledby="comparacao" className="mt-6 rounded-2xl border border-borda bg-white p-6 sm:p-8">
      <h2 id="comparacao" className="text-2xl font-semibold">
        Um modelo mais complexo acertaria mais?
      </h2>
      <p className="mt-1 text-base text-suave">
        Treinamos também um modelo de árvores de decisão (gradient boosting), que consegue combinar fatores, como
        &quot;esta companhia atrasa mais só à noite&quot;. Os dois foram testados nos mesmos meses, que nenhum deles
        tinha visto.
      </p>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[34rem] text-left text-base">
          <thead>
            <tr className="border-b border-borda text-sm text-suave">
              <th scope="col" className="py-2 pr-4 font-medium">
                Modelo
              </th>
              <th scope="col" className="py-2 pr-4 text-right font-medium">
                AUC
              </th>
              <th scope="col" className="py-2 pr-4 text-right font-medium">
                Erro de Brier
              </th>
              <th scope="col" className="py-2 pr-4 text-right font-medium">
                Treino
              </th>
              <th scope="col" className="py-2 font-medium">
                Dá para explicar?
              </th>
            </tr>
          </thead>
          <tbody>
            {dados.modelos.map((m) => (
              <tr key={m.nome} className="border-b border-borda last:border-0">
                <th scope="row" className="py-2 pr-4 font-medium">
                  {m.nome}
                </th>
                <td className="py-2 pr-4 text-right tabular-nums">{numero(m.auc * 100, 1)}%</td>
                <td className="py-2 pr-4 text-right tabular-nums">{numero(m.brier, 4)}</td>
                <td className="py-2 pr-4 text-right tabular-nums">
                  {m.segundos < 0.1 ? "menos de 0,1 s" : `${numero(m.segundos, 1)} s`}
                </td>
                <td className="py-2">
                  {m.explicavel ? "Sim: cada fator soma ou tira pontos" : "Pouco: centenas de árvores somadas"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-base">{veredito}</p>

      <h3 className="mt-6 text-lg font-semibold">O que mais pesa na previsão?</h3>
      <p className="mt-1 text-base text-suave">
        Embaralhamos um fator de cada vez nos voos de teste (como se o modelo não soubesse dele) e medimos quanto o AUC
        caiu. Quanto maior a queda, mais o modelo depende daquele fator.
      </p>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm" aria-hidden="true">
        <li className="inline-flex items-center gap-2">
          <span className="inline-block h-3 w-3 rounded-sm" style={{ background: COR_LOG }} /> Regressão logística
        </li>
        <li className="inline-flex items-center gap-2">
          <span className="inline-block h-3 w-3 rounded-sm" style={{ background: COR_ARV }} /> Árvores
        </li>
      </ul>
      <ul className="mt-3 space-y-3">
        {dados.importancia.map((i) => (
          <li key={i.variavel}>
            <p className="text-base font-medium">{i.rotulo}</p>
            {(
              [
                ["logística", i.logistica, COR_LOG],
                ["árvores", i.arvores, COR_ARV],
              ] as const
            ).map(([nome, valor, cor]) => (
              <div key={nome} className="mt-1 grid grid-cols-[1fr_6.5rem] items-center gap-3">
                <span className="h-3 rounded-full bg-slate-100" aria-hidden="true">
                  <span
                    className="block h-3 rounded-full"
                    style={{ width: `${(100 * Math.max(valor, 0)) / maximo}%`, background: cor }}
                  />
                </span>
                <span className="text-right text-sm tabular-nums">
                  <span className="sr-only">{nome}: </span>
                  {valor < 0.05 ? "quase nada" : `−${numero(valor, 1)} pontos`}
                </span>
              </div>
            ))}
          </li>
        ))}
      </ul>
      <p className="mt-4 text-sm text-suave">
        Importância por permutação: mostra o que o modelo usa, não o que causa o atraso. Fatores que andam juntos
        (como aeroporto e companhia) podem dividir a importância entre si.
      </p>
    </section>
  );
}
