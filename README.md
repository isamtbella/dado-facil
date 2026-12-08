# Monitora Cidadão

Portal de dados públicos de utilidade pública, explicados para qualquer pessoa entender.

**Primeiro tema:** dengue e chikungunya nas 27 capitais (nível de alerta, tendência e casos estimados, semana a semana), com dados do [InfoDengue](https://info.dengue.mat.br) (Fiocruz/FGV).

## Como funciona

```
InfoDengue (API) → Python → DuckDB → dbt (modelos + testes) → JSON → site Next.js estático → Vercel
```

- **Coleta** (`src/monitora/`): baixa os dados com novas tentativas e pausas entre chamadas. Se mais de 25% das consultas falharem, nada é publicado.
- **Transformação** (`transform/`): dbt calcula a situação da semana, a tendência (últimas 4 semanas contra as 4 anteriores, limiar de 15%) e a série histórica, com 11 testes de qualidade.
- **Publicação** (`web/public/dados/`): JSON lido pelo site no build. A data "atualizado em" só muda quando os dados mudam.
- **Site** (`web/`): Next.js com exportação estática, Tailwind, Recharts e ícones Lucide.
- **Automação**: toda terça o GitHub Actions coleta, testa e faz o commit dos dados, e a Vercel publica sozinha.

## Rodar localmente

```bash
make instalar   # Python + Node
make amostra    # dados fictícios (sem internet)  |  make dados  → dados reais
make site       # http://localhost:3000
make testes     # ruff + pytest + lint + build
```

Enquanto os dados forem de amostra, o site exibe uma faixa de "versão de demonstração".

## Próximos temas

Queimadas (INPE), voos e atrasos (ANAC), emprego formal (Novo Caged), energia solar (ANEEL).

---
Projeto de estudo de uma analista de dados em Porto Velho/RO.
