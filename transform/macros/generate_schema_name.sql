{# Usa o nome do schema como está (staging, marts, ref), sem prefixo do target. #}
{% macro generate_schema_name(custom_schema_name, node) -%}
    {{ custom_schema_name if custom_schema_name else target.schema }}
{%- endmacro %}
