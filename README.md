# OPSENTIS — Unified Operations Center

Producto propuesto de Volantius. Documentación v1.0, 09 diciembre 2026.

Este paquete define las 18 fases (F00–F17) y 107 subfases, incluye la base F01 implementada en sandbox; el estado de cada fase se registra en la matriz de trazabilidad.

## Lectura

1. 00-specifications/01_MASTER_SPECIFICATION.md
2. 00-specifications/02_ARCHITECTURE_ADR.md
3. 00-specifications/03_DATA_AND_API.md
4. 00-specifications/04_RULES_SECURITY_TESTING.md
5. DEVELOPMENT_ROADMAP.md (todas las fases completas)
6. phases/ (archivos separados por fase)
7. TRACEABILITY.csv (seguimiento por bloque), phase_registry.json (consumo automatizado)
8. AGENTS.md, CLOSURE_TEMPLATE.md y SHA256SUMS

El piloto integra solo proyectos y servicios autorizados. Repositorio público y CI de sandbox; sin despliegue productivo ni credenciales externas.

## Identidad del producto

Nombre aprobado: OPSENTIS. Dominio deseado: opsentis.dev (disponibilidad y registro pendientes de verificación). Cambio exclusivamente de identidad; alcance y fases conservados.

## F00 candidata v1.0.1

Revisión ampliada en F00/. Consultar F00/CLOSE_F00.md y F00/ADR/INDEX.md. F00 cerrada formalmente para sandbox por el owner.

F01: consultar docs/F01/CLOSE_F01.md.

## F01 sandbox — ejecución

Requisitos: Node 24.22.3, pnpm 11.25.0, Docker con Compose para PostgreSQL/Redis. No usar credenciales de producción.

```bash
pnpm install --frozen-lockfile
pnpm build
pnpm lint
pnpm typecheck
pnpm test
pnpm exec playwright install chromium
pnpm test:e2e
pnpm audit
```

Para levantar todos los servicios: copiar `.env.example` a `.env`, reemplazar
POSTGRES_PASSWORD, API_DB_PASSWORD, WORKER_DB_PASSWORD, SYNC_DB_PASSWORD y MIGRATION_DB_PASSWORD por contraseñas locales alfanuméricas distintas (roles mínimo 16 caracteres), y REDIS_API_PASSWORD y REDIS_WORKER_PASSWORD por contraseñas alfanuméricas distintas de al menos 24 caracteres, ejecutar
`docker compose up --build -d --wait`. Abrir http://localhost:3000 y
http://localhost:3001/health/ready. Detener con `docker compose down` (conserva
volúmenes). `docker compose down -v` elimina datos de sandbox intencionalmente.

La interfaz solo muestra fixtures; la autorización real se incorpora en F03.
El API solo ofrece health, el worker procesa heartbeats y el collector genera
heartbeat simulado. No hay acceso a proyectos externos. Los módulos planificados
no se presentan como funcionales. El paquete incluye código y lockfile, no
node_modules ni compilados. No se requiere conexión a GitHub para ejecutarlo.

## F02 — persistencia

F02.01: migraciones y pruebas del catálogo en `packages/db/migrations` y `tests/db`. Consultar [runbook](docs/F02/F02.01.md). F02.02 incorpora RLS por transacción y roles separados; los endpoints autenticados siguen pendientes de F03. Ver [runbook RLS](docs/F02/F02.02.md).

F02.03 incorpora ocho tablas operativas con RLS, índices y particiones hash; consultar [modelo operativo](docs/F02/F02.03.md).

F02.04: repositorio transaccional de tickets y worker outbox opcional. Consulte [runbook](docs/F02/F02.04.md).

## F04 — piloto GitHub persistente

Para el sandbox de pruebas en una VM Linux dedicada, consultar
[runbook cloud](docs/F04/CLOUD_SANDBOX.md). El instalador optativo no
contrata ni configura infraestructura de terceros; mantiene las
credenciales fuera del repositorio y no inicia una aplicación pública.
