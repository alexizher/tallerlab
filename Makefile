# TallerLab: cada servicio corre en su contenedor.
# `make` sin argumentos muestra la ayuda.

# Usa Podman si está instalado; si no, Docker. Para forzar uno: make todo MOTOR=docker
MOTOR ?= $(shell command -v podman >/dev/null 2>&1 && echo podman || echo docker)
COMPOSE = $(MOTOR) compose -f infra/compose.dev.yml
SERVICIOS = db storage emuladores api web
S ?=
define ESPERAR_API
@echo "Esperando a que la API responda..."
@timeout 90 sh -c 'until curl -fsS http://localhost:3000/health >/dev/null 2>&1; do sleep 1; done' || \
	{ echo "La API no respondió: revisa make estado y make logs S=api"; exit 1; }
endef

.DEFAULT_GOAL := ayuda
.PHONY: ayuda todo $(SERVICIOS) captcha estado logs detener reiniciar limpiar \
	instalar preparar-pruebas pruebas pruebas-api pruebas-web pruebas-contratos \
	pruebas-emuladores cobertura calidad e2e

ayuda: ## Muestra esta ayuda
	@grep -hE '^[a-zA-Z0-9 _-]+:.*## ' $(MAKEFILE_LIST) | sed -E 's/:.*## /|/' | \
		awk -F'|' '{printf "  make %-22s %s\n", $$1, $$2}'

# Servicios
todo: ## Construye y levanta todos los servicios
	$(COMPOSE) up -d --build $(SERVICIOS)
	@echo "Web:        http://taller-demo.localhost:3001 (crea el taller con make demo)"
	@echo "API:        http://localhost:3000/health"
	@echo "Emuladores: http://localhost:4010"

db: ## Levanta solo PostgreSQL (puerto 55433)
	$(COMPOSE) up -d db

storage: ## Levanta solo el almacenamiento S3 (puerto 8333)
	$(COMPOSE) up -d storage

emuladores: ## Levanta solo los servicios externos emulados (puerto 4010)
	$(COMPOSE) up -d --build emuladores

api: ## Levanta la API (puerto 3000) y lo que necesita
	$(COMPOSE) up -d --build api

web: ## Levanta la web (puerto 3001) y lo que necesita
	$(COMPOSE) up -d --build web

.PHONY: demo
demo: ## Crea el taller taller-demo con personal, clientes e inventario ficticios
	$(ESPERAR_API)
	$(COMPOSE) exec -T db psql -q -v ON_ERROR_STOP=1 -U tallerlab -d tallerlab < infra/db/taller-demo.sql
	$(COMPOSE) exec -T emuladores node --input-type=module - < infra/demo/sembrar.mjs

captcha: ## Reinicia la API con el captcha emulado encendido
	$(COMPOSE) -f infra/compose.captcha.yml up -d --force-recreate api

estado: ## Muestra qué contenedores están corriendo
	$(COMPOSE) ps

logs: ## Sigue los registros; para uno solo: make logs S=api
	$(COMPOSE) logs -f $(S)

detener: ## Detiene todo; para uno solo: make detener S=web
	$(if $(S),$(COMPOSE) stop $(S),$(COMPOSE) down)

reiniciar: ## Reconstruye y recrea: make reiniciar S=api
	$(COMPOSE) up -d --build --force-recreate $(if $(S),$(S),$(SERVICIOS))

limpiar: ## Detiene todo y BORRA los datos locales
	$(COMPOSE) down -v

# Docente
.PHONY: version-estudiantes listar-api evaluar
version-estudiantes: ## Copia sin pruebas ni guías del docente: DESTINO=../carpeta [ENTREGA=1] [DEFECTOS=D01,D05]
	node herramientas/version-estudiantes.mjs --destino "$(DESTINO)" --entrega $(or $(ENTREGA),todas) $(if $(DEFECTOS),--defectos $(DEFECTOS))

listar-api: ## Actualiza docs/API.md con las rutas de los controladores
	node herramientas/listar-api.mjs

evaluar: ## Mide qué defectos detectan las pruebas: [REPO=../entrega]
	node herramientas/evaluar.mjs $(if $(REPO),--repo "$(REPO)")
# Fin docente

# Pruebas (necesitan Node 24 y pnpm en el equipo, salvo e2e)
instalar: ## Instala dependencias y compila los contratos
	pnpm install --frozen-lockfile
	pnpm --filter @tallerlab/contracts build

preparar-pruebas: db ## Levanta la base y aplica las migraciones de prueba
	@until $(COMPOSE) exec -T db pg_isready -q -U tallerlab -d tallerlab_test; do sleep 1; done
	pnpm --filter @tallerlab/api db:test

pruebas: preparar-pruebas ## Corre todas las pruebas unitarias y de integración
	pnpm turbo test

pruebas-api: preparar-pruebas ## Pruebas de la API; un archivo: make pruebas-api S=test/agenda
	pnpm --filter @tallerlab/api exec vitest run $(S)

.PHONY: pruebas-unitarias
pruebas-unitarias: ## Solo las unitarias de la API: segundos y sin base de datos
	pnpm --filter @tallerlab/api exec vitest run src

pruebas-web: ## Pruebas unitarias de la web
	pnpm --filter @tallerlab/web test

pruebas-contratos: ## Pruebas de los contratos
	pnpm --filter @tallerlab/contracts test

pruebas-emuladores: ## Pruebas de los emuladores
	pnpm --filter @tallerlab/emuladores test

cobertura: preparar-pruebas ## Pruebas de la API con reporte de cobertura en HTML
	pnpm --filter @tallerlab/api test:ci

.PHONY: cobertura-modulo cobertura-web
cobertura-modulo: ## Cobertura de una carpeta con unitarias: S=src/modules/agenda/domain
	pnpm --filter @tallerlab/api exec vitest run src --coverage --coverage.include='$(S)/**' \
		--coverage.thresholds.lines=0 --coverage.thresholds.branches=0 \
		--coverage.thresholds.functions=0 --coverage.thresholds.statements=0

cobertura-web: ## Cobertura de la lógica del front
	pnpm --filter @tallerlab/web exec vitest run --coverage

calidad: ## Formato, lint y tipos
	pnpm format:check
	pnpm turbo lint typecheck

e2e: ## Recorridos de Playwright en su propio contenedor
	mkdir -p apps/e2e/resultados
	PAYMENTS_PROVIDER=off $(COMPOSE) up -d --build $(SERVICIOS)
	@estado=0; \
	PAYMENTS_PROVIDER=off $(COMPOSE) --profile e2e run --rm --build e2e || estado=1; \
	$(MAKE) --no-print-directory e2e-emuladores || estado=1; \
	exit $$estado

.PHONY: e2e-emuladores
e2e-emuladores: ## Solo los recorridos con la pasarela emulada encendida
	mkdir -p apps/e2e/resultados
	$(COMPOSE) up -d --build --force-recreate api
	$(ESPERAR_API)
	$(COMPOSE) --profile e2e run --rm --build -e EMULADORES=1 e2e \
		pnpm exec playwright test --project=emuladores
