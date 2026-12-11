-- Imóveis financiados e crédito imobiliário (Banco Central), por mês, estado (ou BR) e série
select
    "mes"                          as mes,
    "local"                        as local,
    "serie"                        as serie,
    try_cast("valor" as double)    as valor
from {{ source('raw', 'moradia_bcb') }}
where try_cast("valor" as double) is not null
