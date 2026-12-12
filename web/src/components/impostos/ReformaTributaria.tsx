"use client";

import { useState } from "react";
import { ExternalLink } from "lucide-react";
import { numero } from "@/lib/formato";

// Regras conferidas em 12/12/2026 (LC 214/2025 e resolução do Senado com a alíquota de 2027)
export const REFORMA_CONFERIDA = "12/12/2026";
const CBS_2027 = 10.4; // alíquota-padrão cobrada em 2027 (referência de 10,5% menos 0,1 ponto do IBS)
const IBS_2027 = 0.1;

const ETAPAS = [
  {
    quando: "2026",
    titulo: "Ano de teste",
    texto:
      "As notas fiscais passam a mostrar a CBS (0,9%) e o IBS (0,1%), descontados do PIS/Cofins. Na prática, ninguém paga a mais por causa da reforma.",
  },
  {
    quando: "2027 e 2028",
    titulo: "A CBS substitui o PIS e a Cofins",
    texto:
      "A CBS, federal, passa a ser cobrada para valer, e o PIS e a Cofins acabam. O IBS fica em 0,1%, ainda em teste. O IPI vai a zero para quase todos os produtos (fora os da Zona Franca de Manaus), e começam o Imposto Seletivo e a devolução da CBS para famílias de baixa renda.",
  },
  {
    quando: "2029 a 2032",
    titulo: "O IBS substitui aos poucos o ICMS e o ISS",
    texto:
      "O ICMS (estadual) e o ISS (municipal) caem para 90% das alíquotas de hoje em 2029, 80% em 2030, 70% em 2031 e 60% em 2032, e o IBS sobe na mesma proporção. A devolução do IBS para famílias de baixa renda começa em 2029.",
  },
  {
    quando: "2033",
    titulo: "Fim da transição",
    texto:
      "O ICMS e o ISS deixam de existir. Os impostos sobre o consumo passam a ser a CBS, o IBS e o Imposto Seletivo.",
  },
];

const FAIXAS = [
  {
    id: "padrao",
    curto: "Padrão",
    nome: "Alíquota padrão",
    fator: 1,
    exemplos: "A maioria dos produtos e serviços, como roupas, calçados, eletrônicos e eletrodomésticos. Alguns setores, como combustíveis e restaurantes, têm regras próprias.",
  },
  {
    id: "30",
    curto: "Desconto de 30%",
    nome: "Com 30% de desconto",
    fator: 0.7,
    exemplos:
      "Serviços de 18 profissões regulamentadas, como advogados, engenheiros, contadores e arquitetos.",
  },
  {
    id: "60",
    curto: "Desconto de 60%",
    nome: "Com 60% de desconto",
    fator: 0.4,
    exemplos:
      "Escolas e faculdades, serviços de saúde, medicamentos, dispositivos médicos, higiene pessoal, insumos agrícolas, produções culturais nacionais e os alimentos que não estão na cesta básica.",
  },
  {
    id: "zero",
    curto: "Cesta básica e isentos",
    nome: "Sem CBS e IBS",
    fator: 0,
    exemplos:
      "Cesta básica nacional (arroz, feijão, leite, carnes, peixes, café, farinha, pão francês…), hortaliças, frutas e ovos, e cerca de 400 remédios para tratamentos graves.",
  },
];

const SELETIVO = [
  "cigarros e outros produtos de tabaco",
  "bebidas alcoólicas",
  "refrigerantes e outras bebidas açucaradas",
  "veículos, embarcações e aeronaves",
  "extração de minérios, petróleo e gás (com alíquota zero em 2027)",
  "loterias e apostas",
];

const pct = (v: number) => {
  const c = Math.round(v * 100);
  return `${numero(v, c % 100 === 0 ? 0 : c % 10 === 0 ? 1 : 2)}%`;
};
const reais = (v: number) => `R$ ${numero(v, 2)}`;

