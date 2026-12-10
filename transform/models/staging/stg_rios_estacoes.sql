-- Estações de rio da ANA mostradas no site
select
    cast("codigo" as bigint)              as codigo,
    "uf"                                  as uf,
    "estacao"                             as estacao,
    "rio"                                 as rio,
    "municipio"                           as municipio,
    cast("capital" as integer) = 1        as capital,
    try_cast("area" as double)            as area,
    try_cast("latitude" as double)        as latitude,
    try_cast("longitude" as double)       as longitude,
    cast("ordem" as integer)              as ordem
from {{ source('raw', 'rios_estacoes') }}
