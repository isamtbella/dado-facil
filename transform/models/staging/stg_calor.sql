-- Temperatura do dia (°C) nas capitais: histórico ERA5 e previsão do Open-Meteo
select
    cast("geocode" as varchar)        as geocode,
    cast("data" as date)              as data,
    try_cast("tmax" as double)        as tmax,
    try_cast("tmin" as double)        as tmin,
    try_cast("sensacao" as double)    as sensacao,
    "fonte"                           as fonte
from {{ source('raw', 'calor') }}
where try_cast("tmax" as double) is not null and "data" is not null
