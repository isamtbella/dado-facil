-- Acidentes nas rodovias federais (PRF), um registro por ocorrência
select
    "id"                                                         as id,
    cast("data" as date)                                         as data,
    try_cast(substr("horario", 1, 2) as integer)                 as hora,
    upper("uf")                                                  as uf,
    lpad(regexp_replace("br", '\D', '', 'g'), 3, '0')            as br,
    try_cast("km" as double)                                     as km,
    "municipio"                                                  as municipio,
    "causa"                                                      as causa,
    "tipo"                                                       as tipo,
    "classificacao"                                              as classificacao,
    coalesce(try_cast(try_cast("mortos" as double) as integer), 0)         as mortos,
    coalesce(try_cast(try_cast("feridos_graves" as double) as integer), 0) as feridos_graves,
    coalesce(try_cast(try_cast("feridos_leves" as double) as integer), 0)  as feridos_leves
from {{ source('raw', 'acidentes') }}
where "data" is not null and "data" <> ''
