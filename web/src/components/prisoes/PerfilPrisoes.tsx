import type { PerfilPrisoes as Perfil } from "@/lib/dados";
import { numero } from "@/lib/formato";

const COR = "#0f766e";
const pct = (parte: number, total: number) =>
  total ? `${numero((100 * parte) / total)}%` : "—";

function Barras({
  titulo,
  itens,
  nota,
}: {
  titulo: string;
  itens: [string, number][];
  nota?: string;
}) {
  const total = itens.reduce((s, [, v]) => s + v, 0);
  const maior = Math.max(...itens.map(([, v]) => v), 1);
  if (!total) return null;
  return (
    <div className="min-w-0">
      <h4 className="text-lg font-semibold">{titulo}</h4>
      <ul className="mt-3 space-y-2.5">
        {itens.map(([nome, v]) => (
          <li key={nome}>
            <div className="flex flex-col text-base sm:flex-row sm:justify-between sm:gap-3">
              <span className="min-w-0">{nome}</span>
              <span className="tabular-nums text-suave sm:shrink-0">
                {pct(v, total)} · {numero(v)}
              </span>
            </div>
            <div className="mt-1 h-2 rounded-full bg-slate-100">
              <div
                className="h-2 rounded-full"
                style={{
                  width: `${Math.max(2, (100 * v) / maior)}%`,
                  background: COR,
                }}
              />
            </div>
          </li>
        ))}
      </ul>
      {nota && <p className="mt-2 text-sm text-suave">{nota}</p>}
    </div>
  );
}

function Numero({
  titulo,
  valor,
  detalhe,
}: {
  titulo: string;
  valor: string;
  detalhe?: string;
}) {
  return (
    <div className="min-w-0 rounded-xl border border-borda p-4">
      <p className="text-sm text-suave">{titulo}</p>
      <p className="mt-1 text-3xl font-bold tabular-nums text-marca-800">
        {valor}
      </p>
      {detalhe && <p className="mt-1 text-sm">{detalhe}</p>}
    </div>
  );
}

export function PerfilPrisoes({
  p,
  presos,
  nome,
  semestre,
}: {
  p: Perfil;
  presos: number;
  nome: string;
  semestre: string;
}) {
  const informado = p.idade.reduce((s, [, v]) => s + v, 0);
  const o = p.obitos;
  const tiposObito: [string, number][] = (
    [
      ["Por motivo de saúde (naturais)", o.naturais],
      ["Criminais", o.criminais],
      ["Suicídios", o.suicidios],
      ["Acidentais", o.acidentais],
      ["Sem causa informada", o.sem_causa],
    ] as [string, number][]
  ).filter(([, v]) => v > 0);

  return (
    <div className="mt-10 space-y-10">
      <section aria-labelledby="quem-sao">
        <h3 id="quem-sao" className="text-xl font-semibold">
          Quem são
        </h3>
        <p className="mt-1 text-sm text-suave">
          {nome}, {semestre}. Porcentagens entre as pessoas com a informação
          preenchida pela unidade
          {presos ? ` (${pct(informado, presos)} das pessoas presas)` : ""}.
        </p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Numero
            titulo="Homens e mulheres"
            valor={`${pct(p.sexo.homens, p.sexo.homens + p.sexo.mulheres)} homens`}
            detalhe={`${numero(p.sexo.mulheres)} mulheres (${pct(p.sexo.mulheres, p.sexo.homens + p.sexo.mulheres)})`}
          />
          <Numero
            titulo="Até 29 anos"
            valor={pct(
              p.idade
                .filter(([f]) => /18 a 24|25 a 29/.test(f))
                .reduce((s, [, v]) => s + v, 0),
              informado,
            )}
            detalhe="das pessoas presas têm de 18 a 29 anos"
          />
        </div>
        <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-3">
          <Barras titulo="Idade" itens={p.idade} />
          <Barras titulo="Cor ou raça" itens={p.raca} />
          <Barras titulo="Escolaridade" itens={p.instrucao} />
        </div>
      </section>

      <section aria-labelledby="crimes">
        <h3 id="crimes" className="text-xl font-semibold">
          Por que estão presas
        </h3>
        <p className="mt-1 text-sm text-suave">
          Contamos os crimes (incidências), não as pessoas: uma pessoa pode
          responder por mais de um. Inclui quem ainda não foi julgado.
        </p>
        <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-2">
          <Barras titulo="Tipos de crime" itens={p.grupos_crime.slice(0, 7)} />
          <Barras titulo="Crimes mais comuns" itens={p.crimes.slice(0, 7)} />
        </div>
      </section>

      <section aria-labelledby="trabalho">
        <h3 id="trabalho" className="text-xl font-semibold">
          Trabalho e estudo
        </h3>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <Numero
            titulo="Trabalham"
            valor={pct(p.trabalho, presos)}
            detalhe={`${numero(p.trabalho)} pessoas, dentro ou fora da unidade, inclusive na limpeza, na cozinha e na manutenção da própria unidade`}
          />
          <Numero
            titulo="Estudam"
            valor={pct(p.estudo, presos)}
            detalhe={`${numero(p.estudo)} pessoas, da alfabetização à faculdade e cursos`}
          />
          <Numero
            titulo="Trabalham e estudam"
            valor={pct(p.trabalha_e_estuda, presos)}
            detalhe={`${numero(p.trabalha_e_estuda)} pessoas`}
          />
        </div>
        <p className="mt-2 text-sm text-suave">
          Porcentagem sobre todas as pessoas presas em cela. Trabalho e estudo
          podem reduzir o tempo de pena (remição).
        </p>
      </section>

      {p.sexo.mulheres > 0 && (
        <section aria-labelledby="mulheres">
          <h3 id="mulheres" className="text-xl font-semibold">
            Mulheres
          </h3>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <Numero titulo="Gestantes" valor={numero(p.mulheres.gestantes)} />
            <Numero
              titulo="Amamentando (lactantes)"
              valor={numero(p.mulheres.lactantes)}
            />
            <Numero
              titulo="Filhos vivendo com as mães na unidade"
              valor={numero(p.mulheres.filhos)}
            />
          </div>
        </section>
      )}

      <section aria-labelledby="obitos">
        <h3 id="obitos" className="text-xl font-semibold">
          Mortes no semestre
        </h3>
        <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-2">
          <Numero
            titulo={`Mortes de pessoas presas, ${semestre}`}
            valor={numero(o.total)}
            detalhe={
              p.obitos_por_mil != null
                ? `${numero(p.obitos_por_mil, 2)} por mil pessoas presas`
                : undefined
            }
          />
          {tiposObito.length > 0 && (
            <Barras titulo="Causa informada" itens={tiposObito} />
          )}
        </div>
      </section>
    </div>
  );
}
