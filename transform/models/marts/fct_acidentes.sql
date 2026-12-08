-- Acidentes com o trecho da rodovia em faixas de {{ var('trecho_km') }} km e o período do dia
select
    id, data, uf, br, km, municipio, causa, tipo, classificacao, mortos, feridos_graves, feridos_leves,
    case when br <> '000' and km is not null
         then cast(floor(km / {{ var('trecho_km') }}) * {{ var('trecho_km') }} as integer) end as km_inicio,
    case when hora between 0 and 5 then 'madrugada'
         when hora between 6 and 11 then 'manha'
         when hora between 12 and 17 then 'tarde'
         when hora between 18 and 23 then 'noite' end                                   as periodo
from {{ ref('stg_acidentes') }}
qualify row_number() over (partition by id order by data desc) = 1
