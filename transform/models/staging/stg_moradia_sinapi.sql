-- Custo médio do m² da construção (IBGE, SINAPI), em reais, por mês e estado (ou BR)
select
    "mes"                             as mes,
    "local"                           as local,
    try_cast("custo_m2" as double)    as custo_m2
from {{ source('raw', 'moradia_sinapi') }}
where try_cast("custo_m2" as double) is not null
