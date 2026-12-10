-- Nível do rio por dia (cm): histórico de cotas e média diária da telemetria (ANA)
select
    cast("codigo" as bigint)       as codigo,
    cast("data" as date)           as data,
    try_cast("cota" as double)     as cota,
    "fonte"                        as fonte
from {{ source('raw', 'rios_niveis') }}
where try_cast("cota" as double) is not null and "data" is not null
