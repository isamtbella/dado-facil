# Dado Fácil

Portal de dados públicos de utilidade pública, em linguagem simples. No ar em **[dado-facil.vercel.app](https://dado-facil.vercel.app)**.

A pessoa escolhe o estado uma vez (fica salvo só no aparelho) e a página inicial mostra um card por tema com o resumo de lá; cada página abre direto no estado escolhido.

**Temas no ar**
- **Dengue e chikungunya** nas 27 capitais: nível de alerta, tendência e casos estimados, semana a semana. Fonte: [InfoDengue](https://info.dengue.mat.br) (Fiocruz/FGV).
- **Queimadas e fumaça**, numa página só:
  - **Qualidade do ar** nas capitais (no topo da página): média da semana e dias com partículas finas (PM2.5) acima do limite da OMS, mês a mês. Estimativa do modelo [CAMS](https://atmosphere.copernicus.eu/) (Copernicus), via [Open-Meteo](https://open-meteo.com/en/docs/air-quality-api); para o ar de hoje, o site aponta o [SISAM do INPE](https://data.inpe.br/queimadas/sisam/).
  - **Focos de queimadas** por estado e município: satélite de referência, contra o ano anterior e a média dos últimos 10 anos. Fonte: [Programa Queimadas do INPE](https://data.inpe.br/queimadas/situacao-atual).
- **Voos**: pontualidade e cancelamentos dos voos domésticos por aeroporto e companhia (no horário = decolou até 15 min depois do previsto). Fonte: [VRA da ANAC](https://sistemas.anac.gov.br/dadosabertos/) (Voos e operações aéreas → Voo Regular Ativo).
- **Água e energia**: nível dos reservatórios das hidrelétricas (Brasil e por região, contra a média para a época), a bandeira tarifária e a tarifa residencial de cada distribuidora (com simulador de consumo). Fontes: [ONS](https://dados.ons.org.br/dataset/ear-diario-por-subsistema) e [ANEEL](https://dadosabertos.aneel.gov.br/dataset/bandeiras-tarifarias).
- **Emprego formal**: saldo de vagas com carteira assinada por estado, setor e cidade, e salário médio de admissão, também por sexo e por cor ou raça. Fonte: [Novo Caged](https://www.gov.br/trabalho-e-emprego/pt-br/acesso-a-informacao/acoes-e-programas/programas-projetos-acoes-obras-e-atividades/estatisticas-trabalho/novo-caged) (MTE).
- **Preço dos alimentos**: quanto cada alimento subiu ou caiu no mês e em 12 meses, contra a inflação geral. Fonte: [IPCA do IBGE](https://sidra.ibge.gov.br/tabela/7060) (SIDRA, tabela 7060).
- **Acidentes nas rodovias federais**: mortes, feridos graves e acidentes nas BRs por estado, contra o mesmo período do ano anterior, trechos de 10 km com mais mortes, principais causas e horários. Fonte: [dados abertos da PRF](https://www.gov.br/prf/pt-br/acesso-a-informacao/dados-abertos/dados-abertos-da-prf) (acidentes agrupados por ocorrência).
- **Impostos do seu estado**: ICMS geral e IPVA de cada estado (tabela conferida à mão, em `web/src/lib/impostos.ts`), o ICMS fixo dos combustíveis e quem cobra cada imposto (União, estado ou município).
- **Pergunte ao Dado Fácil** (`/pergunte/`): chat que responde com os números do site (RAG com Gemini). O site é estático, então a pergunta vai para o back-end da IsA no Render (repositório isa-chatbot-api, rota `/api/dado-facil/perguntar`), que busca os JSON publicados aqui, recorta o lugar da pergunta e manda ao Gemini com a instrução de usar só esses números.
- **Nível dos rios**: até 4 estações por estado (a da capital e as dos maiores rios), com o nível de hoje, se subiu ou desceu em 7 dias e se está acima ou abaixo do normal da época (percentis 10 e 90 dos 10 anos anteriores, ±7 dias), mais o maior e o menor nível medidos. Fonte: [HidroWebService da ANA](https://www.ana.gov.br/hidrowebservice/swagger-ui/index.html), com login guardado nos segredos `ANA_USUARIO` e `ANA_SENHA`; os anos fechados do histórico ficam em `data/cache/rios`.
- **Enchentes e secas**: quantos desastres cada cidade registrou na Defesa Civil (enchentes, enxurradas, alagamentos, secas, vendavais, deslizamentos), quantos tiveram emergência reconhecida pelo governo federal, quantas pessoas saíram de casa e os registros mais recentes. Fonte: [Atlas Digital de Desastres no Brasil](https://atlasdigital.mdr.gov.br/) (MIDR), a partir do S2iD.
- **Água, esgoto e lixo**: quanto da população de cada cidade e estado tem água da rede, esgoto em rede (ou fossa séptica) e lixo coletado, também por cor ou raça, e a cobertura da coleta seletiva (informada pelas prefeituras ao [SINISA](https://www.gov.br/cidades/pt-br/acesso-a-informacao/acoes-e-programas/saneamento/sinisa/resultados-sinisa/resultados-sinisa-2025)). Fonte: [Censo Demográfico 2022 do IBGE](https://sidra.ibge.gov.br/pesquisa/censo-demografico/demografico-2022/universo-caracteristicas-dos-domicilios) (resultados do universo).
- **Frota de veículos**: carros, motos, caminhonetes, caminhões, ônibus e elétricos/híbridos por estado e município, por mil moradores, contra um ano antes e frota de dezembro de cada ano. Fonte: [Senatran](https://www.gov.br/transportes/pt-br/assuntos/transito/conteudo-Senatran) (frota registrada no Renavam).
- **Bolsa Família**: famílias e pessoas atendidas, valor pago no mês, benefício médio e variação em 12 meses por estado e município, com série mensal. Fonte: [MI Social / VIS DATA do MDS](https://aplicacoes.mds.gov.br/sagi/servicos/misocial) (totais por município, sem dados de pessoas).
- **Vacinação**: doses aplicadas nos últimos 12 meses por estado e município (pelo município onde a pessoa mora), por grupo de vacina e por faixa de idade, com série mensal. Não é cobertura vacinal. Fonte: [microdados do SI-PNI no OpenDataSUS](https://opendatasus.saude.gov.br/dataset/doses-aplicadas-pelo-programa-de-nacional-de-imunizacoes-pni-2025) (Ministério da Saúde, sem dados de pessoas).
- **Farmácia Popular**: endereços das farmácias credenciadas por cidade, com link para o mapa, quantas cidades de cada estado têm farmácia e o que levar para retirar os remédios. Fonte: planilha de farmácias participantes do [Ministério da Saúde](https://www.gov.br/saude/pt-br/composicao/sectics/farmacia-popular).
- **Unidades de saúde**: o que atende pelo SUS em cada cidade, por categoria (posto de saúde/UBS, urgência, hospital, CAPS, especialistas e exames, hemocentro e vigilância em saúde), com endereço, telefone, turno, mapa e como chegar (com ou sem encaminhamento). Ficam fora as só particulares, as de acesso restrito e os órgãos que não atendem; postos cadastrados que são outra coisa mudam de categoria pelo nome. Fonte: [CNES](https://cnes.datasus.gov.br/) (OpenDataSUS).
- **Dólar e inflação**: cotação oficial do dólar (PTAX) com a variação em 30 dias e 12 meses, inflação em 12 meses contra a meta, o que mais subiu por grupo de gastos e região, e quanto o dinheiro vale hoje. Fontes: [Banco Central (SGS, série 1)](https://dadosabertos.bcb.gov.br/dataset/1-taxa-de-cambio---livre---dolar-americano--venda---diario) e [IPCA do IBGE](https://sidra.ibge.gov.br/tabela/1737).
- **Combustíveis e gás**: preço médio da gasolina, etanol, diesel S10 e botijão de gás por cidade e estado, se compensa o etanol, quanto do preço é ICMS, os postos com menor preço na pesquisa e os postos com preço bem acima do normal da cidade (mediana + 3 desvios robustos). Fonte: [Levantamento de Preços da ANP](https://www.gov.br/anp/pt-br/centrais-de-conteudo/dados-abertos/serie-historica-de-precos-de-combustiveis).

- **Pessoas com deficiência**: porcentagem e número de pessoas com deficiência por estado e município, por sexo, idade e tipo de dificuldade, com analfabetismo e escolarização com e sem deficiência, e pessoas com diagnóstico de autismo por sexo, idade e escolarização (IBGE, Censo 2022, tabelas 10125, 10127, 10135, 10139, 10145 e 10150).
- **Dinheiro público**: em que cada governo estadual e cada prefeitura gastou no ano, por função (saúde, educação, administração...), com investimentos, pessoal e dívida ([Tesouro Nacional, SICONFI](https://apidatalake.tesouro.gov.br/docs/siconfi/), Declaração de Contas Anuais, anexos I-D e I-E, despesas liquidadas).
- **Prisões**: pessoas presas em cela, em prisão domiciliar, vagas, presos por vaga e presos provisórios por estado e semestre, desde 2017 ([Senappen, SISDEPEN](https://www.gov.br/senappen/pt-br/servicos/sisdepen/bases-de-dados), uma planilha por ciclo); presos por 100 mil moradores com a população do Censo 2022.
- **Custo de vida**: junta, por estado, a variação em 12 meses de gasolina, etanol e gás de cozinha (ANP), tarifa de energia (ANEEL, reajustes dos últimos 12 meses), comida de mercado (IPCA de alimentação no domicílio da região pesquisada mais próxima) e imóvel financiado, com a inflação oficial e o salário mínimo ([Banco Central, SGS 1619](https://api.bcb.gov.br/dados/serie/bcdata.sgs.1619/dados?formato=json)) como referência, sem índice próprio. Tem uma calculadora com o consumo da pessoa, feita no navegador. Código em `src/dadofacil/custo_vida.py`.
- **Moradia**: valor típico de compra (mediana) dos imóveis financiados, quantidade de imóveis financiados, crédito imobiliário contratado (SFH e FGTS) e juros, por estado e mês ([Banco Central, Informações do Mercado Imobiliário](https://dadosabertos.bcb.gov.br/dataset/informacoes-do-mercado-imobiliario), API Olinda; meses ainda incompletos ficam de fora); custo do m² da construção por estado ([IBGE, SINAPI](https://sidra.ibge.gov.br/tabela/2296)); domicílios vagos e de uso ocasional por estado e município nos Censos 2010 e 2022 (IBGE, tabelas 1310 e 4711); calculadora de reajuste do aluguel pelo IGP-M ([Banco Central, SGS 189](https://api.bcb.gov.br/dados/serie/bcdata.sgs.189/dados?formato=json)) ou IPCA, e o item "aluguel residencial" do IPCA acumulado em 12 meses por região (IBGE, tabela 7060).
- **Desmatamento**: taxa anual oficial do PRODES na Amazônia Legal por estado (desde 1988), área desmatada mapeada pelo PRODES nos seis biomas por estado e município, e avisos mensais do DETER (Amazônia Legal e Cerrado) comparados com os mesmos meses do ano anterior, no calendário de agosto a julho. Fonte: [INPE, TerraBrasilis](https://terrabrasilis.dpi.inpe.br/) (arquivos do painel e WFS do GeoServer, sem cadastro).
- **Temperatura**: máxima, mínima e sensação térmica dos próximos 7 dias nas capitais contra o normal da época (percentis dos 30 anos mais recentes), dias muito quentes e noites muito frias por ano, e os dias mais quentes e as noites mais frias desde 1981. Histórico da reanálise ERA5 e previsão do tempo, pela API aberta do [Open-Meteo](https://open-meteo.com/); a previsão é ajustada pela diferença típica para o ERA5 nos últimos 60 dias. O histórico entra aos poucos (6 anos por capital a cada execução) por causa da cota gratuita.

**Compare estados** (`/comparar/`): escolha dois estados e veja, tema por tema, o valor e a posição de cada um entre os 27, em proporções (por morador do Censo 2022, por km² de território, preço médio, porcentagem), com o ranking completo de cada indicador. Montado no fim da exportação a partir dos arquivos já publicados de cada tema (`src/dadofacil/comparar.py`).

**Laboratório** (experimental, separado dos dados oficiais)
- **Chance de atraso de voo**: regressão logística (scikit-learn) treinada com o histórico do VRA da ANAC, por aeroporto, companhia, horário, dia da semana e mês. Testada nos dois meses mais recentes (AUC, erro de Brier e calibração) antes de ir para o site, que calcula a probabilidade no navegador a partir dos coeficientes. Comparado, nos mesmos meses de teste, com um modelo de árvores (HistGradientBoosting), e com a importância de cada fator por permutação. Código em `src/dadofacil/modelos/atraso_voos.py`.
- **Focos de queimada no próximo mês**: regressão de Poisson (scikit-learn) com o histórico de focos do INPE por estado e mês. Usa o normal do mês (média dos anos anteriores) e a anomalia do mês anterior; a faixa provável vem dos erros reais do modelo. Testada nos 24 meses mais recentes contra a média histórica e o mês anterior. Código em `src/dadofacil/modelos/queimadas_previsao.py`.
- **Bandeira tarifária no próximo mês**: regressão logística multinomial (scikit-learn) com o nível dos reservatórios do país (ONS), a variação em 30 dias, a bandeira do mês anterior, a época do ano e o custo de gerar energia ([CMO semanal do ONS](https://dados.ons.org.br/dataset/cmo-semanal), base do preço de mercado). Validação com origem móvel (cada um dos 24 meses mais recentes previsto por um modelo treinado só com os anteriores) contra repetir a bandeira anterior e a cor mais comum. Na cor, repetir é difícil de bater; o ganho está nas chances (erro de Brier ~30% menor que repetir nos dados reais, puxado pelo CMO). Chuva nos rios (ENA) e nível contra o normal foram testados e não ajudaram. O simulador refaz a conta no navegador. Código em `src/dadofacil/modelos/bandeira_previsao.py`.
- **Dengue nas próximas semanas**: regressão de Poisson (scikit-learn), um modelo por antecedência (1 a 4 semanas), com o nível e a tendência recentes dos casos estimados do InfoDengue nas capitais. Testada nas 26 semanas mais recentes contra repetir a última semana, com faixa provável de 80%. Código em `src/dadofacil/modelos/dengue_previsao.py`.
- **Cidades parecidas com a sua**: agrupamento k-means (scikit-learn) das cidades pelo tamanho, saneamento (Censo 2022) e postos de saúde por morador (CNES), com o número de grupos escolhido pela silhueta e a estabilidade medida pelo índice de Rand ajustado; as 5 cidades mais parecidas vêm dos vizinhos mais próximos. Código em `src/dadofacil/modelos/cidades_parecidas.py`.
- **Gravidade dos acidentes nas rodovias**: regressão logística (scikit-learn) com os acidentes da PRF: chance de um acidente ter morte ou ferido grave por estado, rodovia, faixa de horário e dia. Mede gravidade, e não quantidade, porque a PRF não publica o volume de tráfego. Testada nos 3 meses mais recentes (AUC, Brier e calibração). Código em `src/dadofacil/modelos/gravidade_acidentes.py`.
- **Quanto o rio vai subir**: regressão linear com regularização (ridge, scikit-learn), uma por estação da ANA e antecedência (7 e 14 dias), com a variação recente do nível, o que o rio costuma fazer na época, o nível contra o normal e, em Porto Velho, os rios acima (Nova Mamoré, Guajará-Mirim e Costa Marques). Testada ano a ano (cada ano previsto por um modelo treinado só com os anteriores) contra "fica igual", "segue a tendência" e "faz o que costuma nesta época"; a previsão só é publicada nas estações onde o modelo ganha dos três. Código em `src/dadofacil/modelos/rio_previsao.py`.
- **A temperatura da sua cidade está mudando?**: regressão linear (SciPy) da média anual da máxima e da mínima, dos dias muito quentes e das noites muito frias contra o ano, por capital, com margem de 95% e teste de Mann-Kendall (vale nos dois sentidos: esquentar ou esfriar); e a diferença entre os últimos 10 anos e 1981–2010. Aparece quando o histórico tem 30 anos completos. Código em `src/dadofacil/modelos/calor_tendencia.py`.
- **O que anda junto?**: correlação de Spearman entre cada par de indicadores da página Compare estados, com teste de permutação (5.000 embaralhamentos) e correção de Benjamini-Hochberg para os muitos pares testados; só é chamada de relação clara com q < 0,10 e pelo menos 20 estados. Código em `src/dadofacil/modelos/estados_lab.py`.
- **Estados parecidos com o seu**: cada indicador vira percentil entre os estados e os 3 vizinhos de cada estado vêm da menor diferença média (pelo menos 8 temas em comum), com os temas em que mais se parecem e diferem. Código em `src/dadofacil/modelos/estados_lab.py`.
- **Acompanhamento dos modelos (MLOps)**: a cada atualização semanal, as medidas de teste de todos os experimentos vão para um histórico (`laboratorio/historico.json`), mostrado na página do Laboratório. Se a medida mais recente de um modelo fica pior que a mediana das 8 anteriores além de uma margem, o Actions mostra um aviso. Código em `src/dadofacil/modelos/monitor.py`.

## Como funciona

```
InfoDengue, IBGE e Open-Meteo (APIs) + INPE, ANAC, ONS, ANEEL, ANP e PRF (CSV) + Novo Caged (FTP) → Python → DuckDB → dbt (modelos + testes) → JSON → site Next.js estático → Vercel
```

- **Coleta** (`src/dadofacil/`): baixa os dados com novas tentativas e pausas entre chamadas. Se mais de 25% das consultas falharem, nada é publicado.
- **Queimadas**: só o satélite de referência do INPE (comparável entre anos).
- **Cache** (`data/cache/`, versionado no Git): meses e anos fechados não são baixados de novo, e se uma fonte recusar o acesso a partir do GitHub Actions (servidor nos EUA), vale a última versão guardada. Temas com cache: queimadas, voos, energia, tarifas, emprego, alimentos, combustíveis e rodovias.
- **Transformação** (`transform/`): dbt calcula a situação de cada tema (tendência, comparação com a média etc.), com testes de qualidade.
- **Falha isolada**: se a fonte de um tema cair, os outros temas são atualizados normalmente e o site mantém a última versão do tema com problema.
- **Publicação** (`web/public/dados/`): JSON lido pelo site no build. A data "atualizado em" só muda quando os dados mudam.
- **Site** (`web/`): Next.js com exportação estática, Tailwind, Recharts e ícones Lucide.
- **Contato**: a página `/contato` traz um formulário do [Tally](https://tally.so) para problemas e sugestões; as respostas ficam no Tally, e o contato de quem escreve é opcional.
- **Automação**: toda terça o GitHub Actions coleta, testa e faz o commit dos dados, e a Vercel publica sozinha.

## Rodar localmente

```bash
make instalar   # Python + Node
make amostra    # dados fictícios (sem internet)  |  make dados  → dados reais
make site       # http://localhost:3000
make testes     # ruff + pytest + lint + build
```

Enquanto os dados forem de amostra, o site exibe uma faixa de "dados de demonstração".

### Alimentar o cache a partir do Brasil

Algumas fontes recusam ou cortam acessos de fora do país, e a Action roda nos EUA. Quando um tema continua com dados antigos ou de demonstração, rode o coletor dele num computador no Brasil e envie o cache:

| Tema | Comando | Pasta do cache |
|---|---|---|
| Emprego (Novo Caged) | `python -m dadofacil.coletores.novo_caged` | `data/cache/emprego` |
| Alimentos (IBGE) | `python -m dadofacil.coletores.ibge_ipca` | `data/cache/ipca` |
| Tarifas (ANEEL) | `python -m dadofacil.coletores.aneel_tarifas` | `data/cache/tarifas` |
| Combustíveis (ANP) | `python -m dadofacil.coletores.anp_combustiveis` | `data/cache/combustiveis` |
| Rodovias (PRF) | `python -m dadofacil.coletores.prf_acidentes` | `data/cache/rodovias` |

```bash
git add data/cache && git commit -m "cache" && git push
```

Depois, rode a Action **Atualizar dados** pelo botão *Run workflow* (o *Re-run* de uma execução antiga usa o código daquela época).

### Notas sobre os dados

- **Tarifas**: a ANEEL às vezes divide a mesma resolução em dois períodos (até 31/12 e a partir de 01/01) com o mesmo valor; o coletor junta os dois para não contar como reajuste.
- **Alimentos**: o IPCA cobre 16 áreas do país. Nos estados fora da pesquisa (Rondônia, por exemplo) o site mostra o número do Brasil e avisa.
- **ICMS geral e IPVA**: mudam por lei estadual, em geral no início do ano. Confira uma vez por ano e atualize `web/src/lib/impostos.ts` (e a data de conferência no mesmo arquivo).
- **ICMS dos combustíveis**: valor fixo por litro/kg definido pelo Confaz uma vez por ano (em geral anunciado em setembro ou outubro). Quando sair o novo convênio, acrescente uma linha em `web/src/lib/impostos.ts`.
- **Emprego por sexo e cor ou raça**: o coletor guarda os códigos do arquivo do Caged em `data/cache/emprego/perfil/` e a tradução fica em `stg_emprego_perfil.sql` (sexo 1 = homem, 3 = mulher; cor ou raça 1 a 5, e 6 ou 9 = não informada). O salário médio de um grupo só aparece com pelo menos 30 admissões.
- **Enchentes e secas**: o Atlas Digital de Desastres sai uma vez por ano, então fica fora da atualização semanal. O coletor roda num computador no Brasil, acha o CSV mais recente na página de downloads do Atlas (uns 90 MB), guarda uma cópia enxuta em `data/cache/desastres/` e grava direto em `web/public/dados/desastres/`: `python -m dadofacil.coletores.atlas_desastres`, depois `git add web/public/dados/desastres`.
- **Pessoas com deficiência**: também do Censo, fora da atualização semanal. Roda uma vez no computador: `python -m dadofacil.coletores.ibge_pcd`, depois `git add web/public/dados/pcd`.
- **Dinheiro público**: as contas anuais saem uma vez por ano (até abril). Roda no computador: `python -m dadofacil.coletores.siconfi_gastos` (cerca de 17 mil consultas na primeira vez; depois usa o cache), e `git add web/public/dados/gastos`.
- **Prisões**: o SISDEPEN sai a cada semestre, então fica fora da atualização semanal. Roda no computador: `python -m dadofacil.coletores.sisdepen` (baixa só os ciclos novos), depois `git add web/public/dados/prisoes`.
- **Casas vazias (Moradia)**: também do Censo, fora da atualização semanal. Roda uma vez, num computador no Brasil: `python -m dadofacil.coletores.ibge_domicilios`, depois `git add web/public/dados/moradia/domicilios`.
- **Água, esgoto e lixo**: o Censo é uma foto de 2022, então fica fora da atualização semanal. O coletor roda uma vez, num computador no Brasil, e grava direto em `web/public/dados/saneamento/`: `python -m dadofacil.coletores.ibge_saneamento`, depois `git add web/public/dados/saneamento`. Grupos de cor ou raça com menos de 100 moradores no lugar não aparecem. A coleta seletiva sai uma vez por ano: `python -m dadofacil.coletores.sinisa_coleta_seletiva` (troque o link e o ano no início do arquivo quando sair o SINISA novo).
- **Frota de veículos**: sai todo mês; rode no computador, depois do coletor do Censo: `python -m dadofacil.coletores.senatran_frota` e `git add -A web/public/dados/frota`.
- **Bolsa Família**: a folha sai uma vez por mês e a API do MDS às vezes fica em manutenção. Rode no computador, depois do coletor do Censo: `python -m dadofacil.coletores.mds_bolsa_familia` e `git add -A web/public/dados/bolsa-familia`.
- **Vacinação**: um .zip de vários GB por mês. Rode no computador, depois do coletor do Censo: `python -m dadofacil.coletores.pni_vacinacao --teste` (confere as colunas) e `python -m dadofacil.coletores.pni_vacinacao`; depois `git add -A web/public/dados/vacinacao`. Cada mês lido vira um resumo pequeno em `data/cache/vacinacao/` (local, fora do Git) e o .zip é apagado; nas próximas vezes só os meses novos são baixados.
- **Farmácia Popular**: a lista muda sem data fixa; rode uma vez por mês, no computador, depois do coletor do Censo: `python -m dadofacil.coletores.farmacia_popular` (ou passe o arquivo baixado pelo navegador) e `git add web/public/dados/farmacia`. O coletor mostra as cidades do arquivo que não foram achadas no Censo, para conferir nomes escritos de outro jeito. Nome fantasia, endereço completo e situação do CNPJ vêm dos dados abertos da Receita: `python -m dadofacil.coletores.receita_cnpj` (baixa alguns GB, um arquivo por vez; ou passe a pasta com os Estabelecimentos*.zip já baixados) e depois o coletor da farmácia de novo. O resultado fica em `data/cache/farmacia/receita.csv.gz`.
- **Unidades de saúde**: rode uma vez por mês, no computador, depois do coletor do Censo: `python -m dadofacil.coletores.cnes_ubs` (ou passe o .zip/.csv baixado do OpenDataSUS) e `git add -A web/public/dados/ubs`. Grava um arquivo por cidade (`ubs/m/<código IBGE>.json`), para o celular baixar só a cidade escolhida.
- **Rodovias**: vale só para as BRs atendidas pela PRF; os links dos arquivos (no Google Drive) são lidos da página da PRF a cada coleta.

---
Projeto de estudo de uma analista de dados em Porto Velho/RO.
