select
    "geocode"                                                          as geocode,
    lower("doenca")                                                    as doenca,
    try_cast("SE" as integer)                                          as se,
    try_cast("SE" as integer) // 100                                   as ano,
    try_cast("SE" as integer) % 100                                    as semana,
    -- data_iniSE vem em milissegundos desde 1970 (ou já como data, dependendo da versão da API)
    coalesce(
        try_cast("data_iniSE" as date),
        cast(to_timestamp(try_cast("data_iniSE" as bigint) / 1000) as date)
    )                                                                  as data_inicio,
    try_cast("casos_est" as double)                                    as casos_estimados,
    try_cast(try_cast("casos" as double) as integer)                   as casos_notificados,
    try_cast("p_inc100k" as double)                                    as incidencia_100mil,
    try_cast(try_cast("nivel" as double) as integer)                   as nivel,
    try_cast("Rt" as double)                                           as rt,
    try_cast(try_cast("pop" as double) as bigint)                      as populacao,
    try_cast(try_cast("receptivo" as double) as integer) = 1           as clima_favoravel,
    try_cast(try_cast("transmissao" as double) as integer) = 1         as transmissao_sustentada
from {{ source('raw', 'infodengue') }}
