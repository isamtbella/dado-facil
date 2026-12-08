-- Admissões, desligamentos e saldo dos últimos 12 meses: Brasil (BR) e cada UF
with ultimo as (select max(mes) as mes from {{ ref('stg_emprego') }}),

janela as (
    select s.* from {{ ref('stg_emprego') }} s, ultimo u
    where s.mes > u.mes - interval 12 month and s.mes <= u.mes
)

select uf as local, mes, sum(admissoes) as admissoes, sum(desligamentos) as desligamentos, sum(saldo) as saldo
from janela where uf is not null group by 1, 2
union all
select 'BR', mes, sum(admissoes), sum(desligamentos), sum(saldo)
from janela group by 2
