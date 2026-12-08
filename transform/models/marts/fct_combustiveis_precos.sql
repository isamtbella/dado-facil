-- Preço médio por mês e produto em três níveis: cidade, estado (UF) e Brasil (BR).
-- Estado e Brasil: média das cidades ponderada pelo número de postos pesquisados.
with cidades as (
    select 'cidade' as nivel, uf, municipio, mes, produto, postos, preco_medio as preco
    from {{ ref('stg_combustiveis') }}
),

estados as (
    select 'uf', uf, null, mes, produto, sum(postos), sum(preco_medio * postos) / sum(postos)
    from {{ ref('stg_combustiveis') }} group by uf, mes, produto
),

brasil as (
    select 'br', 'BR', null, mes, produto, sum(postos), sum(preco_medio * postos) / sum(postos)
    from {{ ref('stg_combustiveis') }} group by mes, produto
)

select nivel, uf, municipio, mes, produto, postos, round(preco, 3) as preco
from (select * from cidades union all select * from estados union all select * from brasil)
