-- IGP-M (FGV, via Banco Central SGS 189): variação no mês, em %
select
    cast("data" as date)          as data,
    try_cast("valor" as double)   as var_mes
from {{ source('raw', 'igpm') }}
where try_cast("valor" as double) is not null
