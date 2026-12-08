-- IPCA (tabela 7060 do SIDRA): variação no mês e em 12 meses por local e categoria
with base as (
    select
        "local"                                              as local,
        "local_nome"                                         as local_nome,
        "variavel"                                           as variavel,
        cast(strptime("periodo", '%Y%m') as date)            as mes,
        "categoria"                                          as categoria_original,
        try_cast("valor" as double)                          as valor
    from {{ source('raw', 'ipca') }}
    where "periodo" is not null
)

select
    local,
    local_nome,
    variavel,
    mes,
    -- "1101002.Arroz" -> código 1101002 e nome Arroz; "Índice geral" -> código geral
    case when regexp_matches(categoria_original, '^[0-9]+\.') then split_part(categoria_original, '.', 1)
         else 'geral' end                                                                as codigo,
    case when regexp_matches(categoria_original, '^[0-9]+\.')
         then trim(substr(categoria_original, strpos(categoria_original, '.') + 1))
         else categoria_original end                                                     as categoria,
    valor
from base
