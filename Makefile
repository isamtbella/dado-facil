.PHONY: instalar amostra dados site testes

instalar:
	pip install -e ".[dev]"
	cd web && npm ci

amostra:            ## dados fictícios, sem internet
	python -m dadofacil.pipeline --sample
	cd transform && dbt build --profiles-dir .
	python -m dadofacil.exportar

dados:              ## dados reais de todas as fontes
	python -m dadofacil.pipeline
	cd transform && dbt build --profiles-dir .
	python -m dadofacil.exportar

site:
	cd web && npm run dev

testes:
	ruff check .
	pytest -q
	cd web && npm run lint && npm run build
