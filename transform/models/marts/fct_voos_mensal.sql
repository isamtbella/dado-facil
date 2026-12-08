-- Pontualidade por mês: Brasil (local = 'BR') e cada aeroporto de origem.
-- Percentuais sobre os voos com situação conhecida (no horário + atrasados + cancelados).
with por_local as (
    select mes, origem as local, sum(voos) as voos, sum(cancelados) as cancelados,
           sum(no_horario) as no_horario, sum(atrasados) as atrasados
    from {{ ref('stg_voos') }} group by 1, 2
    union all
    select mes, 'BR', sum(voos), sum(cancelados), sum(no_horario), sum(atrasados)
    from {{ ref('stg_voos') }} group by 1
)

select
    p.*,
    no_horario + atrasados + cancelados                                            as base,
    round(100.0 * no_horario / nullif(no_horario + atrasados + cancelados, 0), 1) as pct_no_horario,
    round(100.0 * atrasados / nullif(no_horario + atrasados + cancelados, 0), 1)  as pct_atrasados,
    round(100.0 * cancelados / nullif(no_horario + atrasados + cancelados, 0), 1) as pct_cancelados,
    a.iata, a.nome, a.cidade, a.uf
from por_local p
left join {{ ref('aeroportos') }} a on a.icao = p.local
