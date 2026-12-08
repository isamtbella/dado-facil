{#
  Situação mais recente por capital e doença:
    - nível de alerta e números da última semana
    - tendência: soma das últimas 4 semanas comparada às 4 anteriores
    - casos estimados no ano
#}

with s as (
    select
        *,
        row_number() over (partition by geocode, doenca order by se desc) as ordem
    from {{ ref('fct_arbo_series') }}
),

agg as (
    select
        geocode,
        doenca,
        sum(casos_estimados) filter (where ordem <= 4)                 as casos_4sem,
        sum(casos_estimados) filter (where ordem between 5 and 8)      as casos_4sem_anteriores
    from s
    group by geocode, doenca
),

ano as (
    select s.geocode, s.doenca, sum(s.casos_estimados) as casos_no_ano
    from s
    join (select geocode, doenca, ano from s where ordem = 1) u
      on u.geocode = s.geocode and u.doenca = s.doenca and u.ano = s.ano
    group by s.geocode, s.doenca
),

atual as (
    select * from s where ordem = 1
)

select
    a.geocode,
    a.capital,
    a.uf,
    a.regiao,
    a.doenca,
    a.se,
    a.ano,
    a.semana,
    a.data_inicio,
    a.nivel,
    n.rotulo                                       as nivel_rotulo,
    n.cor                                          as nivel_cor,
    a.casos_estimados,
    a.incidencia_100mil,
    a.rt,
    a.populacao,
    g.casos_4sem,
    g.casos_4sem_anteriores,
    round(100.0 * (g.casos_4sem - g.casos_4sem_anteriores) / nullif(g.casos_4sem_anteriores, 0), 1)
                                                   as variacao_pct,
    case
        when g.casos_4sem_anteriores is null or g.casos_4sem_anteriores = 0 then 'sem_base'
        when 100.0 * (g.casos_4sem - g.casos_4sem_anteriores) / g.casos_4sem_anteriores
             >= {{ var('limiar_tendencia') }} then 'alta'
        when 100.0 * (g.casos_4sem - g.casos_4sem_anteriores) / g.casos_4sem_anteriores
             <= -{{ var('limiar_tendencia') }} then 'queda'
        else 'estavel'
    end                                            as tendencia,
    y.casos_no_ano
from atual a
join agg g on g.geocode = a.geocode and g.doenca = a.doenca
join ano y on y.geocode = a.geocode and y.doenca = a.doenca
left join {{ ref('niveis_alerta') }} n on n.nivel = a.nivel
