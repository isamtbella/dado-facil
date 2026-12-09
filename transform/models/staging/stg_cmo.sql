-- Custo marginal de operação (CMO), Sudeste/Centro-Oeste, média de cada semana operativa (ONS)
select
    cast("semana" as date)          as semana,
    try_cast("cmo" as double)       as cmo
from {{ source('raw', 'cmo') }}
where "semana" is not null and try_cast("cmo" as double) is not null
