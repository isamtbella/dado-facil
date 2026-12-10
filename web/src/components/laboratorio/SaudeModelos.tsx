import Link from "next/link";
import type { HistoricoModelos } from "@/lib/dados";
import { dataBR, numero } from "@/lib/formato";

const SITUACAO = {
  primeira: { texto: "Primeira medição", classe: "bg-slate-100 text-slate-700" },
  estavel: { texto: "Estável", classe: "bg-green-50 text-green-800" },
  melhorou: { texto: "Melhorou", classe: "bg-green-100 text-green-900" },
  piorou: { texto: "Piorou", classe: "bg-red-50 text-red-800" },
} as const;

/** Mini gráfico de linha da métrica ao longo das semanas. */
function Linha({ valores, cor, margem }: { valores: number[]; cor: string; margem: number }) {
  if (valores.length < 2) return <span className="text-xs text-suave">o gráfico aparece a partir da 2ª medição</span>;
  // a escala nunca é menor que 3 vezes a margem de tolerância: oscilação pequena aparece pequena
  const meio = (Math.min(...valores) + Math.max(...valores)) / 2;
  const faixa = Math.max(Math.max(...valores) - Math.min(...valores), 3 * margem);
  const min = meio - faixa / 2;
  const pontos = valores
    .map((v, i) => `${(i / (valores.length - 1)) * 96 + 2},${30 - ((v - min) / faixa) * 26 - 2}`)
    .join(" ");
  const ultimo = pontos.split(" ").at(-1)!.split(",");
  return (
    <svg viewBox="0 0 100 30" className="h-8 w-28" aria-hidden="true">
      <polyline points={pontos} fill="none" stroke={cor} strokeWidth="2" strokeLinejoin="round" />
      <circle cx={ultimo[0]} cy={ultimo[1]} r="2.6" fill={cor} />
    </svg>
  );
}

export function SaudeModelos({ historico }: { historico: HistoricoModelos }) {
  const modelos = Object.entries(historico.modelos);
  if (!modelos.length) return null;
  return (
    <section aria-labelledby="saude" className="mt-8 rounded-2xl border border-borda bg-white p-6 sm:p-8">
      <h2 id="saude" className="text-2xl font-semibold">
        Como os modelos estão indo
      </h2>
      <p className="mt-1 max-w-3xl text-base text-suave">
        Toda semana os modelos são treinados de novo com os dados mais recentes e testados outra vez. Aqui fica o
        histórico dessas medidas: se um modelo começa a errar mais, é sinal de que o mundo mudou e ele precisa de
        ajuste.
      </p>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[40rem] text-left text-base">
          <thead>
            <tr className="border-b border-borda text-sm text-suave">
              <th scope="col" className="py-2 pr-4 font-medium">
                Experimento
              </th>
              <th scope="col" className="py-2 pr-4 font-medium">
                Medida
              </th>
              <th scope="col" className="py-2 pr-4 text-right font-medium">
                Última
              </th>
              <th scope="col" className="py-2 pr-4 font-medium">
                Ao longo do tempo
              </th>
              <th scope="col" className="py-2 font-medium">
                Situação
              </th>
            </tr>
          </thead>
          <tbody>
            {modelos.map(([chave, m]) => {
              const registros = historico.registros[chave] ?? [];
              const serie = registros.map((r) => Number(r[m.metrica])).filter((v) => Number.isFinite(v));
              const s = SITUACAO[m.situacao];
              const casas = m.escala === 100 ? 1 : m.sufixo === "%" || m.sufixo === " cm" ? 0 : 2;
              return (
                <tr key={chave} className="border-b border-borda last:border-0">
                  <th scope="row" className="py-2 pr-4 font-medium">
                    <Link href={m.href} className="text-marca-700 hover:underline">
                      {m.titulo}
                    </Link>
                  </th>
                  <td className="py-2 pr-4 text-sm">
                    {m.rotulo} <span className="text-suave">({m.maior_melhor ? "maior é melhor" : "menor é melhor"})</span>
                  </td>
                  <td className="py-2 pr-4 text-right font-semibold tabular-nums">
                    {m.ultima == null ? "—" : `${numero(m.ultima * m.escala, casas)}${m.sufixo}`}
                  </td>
                  <td className="py-2 pr-4">
                    <Linha valores={serie} cor={m.situacao === "piorou" ? "#b91c1c" : "#0f766e"} margem={m.margem} />
                  </td>
                  <td className="py-2">
                    <span className={`rounded-full px-2.5 py-1 text-sm font-semibold ${s.classe}`}>{s.texto}</span>
                    <span className="mt-1 block text-xs text-suave">
                      {m.medidas} {m.medidas === 1 ? "medição" : "medições"}
                      {registros.length ? `, desde ${dataBR(registros[0].data)}` : ""}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-sm text-suave">
        &quot;Piorou&quot; quando a medida mais recente fica pior que a mediana das 8 anteriores além de uma margem
        de tolerância. Uma linha nova só entra quando os números mudam.
      </p>
    </section>
  );
}
