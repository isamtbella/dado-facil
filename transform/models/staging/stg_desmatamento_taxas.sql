-- Taxa anual de desmatamento (PRODES Amazônia Legal), km² por estado; o ano vai de agosto a julho
select
    cast("ano" as integer)            as ano,
    "uf"                              as uf,
    try_cast("taxa_km2" as double)    as taxa_km2
from {{ source('raw', 'desmatamento_taxas') }}
where try_cast("taxa_km2" as double) is not null
