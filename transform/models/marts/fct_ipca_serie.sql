-- Inflação acumulada em 12 meses, mês a mês: índice geral x alimentação no domicílio
select
    local,
    mes,
    max(valor) filter (where codigo = 'geral')  as geral_12m,
    max(valor) filter (where codigo = '1')      as alimentos_12m,
    max(valor) filter (where codigo = '11')     as domicilio_12m
from {{ ref('stg_ipca') }}
where variavel = '12m'
group by 1, 2
