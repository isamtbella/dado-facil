-- Pontualidade por companhia no mês mais recente: no Brasil (local = 'BR') e em cada aeroporto
with ultimo as (select max(mes) as mes from {{ ref('stg_voos') }}),

base as (
    select origem as local, empresa, sum(voos) as voos, sum(cancelados) as cancelados,
           sum(no_horario) as no_horario, sum(atrasados) as atrasados
    from {{ ref('stg_voos') }} where mes = (select mes from ultimo) group by 1, 2
    union all
    select 'BR', empresa, sum(voos), sum(cancelados), sum(no_horario), sum(atrasados)
    from {{ ref('stg_voos') }} where mes = (select mes from ultimo) group by 2
)

select
    b.local,
    b.empresa,
    coalesce(c.nome, b.empresa)                                                         as companhia,
    b.voos,
    round(100.0 * b.no_horario / nullif(b.no_horario + b.atrasados + b.cancelados, 0), 1) as pct_no_horario,
    round(100.0 * b.cancelados / nullif(b.no_horario + b.atrasados + b.cancelados, 0), 1) as pct_cancelados
from base b
left join {{ ref('companhias') }} c on c.icao = b.empresa
