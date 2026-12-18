// Texto do bloco "Como calculamos" de cada tema. Cada item foi escrito a partir do código que faz a
// conta (coletores em src/dadofacil, modelos em transform/models e src/dadofacil/exportar.py): ao mudar
// uma regra lá, atualize aqui.
import type { ReactNode } from "react";
import type { Calculo } from "@/components/ComoCalculamos";

type Tema = { fonte: ReactNode; itens: Calculo[] };

export const CALCULOS: Record<string, Tema> = {
  arboviroses: {
    fonte: "InfoDengue (Fiocruz e FGV), que reúne as notificações do SUS (Sinan), semana a semana.",
    itens: [
      {
        titulo: "Casos estimados",
        texto:
          "As notificações chegam com atraso: um caso de hoje pode entrar no sistema semanas depois. O InfoDengue estima quantos casos a semana vai ter quando todas as notificações chegarem. O site mostra essa estimativa, não o número já registrado.",
      },
      {
        titulo: "Nível de alerta",
        texto:
          "Vem pronto do InfoDengue, de 1 (verde) a 4 (vermelho), considerando casos, clima e a chance de a doença se espalhar.",
      },
      {
        titulo: "Tendência",
        texto:
          "Soma dos casos estimados nas últimas 4 semanas comparada com as 4 semanas anteriores. Alta: 15% ou mais acima. Queda: 15% ou mais abaixo. Entre um e outro: estável.",
      },
      {
        titulo: "Casos no ano",
        texto: "Soma dos casos estimados de todas as semanas do ano da semana mais recente.",
      },
    ],
  },
  queimadas: {
    fonte:
      "Programa Queimadas do INPE (focos do satélite de referência) e modelo CAMS do Copernicus, via Open-Meteo (fumaça).",
    itens: [
      {
        titulo: "Focos no ano",
        texto:
          "Soma dos focos do satélite de referência de janeiro até o último mês completo. O mês em andamento aparece separado, porque ainda está incompleto.",
      },
      {
        titulo: "Comparações",
        texto:
          "O mesmo período (janeiro até o mesmo mês) do ano anterior e a média desse período nos 10 anos anteriores. Acima da média: mais de 20% acima. Abaixo: mais de 20% abaixo. Entre os dois: perto da média.",
      },
      {
        titulo: "Fumaça (PM2.5)",
        texto:
          "Média diária de partículas finas estimada pelo modelo para cada capital. O site mostra a média dos últimos 7 dias e conta os dias acima de 15 µg/m³, o limite de 24 horas recomendado pela OMS. É estimativa de modelo, não medição de estação.",
      },
    ],
  },
  voos: {
    fonte: "VRA (Voo Regular Ativo) da ANAC: uma linha por etapa de voo, com horários previstos e realizados.",
    itens: [
      {
        titulo: "Quais voos entram",
        texto: "Só voos domésticos regulares de passageiros, contados no aeroporto de origem.",
      },
      {
        titulo: "No horário",
        texto:
          "Decolou até 15 minutos depois do horário previsto. O percentual é sobre os voos com situação conhecida: no horário + atrasados + cancelados. Voos sem horário registrado ficam fora da conta.",
      },
      {
        titulo: "Por que difere do número da ANAC",
        texto:
          "A ANAC divulga outros indicadores, com tolerâncias maiores ou medidos na chegada. Por isso os percentuais dela costumam ser mais altos.",
      },
    ],
  },
  energia: {
    fonte: "ONS (nível dos reservatórios) e ANEEL (bandeiras tarifárias e tarifas homologadas das distribuidoras).",
    itens: [
      {
        titulo: "Nível dos reservatórios",
        texto:
          "Energia armazenada em relação ao máximo possível, em %, no dia mais recente publicado. Comparado com o mesmo dia do ano anterior e com a média desse dia nos 10 anos anteriores.",
      },
      {
        titulo: "Bandeira",
        texto:
          "A bandeira em vigor no mês, definida pela ANEEL. O valor extra por 100 kWh é o adicional oficial da bandeira, sem impostos.",
      },
      {
        titulo: "Tarifa da distribuidora",
        texto:
          "Tarifa residencial comum (subgrupo B1, convencional, sem baixa renda): TUSD + TE homologadas pela ANEEL, sem impostos e sem bandeira. O reajuste compara com a tarifa anterior da mesma distribuidora. Na conta de luz ainda entram ICMS, PIS/Cofins e a contribuição de iluminação pública.",
      },
    ],
  },
  emprego: {
    fonte: "Microdados do Novo Caged (Ministério do Trabalho e Emprego): uma linha por contratação ou demissão.",
    itens: [
      {
        titulo: "Saldo",
        texto:
          "Contratações − demissões. Somamos as declarações do mês, as entregues fora do prazo e descontamos as canceladas, como no número oficial “com ajustes”.",
      },
      {
        titulo: "Estado não identificado",
        texto: "Movimentações sem estado entram no total do Brasil, mas não em nenhum estado.",
      },
      {
        titulo: "Salário médio de admissão",
        texto:
          "Média dos salários de quem foi contratado nos últimos 12 meses. Salários abaixo de R$ 500 ou acima de R$ 50 mil ficam fora, porque costumam ser erro de digitação ou contrato atípico.",
      },
      {
        titulo: "Por sexo e cor ou raça",
        texto:
          "As mesmas contas, separadas pelo sexo e pela cor ou raça informados pela empresa. Grupos com menos de 30 contratações com salário válido ficam sem média.",
      },
    ],
  },
  alimentos: {
    fonte: "IPCA do IBGE, tabela 7060 do SIDRA.",
    itens: [
      {
        titulo: "Variação no mês e em 12 meses",
        texto:
          "Vêm prontas do IBGE para cada alimento. Em 12 meses: quanto o preço mudou do mesmo mês do ano anterior até agora.",
      },
      {
        titulo: "Comida em casa",
        texto: "É o grupo “alimentação no domicílio” do IPCA: o que se compra no mercado, sem refeições fora de casa.",
      },
      {
        titulo: "Onde o IBGE pesquisa",
        texto: "O IPCA cobre 16 áreas do país. Nos estados fora da pesquisa, o site mostra o número do Brasil e avisa.",
      },
    ],
  },
  economia: {
    fonte:
      "Dólar: cotação PTAX de venda do Banco Central (série 1 do SGS). Inflação: IPCA do IBGE, tabelas 1737 (Brasil, histórico) e 7060 (grupos e regiões) do SIDRA.",
    itens: [
      {
        titulo: "Dólar PTAX",
        texto:
          "É a média de quatro consultas ao mercado feitas pelo Banco Central entre 10h e 13h (horário de Brasília), usada como referência em contratos. Não é o dólar em tempo real: depois desse horário, o mercado continua mudando e o Google ou o banco podem mostrar outro valor. O dólar do cartão de crédito e das casas de câmbio costuma ser mais caro, por causa de taxas e impostos.",
      },
      {
        titulo: "Variação do dólar",
        texto:
          "Em 30 dias e em 12 meses: compara a última cotação com a do dia útil mais próximo, sem passar, de 30 dias e de 365 dias antes. O gráfico de 10 anos usa a média de cada mês.",
      },
      {
        titulo: "Inflação em 12 meses",
        texto:
          "Vem pronta do IBGE: quanto os preços subiram do mesmo mês do ano anterior até o mês de referência.",
      },
      {
        titulo: "Quanto vale o seu dinheiro",
        texto:
          "Valor de hoje = valor de 12 meses atrás × (1 + inflação em 12 meses ÷ 100). Mostra quanto é preciso hoje para comprar, em média, o mesmo que antes.",
      },
      {
        titulo: "Meta de inflação",
        texto:
          "Definida pelo Conselho Monetário Nacional: 3% ao ano, com tolerância de 1,5 ponto para cima ou para baixo (de 1,5% a 4,5%), meta contínua desde 2025.",
      },
    ],
  },
  combustiveis: {
    fonte: "Levantamento de Preços de Combustíveis da ANP (preço de bomba pesquisado em cada posto).",
    itens: [
      {
        titulo: "Preço bem acima do normal",
        texto:
          "Um posto entra na lista quando o preço passa da mediana da cidade em pelo menos 3 desvios robustos (1,4826 × o desvio absoluto mediano) e em pelo menos R$ 0,30 por litro (R$ 10 no botijão). Mediana e desvio absoluto mediano não se deixam levar pelos próprios postos caros, ao contrário da média. Só em cidades com 5 ou mais postos pesquisados.",
      },
      {
        titulo: "Preço médio",
        texto:
          "Na cidade: média da ANP no mês. No estado e no Brasil: média das cidades, pesando cada uma pelo número de postos pesquisados.",
      },
      {
        titulo: "Etanol ou gasolina",
        texto:
          "O etanol rende cerca de 70% da gasolina. Então compensa quando custa até 70% do preço dela. Quando a diferença para os 70% é de até 1,5 ponto, o site diz “tanto faz”.",
      },
      {
        titulo: "ICMS no preço",
        texto:
          "O ICMS dos combustíveis é um valor fixo por litro (ou por kg do gás), igual em todo o país e definido pelo Confaz. A parte do preço que é ICMS = valor fixo ÷ preço médio. O valor fixo é digitado no site a cada novo convênio.",
      },
    ],
  },
  rodovias: {
    fonte: "Boletins de acidentes da PRF (dados abertos), um registro por acidente.",
    itens: [
      {
        titulo: "Acidentes e mortes",
        texto:
          "Cada acidente conta uma vez. Mortes e feridos graves são os registrados no boletim. Só vale para as BRs atendidas pela PRF.",
      },
      {
        titulo: "Comparação com o ano anterior",
        texto: "De 1º de janeiro até a data mais recente, contra o mesmo período do ano anterior.",
      },
      {
        titulo: "Trechos mais perigosos",
        texto:
          "A rodovia é dividida em faixas de 10 km. Ficam no topo as faixas com mais mortes nos últimos 12 meses (e, no empate, mais acidentes). A cidade do trecho é a que mais aparece nos boletins da faixa.",
      },
      {
        titulo: "Causas",
        texto: "A causa principal anotada pelo policial, entre os acidentes com vítimas dos últimos 12 meses.",
      },
    ],
  },
  impostos: {
    fonte: "Leis estaduais e convênios do Confaz, conferidos à mão.",
    itens: [
      {
        titulo: "ICMS geral e IPVA",
        texto:
          "Não há uma base oficial única com esses números. A tabela é montada e conferida à mão, lei a lei, e a data da conferência aparece na página. Cada estado pode ter alíquotas diferentes para produtos específicos.",
      },
      {
        titulo: "ICMS dos combustíveis",
        texto: "Valor fixo por litro ou kg, definido em convênio do Confaz e igual em todos os estados.",
      },
    ],
  },
  rios: {
    fonte: "ANA (Agência Nacional de Águas e Saneamento Básico), HidroWebService: estações telemétricas e série histórica de cotas.",
    itens: [
      {
        titulo: "Quais estações",
        texto:
          "Em cada estado, até 6 estações de rio que medem sozinhas e estão funcionando: primeiro a da capital (a de histórico mais longo, se houver mais de uma), depois as das cidades com mais moradores (Censo 2022), uma por cidade; numa mesma cidade, a do rio com maior área de drenagem. Algumas estações pedidas por leitores entram sempre, como a do rio Machado em Ji-Paraná (RO).",
      },
      {
        titulo: "Nível de hoje",
        texto:
          "A média das medições do último dia com dados (a estação mede a cada 15 minutos). Subiu ou desceu compara com o nível de 7 dias antes.",
      },
      {
        titulo: "Normal para a época",
        texto:
          "Para cada dia do ano, juntamos os níveis da mesma estação nos anos anteriores, num intervalo de 7 dias para cada lado. A faixa normal vai do percentil 10 ao 90: o rio fica nela em 8 de cada 10 anos. Acima do percentil 90 é acima do normal; abaixo do 10, abaixo do normal. Usa os 10 anos anteriores, que mostram o rio como ele é hoje. Só comparamos quando há pelo menos 5 anos de medição.",
      },
      {
        titulo: "Histórico",
        texto:
          "Vem da série de cotas da ANA, desde 1990 (ou desde o início da estação). Estações que só medem de forma automática não têm essa série: nelas, o histórico é montado com a própria medição automática, mês a mês. Os meses mais recentes, que a série de cotas ainda não publicou, também vêm da medição automática. O histórico antigo é baixado aos poucos, a cada atualização semanal.",
      },
      {
        titulo: "Maiores cheias e secas",
        texto:
          "O maior e o menor nível de cada ano, só nos anos com pelo menos 300 dias medidos, ordenados. São medidas na régua da estação; as enchentes e secas que viraram situação de emergência estão na página Enchentes e secas.",
      },
      {
        titulo: "Mesma régua",
        texto:
          "Se a medição automática e o histórico da estação discordam em mais de 30 cm nos mesmos dias, as réguas são diferentes: a página mostra o nível e a tendência, mas não compara com o normal nem com os recordes.",
      },
    ],
  },
  pcd: {
    fonte: "IBGE, Censo Demográfico 2022 (amostra), tabelas 10125, 10127, 10135 e 10139 do SIDRA.",
    itens: [
      {
        titulo: "Porcentagem",
        texto:
          "Pessoas com deficiência divididas pelos moradores de 2 anos ou mais, como o IBGE publica. Por sexo e por idade, a porcentagem é dentro de cada grupo.",
      },
      {
        titulo: "Tipo de dificuldade",
        texto:
          "Pessoas com deficiência que têm cada tipo de dificuldade, divididas pelo total de pessoas com deficiência. Uma pessoa pode ter mais de um tipo.",
      },
      {
        titulo: "Escola e alfabetização",
        texto:
          "Taxa de analfabetismo das pessoas de 15 anos ou mais e taxa de escolarização (quem frequenta escola) de 6 a 14 anos, publicadas pelo IBGE para pessoas com e sem deficiência.",
      },
      {
        titulo: "Autismo",
        texto:
          "Pessoas que declararam ter recebido de um profissional de saúde o diagnóstico de transtorno do espectro autista (tabelas 10145 e 10150), divididas por toda a população. Por idade, juntamos as faixas de 5 anos do IBGE em grupos maiores, somando as pessoas antes de calcular a porcentagem.",
      },
    ],
  },
  educacao: {
    fonte: "Inep: microdados do Censo Escolar (tabelas de escolas e de matrículas) e resultados do IDEB por município, estado e Brasil.",
    itens: [
      {
        titulo: "Escolas e alunos",
        texto:
          "Escolas em funcionamento no ano do Censo, por rede (municipal, estadual, federal e particular) e localização. Alunos: matrículas da educação básica em cada escola, somadas.",
      },
      {
        titulo: "Estrutura",
        texto:
          "Porcentagem das escolas públicas que declararam ter cada item. Biblioteca conta biblioteca ou sala de leitura; acessibilidade conta qualquer recurso (rampa, corrimão, piso tátil, elevador, sinalização...).",
      },
      {
        titulo: "IDEB",
        texto:
          "Valor divulgado pelo Inep para a rede pública. No município, usamos a rede pública e, quando ela não tem resultado, a municipal ou a estadual. A comparação é com a edição anterior.",
      },
    ],
  },
  lgbt: {
    fonte: "Ministério dos Direitos Humanos e da Cidadania, microdados do Disque 100; IBGE, Pesquisa Nacional de Saúde 2019.",
    itens: [
      {
        titulo: "Denúncias",
        texto:
          "Denúncias do grupo de violação \"violência contra população LGBTQIA+\". Cada linha dos microdados junta denúncia, vítima, suspeito e violação; contamos cada denúncia uma vez, pelo seu código.",
      },
      {
        titulo: "Mês e estado",
        texto:
          "Pelo mês de cadastro da denúncia e pelo estado onde a violação aconteceu. Últimos 12 meses completos; por 100 mil moradores com a população do Censo 2022.",
      },
      {
        titulo: "Perfil",
        texto:
          "Como a vítima se identifica, onde aconteceu e a relação com o suspeito, só quando a denúncia informa. Uma denúncia pode ter mais de uma vítima ou suspeito.",
      },
    ],
  },
  internet: {
    fonte: "Anatel, dados abertos de acessos: banda larga fixa (por município, empresa, tecnologia e velocidade) e densidade de banda larga fixa e telefonia móvel; IBGE, Censo 2022.",
    itens: [
      {
        titulo: "O que é um acesso",
        texto:
          "Cada assinatura de internet fixa (cabo, fibra, rádio, satélite) em casa ou empresa, informada pelas empresas à Anatel. Internet só pelo celular não entra nessa conta.",
      },
      {
        titulo: "Fibra e velocidade",
        texto:
          "Fibra óptica são as tecnologias FTTH e FTTB. \"Acima de 34 Mbps\" é a faixa de velocidade mais alta que a Anatel divulga por município.",
      },
      {
        titulo: "Por 100 moradores e por 100 habitantes",
        texto:
          "Nos cartões, acessos por 100 moradores com a população do Censo 2022. Nos gráficos, a densidade calculada pela própria Anatel (acessos por 100 habitantes), que existe para o Brasil e os estados.",
      },
    ],
  },
  cultura: {
    fonte:
      "ANCINE, Salas de exibição e complexos (dados abertos); IBGE, Pesquisa de Informações Básicas Municipais (MUNIC) 2021, bloco Cultura; IBGE, Censo 2022.",
    itens: [
      {
        titulo: "Cinemas",
        texto:
          "Salas de cinema registradas na ANCINE que estão em funcionamento, sem as itinerantes. Um complexo é o endereço que reúne as salas (um shopping com 5 salas conta 1 complexo e 5 salas). Por 100 mil moradores e 'moradores em cidade com cinema' usam a população do Censo 2022.",
      },
      {
        titulo: "Museus, teatros, bibliotecas e outros",
        texto:
          "O que cada prefeitura declarou existir no município na MUNIC 2021, do IBGE: sim ou não, sem a quantidade. Conta qualquer equipamento no município, público ou particular. Algumas prefeituras não responderam.",
      },
      {
        titulo: "Por que não há lista de bibliotecas",
        texto:
          "O cadastro nacional de bibliotecas públicas (SNBP) depende de cada biblioteca se registrar e está incompleto em vários estados. Por isso usamos a resposta da prefeitura à MUNIC.",
      },
    ],
  },
  solar: {
    fonte: "ANEEL, Relação de empreendimentos de micro e minigeração distribuída (dados abertos, atualizada todo dia); IBGE, Censo 2022.",
    itens: [
      {
        titulo: "O que é contado",
        texto:
          "Sistemas de energia solar ligados à rede e registrados nas distribuidoras (micro e minigeração distribuída): painéis em telhados, terrenos e fazendas solares. Usinas grandes, que vendem energia no mercado, ficam de fora.",
      },
      {
        titulo: "Contas que recebem os créditos",
        texto:
          "Um sistema pode abater a conta de mais de uma casa ou empresa. Somamos as unidades consumidoras que recebem os créditos de cada sistema.",
      },
      {
        titulo: "Ano e onde",
        texto:
          "O ano é o do registro do sistema na distribuidora. O município é onde o sistema está instalado. Por mil moradores usa a população do Censo 2022.",
      },
    ],
  },
  entorno: {
    fonte: "IBGE, Censo Demográfico 2022: Características Urbanísticas do Entorno dos Domicílios (tabela 6591 do SIDRA).",
    itens: [
      {
        titulo: "O que foi observado",
        texto:
          "Antes da entrevista nas casas, os recenseadores percorreram as ruas das áreas urbanas e anotaram, trecho por trecho, o que existia: iluminação, pavimentação, calçada, rampa, bueiro, ponto de ônibus, ciclovia e árvores.",
      },
      {
        titulo: "Porcentagem de moradores",
        texto:
          "Cada número é a porcentagem de moradores que vivem em ruas com aquele item, não a porcentagem de ruas. Áreas rurais ficam de fora.",
      },
      {
        titulo: "Árvores",
        texto:
          "Ruas arborizadas são as com pelo menos uma árvore no trecho em frente à casa. Os grupos (1 ou 2, 3 ou 4, 5 ou mais) são os do IBGE; a pequena parte sem informação não aparece.",
      },
    ],
  },
  seguranca: {
    fonte: "Ministério da Justiça e Segurança Pública, Sinesp VDE (Validador de Dados Estatísticos), planilhas BancoVDE de 2015 em diante, com os números lançados pelas secretarias de segurança dos estados; IBGE, Censo 2022.",
    itens: [
      {
        titulo: "Vítimas e ocorrências",
        texto:
          "Homicídio, feminicídio, latrocínio, lesão seguida de morte, tentativas, mortes no trânsito e estupros contam vítimas; roubo e furto de veículo contam ocorrências; desaparecidos e localizados contam pessoas.",
      },
      {
        titulo: "Polícias dos estados",
        texto:
          "Usamos só os registros das polícias estaduais. Os da Polícia Federal e da Polícia Rodoviária Federal ficam de fora, para não contar o mesmo caso duas vezes. Por isso as mortes no trânsito não incluem as rodovias federais.",
      },
      {
        titulo: "Períodos e taxas",
        texto:
          "Últimos 12 meses até o mês mais recente já lançado pelos estados, comparados com os 12 meses anteriores. Anos no gráfico só quando completos. Taxa por 100 mil moradores com a população do Censo 2022.",
      },
      {
        titulo: "Municípios",
        texto:
          "Mortes e tentativas de homicídio vêm por município; os demais registros, só por estado. O nome do município da planilha é ligado ao código do IBGE.",
      },
    ],
  },
  leitos: {
    fonte: "Ministério da Saúde, CNES: arquivos anuais de Hospitais e Leitos do Portal de Dados Abertos do SUS, com uma linha por hospital e mês.",
    itens: [
      {
        titulo: "Leitos de internação",
        texto:
          "Leitos existentes (gerais) de cada hospital, somados por município e estado. Os leitos de UTI são contados à parte e não entram nesse número.",
      },
      {
        titulo: "Do SUS",
        texto:
          "Leitos que o hospital informa como disponíveis para o SUS, divididos pelo total de leitos.",
      },
      {
        titulo: "Por morador",
        texto:
          "Leitos de internação por mil moradores e leitos de UTI por 10 mil moradores, com a população do Censo 2022.",
      },
      {
        titulo: "Série",
        texto:
          "Soma de cada mês desde janeiro de 2019, por estado. Municípios e hospitais aparecem só com o mês mais recente.",
      },
    ],
  },
  portos: {
    fonte: "ANTAQ, Estatístico Aquaviário: tabelas de atracação e de carga de cada ano (Sistema de Desempenho Portuário).",
    itens: [
      {
        titulo: "Carga movimentada",
        texto:
          "Soma do peso bruto das cargas operadas em cada porto ou terminal, como no Estatístico Aquaviário. O mês é o da saída da embarcação (desatracação).",
      },
      {
        titulo: "Pelos rios",
        texto:
          "Carga em navegação interior (rios e hidrovias). A divisão por tipo de navegação usa o campo que a ANTAQ informa para cada carga.",
      },
      {
        titulo: "Comparação",
        texto:
          "Últimos 12 meses completos contra os 12 meses anteriores. O mês mais recente só entra quando já tem ao menos 60% da carga do mesmo mês do ano anterior, porque os portos ainda estão declarando.",
      },
      {
        titulo: "Mercadorias",
        texto:
          "Pelo código da mercadoria (NCM de 4 dígitos). Produtos parecidos são somados (adubos e fertilizantes, por exemplo); os demais aparecem pelo capítulo da NCM.",
      },
    ],
  },
  gastos: {
    fonte: "Tesouro Nacional, SICONFI: Declaração de Contas Anuais (DCA) de cada estado e prefeitura, anexos I-D e I-E.",
    itens: [
      {
        titulo: "Gasto por área",
        texto:
          "Despesas liquidadas por função de governo (Anexo I-E da DCA), sem as transferências entre órgãos do mesmo governo. \"A cada R$ 100\" divide o gasto de cada área pelo total do ano.",
      },
      {
        titulo: "Investimentos, salários e dívida",
        texto:
          "Do Anexo I-D (despesa por natureza): investimentos são obras, instalações e equipamentos; salários incluem pessoal ativo, aposentadorias, pensões e encargos; dívida soma juros e amortização.",
      },
      {
        titulo: "Por morador",
        texto: "O gasto dividido pela população que o próprio Tesouro usa para aquele governo.",
      },
      {
        titulo: "Comparação",
        texto:
          "Entre parênteses, a fatia de cada área no conjunto dos governos estaduais (para um estado) ou no conjunto das prefeituras do estado (para uma prefeitura): soma do que todos gastaram na área dividida pela soma dos totais.",
      },
    ],
  },
  prisoes: {
    fonte: "Senappen, SISDEPEN: Levantamento Nacional de Informações Penitenciárias, uma planilha por semestre com os números de cada unidade prisional.",
    itens: [
      {
        titulo: "Pessoas presas",
        texto:
          "Soma da população prisional das unidades com cela física do sistema estadual. Quem está em prisão domiciliar, com ou sem tornozeleira, é mostrado à parte.",
      },
      {
        titulo: "Vagas e presos por vaga",
        texto:
          "Vagas são a capacidade informada pelas unidades (masculina e feminina). Presos por vaga divide as pessoas presas em cela pelas vagas; acima de 1, há mais pessoas do que lugares.",
      },
      {
        titulo: "Por 100 mil moradores",
        texto:
          "Pessoas presas em cela divididas pela população do estado no Censo 2022, do IBGE, vezes 100 mil. Permite comparar estados de tamanhos diferentes.",
      },
      {
        titulo: "Comparação com um ano antes",
        texto:
          "O último semestre contra o mesmo semestre do ano anterior. Mudanças na forma de preencher o formulário entre um ciclo e outro podem mexer nos números.",
      },
      {
        titulo: "Quem são",
        texto:
          "Idade, cor ou raça e escolaridade do semestre mais recente (itens 5.1, 5.2 e 5.6 do formulário). As porcentagens são sobre as pessoas com a informação preenchida; nem toda unidade preenche tudo.",
      },
      {
        titulo: "Crimes",
        texto:
          "Incidências por tipo penal (item 5.14): cada crime pelo qual a pessoa responde conta uma vez, então a soma passa do número de pessoas. Inclui presos provisórios, ainda sem julgamento.",
      },
      {
        titulo: "Trabalho, estudo e mortes",
        texto:
          "Pessoas em trabalho (6.1, todas as modalidades) e em ensino formal ou cursos (6.3), divididas pelas pessoas presas em cela. Mortes do semestre por causa informada (6.8), por mil pessoas presas.",
      },
    ],
  },
  custo_vida: {
    fonte: "Os dados das páginas de cada tema: ANP (combustíveis), ANEEL (tarifas de energia), IBGE (IPCA) e Banco Central (imóveis financiados e salário mínimo).",
    itens: [
      {
        titulo: "Sem índice próprio",
        texto:
          "Não juntamos os itens num número só: cada um mostra a própria variação em 12 meses. Somar itens diferentes exigiria escolher pesos, e o peso de cada conta muda de família para família. Na calculadora, os pesos são o seu consumo.",
      },
      {
        titulo: "Variação de cada item",
        texto:
          "Combustíveis e gás: preço médio do mês contra o mesmo mês do ano anterior (ANP). Luz: tarifa média das distribuidoras do estado, com o reajuste anual que começou nos últimos 12 meses (ANEEL), sem impostos e bandeira. Mercado: IPCA de alimentação no domicílio. Imóvel: valor típico dos imóveis financiados nos últimos 12 meses contra os 12 anteriores.",
      },
      {
        titulo: "Inflação da região mais próxima",
        texto:
          "O IPCA é medido em 16 lugares (10 regiões metropolitanas, Brasília e 5 capitais). Para os estados sem medição própria, usamos a região mais próxima: Rio Branco para Rondônia e Amazonas, Belém para Amapá e Roraima, São Luís para o Piauí, Recife para Rio Grande do Norte, Paraíba e Alagoas, Curitiba para Santa Catarina, Campo Grande para Mato Grosso e Brasília para Tocantins.",
      },
      {
        titulo: "Calculadora",
        texto:
          "Multiplica o que você digitou pelo preço de hoje e divide pela variação de 12 meses para saber quanto o mesmo consumo custava há um ano. A conta é feita no seu aparelho; nada é enviado.",
      },
    ],
  },
  moradia: {
    fonte: "Banco Central (Informações do Mercado Imobiliário, dados abertos), IBGE (SINAPI, tabela 2296) e IBGE (Censos 2010 e 2022, tabelas 1310 e 4711).",
    itens: [
      {
        titulo: "Valor típico do imóvel financiado",
        texto:
          "O Banco Central publica, por estado e mês, o valor de compra do meio da lista (a mediana) dos imóveis financiados. No cartão, usamos a mediana desses valores nos últimos 12 meses e comparamos com os 12 meses anteriores. Só entram imóveis comprados com financiamento; compras à vista ficam de fora. Os valores são em reais da época, sem descontar a inflação.",
      },
      {
        titulo: "Meses ainda incompletos",
        texto:
          "Os registros dos meses mais recentes chegam aos poucos ao Banco Central. Um mês só entra quando o número de imóveis financiados chega a pelo menos 60% do normal dos 12 meses anteriores; antes disso, fica de fora.",
      },
      {
        titulo: "Crédito e juros",
        texto:
          "Crédito contratado por pessoas físicas para imóveis no SFH (Sistema Financeiro da Habitação) e com recursos do FGTS, somado em 12 meses. Os juros são a média do último mês completo, em % ao ano.",
      },
      {
        titulo: "Custo de construção",
        texto:
          "Custo médio do m² do SINAPI (IBGE e Caixa): materiais e mão de obra de uma obra padrão, sem terreno, por estado. A variação compara o último mês com o mesmo mês do ano anterior.",
      },
      {
        titulo: "Reajuste do aluguel",
        texto:
          "Multiplica as variações mensais do índice escolhido (IGP-M da FGV ou IPCA do IBGE, pelo Banco Central e pelo IBGE) nos 12 meses publicados antes do mês do reajuste. Quanto os aluguéis subiram usa o item \"aluguel residencial\" do IPCA, acumulado em 12 meses, nos lugares onde o IBGE mede a inflação.",
      },
      {
        titulo: "Casas vazias",
        texto:
          "Domicílios particulares vagos (sem morador no dia da visita do recenseador) divididos por todos os domicílios particulares, nos Censos 2010 e 2022. Os de uso ocasional (temporada, fim de semana) são contados à parte. Um domicílio vago pode estar à venda, para alugar, em reforma, em inventário ou fechado por outro motivo: o Censo não separa esses casos.",
      },
    ],
  },
  desmatamento: {
    fonte: "INPE, plataforma TerraBrasilis: taxas do PRODES Amazônia Legal, área mapeada do PRODES nos seis biomas e avisos do DETER (Amazônia Legal e Cerrado).",
    itens: [
      {
        titulo: "Ano PRODES",
        texto:
          "Vai de 1º de agosto a 31 de julho e leva o nome do ano em que termina: o PRODES 2026 é o desmatamento de agosto de 2025 a julho de 2026. Os avisos do DETER seguem o mesmo calendário.",
      },
      {
        titulo: "Taxa e área mapeada",
        texto:
          "A taxa (só na Amazônia Legal) é a estimativa oficial do INPE para o ano inteiro, com correção das áreas sob nuvem. A área mapeada é a soma dos polígonos desmatados vistos nas imagens, por estado e município, em cada bioma. No município, somamos os biomas que ele tem.",
      },
      {
        titulo: "Avisos comparados com o ano anterior",
        texto:
          "Somamos os avisos de desmatamento (corte raso, com vegetação e mineração) de agosto até o último mês completo e comparamos com os mesmos meses do ano anterior. O mês em andamento fica de fora, para não comparar um mês pela metade.",
      },
      {
        titulo: "Municípios",
        texto:
          "Ordenados pela área mapeada no último ano em que todos os biomas do estado já foram publicados. Os avisos são dos últimos 12 meses completos.",
      },
    ],
  },
  temperatura: {
    fonte: "Open-Meteo: reanálise ERA5 do Copernicus (histórico diário desde 1981) e modelos de previsão do tempo (próximos 7 dias).",
    itens: [
      {
        titulo: "Normal para a época",
        texto:
          "Para cada dia do ano, juntamos as máximas e as mínimas da mesma capital nos 30 anos completos mais recentes, num intervalo de 7 dias para cada lado. O normal é a mediana. \"Muito quente\" é a máxima passar do percentil 90 (a que só 1 em cada 10 dias daquela época alcançava), e \"mais quente\", passar a mediana em mais de 1 °C. No frio vale o mesmo com a mínima: \"muito frio\" abaixo do percentil 10 e \"mais frio\" mais de 1 °C abaixo da mediana.",
      },
      {
        titulo: "Previsão ajustada",
        texto:
          "O modelo de previsão e o ERA5 não medem igual: um costuma ficar um pouco acima ou abaixo do outro. Comparamos os dois nos últimos 60 dias e tiramos essa diferença típica (a mediana) da previsão antes de compará-la com o normal.",
      },
      {
        titulo: "Dias muito quentes e noites muito frias por ano",
        texto:
          "Quantos dias do ano passaram do percentil 90 da máxima normal daquela época, e quantas noites ficaram abaixo do percentil 10 da mínima. Ao contrário de um limite fixo, como 35 °C, a conta funciona igual em Porto Alegre e em Teresina. Só entram anos com pelo menos 360 dias de dado.",
      },
      {
        titulo: "Histórico aos poucos",
        texto:
          "A API gratuita limita quantos dados podem ser baixados por dia. Por isso o histórico de cada capital entra aos poucos, 6 anos a cada atualização, do mais recente para o mais antigo, e fica guardado.",
      },
    ],
  },
  desastres: {
    fonte: "Atlas Digital de Desastres no Brasil (Ministério da Integração e do Desenvolvimento Regional), a partir do S2iD.",
    itens: [
      {
        titulo: "Seca agora",
        texto:
          "Vem do Índice Integrado de Seca (IIS) do Cemaden, que junta falta de chuva, umidade do solo e situação da vegetação nos últimos 3 meses e dá uma classe a cada município: normal, seca fraca, moderada, severa, extrema ou excepcional. Contamos como \"em seca\" os municípios com seca moderada ou pior. \"Meses seguidos\" conta os meses até o mais recente com seca moderada ou pior; o índice de 6 meses aparece ao lado. Seca aqui é em relação ao normal de cada lugar, não falta de água na torneira.",
      },
      {
        titulo: "Últimos 10 anos",
        texto:
          "Os números em destaque contam os registros dos 10 anos mais recentes da base, pela data do desastre. O total desde o início da base aparece na planilha.",
      },
      {
        titulo: "Um registro, um desastre",
        texto:
          "Cada registro é um desastre informado por uma prefeitura, com um número de protocolo. Registros repetidos com o mesmo protocolo contam uma vez. Uma mesma chuva que atinge várias cidades vira um registro em cada uma.",
      },
      {
        titulo: "Fora de casa",
        texto:
          "Desabrigados + desalojados, somados em todos os registros do período. A mesma pessoa pode contar mais de uma vez se saiu de casa em desastres diferentes.",
      },
      {
        titulo: "Tipos",
        texto:
          "A classificação é a do Atlas, baseada na Classificação e Codificação Brasileira de Desastres (Cobrade): estiagem e seca, enxurradas, chuvas intensas, inundações, alagamentos, vendavais, granizo, deslizamentos (movimento de massa) e outros.",
      },
    ],
  },
  saneamento: {
    fonte: "Censo Demográfico 2022 do IBGE (resultados do universo) e SINISA, do Ministério das Cidades.",
    itens: [
      {
        titulo: "Percentuais",
        texto:
          "Moradores de casas e apartamentos com o serviço ÷ todos os moradores de casas e apartamentos do lugar. Contam pessoas, não domicílios. Por isso podem diferir de números do IBGE por domicílio.",
      },
      {
        titulo: "Água da rede",
        texto:
          "Quem tem ligação com a rede geral e a usa como principal fonte de água. Quem tem ligação mas usa principalmente poço, por exemplo, conta no poço.",
      },
      {
        titulo: "Esgoto",
        texto:
          "Em rede: rede geral, pluvial ou fossa ligada à rede. Com fossa séptica: soma também a fossa séptica não ligada à rede.",
      },
      {
        titulo: "Por cor ou raça",
        texto: "As mesmas contas para cada grupo. Grupos com menos de 100 moradores no lugar não aparecem.",
      },
      {
        titulo: "Coleta seletiva",
        texto:
          "Indicador IRS0005 do SINISA: população atendida pela coleta seletiva ÷ população do município, como a prefeitura informou.",
      },
    ],
  },
  farmacia: {
    fonte: "Planilha de farmácias participantes do Programa Farmácia Popular, publicada pelo Ministério da Saúde.",
    itens: [
      {
        titulo: "Lista de farmácias",
        texto:
          "Cada linha da planilha do ministério vira uma farmácia na cidade dela. Linhas repetidas (mesmo CNPJ e endereço) contam uma vez só. O nome da cidade é ligado ao código do IBGE pelo nome.",
      },
      {
        titulo: "Nome e endereço",
        texto:
          "A planilha do ministério traz só a razão social e o endereço sem número. Pelo CNPJ, buscamos nos dados abertos da Receita Federal o nome fantasia (o da fachada), o endereço com número e CEP e a situação da empresa. Farmácias com CNPJ baixado, inapto ou suspenso saem da lista. Sem nome fantasia na Receita, fica a razão social.",
      },
      {
        titulo: "Cidades sem farmácia",
        texto: "Todas as cidades do estado (pela lista do Censo 2022) que não aparecem na planilha do ministério.",
      },
      {
        titulo: "Ver no mapa",
        texto:
          "Abre a busca do endereço no Google Maps. O ponto no mapa é a localização que o Google acha para aquele endereço, e pode não ser exata.",
      },
    ],
  },
  suas: {
    fonte:
      "Censo SUAS, do Ministério do Desenvolvimento e Assistência Social (MDS/SAGICAD), arquivos de Dados Gerais de CRAS, CREAS e Centro POP publicados no GitHub do MDS (Sagicad-MDS). A identificação das unidades vem do CadSUAS. População: Censo 2022 do IBGE.",
    itens: [
      {
        titulo: "Quais unidades entram",
        texto:
          "Todas as que responderam ao Censo SUAS do ano: na prática, quase todas as que funcionam. CREAS regionais mantidos pelo estado entram na cidade onde ficam. Abrigos, centros-dia e outras unidades da assistência social ficam de fora.",
      },
      {
        titulo: "Por 100 mil moradores",
        texto:
          "Número de unidades dividido pela população do Censo 2022, vezes 100 mil. Cidades pequenas têm números altos com um só CRAS: por isso a lista de cidades do estado mostra só as com mais de 20 mil moradores.",
      },
      {
        titulo: "Referência para o porte",
        texto:
          "CRAS: mínimo de 1 até 50 mil moradores, 2 de 50 a 100 mil, 4 de 100 a 900 mil e 8 acima de 900 mil (NOB-SUAS, Resolução CIT 4/2005). CREAS: 1 nas cidades com mais de 20 mil moradores e 1 a cada 200 mil nas de mais de 100 mil (Resolução CIT 9/2011). Abaixo da referência não quer dizer ilegal: são parâmetros de planejamento.",
      },
      {
        titulo: "Equipe mínima",
        texto:
          "Do arquivo de recursos humanos do Censo SUAS (uma linha por trabalhador, sem nomes). Conta como nível superior quem tem profissão de nível superior e não é a coordenação. Referência da NOB-RH/SUAS (Resolução CNAS 269/2006), só a parte de nível superior e a coordenação: CRAS de até 2.500 famílias, 2 técnicos com 1 assistente social; até 3.500, 3 com 2 assistentes sociais; 5.000, 4 com 2 assistentes sociais e 1 psicóloga(o). CREAS, na menor capacidade (50 pessoas): coordenação, 1 assistente social, 1 psicóloga(o) e 1 advogada(o). A equipe de nível médio e a carga horária não entram.",
      },
      {
        titulo: "Capacidade e Bolsa Família",
        texto:
          "A capacidade é o número de famílias referenciadas que cada CRAS informou (2.500, 3.500 ou 5.000). A comparação com as famílias no Bolsa Família (folha mais recente do MDS) é só uma ideia de escala: o CRAS atende todas as famílias do território, então a demanda real é maior.",
      },
      {
        titulo: "Endereço e mapa",
        texto:
          "Nome, endereço, telefone, e-mail e horário como a unidade informou. No arquivo do MDS a latitude e a longitude vêm sem a vírgula decimal; o Dado Fácil põe a vírgula onde o ponto cai perto das unidades de saúde da mesma cidade (CNES). Sem como conferir, o mapa busca pelo endereço.",
      },
    ],
  },
  ubs: {
    fonte:
      "Relação dos estabelecimentos do CNES (Cadastro Nacional de Estabelecimentos de Saúde), publicada no OpenDataSUS.",
    itens: [
      {
        titulo: "Categorias",
        texto:
          "Cada unidade entra numa categoria pelo tipo no cadastro: posto de saúde/UBS (tipos 01, 02 e unidade fluvial), urgência (UPA, pronto-socorro e unidade mista), hospital (geral, especializado e hospital-dia), CAPS, especialistas e exames (policlínica, clínica especializada, diagnóstico), hemocentro e vigilância em saúde. Unidades desativadas saem.",
      },
      {
        titulo: "Só o que atende pelo SUS",
        texto:
          "Ficam as unidades públicas e as particulares ou filantrópicas que atendem pelo SUS. Saem as só particulares, as de acesso restrito (presídios, socioeducativo, quartéis, hospitais militares, unidades só para servidores) e os órgãos que não atendem ninguém.",
      },
      {
        titulo: "Postos que não são posto",
        texto:
          "Algumas unidades aparecem no cadastro como UBS, mas são outra coisa. Pelo nome, as de vigilância, zoonoses e endemias vão para Vigilância; serviços especializados (práticas integrativas, especialidades, reabilitação, CAPS, laboratório) vão para Especialistas; equipes que circulam entre as UBS (eMulti, NASF) saem. Um nome que também diz UBS fica como posto. Entre os postos, empresas e órgãos estaduais sem atendimento SUS saem.",
      },
      {
        titulo: "Endereço, telefone e turno",
        texto:
          "Como estão no cadastro, informados por cada prefeitura. O turno é o período em que a unidade diz atender (por exemplo, manhã e tarde).",
      },
      {
        titulo: "Ver no mapa",
        texto:
          "Quando o cadastro tem a localização (latitude e longitude), o mapa abre no ponto exato. Sem ela, o Google Maps procura pelo nome e endereço.",
      },
    ],
  },
  bolsaFamilia: {
    fonte: "Ministério do Desenvolvimento e Assistência Social (MDS), MI Social / VIS DATA: folha de pagamento do Bolsa Família por município e mês; IBGE, Censo 2022.",
    itens: [
      {
        titulo: "Famílias e pessoas",
        texto:
          "Famílias que receberam o benefício no mês e as pessoas que vivem nelas, como o MDS publica para cada município. Estados e Brasil são a soma dos municípios.",
      },
      {
        titulo: "Valor e benefício médio",
        texto:
          "Valor repassado = total pago às famílias no mês. Benefício médio = valor repassado ÷ número de famílias. Uma família pode receber mais ou menos que a média, conforme o tamanho e a renda.",
      },
      {
        titulo: "Por 100 moradores e 12 meses",
        texto:
          "Pessoas atendidas por 100 moradores, com a população do Censo 2022. A variação em 12 meses compara as famílias do mês mais recente com o mesmo mês do ano anterior.",
      },
    ],
  },
  frota: {
    fonte: "Ministério dos Transportes, Senatran: frota de veículos registrada no Renavam, por município, tipo e combustível; IBGE, Censo 2022.",
    itens: [
      {
        titulo: "O que é contado",
        texto:
          "Veículos registrados no Detran no mês mais recente publicado. A frota é a registrada: pode incluir veículo que não roda mais, e cada um conta no município do dono, não onde circula.",
      },
      {
        titulo: "Tipos",
        texto:
          "Motos = motocicleta, motoneta e ciclomotor. Caminhonetes = caminhonete, camioneta e utilitário. Caminhões = caminhão e caminhão trator. Ônibus = ônibus e micro-ônibus. Elétricos e híbridos = combustível com elétrico ou híbrido no nome (inclui híbridos a gasolina e etanol).",
      },
      {
        titulo: "Por mil moradores e crescimento",
        texto:
          "Veículos e carros por mil moradores, com a população do Censo 2022. A comparação com um ano antes usa o mesmo mês do ano anterior; o gráfico usa a frota de dezembro de cada ano.",
      },
    ],
  },
  vacinacao: {
    fonte: "Ministério da Saúde, SI-PNI: doses aplicadas registradas na Rede Nacional de Dados em Saúde (RNDS), um arquivo por mês no OpenDataSUS; IBGE, Censo 2022.",
    itens: [
      {
        titulo: "Doses em 12 meses",
        texto:
          "Cada registro do arquivo é uma dose aplicada. Somamos as doses dos 12 meses mais recentes publicados, pelo município onde a pessoa mora (não pelo município do posto). Registros sem município de residência válido e registros que não estão com situação final ficam de fora. Estados e Brasil são a soma dos municípios.",
      },
      {
        titulo: "Por 100 moradores",
        texto:
          "Doses dos 12 meses ÷ população do Censo 2022 × 100. Uma pessoa pode tomar várias doses no ano, então o número pode passar de 100. Não é a porcentagem de pessoas vacinadas.",
      },
      {
        titulo: "Grupos de vacina e idade",
        texto:
          "Juntamos os nomes das vacinas do arquivo em grupos pela doença que previnem (por exemplo, todas as vacinas de gripe em \"Gripe (influenza)\"; penta, hexa, DTP, dT e dTpa em \"Difteria, tétano e coqueluche\"). Soros, imunoglobulinas e anticorpos (como o nirsevimabe) ficam em \"Outras vacinas\". A idade é a do registro, em anos completos.",
      },
      {
        titulo: "Por que não é cobertura vacinal",
        texto:
          "A cobertura oficial conta, para cada vacina, só a dose que completa o esquema na idade certa e divide pelo público-alvo (por exemplo, nascidos vivos). Esse cálculo é do Ministério da Saúde e está nos painéis de vacinação dele.",
      },
    ],
  },
  ips: {
    fonte: "IPS Brasil (Imazon, Fundação Avina, Amazônia 2030, Centro de Empreendedorismo da Amazônia e Social Progress Imperative): planilha com todos os municípios, em ipsbrasil.org.br; IBGE, Censo 2022 (nomes e códigos dos municípios).",
    itens: [
      {
        titulo: "Notas do município",
        texto:
          "Vêm prontas do IPS Brasil, sem mudança: a nota geral, as 3 dimensões e os 12 componentes, de 0 a 100 (quanto maior, melhor). O IPS transforma cada um dos 57 indicadores numa escala comum, junta os indicadores de cada componente e faz a média dos componentes em cada dimensão; a nota geral é a média das 3 dimensões.",
      },
      {
        titulo: "Média do estado e do Brasil",
        texto:
          "Média simples das notas dos municípios (cada município conta igual, qualquer que seja o tamanho). Por isso pode ser diferente da nota oficial do estado no relatório do IPS. Municípios sem nota num componente ficam fora da média daquele componente.",
      },
      {
        titulo: "Acima ou abaixo da média",
        texto:
          "Diferença em pontos entre a nota do lugar e a média de referência: o município é comparado com a média dos municípios do seu estado; o estado, com a média dos municípios do Brasil. Diferenças menores que meio ponto aparecem como \"perto da média\". Não mostramos posição em ranking nem listas de melhores e piores.",
      },
    ],
  },
  renda: {
    fonte: "IBGE: Censo Demográfico 2022, Trabalho e Rendimento, resultados preliminares da amostra (SIDRA, tabelas 10295, 10296 e 10301); PNAD Contínua anual, Rendimento de todas as fontes (SIDRA, tabelas 7435, 7533 e 7534); Produto Interno Bruto dos Municípios (SIDRA, tabela 5938), com a população do Censo 2022 (tabela 4709) ou a estimativa de população do ano (tabela 6579).",
    itens: [
      {
        titulo: "Renda por pessoa (Censo)",
        texto:
          "Vem pronta do IBGE, sem mudança: soma de todas as rendas dos moradores da casa em julho de 2022, dividida pelo número de moradores, em domicílios particulares permanentes (pensionistas, empregados domésticos e parentes deles ficam fora da conta, como faz o IBGE). Média e mediana por município, estado e Brasil; a média por cor ou raça usa a cor declarada de cada morador.",
      },
      {
        titulo: "Até 1/4 de salário mínimo",
        texto:
          "Moradores com renda por pessoa de até R$ 303 (1/4 do salário mínimo de R$ 1.212 em 2022), somados aos que moram em casa sem renda nenhuma, divididos por todos os moradores. É a mesma conta do informativo do IBGE (13,3% no Brasil).",
      },
      {
        titulo: "Índice de Gini",
        texto:
          "Vem pronto do IBGE. No Censo 2022 ele foi publicado só para o Brasil, as regiões e os estados; não existe o Gini por município nesta divulgação, e o site não calcula um por conta própria.",
      },
      {
        titulo: "Série da PNAD Contínua",
        texto:
          "Gini, renda média por pessoa e a média dos 10% com mais renda e dos 40% com menos renda vêm prontos do IBGE, de 2012 até o último ano publicado, para o Brasil e cada estado. Os valores em reais são do IBGE já corrigidos pela inflação, a preços do último ano, para os anos poderem ser comparados. A razão 10/40 é a divisão das duas médias.",
      },
      {
        titulo: "Economia da cidade: PIB per capita",
        texto:
          "PIB do município, do estado ou do Brasil (pronto do IBGE, a preços do ano) dividido pelos moradores, como faz o IBGE: para 2022 e 2023, a população do Censo 2022; para outros anos, a estimativa de população do IBGE para o ano. Mostramos o último ano publicado. O PIB mede o que é produzido no lugar, não o que os moradores ganham: por isso aparece ao lado da renda por pessoa do Censo, sem entrar na mesma conta.",
      },
      {
        titulo: "Economia da cidade: peso de cada setor",
        texto:
          "Valor adicionado da agropecuária, da indústria, dos serviços (sem a administração pública) e da administração pública (escolas, saúde, segurança e previdência públicas), prontos do IBGE, cada um dividido pela soma dos quatro. Usamos o último ano em que o IBGE publicou os setores: para 2022 e 2023 ele publicou só o PIB total, por causa da mudança do ano-base das Contas Nacionais. O ano de cada parte aparece ao lado do número.",
      },
      {
        titulo: "Comparação com o estado e o Brasil",
        texto:
          "PIB per capita: diferença em porcentagem; setores: o valor do estado (ou do Brasil) aparece ao lado. Renda: diferença em porcentagem; até 1/4 de salário mínimo: diferença em pontos percentuais; Gini: diferença no índice. Diferenças muito pequenas aparecem como \"perto\". Não mostramos ranking nem listas de maiores e menores.",
      },
    ],
  },
  mundo: {
    fonte: "Banco Mundial, World Development Indicators (api.worldbank.org), que reúne dados dos institutos de estatística dos países e de órgãos como ONU, OIT e OMS.",
    itens: [
      {
        titulo: "Dado mais recente",
        texto:
          "Para cada país e indicador, mostramos o último ano com valor publicado, sem mudança no número. Como os países publicam em ritmos diferentes, o ano aparece ao lado de cada valor.",
      },
      {
        titulo: "PIB em dólar e PIB por pessoa em PPC",
        texto:
          "O PIB (tamanho da economia) está em dólares do ano, convertidos pelo câmbio médio. O PIB por pessoa está em paridade do poder de compra (PPC), que corrige as diferenças de preço entre países; é uma média e não diz quanto cada pessoa ganha.",
      },
      {
        titulo: "Em relação ao Brasil",
        texto:
          "População, PIB, PIB por pessoa, emissões e área são comparados por divisão (\"2,5 vezes o Brasil\" ou \"40% do Brasil\"; entre 95% e 105% aparece como \"parecido\"). Porcentagens, anos, mortes por mil e filhos por mulher são comparados pela diferença (\"3,2 pontos percentuais a mais que o Brasil\"). A comparação usa o último valor de cada um, mesmo quando os anos são diferentes.",
      },
      {
        titulo: "Mundo e América Latina",
        texto:
          "Os valores do mundo e da América Latina e Caribe são os calculados pelo próprio Banco Mundial (totais e médias ponderadas pela população ou pela economia, conforme o indicador). Não fazemos ranking nem classificamos países.",
      },
    ],
  },
  transportePublico: {
    fonte: "IBGE, IPCA (tabela 7060 do SIDRA, desde janeiro de 2020), e mapeamento colaborativo e público das cidades com tarifa zero universal.",
    itens: [
      {
        titulo: "Quanto subiu",
        texto:
          "O IBGE publica quanto cada preço variou em cada mês. Juntamos os meses (multiplicando as variações) para saber quanto subiu desde janeiro de 2020, nos últimos 12 meses e no ano. Se faltar algum mês, o valor aparece como \"sem dado\".",
      },
      {
        titulo: "Comparação com a inflação",
        texto:
          "A inflação geral é o IPCA completo da mesma área e do mesmo período. A diferença está em pontos percentuais: se o ônibus subiu 30% e a inflação 25%, são 5 pontos acima.",
      },
      {
        titulo: "Gráfico e meses de alta",
        texto:
          "No gráfico, dezembro de 2019 vale 100 para o ônibus e para a inflação. Listamos os meses em que o ônibus urbano subiu 3% ou mais, que costumam ser os meses de reajuste, mas o IBGE não informa a data do reajuste.",
      },
      {
        titulo: "Tarifa zero",
        texto:
          "Entram as cidades da planilha com código do IBGE, sem repetição, em ordem de estado e nome. Mostramos o que a planilha traz (ano de início, população de 2024 e tipo de transporte), sem conferir cidade por cidade.",
      },
    ],
  },
};
