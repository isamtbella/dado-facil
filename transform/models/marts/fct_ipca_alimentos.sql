-- Itens e subitens de alimentação no mês mais recente: variação no mês e em 12 meses
with ultimo as (select max(mes) as mes from {{ ref('stg_ipca') }})

select
    s.local,
    s.codigo,
    s.categoria,
    case length(s.codigo) when 4 then 'item' when 7 then 'subitem' end   as nivel,
    max(s.valor) filter (where s.variavel = '12m')                        as var_12m,
    max(s.valor) filter (where s.variavel = 'mes')                        as var_mes
from {{ ref('stg_ipca') }} s, ultimo u
where s.mes = u.mes and s.codigo similar to '1[12][0-9]{2}([0-9]{3})?'
group by 1, 2, 3, 4
