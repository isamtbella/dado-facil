-- Situação no ano por UF e Brasil: período = de janeiro até o último mês fechado.
-- Compara com o mesmo período do ano anterior e com a média dos anos anteriores.
with ref as (
    select
        max(ano * 100 + mes_num) filter (where fechado) // 100 as ano_ref,
        max(ano * 100 + mes_num) filter (where fechado) % 100  as mes_fim
    from {{ ref('fct_queimadas_mensal') }}
),

anos_historicos as (
    select count(distinct m.ano) as n
    from {{ ref('fct_queimadas_mensal') }} m, ref
    where m.ano < ref.ano_ref
),

base as (
    select
        m.uf,
        sum(m.focos) filter (where m.ano = ref.ano_ref and m.mes_num <= ref.mes_fim)     as focos_periodo,
        sum(m.focos) filter (where m.ano = ref.ano_ref - 1 and m.mes_num <= ref.mes_fim) as focos_ano_anterior,
        sum(m.focos) filter (where m.ano < ref.ano_ref and m.mes_num <= ref.mes_fim)     as focos_historico,
        sum(m.focos) filter (where not m.fechado)                                        as focos_mes_andamento
    from {{ ref('fct_queimadas_mensal') }} m, ref
    group by m.uf
),

calc as (
    select
        b.*,
        case when h.n > 0 then b.focos_historico / h.n end as media_historica
    from base b, anos_historicos h
)

select
    c.uf,
    coalesce(e.nome, 'Brasil')                                        as nome,
    e.regiao,
    ref.ano_ref,
    ref.mes_fim,
    c.focos_periodo,
    c.focos_ano_anterior,
    round(c.media_historica, 0)                                       as media_historica,
    c.focos_mes_andamento,
    round(100.0 * (c.focos_periodo - c.focos_ano_anterior) / nullif(c.focos_ano_anterior, 0), 1)
                                                                      as var_ano_anterior_pct,
    round(100.0 * (c.focos_periodo - c.media_historica) / nullif(c.media_historica, 0), 1)
                                                                      as var_media_pct,
    case
        when coalesce(c.media_historica, 0) < 10 then 'sem_base'
        when c.focos_periodo > c.media_historica * (1 + {{ var('limiar_media') }} / 100.0) then 'acima'
        when c.focos_periodo < c.media_historica * (1 - {{ var('limiar_media') }} / 100.0) then 'abaixo'
        else 'proximo'
    end                                                               as situacao
from calc c
cross join ref
left join {{ ref('estados') }} e on e.uf = c.uf
