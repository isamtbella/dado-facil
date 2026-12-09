-- Preço da energia no mercado de curto prazo (PLD), Sudeste/Centro-Oeste, média de cada semana operativa (CCEE)
select
    cast("semana" as date)          as semana,
    try_cast("pld" as double)       as pld
from {{ source('raw', 'pld') }}
where "semana" is not null and try_cast("pld" as double) is not null
