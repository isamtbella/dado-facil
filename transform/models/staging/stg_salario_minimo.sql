-- Salário mínimo nacional (Banco Central, SGS 1619), um valor por mês
select
    cast("data" as date)          as data,
    try_cast("valor" as double)   as valor
from {{ source('raw', 'salario_minimo') }}
where try_cast("valor" as double) > 0
