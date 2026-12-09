-- Últimos 12 meses por sexo e por cor ou raça: Brasil (BR) e cada UF.
-- UF não identificada entra só no total do Brasil (como em fct_emprego_mensal).
with ultimo as (select max(mes) as mes from {{ ref('stg_emprego_perfil') }}),

janela as (
    select p.* from {{ ref('stg_emprego_perfil') }} p, ultimo u
    where p.mes > u.mes - interval 12 month and p.mes <= u.mes
),

longo as (
    select uf, 'sexo' as dimensao, sexo as grupo, admissoes, desligamentos, saldo, salario_soma, salario_n
    from janela
    union all
    select uf, 'raca', raca, admissoes, desligamentos, saldo, salario_soma, salario_n
    from janela
),

por_local as (
    select uf as local, dimensao, grupo, sum(admissoes) as admissoes, sum(desligamentos) as desligamentos,
           sum(saldo) as saldo, sum(salario_soma) as salario_soma, sum(salario_n) as salario_n
    from longo where uf is not null group by 1, 2, 3
    union all
    select 'BR', dimensao, grupo, sum(admissoes), sum(desligamentos), sum(saldo), sum(salario_soma), sum(salario_n)
    from longo group by 2, 3
)

select
    local, dimensao, grupo, admissoes, desligamentos, saldo,
    round(salario_soma / nullif(salario_n, 0), 0)  as salario_medio_admissao,
    salario_n
from por_local
