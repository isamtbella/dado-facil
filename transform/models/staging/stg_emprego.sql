-- Movimentações do Novo Caged agregadas por competência, UF, município e grande setor.
-- UF "não identificada" no Caged fica com uf nula: entra no total do Brasil, não em nenhum estado.
select
    cast(strptime("competencia", '%Y%m') as date)                as mes,
    e.uf                                                         as uf,
    r."municipio"                                                as municipio,
    r."grupamento"                                               as grupamento,
    try_cast(try_cast(r."admissoes" as double) as integer)       as admissoes,
    try_cast(try_cast(r."desligamentos" as double) as integer)   as desligamentos,
    try_cast(try_cast(r."saldo" as double) as integer)           as saldo,
    try_cast(r."salario_soma" as double)                         as salario_soma,
    try_cast(try_cast(r."salario_n" as double) as integer)       as salario_n
from {{ source('raw', 'emprego') }} r
left join {{ ref('estados') }} e on e.codigo = try_cast(try_cast(r."uf" as double) as integer)
where r."competencia" is not null
