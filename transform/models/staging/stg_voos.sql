-- Voos domésticos regulares por mês, companhia e aeroporto de origem (agregados pelo coletor)
select
    cast("mes" || '-01' as date)                             as mes,
    upper(trim("empresa"))                                   as empresa,
    upper(trim("origem"))                                    as origem,
    try_cast(try_cast("voos" as double) as integer)          as voos,
    try_cast(try_cast("cancelados" as double) as integer)    as cancelados,
    try_cast(try_cast("no_horario" as double) as integer)    as no_horario,
    try_cast(try_cast("atrasados" as double) as integer)     as atrasados,
    try_cast(try_cast("sem_info" as double) as integer)      as sem_info
from {{ source('raw', 'voos') }}
where "mes" is not null
