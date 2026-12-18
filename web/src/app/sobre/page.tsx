import type { Metadata } from "next";
import Link from "next/link";
import {
  lerMetadados,
  lerResumoAlimentos,
  lerResumoCombustiveis,
  lerResumoEmprego,
  lerResumoEnergia,
  lerResumoQueimadas,
  lerResumoVoos,
  lerQualidadeAr,
  lerResumoRodovias,
  lerResumoFarmacia,
  lerResumoUbs,
  lerDolarInflacao,
  lerResumoDesastres,
  lerResumoRios,
  lerCalor,
  lerResumoDesmatamento,
  lerResumoMoradia,
  lerPrisoes,
  lerGastos,
  lerPcd,
  lerPortos,
  lerLeitos,
  lerLgbt,
  lerEducacao,
  lerSeguranca,
  lerEntorno,
  lerSolar,
  lerInternet,
  lerBolsaFamilia,
  lerFrota,
  lerVacinacao,
  lerIps,
  lerRenda,
  lerMundo,
  lerTransportePublico,
  lerSecas,
  lerResumoSuas,
  lerResumoSaneamento,
  lerSituacao,
  lerTarifas,
} from "@/lib/dados";
import { rotuloListaFarmacia } from "@/lib/farmacia";
import { dataBR } from "@/lib/formato";
import { ApoiePix } from "@/components/ApoiePix";
import { PORTFOLIO_URL } from "@/lib/apoio";

export const metadata: Metadata = { title: "Sobre" };

type Modulo = { amostra?: boolean; coletado_em?: string; falhou_em?: string };

function Situacao({ m }: { m: Modulo | undefined }) {
  if (!m) return <span className="text-suave">—</span>;
  if (m.amostra) return <span className="font-medium text-amber-800">Demonstração</span>;
  if (m.falhou_em && (!m.coletado_em || m.falhou_em > m.coletado_em))
    return (
      <span className="font-medium text-red-700">
        Última coleta falhou em {dataBR(m.falhou_em)}; mostrando a anterior
      </span>
    );
  return <span className="font-medium text-green-700">Em dia</span>;
}

