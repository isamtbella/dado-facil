-- Energia armazenada nos reservatórios (ONS), por subsistema e dia
select
    cast("data" as date)                                        as data,
    case
        when upper("subsistema") like 'SUDESTE%' then 'SE'
        when upper("subsistema") = 'SUL' then 'S'
        when upper("subsistema") = 'NORDESTE' then 'NE'
        when upper("subsistema") = 'NORTE' then 'N'
    end                                                         as local,
    try_cast("ear_max" as double)                               as ear_max,
    try_cast("ear_verificada" as double)                        as ear_verificada
from {{ source('raw', 'ear') }}
where "data" is not null
