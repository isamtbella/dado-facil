-- Tarifa residencial (B1 convencional, sem impostos e sem bandeira) em vigor em cada distribuidora
select
    "sigla"                                                                  as sigla,
    "cnpj"                                                                   as cnpj,
    "uf"                                                                     as uf,
    coalesce(nullif("outorga", ''), 'Não informado')                         as outorga,
    cast("inicio" as date)                                                   as inicio,
    round(try_cast("tarifa_mwh" as double) / 1000, 4)                        as tarifa_kwh,
    try_cast(nullif("inicio_anterior", '') as date)                          as inicio_anterior,
    round(try_cast(nullif("tarifa_anterior_mwh", '') as double) / 1000, 4)   as tarifa_anterior_kwh,
    round(100 * (try_cast("tarifa_mwh" as double) / nullif(try_cast(nullif("tarifa_anterior_mwh", '') as double), 0) - 1), 1)
                                                                             as reajuste_pct
from {{ source('raw', 'tarifas') }}
where "sigla" is not null