export default async function Sobre() {
  const [meta, situacao, queimadas, voos, energia, emprego, alimentos, tarifas, combustiveis, ar, rodovias, saneamento, farmacia, ubs, economia, desastres, rios, calor, desmat, moradia, prisoes, gastos, pcd, portos, leitos, lgbt, educacao, seguranca, entorno, solar, internet, bolsaFamilia, frota, vacinacao, ips, mundo, transporte, secas, suas, renda] =
    await Promise.all([
      lerMetadados(),
      lerSituacao(),
      lerResumoQueimadas(),
      lerResumoVoos(),
      lerResumoEnergia(),
      lerResumoEmprego(),
      lerResumoAlimentos(),
      lerTarifas(),
      lerResumoCombustiveis(),
      lerQualidadeAr(),
      lerResumoRodovias(),
      lerResumoSaneamento(),
      lerResumoFarmacia(),
      lerResumoUbs(),
      lerDolarInflacao(),
      lerResumoDesastres(),
      lerResumoRios(),
      lerCalor(),
      lerResumoDesmatamento(),
      lerResumoMoradia(),
      lerPrisoes(),
      lerGastos(),
      lerPcd(),
      lerPortos(),
      lerLeitos(),
      lerLgbt(),
      lerEducacao(),
      lerSeguranca(),
      lerEntorno(),
      lerSolar(),
      lerInternet(),
      lerBolsaFamilia(),
      lerFrota(),
      lerVacinacao(),
      lerIps(),
      lerMundo(),
      lerTransportePublico(),
      lerSecas(),
      lerResumoSuas(),
      lerRenda(),
    ]);
  const modulos = meta.modulos as Record<string, Modulo>;

  const fontes = [
    {
      tema: "Dengue e chikungunya",
      href: "/saude/arboviroses/",
      fonte: "InfoDengue (Fiocruz e FGV)",
      ritmo: "semanal",
      dados: `semana ${situacao.semana_referencia.semana} de ${situacao.semana_referencia.ano}`,
      modulo: "arboviroses",
    },
    {
      tema: "Focos de queimadas",
      href: "/meio-ambiente/queimadas/",
      fonte: "Programa Queimadas (INPE)",
      ritmo: "diário",
      dados: queimadas.periodo.rotulo,
      modulo: "queimadas",
    },
    {
      tema: "Fumaça e qualidade do ar",
      href: "/meio-ambiente/queimadas/",
      fonte: "CAMS (Copernicus), via Open-Meteo",
      ritmo: "diário",
      dados: dataBR(ar.data_ref),
      modulo: "ar",
    },
    {
      tema: "Acidentes nas rodovias federais",
      href: "/transporte/rodovias/",
      fonte: "Polícia Rodoviária Federal (PRF)",
      ritmo: "mensal",
      dados: dataBR(rodovias.data_ref),
      modulo: "rodovias",
    },
    {
      tema: "Voos",
      href: "/transporte/voos/",
      fonte: "VRA (ANAC)",
      ritmo: "mensal, ~2 meses de atraso",
      dados: voos.mes_ref.rotulo,
      modulo: "voos",
    },
    {
      tema: "Conta de luz e reservatórios",
      href: "/energia/reservatorios/",
      fonte: "ONS e ANEEL",
      ritmo: "diário e mensal",
      dados: dataBR(energia.data_ref),
      modulo: "energia",
    },
    {
      tema: "Tarifa por distribuidora",
      href: "/energia/reservatorios/",
      fonte: "Tarifas homologadas (ANEEL)",
      ritmo: "pelo menos uma vez por ano",
      dados: `reajuste mais recente em ${dataBR(tarifas.data_ref)}`,
      modulo: "tarifas",
    },
    {
      tema: "Emprego formal",
      href: "/trabalho/emprego/",
      fonte: "Novo Caged (Ministério do Trabalho)",
      ritmo: "mensal, ~1 mês de atraso",
      dados: emprego.mes_ref.rotulo,
      modulo: "emprego",
    },
    {
      tema: "Preço dos alimentos",
      href: "/alimentacao/precos/",
      fonte: "IPCA (IBGE)",
      ritmo: "mensal",
      dados: alimentos.mes_ref.rotulo,
      modulo: "alimentos",
    },
    {
      tema: "Dólar",
      href: "/economia/dolar-e-inflacao/",
      fonte: "PTAX (Banco Central)",
      ritmo: "diária (dias úteis)",
      dados: dataBR(economia.dolar.data),
      modulo: "economia",
    },
    {
      tema: "Inflação",
      href: "/economia/dolar-e-inflacao/",
      fonte: "IPCA (IBGE)",
      ritmo: "mensal",
      dados: economia.ipca.mes_ref.rotulo,
      modulo: "economia",
    },
    {
      tema: "Combustíveis e gás",
      href: "/combustiveis/precos/",
      fonte: "Levantamento de Preços (ANP)",
      ritmo: "mensal, algumas semanas de atraso",
      dados: combustiveis.mes_ref.rotulo,
      modulo: "combustiveis",
    },
    ...(educacao
      ? [
          {
            tema: "Escolas",
            href: "/educacao/escolas/",
            fonte: "Inep (Censo Escolar e IDEB)",
            ritmo: "anual",
            dados: `Censo ${educacao.ano_censo}${educacao.ano_ideb ? `, IDEB ${educacao.ano_ideb}` : ""}`,
            modulo: "educacao",
            fixo: "Anual, coleta manual",
          },
        ]
      : []),
    ...(internet
      ? [
          {
            tema: "Internet e celular",
            href: "/sociedade/internet/",
            fonte: "Anatel (acessos de banda larga fixa e telefonia móvel)",
            ritmo: "mensal",
            dados: `${internet.mes.slice(5)}/${internet.mes.slice(0, 4)}`,
            modulo: "internet",
            fixo: "Mensal, coleta manual",
          },
        ]
      : []),
    ...(frota
      ? [
          {
            tema: "Frota de veículos",
            href: "/transporte/frota/",
            fonte: "Senatran (frota registrada no Renavam por município, tipo e combustível)",
            ritmo: "mensal",
            dados: `${frota.mes.slice(5)}/${frota.mes.slice(0, 4)}`,
            modulo: "frota",
            fixo: "Mensal, coleta manual",
          },
        ]
      : []),
    ...(transporte
      ? [
          {
            tema: "Transporte público",
            href: "/transporte/transporte-publico/",
            fonte: "IBGE (IPCA, SIDRA) e mapeamento colaborativo das cidades com tarifa zero",
            ritmo: "mensal (passagem); quando a planilha muda (tarifa zero)",
            dados: `preços até ${transporte.passagem.fim.slice(4)}/${transporte.passagem.fim.slice(0, 4)}; baixados em ${dataBR(transporte.baixado_em)}`,
            modulo: "transporte-publico",
            fixo: "Coleta manual",
          },
        ]
      : []),
    ...(mundo
      ? [
          {
            tema: "Brasil no mundo",
            href: "/sociedade/brasil-no-mundo/",
            fonte: "Banco Mundial, World Development Indicators (API aberta)",
            ritmo: "algumas vezes por ano",
            dados: mundo.atualizado ? `atualizados pelo Banco Mundial em ${dataBR(mundo.atualizado)}` : `baixados em ${dataBR(mundo.baixado_em)}`,
            modulo: "mundo",
            fixo: "Coleta manual",
          },
        ]
      : []),
    ...(renda
      ? [
          {
            tema: "Renda e desigualdade",
            href: "/sociedade/renda-e-desigualdade/",
            fonte: "IBGE: Censo 2022 (Trabalho e Rendimento, amostra) e PNAD Contínua anual (Rendimento de todas as fontes)",
            ritmo: "anual (PNAD, em maio); Censo fixo",
            dados: `Censo ${renda.censo_ano}; PNAD de ${renda.pnad_inicio} a ${renda.pnad_ano}`,
            modulo: "desigualdade",
            fixo: "Anual, coleta manual",
          },
        ]
      : []),
    ...(ips
      ? [
          {
            tema: "Progresso social (IPS)",
            href: "/sociedade/progresso-social/",
            fonte: "IPS Brasil (Imazon e parceiros), planilha de todos os municípios",
            ritmo: "anual",
            dados: `edição ${ips.edicao}`,
            modulo: "ips",
            fixo: "Anual, coleta manual",
          },
        ]
      : []),
    ...(vacinacao
      ? [
          {
            tema: "Vacinação",
            href: "/saude/vacinacao/",
            fonte: "Ministério da Saúde, SI-PNI (doses aplicadas, OpenDataSUS)",
            ritmo: "mensal",
            dados: `${vacinacao.de.slice(5)}/${vacinacao.de.slice(0, 4)} a ${vacinacao.ate.slice(5)}/${vacinacao.ate.slice(0, 4)}`,
            modulo: "vacinacao",
            fixo: "Mensal, coleta manual",
          },
        ]
      : []),
    ...(bolsaFamilia
      ? [
          {
            tema: "Bolsa Família",
            href: "/sociedade/bolsa-familia/",
            fonte: "MDS, MI Social / VIS DATA (folha de pagamento por município)",
            ritmo: "mensal",
            dados: `${bolsaFamilia.mes.slice(5)}/${bolsaFamilia.mes.slice(0, 4)}`,
            modulo: "bolsaFamilia",
            fixo: "Mensal, coleta manual",
          },
        ]
      : []),
    ...(suas
      ? [
          {
            tema: "Assistência social (CRAS, CREAS, Centro POP)",
            href: "/sociedade/assistencia-social/",
            fonte: "MDS, Censo SUAS (Dados Gerais; endereços do CadSUAS)",
            ritmo: "anual",
            dados: `Censo ${suas.ano}, baixado em ${dataBR(suas.baixado_em)}`,
            modulo: "suas",
            fixo: "Anual, coleta manual",
          },
        ]
      : []),
    ...(solar
      ? [
          {
            tema: "Energia solar",
            href: "/meio-ambiente/energia-solar/",
            fonte: "ANEEL (micro e minigeração distribuída)",
            ritmo: "mensal",
            dados: solar.ref.split("-").reverse().join("/"),
            modulo: "solar",
            fixo: "Mensal, coleta manual",
          },
        ]
      : []),
    ...(entorno
      ? [
          {
            tema: "Ruas e calçadas",
            href: "/meio-ambiente/ruas-e-calcadas/",
            fonte: "Censo Demográfico 2022 (IBGE), entorno dos domicílios",
            ritmo: "a cada Censo",
            dados: "2022",
            modulo: "entorno",
            fixo: "Último Censo",
          },
        ]
      : []),
    ...(seguranca
      ? [
          {
            tema: "Segurança pública",
            href: "/sociedade/seguranca-publica/",
            fonte: "Ministério da Justiça e Segurança Pública (Sinesp VDE)",
            ritmo: "mensal",
            dados: `até ${seguranca.ate.slice(5)}/${seguranca.ate.slice(0, 4)}`,
            modulo: "seguranca",
            fixo: "Mensal, coleta manual",
          },
        ]
      : []),
    ...(lgbt
      ? [
          {
            tema: "Pessoas LGBTQIA+",
            href: "/sociedade/lgbtqia/",
            fonte: "Disque 100 (MDHC) e PNS 2019 (IBGE)",
            ritmo: "semestral",
            dados: `até ${lgbt.ate.slice(5)}/${lgbt.ate.slice(0, 4)}`,
            modulo: "lgbt",
            fixo: "Semestral, coleta manual",
          },
        ]
      : []),
    ...(leitos
      ? [
          {
            tema: "Leitos de hospital",
            href: "/saude/leitos/",
            fonte: "Ministério da Saúde (CNES, Hospitais e Leitos)",
            ritmo: "mensal",
            dados: `${leitos.ref.slice(5)}/${leitos.ref.slice(0, 4)}`,
            modulo: "leitos",
            fixo: "Mensal, coleta manual",
          },
        ]
      : []),
    ...(portos
      ? [
          {
            tema: "Portos e rios",
            href: "/transporte/portos-e-rios/",
            fonte: "ANTAQ (Estatístico Aquaviário)",
            ritmo: "mensal",
            dados: `até ${portos.ate.slice(5)}/${portos.ate.slice(0, 4)}`,
            modulo: "portos",
            fixo: "Mensal, coleta manual",
          },
        ]
      : []),
    ...(pcd
      ? [
          {
            tema: "Pessoas com deficiência",
            href: "/sociedade/pessoas-com-deficiencia/",
            fonte: "Censo Demográfico 2022 (IBGE)",
            ritmo: "a cada Censo",
            dados: "2022",
            modulo: "pcd",
            fixo: "Último Censo",
          },
        ]
      : []),
    ...(gastos
      ? [
          {
            tema: "Dinheiro público",
            href: "/sociedade/dinheiro-publico/",
            fonte: "Tesouro Nacional (SICONFI)",
            ritmo: "anual",
            dados: String(gastos.exercicio),
            modulo: "gastos",
            fixo: "Anual, coleta manual",
          },
        ]
      : []),
    ...(prisoes
      ? [
          {
            tema: "Pessoas privadas de liberdade",
            href: "/sociedade/prisoes/",
            fonte: "Senappen (SISDEPEN)",
            ritmo: "semestral",
            dados: `${prisoes.referencia.slice(-1)}º semestre de ${prisoes.referencia.slice(0, 4)}`,
            modulo: "prisoes",
            fixo: "Semestral, coleta manual",
          },
        ]
      : []),
    ...(moradia
      ? [
          {
            tema: "Moradia",
            href: "/moradia/",
            fonte: "Banco Central (mercado imobiliário), IBGE (SINAPI e Censos 2010 e 2022)",
            ritmo: "mensal, cerca de 2 meses de atraso; casas vazias: Censo",
            dados: `imóveis até ${moradia.referencias.imoveis?.slice(5, 7)}/${moradia.referencias.imoveis?.slice(0, 4)}; construção até ${moradia.referencias.construcao?.slice(5, 7)}/${moradia.referencias.construcao?.slice(0, 4)}`,
            modulo: "moradia",
          },
        ]
      : []),
    ...(desmat
      ? [
          {
            tema: "Desmatamento",
            href: "/meio-ambiente/desmatamento/",
            fonte: "INPE (PRODES e DETER, TerraBrasilis)",
            ritmo: "taxa: 1 vez por ano; avisos: todo dia",
            dados: `PRODES ${desmat.referencias.taxa ?? desmat.referencias.mapeamento}${desmat.referencias.avisos ? `; avisos até ${desmat.referencias.avisos.slice(5, 7)}/${desmat.referencias.avisos.slice(0, 4)}` : ""}`,
            modulo: "desmatamento",
          },
        ]
      : []),
    ...(calor
      ? [
          {
            tema: "Temperatura",
            href: "/meio-ambiente/temperatura/",
            fonte: "Open-Meteo (ERA5 do Copernicus e previsão do tempo)",
            ritmo: "todo dia",
            dados: `previsão de ${dataBR(calor.data_ref)}`,
            modulo: "calor",
          },
        ]
      : []),
    ...(rios
      ? [
          {
            tema: "Nível dos rios",
            href: "/meio-ambiente/rios/",
            fonte: "ANA (HidroWebService)",
            ritmo: "a cada 15 minutos",
            dados: `até ${dataBR(rios.data_ref)}`,
            modulo: "rios",
          },
        ]
      : []),
    ...(desastres
      ? [
          {
            tema: "Enchentes e secas",
            href: "/meio-ambiente/desastres/",
            fonte: "Atlas Digital de Desastres (MIDR, Defesa Civil)",
            ritmo: "anual",
            dados: `até ${desastres.ano_fim}`,
            modulo: "desastres",
            fixo: "Atualizada à mão",
          },
        ]
      : []),
    ...(secas
      ? [
          {
            tema: "Seca agora",
            href: "/meio-ambiente/desastres/",
            fonte: "Cemaden, Índice Integrado de Seca (boletim mensal)",
            ritmo: "mensal",
            dados: `${secas.mes.slice(5)}/${secas.mes.slice(0, 4)}`,
            modulo: "secas",
            fixo: "Coleta manual",
          },
        ]
      : []),
    ...(saneamento
      ? [
          {
            tema: "Água, esgoto e lixo",
            href: "/saneamento/",
            fonte: "Censo Demográfico (IBGE)",
            ritmo: "a cada Censo",
            dados: String(saneamento.ano),
            modulo: "saneamento",
            fixo: "Último Censo",
          },
        ]
      : []),
    ...(farmacia
      ? [
          {
            tema: "Farmácia Popular",
            href: "/saude/farmacia-popular/",
            fonte: "Ministério da Saúde",
            ritmo: "sem data fixa",
            dados: rotuloListaFarmacia(farmacia),
            modulo: "farmacia",
            fixo: "Atualizada à mão",
          },
        ]
      : []),
    ...(ubs
      ? [
          {
            tema: "Postos de saúde",
            href: "/saude/postos-de-saude/",
            fonte: "CNES (Ministério da Saúde)",
            ritmo: "mensal",
            dados: `baixado em ${dataBR(ubs.baixado_em)}`,
            modulo: "ubs",
            fixo: "Atualizado à mão",
          },
        ]
      : []),
  ];

  return (
    <div className="mx-auto max-w-5xl px-5 py-8">
      <h1 className="text-4xl font-bold tracking-tight">Sobre o Dado Fácil</h1>
      <div className="mt-6 max-w-3xl space-y-5 text-lg">
        <p>
          O Dado Fácil reúne informações públicas úteis no dia a dia e explica o que cada número significa. Cada
          tema traz o dado oficial, uma explicação simples e o link para a fonte original.
        </p>
        <p>
          Os dados são coletados automaticamente das fontes oficiais, tratados e testados antes de serem
          publicados. Se uma fonte sair do ar, o tema continua mostrando a última versão boa, e os outros temas
          seguem atualizados.
        </p>
        <p>
          É um projeto independente, feito por{" "}
          <a href={PORTFOLIO_URL} className="font-semibold text-marca-700 hover:underline">
            Isabella Carvalho
          </a>
          , sem vínculo com órgãos públicos. Encontrou algum problema ou tem uma sugestão de tema?{" "}
          <Link href="/contato/" className="font-semibold text-marca-700 hover:underline">
            Fale com a gente
          </Link>
          .
        </p>
      </div>

      <div id="apoie" className="mt-6 scroll-mt-24">
        <ApoiePix />
      </div>

      <section aria-labelledby="fontes" className="mt-6 rounded-2xl border border-borda bg-white p-6 sm:p-8">
        <h2 id="fontes" className="text-2xl font-semibold">
          Fontes e situação dos dados
        </h2>
        <p className="mt-1 text-base text-suave">
          Cada fonte publica num ritmo diferente. Última verificação automática: {dataBR(meta.atualizado_em)}.
        </p>
        <div className="mt-5 overflow-x-auto">
          <table className="w-full text-left text-base">
            <thead className="border-b border-borda text-sm text-suave">
              <tr>
                <th className="py-2 pr-4 font-medium">Tema</th>
                <th className="px-4 py-2 text-center font-medium">Fonte</th>
                <th className="px-4 py-2 text-center font-medium">Publicação</th>
                <th className="px-4 py-2 text-center font-medium">Dados até</th>
                <th className="py-2 pl-4 text-center font-medium">Situação</th>
              </tr>
            </thead>
            <tbody>
              {fontes.map((f) => (
                <tr key={f.modulo} className="border-b border-borda/70 align-middle">
                  <td className="py-3 pr-4">
                    <Link href={f.href} className="font-medium text-marca-700 hover:underline">
                      {f.tema}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-center">{f.fonte}</td>
                  <td className="px-4 py-3 text-center text-suave">{f.ritmo}</td>
                  <td className="px-4 py-3 text-center tabular-nums">{f.dados}</td>
                  <td className="py-3 pl-4 text-center">
                    {"fixo" in f ? (
                      <span className="font-medium text-green-700">{f.fixo}</span>
                    ) : (
                      <Situacao m={modulos[f.modulo]} />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="tratamento" className="mt-6 rounded-2xl border border-borda bg-white p-6 sm:p-8">
        <h2 id="tratamento" className="text-2xl font-semibold">
          Como tratamos os dados
        </h2>
        <ul className="mt-4 list-disc space-y-2 pl-5 text-base">
          <li>
            Os números vêm dos arquivos e das APIs oficiais de cada órgão. Fora do Laboratório, nada é estimado pelo Dado Fácil: as contas
            só somam, comparam e calculam percentuais a partir do dado oficial.
          </li>
          <li>
            A exceção são as tabelas de ICMS geral e IPVA, montadas à mão porque não há uma base oficial única, e o
            valor fixo do ICMS dos combustíveis, copiado do convênio do Confaz. A data da conferência aparece na
            página de impostos.
          </li>
          <li>Antes de publicar, testes automáticos conferem se os dados chegaram completos e coerentes.</li>
          <li>
            Se uma fonte sai do ar ou muda de formato, o tema continua mostrando a última versão que passou nos testes,
            e esta página avisa.
          </li>
          <li>
            Quando um grupo tem poucas pessoas (poucos moradores, poucas contratações), o percentual oscila demais e
            o site não mostra.
          </li>
          <li>
            Cada página tem, no fim, o bloco <strong>Como calculamos</strong>, com a fonte exata e a conta de cada
            número.
          </li>
          <li>
            Cada página pode ser salva como relatório em PDF (botão <strong>Baixar relatório</strong>, no topo), com os
            números, os gráficos e a explicação das contas. Quem quiser analisar pode baixar os dados em planilha
            (CSV), com a fonte e o endereço da página no começo do arquivo.
          </li>
        </ul>
      </section>

      <section aria-labelledby="privacidade" className="mt-6 rounded-2xl border border-borda bg-white p-6 sm:p-8">
        <h2 id="privacidade" className="text-2xl font-semibold">
          Privacidade
        </h2>
        <ul className="mt-4 list-disc space-y-2 pl-5 text-base">
          <li>
            <strong>Só dados públicos e agrupados.</strong> Os números vêm de fontes oficiais e são mostrados por
            estado, cidade, empresa ou rodovia. Nenhum tema traz informação de pessoas.
          </li>
          <li>
            <strong>O estado que você escolhe fica no seu aparelho.</strong> Ele é guardado no próprio navegador para
            as páginas abrirem direto nele. O site não recebe nem armazena essa escolha.
          </li>
          <li>
            <strong>Sem cadastro e sem rastreamento.</strong> Não há login, anúncios nem ferramentas de
            monitoramento de visitas.
          </li>
          <li>
            <strong>Formulário de contato.</strong> As mensagens ficam guardadas no Tally, serviço usado para
            recebê-las. O e-mail ou WhatsApp é opcional e serve só para responder quem pediu resposta. Para apagar
            uma mensagem sua, é só pedir pelo próprio formulário.
          </li>
        </ul>
      </section>
    </div>
  );
}
