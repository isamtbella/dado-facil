-- IPCA geral do Brasil (SIDRA 1737): variação no mês e acumulada em 12 meses, uma linha por mês
select
    cast(strptime("periodo", '%Y%m') as date)                          as mes,
    max(try_cast("valor" as double)) filter (where "variavel" = 'mes') as var_mes,
    max(try_cast("valor" as double)) filter (where "variavel" = '12m') as var_12m
from {{ source('raw', 'ipca_historico') }}
where "periodo" is not null
group by 1
