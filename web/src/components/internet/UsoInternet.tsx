import { readFile } from "node:fs/promises";
import path from "node:path";

type Serie = [number, number][];
type Uso = {
  ano: number;
  brasil: { pct: number; serie: Serie };
  ufs: Record<string, { pct: number | null; serie: Serie }>;
};

const NOMES: Record<string, string> = {
  AC: "Acre", AL: "Alagoas", AP: "Amapá", AM: "Amazonas", BA: "Bahia", CE: "Ceará", DF: "Distrito Federal",
  ES: "Espírito Santo", GO: "Goiás", MA: "Maranhão", MT: "Mato Grosso", MS: "Mato Grosso do Sul",
  MG: "Minas Gerais", PA: "Pará", PB: "Paraíba", PR: "Paraná", PE: "Pernambuco", PI: "Piauí",
  RJ: "Rio de Janeiro", RN: "Rio Grande do Norte", RS: "Rio Grande do Sul", RO: "Rondônia", RR: "Roraima",
  SC: "Santa Catarina", SP: "São Paulo", SE: "Sergipe", TO: "Tocantins",
};

const pct = (v: number) => `${v.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;

export async function lerUsoInternet(): Promise<Uso | null> {
  try {
    const arquivo = path.join(process.cwd(), "public", "dados", "internet", "uso.json");
    return JSON.parse(await readFile(arquivo, "utf-8")) as Uso;
  } catch {
    return null;
  }
}

export function UsoInternet({ uso }: { uso: Uso }) {
  const estados = Object.entries(uso.ufs)
    .filter((e): e is [string, { pct: number; serie: Serie }] => e[1].pct != null)
    .sort((a, b) => b[1].pct - a[1].pct);
  const ro = uso.ufs.RO?.pct;
  const inicio = uso.brasil.serie[0];

  return (
    <section className="mt-6 rounded-2xl border border-borda bg-white p-6 sm:p-7">
      <h2 className="text-2xl font-semibold">Quem usa a internet</h2>
      <p className="mt-2 max-w-3xl text-base text-suave">
        Pessoas de 10 anos ou mais que usaram a internet nos últimos 3 meses, por qualquer aparelho, inclusive
        só pelo celular. PNAD Contínua {uso.ano}, do IBGE.
      </p>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <div>
          <p className="text-4xl font-bold">{pct(uso.brasil.pct)}</p>
          <p className="text-suave">
            no Brasil{inicio ? ` (eram ${pct(inicio[1])} em ${inicio[0]})` : ""}
          </p>
        </div>
        {ro != null && (
          <div>
            <p className="text-4xl font-bold">{pct(ro)}</p>
            <p className="text-suave">em Rondônia</p>
          </div>
        )}
      </div>

      <ol className="mt-6 space-y-1.5">
        {estados.map(([uf, b]) => (
          <li key={uf} className="grid grid-cols-[9rem_1fr_3.5rem] items-center gap-2 text-sm sm:grid-cols-[11rem_1fr_3.5rem]">
            <span className={uf === "RO" ? "font-semibold" : ""}>{NOMES[uf] ?? uf}</span>
            <span className="h-3 rounded-full bg-borda" aria-hidden="true">
              <span className="block h-3 rounded-full bg-marca-700" style={{ width: `${b.pct}%` }} />
            </span>
            <span className="text-right tabular-nums">{pct(b.pct)}</span>
          </li>
        ))}
      </ol>

      <a
        href="https://www.ibge.gov.br/estatisticas/sociais/populacao/17270-pnad-continua.html"
        target="_blank"
        rel="noopener noreferrer"
        className="mt-5 inline-block font-semibold text-marca-700 hover:underline"
      >
        PNAD Contínua no IBGE
      </a>
    </section>
  );
}
