-- Municípios com maior saldo de empregos nos últimos 12 meses, por UF e no Brasil
with janela as (
    select s.* from {{ ref('stg_emprego') }} s
    where s.mes > (select max(mes) from {{ ref('stg_emprego') }}) - interval 12 month
),

por_municipio as (
    select j.uf, j.municipio, coalesce(m."nome", j.municipio) as nome,
           sum(j.saldo) as saldo, sum(j.admissoes) as admissoes
    from janela j
    left join {{ source('raw', 'municipios') }} m on m."codigo" = j.municipio
    group by 1, 2, 3
),

ranqueado as (
    select uf as local, uf, municipio, nome, saldo, admissoes,
           row_number() over (partition by uf order by saldo desc, nome) as posicao
    from por_municipio where uf is not null
    union all
    select 'BR', uf, municipio, nome, saldo, admissoes,
           row_number() over (order by saldo desc, nome)
    from por_municipio where uf is not null
)

select * from ranqueado where posicao <= 10
