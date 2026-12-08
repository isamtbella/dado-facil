import { ExternalLink } from "lucide-react";
import type { Produtos } from "@/lib/dados";
import { dataBR, numero } from "@/lib/formato";
import { KG_BOTIJAO, icmsEm, proximoIcms } from "@/lib/impostos";

type Props = { produtos: Produtos; mesRef: { ano: number; mes: number; rotulo: string }; onde: string };

export function QuadroImpostos({ produtos, mesRef, onde }: Props) {
  const dataRef = `${mesRef.ano}-${String(mesRef.mes).padStart(2, "0")}-15`;
  const icms = icmsEm(dataRef);
  if (!icms) return null;
  const proximo = proximoIcms(dataRef);

  const linhas = [
    { nome: "Gasolina comum", unidade: "litro", icms: icms.gasolina, preco: produtos.gasolina?.preco },
    { nome: "Diesel S10", unidade: "litro", icms: icms.diesel, preco: produtos.diesel?.preco },
    { nome: "Gás de cozinha", unidade: "botijão de 13 kg", icms: icms.glpKg * KG_BOTIJAO, preco: produtos.glp?.preco },
  ];

  return (
    <section aria-labelledby="impostos" className="rounded-2xl border border-borda bg-white p-6 sm:p-8">
      <h2 id="impostos" className="text-2xl font-semibold">
        Quanto do preço é imposto, e de quem
      </h2>
      <p className="mt-1 text-base text-suave">
        Parte do ICMS, o imposto estadual, no preço médio {onde === "Brasil" ? "do Brasil" : `de ${onde}`} em{" "}
        {mesRef.rotulo}.
      </p>

      <div className="mt-5 overflow-x-auto">
        <table className="w-full text-left text-base">
          <thead className="border-b border-borda text-sm text-suave">
            <tr>
              <th className="py-2 pr-4 font-medium">Produto</th>
              <th className="px-4 py-2 text-center font-medium">ICMS (estadual)</th>
              <th className="px-4 py-2 text-center font-medium">Preço médio</th>
              <th className="py-2 pl-4 text-center font-medium">Parte do preço</th>
            </tr>
          </thead>
          <tbody>
            {linhas.map((l) => (
              <tr key={l.nome} className="border-b border-borda/70">
                <td className="py-3 pr-4 font-medium">
                  {l.nome} <span className="text-sm font-normal text-suave">({l.unidade})</span>
                </td>
                <td className="px-4 py-3 text-center tabular-nums">R$ {numero(l.icms, 2)}</td>
                <td className="px-4 py-3 text-center tabular-nums">{l.preco ? `R$ ${numero(l.preco, 2)}` : "—"}</td>
                <td className="py-3 pl-4 text-center font-semibold tabular-nums">
                  {l.preco ? `${numero((100 * l.icms) / l.preco, 0)}%` : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-5 space-y-3 text-base">
        <p>
          <strong>ICMS (estadual):</strong> nesses três produtos, é um valor fixo por litro ou por quilo, igual em todos
          os estados, definido em conjunto pelos estados no Confaz. Uma parte dele (25%) vai para os municípios.
          {proximo && (
            <>
              {" "}
              Já está aprovado o próximo valor, a partir de {dataBR(proximo.desde)}: R$ {numero(proximo.gasolina, 2)}{" "}
              por litro de gasolina, R$ {numero(proximo.diesel, 2)} no diesel e R${" "}
              {numero(proximo.glpKg * KG_BOTIJAO, 2)} por botijão.
            </>
          )}
        </p>
        <p>
          <strong>Tributos federais (PIS/Cofins e CIDE):</strong> são definidos pelo governo federal e mudaram várias
          vezes em 2026, com reduções e subsídios temporários. Por isso não estão na tabela: a composição atualizada da
          gasolina, do diesel e do gás está no site da Petrobras.
        </p>
        <p>
          <strong>Etanol:</strong> o ICMS do etanol é um percentual que cada estado define, por isso fica de fora da
          comparação.
        </p>
      </div>
      <a
        href="https://precos.petrobras.com.br/w/gasolina/br"
        target="_blank"
        rel="noopener noreferrer"
        className="mt-4 inline-flex items-center gap-2 font-semibold text-marca-700 hover:underline"
      >
        Composição do preço na Petrobras <ExternalLink size={18} aria-hidden="true" />
      </a>
    </section>
  );
}
