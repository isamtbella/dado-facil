-- Focos do satélite de referência por mês, UF e município (agregados pelo coletor)
select
    cast("mes" || '-01' as date)                         as mes,
    cast(substr("mes", 1, 4) as integer)                 as ano,
    cast(substr("mes", 6, 2) as integer)                 as mes_num,
    upper("uf")                                          as uf,
    "municipio"                                          as municipio,
    try_cast(try_cast("focos" as double) as integer)     as focos,
    lower("fechado") in ('true', '1')                    as fechado
from {{ source('raw', 'queimadas') }}
where "mes" is not null
