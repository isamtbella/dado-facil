-- Preço médio por mês, cidade e produto (ANP), já resumido pelo coletor
select
    cast("mes" || '-01' as date)                              as mes,
    upper("uf")                                               as uf,
    "municipio"                                               as municipio,
    "produto"                                                 as produto,
    try_cast(try_cast("postos" as double) as integer)         as postos,
    try_cast("preco_medio" as double)                         as preco_medio
from {{ source('raw', 'combustiveis') }}
where "mes" is not null and "produto" in ('gasolina', 'etanol', 'diesel', 'glp')
