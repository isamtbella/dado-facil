-- Bandeira tarifária de cada mês (ANEEL)
with base as (
    select
        cast("competencia" || '-01' as date)                                  as competencia,
        "bandeira"                                                            as nome_original,
        lower(strip_accents("bandeira"))                                      as b,
        try_cast("adicional" as double)                                       as adicional
    from {{ source('raw', 'bandeiras') }}
    where "competencia" is not null
)

select
    competencia,
    nome_original,
    case
        when b like '%escassez%' then 'escassez'
        when b like '%vermelha%' and (b like '%2%' or b like '%ii%') then 'vermelha2'
        when b like '%vermelha%' then 'vermelha1'
        when b like '%amarela%' then 'amarela'
        when b like '%verde%' then 'verde'
    end                                                                       as bandeira,
    -- valor publicado em R$/MWh ou R$/kWh: convertido para R$ a cada 100 kWh
    case
        when adicional is null then null
        when adicional < 1 then round(adicional * 100, 3)
        else round(adicional / 10, 3)
    end                                                                       as adicional_100kwh
from base
