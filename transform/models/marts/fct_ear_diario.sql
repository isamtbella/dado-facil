-- Nível dos reservatórios (% da capacidade) por dia: Brasil (SIN) e cada subsistema
with por_subsistema as (
    select data, local, ear_max, ear_verificada from {{ ref('stg_ear') }} where local is not null
),

sin as (
    select data, 'SIN' as local, sum(ear_max) as ear_max, sum(ear_verificada) as ear_verificada
    from por_subsistema
    group by data
    having count(distinct local) = 4
)

select
    local,
    data,
    year(data)                                       as ano,
    dayofyear(data)                                  as dia_ano,
    ear_max,
    round(100 * ear_verificada / ear_max, 1)         as pct
from (select * from por_subsistema union all select * from sin)
where ear_max > 0
