-- Focos por mês para cada UF e para o Brasil (uf = 'BR'), com zero nos meses sem foco
with meses as (
    select distinct mes, ano, mes_num, fechado from {{ ref('stg_queimadas') }}
),

locais as (
    select uf from {{ ref('estados') }}
    union all
    select 'BR'
),

por_uf as (
    select mes, uf, sum(focos) as focos from {{ ref('stg_queimadas') }} group by 1, 2
    union all
    select mes, 'BR', sum(focos) from {{ ref('stg_queimadas') }} group by 1
)

select
    l.uf,
    m.mes,
    m.ano,
    m.mes_num,
    m.fechado,
    coalesce(p.focos, 0) as focos
from meses m
cross join locais l
left join por_uf p on p.mes = m.mes and p.uf = l.uf
