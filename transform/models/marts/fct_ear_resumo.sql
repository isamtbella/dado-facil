-- Nível no dia mais recente, contra o mesmo dia do ano anterior e a média dos anos anteriores
with ref as (select max(data) as data from {{ ref('fct_ear_diario') }} where local = 'SIN'),

atual as (
    select d.* from {{ ref('fct_ear_diario') }} d, ref where d.data = ref.data
),

historico as (
    select d.local, avg(d.pct) as media, min(d.pct) as minimo, count(*) as anos
    from {{ ref('fct_ear_diario') }} d, ref
    where d.ano < year(ref.data) and d.dia_ano = dayofyear(ref.data)
    group by d.local
),

capacidade_total as (select ear_max as total from atual where local = 'SIN')

select
    a.local,
    case a.local
        when 'SIN' then 'Brasil (todo o sistema)'
        when 'SE' then 'Sudeste/Centro-Oeste'
        when 'S' then 'Sul'
        when 'NE' then 'Nordeste'
        when 'N' then 'Norte'
    end                                                       as nome,
    a.data,
    a.pct,
    ant.pct                                                   as pct_ano_anterior,
    round(h.media, 1)                                         as media_historica,
    round(h.minimo, 1)                                        as minimo_historico,
    h.anos                                                    as anos_historico,
    round(100 * a.ear_max / c.total, 0)                       as participacao_pct
from atual a
cross join capacidade_total c
left join {{ ref('fct_ear_diario') }} ant on ant.local = a.local and ant.data = a.data - interval 1 year
left join historico h on h.local = a.local
