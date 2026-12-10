-- Área desmatada mapeada pelo PRODES (km²), por bioma, ano, estado e município
select
    "bioma"                           as bioma,
    cast("ano" as integer)            as ano,
    "nivel"                           as nivel,
    "codigo"                          as codigo,
    "nome"                            as nome,
    "uf"                              as uf,
    try_cast("area_km2" as double)    as area_km2
from {{ source('raw', 'desmatamento_incrementos') }}
where try_cast("area_km2" as double) is not null and "uf" is not null
