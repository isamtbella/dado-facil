-- Novo Caged por competência, UF, sexo e cor ou raça. Códigos do layout do Novo Caged:
-- sexo 1 = homem, 3 = mulher, 9 = não identificado;
-- cor ou raça 1 = branca, 2 = preta, 3 = parda, 4 = amarela, 5 = indígena, 6 = não informada, 9 = não identificado.
select
    cast(strptime("competencia", '%Y%m') as date)                as mes,
    e.uf                                                         as uf,
    case try_cast(try_cast(r."sexo" as double) as integer)
        when 1 then 'homem' when 3 then 'mulher' else 'nao_informado' end                      as sexo,
    case try_cast(try_cast(r."racacor" as double) as integer)
        when 1 then 'branca' when 2 then 'preta' when 3 then 'parda'
        when 4 then 'amarela' when 5 then 'indigena' else 'nao_informada' end                  as raca,
    try_cast(try_cast(r."admissoes" as double) as integer)       as admissoes,
    try_cast(try_cast(r."desligamentos" as double) as integer)   as desligamentos,
    try_cast(try_cast(r."saldo" as double) as integer)           as saldo,
    try_cast(r."salario_soma" as double)                         as salario_soma,
    try_cast(try_cast(r."salario_n" as double) as integer)       as salario_n
from {{ source('raw', 'emprego_perfil') }} r
left join {{ ref('estados') }} e on e.codigo = try_cast(try_cast(r."uf" as double) as integer)
where r."competencia" is not null
