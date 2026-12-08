-- Municípios com mais focos no período (jan até o último mês fechado), por UF e no Brasil
with ref as (
    select ano_ref, mes_fim from {{ ref('fct_queimadas_resumo') }} where uf = 'BR'
),

periodo as (
    select
        s.uf,
        s.municipio,
        sum(s.focos) filter (where s.ano = ref.ano_ref)     as focos,
        sum(s.focos) filter (where s.ano = ref.ano_ref - 1) as focos_ano_anterior
    from {{ ref('stg_queimadas') }} s, ref
    where s.fechado and s.mes_num <= ref.mes_fim and s.ano in (ref.ano_ref, ref.ano_ref - 1)
    group by 1, 2
),

ranqueado as (
    select uf as local, uf, municipio, focos, focos_ano_anterior,
           row_number() over (partition by uf order by focos desc, municipio) as posicao
    from periodo where focos > 0
    union all
    select 'BR', uf, municipio, focos, focos_ano_anterior,
           row_number() over (order by focos desc, municipio)
    from periodo where focos > 0
)

select * from ranqueado where posicao <= {{ var('top_municipios') }}
