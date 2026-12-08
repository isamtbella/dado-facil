-- PM2.5 médio por dia em cada capital (estimativa do modelo CAMS)
select
    r."geocode"                         as geocode,
    c.capital,
    c.uf,
    cast(r."data" as date)              as data,
    try_cast(r."pm25" as double)        as pm25
from {{ source('raw', 'ar') }} r
join {{ ref('capitais') }} c on c.geocode = r."geocode"
where r."data" is not null
