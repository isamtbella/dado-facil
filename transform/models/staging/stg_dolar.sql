-- Dólar PTAX de venda (Banco Central), um valor por dia útil
select
    cast("data" as date)          as data,
    try_cast("valor" as double)   as valor
from {{ source('raw', 'dolar') }}
where try_cast("valor" as double) > 0