function Calculadora() {
  const [valor, setValor] = useState("100");
  const [faixa, setFaixa] = useState("padrao");
  const f = FAIXAS.find((x) => x.id === faixa) ?? FAIXAS[0];
  const v = Math.max(0, Number(valor.replace(/\./g, "").replace(",", ".")) || 0);
  const cbs = (v * CBS_2027 * f.fator) / 100;
  const ibs = (v * IBS_2027 * f.fator) / 100;

  return (
    <div className="rounded-xl bg-slate-50 p-5">
      <h3 className="text-lg font-semibold">Quanto vai de CBS e IBS numa compra em 2027</h3>
      <div className="mt-3 grid gap-4 sm:grid-cols-2">
        <label className="flex flex-col text-sm font-medium text-suave">
          Valor da compra, sem os impostos (R$)
          <input
            inputMode="decimal"
            value={valor}
            onChange={(e) => setValor(e.target.value)}
            className="mt-1 w-full rounded-lg border border-borda bg-white px-3 py-2 text-base text-texto"
          />
        </label>
        <label className="flex flex-col text-sm font-medium text-suave">
          Tipo de produto ou serviço
          <select
            value={faixa}
            onChange={(e) => setFaixa(e.target.value)}
            className="mt-1 w-full rounded-lg border border-borda bg-white px-3 py-2 text-base text-texto"
          >
            {FAIXAS.map((x) => (
              <option key={x.id} value={x.id}>
                {x.curto} ({pct((CBS_2027 + IBS_2027) * x.fator)})
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="mt-4 text-base" aria-live="polite">
        {f.fator === 0 ? (
          <>Sem CBS e sem IBS.</>
        ) : (
          <>
            <strong>{reais(cbs + ibs)}</strong> de impostos novos: {reais(cbs)} de CBS ({pct(CBS_2027 * f.fator)}) e{" "}
            {reais(ibs)} de IBS ({pct(IBS_2027 * f.fator)}), num total de {reais(v + cbs + ibs)}.
          </>
        )}
      </p>
      {f.fator > 0 && (
        <p className="mt-2 text-sm text-suave">
          Família com direito à devolução recebe de volta {reais(cbs * 0.2)} (20% da CBS), ou toda a CBS se for conta de
          luz, água, esgoto, gás encanado, telefone ou botijão de até 13 kg.
        </p>
      )}
      <p className="mt-2 text-sm text-suave">
        A CBS entra no lugar do PIS e da Cofins, que já estão no preço hoje, e o ICMS e o ISS continuam até 2032. Por
        isso a conta mostra a parte nova, não o quanto o preço vai mudar: isso depende de como cada empresa repassa.
      </p>
    </div>
  );
}

export function ReformaTributaria() {
  return (
    <section aria-labelledby="reforma" className="mt-6 rounded-2xl border border-borda bg-white p-6 sm:p-8">
      <h2 id="reforma" className="text-2xl font-semibold">
        Reforma tributária: o que muda
      </h2>
      <p className="mt-1 max-w-3xl text-base text-suave">
        Cinco impostos sobre o consumo (PIS, Cofins, IPI, ICMS e ISS) vão dar lugar a dois: a <strong>CBS</strong>,
        federal, e o <strong>IBS</strong>, de estados e municípios. Mais o <strong>Imposto Seletivo</strong>, sobre
        produtos que fazem mal à saúde ou ao meio ambiente.
      </p>

      <ol className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {ETAPAS.map((e) => (
          <li key={e.quando} className="min-w-0 rounded-xl border border-borda p-4">
            <p className="text-sm font-semibold uppercase tracking-wider text-marca-700">{e.quando}</p>
            <h3 className="mt-1 text-lg font-semibold">{e.titulo}</h3>
            <p className="mt-2 text-base">{e.texto}</p>
          </li>
        ))}
      </ol>

      <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-2">
        <div className="min-w-0">
          <h3 className="text-xl font-semibold">Quanto é a CBS em 2027</h3>
          <p className="mt-1 text-base">
            O Senado fixou a alíquota de referência da CBS para 2027 em 10,5%. Com o desconto de 0,1 ponto que
            compensa o IBS de teste, a CBS padrão fica em <strong>{pct(CBS_2027)}</strong>. Alguns produtos e serviços
            pagam menos:
          </p>
          <ul className="mt-4 space-y-3">
            {FAIXAS.map((x) => (
              <li key={x.id} className="rounded-xl border border-borda p-4">
                <p className="flex flex-wrap justify-between gap-x-3 font-semibold">
                  <span>{x.nome}</span>
                  <span className="tabular-nums">CBS {pct(CBS_2027 * x.fator)}</span>
                </p>
                <p className="mt-1 text-sm">{x.exemplos}</p>
              </li>
            ))}
          </ul>
        </div>

        <div className="min-w-0 space-y-6">
          <Calculadora />

          <div>
            <h3 className="text-xl font-semibold">Devolução para famílias de baixa renda (cashback)</h3>
            <p className="mt-2 text-base">
              Famílias inscritas no <strong>CadÚnico</strong>, com renda de até meio salário mínimo por pessoa, CPF
              regular e morando no Brasil, recebem parte do imposto de volta, sem precisar se inscrever:
            </p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-base">
              <li>
                toda a CBS da conta de luz, água, esgoto, gás encanado e telefone (descontada na própria conta) e do
                botijão de até 13 kg;
              </li>
              <li>20% da CBS nas demais compras feitas com CPF na nota;</li>
              <li>a partir de 2029, também parte do IBS (pelo menos 20%).</li>
            </ul>
          </div>

          <div>
            <h3 className="text-xl font-semibold">Imposto Seletivo</h3>
            <p className="mt-2 text-base">
              Começa em fevereiro de 2027, cobrado uma vez na cadeia, sobre:
            </p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-base">
              {SELETIVO.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
            <p className="mt-2 text-sm text-suave">
              Em 2027 valem percentuais provisórios, definidos por medida provisória; os definitivos dependem de lei.
            </p>
          </div>
        </div>
      </div>

      <div className="mt-6 flex flex-col gap-2 text-base">
        <p className="text-sm text-suave">
          Regras conferidas em {REFORMA_CONFERIDA}, pela Lei Complementar 214/2025 e pela resolução do Senado. A
          alíquota da CBS é fixada pelo Senado todo ano até 2033.
        </p>
        <a
          href="https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp214.htm"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 font-semibold text-marca-700 hover:underline"
        >
          Lei Complementar 214/2025 <ExternalLink size={18} aria-hidden="true" />
        </a>
        <a
          href="https://www12.senado.leg.br/noticias/materias/2026/12/09/senado-fixa-em-10-5-a-aliquota-de-referencia-da-cbs-novo-tributo-para-2027"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 font-semibold text-marca-700 hover:underline"
        >
          Alíquota da CBS em 2027 (Senado) <ExternalLink size={18} aria-hidden="true" />
        </a>
        <a
          href="https://www.gov.br/receitafederal/pt-br/acesso-a-informacao/acoes-e-programas/reforma-tributaria-do-consumo/cartilhas/cartilha_receita_federal_cashback.pdf/"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 font-semibold text-marca-700 hover:underline"
        >
          Cartilha do cashback (Receita Federal) <ExternalLink size={18} aria-hidden="true" />
        </a>
        <a
          href="https://github.com/ReceitaFederal/calculadora-rtc-regime-regular"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 font-semibold text-marca-700 hover:underline"
        >
          Calculadora oficial da Receita, para empresas e contadores <ExternalLink size={18} aria-hidden="true" />
        </a>
      </div>
    </section>
  );
}
