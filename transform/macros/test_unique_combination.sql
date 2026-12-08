{# Teste genérico: a combinação de colunas não se repete. #}
{% test dbt_utils_unique_combination(model, colunas) %}
select {{ colunas | join(', ') }}, count(*) as n
from {{ model }}
group by {{ colunas | join(', ') }}
having count(*) > 1
{% endtest %}
