-- Série semanal por capital e doença (últimas N semanas), para os gráficos do site.
with base as (
    select a.*, c.capital, c.uf, c.regiao
    from {{ ref('stg_arboviroses') }} a
    join {{ ref('capitais') }} c on c.geocode = a.geocode
    where a.se is not null
)

select *
from base
where data_inicio > (select max(data_inicio) from base) - interval ({{ var('semanas_serie') }} * 7) day
