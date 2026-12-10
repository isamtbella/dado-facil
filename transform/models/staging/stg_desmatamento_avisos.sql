-- Avisos de desmatamento do DETER (km²), por mês (AAAA-MM), estado e município
select
    "bioma"                           as bioma,
    "mes"                             as mes,
    "uf"                              as uf,
    "municipio"                       as municipio,
    nullif("codigo", '')              as codigo,
    try_cast("area_km2" as double)    as area_km2
from {{ source('raw', 'desmatamento_avisos') }}
where try_cast("area_km2" as double) is not null
