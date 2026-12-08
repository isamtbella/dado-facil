-- Por grande setor, nos últimos 12 meses: saldo e salário médio de admissão
with janela as (
    select s.* from {{ ref('stg_emprego') }} s
    where s.mes > (select max(mes) from {{ ref('stg_emprego') }}) - interval 12 month
),

base as (
    select uf as local, grupamento, sum(saldo) as saldo, sum(admissoes) as admissoes,
           sum(salario_soma) as salario_soma, sum(salario_n) as salario_n
    from janela where uf is not null group by 1, 2
    union all
    select 'BR', grupamento, sum(saldo), sum(admissoes), sum(salario_soma), sum(salario_n)
    from janela group by 2
)

select
    local,
    grupamento,
    saldo,
    admissoes,
    round(salario_soma / nullif(salario_n, 0), 0) as salario_medio_admissao
from base
where grupamento <> 'Não identificado'
