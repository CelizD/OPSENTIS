# OPSENTIS — Roadmap integral v1.0

VOLANTIUS · 09 diciembre 2026 · Plan base; el estado operativo vigente está en TRACEABILITY.csv, F00/CLOSE_F00.md y docs/F01/CLOSE_F01.md.

## Orden y dependencias

| Fase | Alcance | Dependencia | Bloques |
|---|---|---|---:|
| F00 | Especificaciones, arquitectura y gobierno | Ninguna | 5 |
| F01 | Repositorio y arquitectura base | F00 | 6 |
| F02 | Persistencia y aislamiento multi-tenant | F01 | 6 |
| F03 | Seguridad, identidad y autorización | F02 | 6 |
| F04 | Catálogo e integraciones de proyectos | F03 | 6 |
| F05 | Monitoreo de infraestructura y servicios | F04 | 6 |
| F06 | Observabilidad: métricas, logs y trazas | F05 | 6 |
| F07 | DevOps, GitHub y despliegues | F04,F06 | 6 |
| F08 | Alertas, incidentes y guardias | F05,F06,F07 | 6 |
| F09 | Service Desk, tickets y conocimiento | F08 | 6 |
| F10 | Call center y telefonía | F09,F03 | 6 |
| F11 | Clientes, contratos y SLA | F09,F10 | 6 |
| F12 | SOC y gestión de vulnerabilidades | F03,F07,F08 | 6 |
| F13 | Finanzas operativas y costos | F04,F07,F11 | 6 |
| F14 | Asistente IA operativo | F06,F08,F09,F12 | 6 |
| F15 | Command Center y modo multipantalla | F05,F06,F08,F09,F10,F11,F12,F13 | 6 |
| F16 | Pruebas integrales, resiliencia y rendimiento | F14,F15 | 6 |
| F17 | Despliegue, documentación y cierre formal | F16 | 6 |

## Reglas de ejecución

Cada bloque comienza solo cuando sus dependencias están acreditadas. En CIERRE se registra SHA exacto, ambiente, CI, pruebas, artefactos, riesgos, responsable y aceptación. Los bloques finales de cada fase son gates; no son cierres ya ejecutados. El avance paralelo se admite si no rompe dependencias y se valida la integración. Todas las decisiones técnicas iniciales requieren ratificación en F00.


---

# F00 — Especificaciones, arquitectura y gobierno

**Dependencias:** Ninguna  
**Objetivo:** Congelar alcance y decisiones antes del código.  
**Estado inicial:** pendiente de implementación y validación.

## Bloques de trabajo

### F00.01 — Catálogo del producto

**Implementación:** Definir personas, casos de uso por producto, límites de operación, niveles de servicio y MVP; registrar explícitamente lo que queda fuera.

**Criterios de aceptación y pruebas:** Trazar cada caso de uso a requisito y propietario; detectar requisitos huérfanos.

**Entregables:** PRODUCT_SCOPE.md

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F00.02 — Arquitectura y contratos

**Implementación:** Dibujar límites web/API/worker/collector, flujos de red, zonas de confianza, ADR y modelo de despliegue; definir contratos versionados.

**Criterios de aceptación y pruebas:** Revisión de amenazas y de dependencias; comprobar ausencia de acceso directo a BDs ajenas.

**Entregables:** ARCHITECTURE.md; ADR/

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F00.03 — Modelo de datos y privacidad

**Implementación:** Modelar tenancy, retención, clasificación de datos, minimización de PII y flujos de borrado; identificar propietarios de datos.

**Criterios de aceptación y pruebas:** Revisar relaciones y restricciones compuestas; verificar escenarios de eliminación y retención.

**Entregables:** DATA_MODEL.md; DATA_GOVERNANCE.md

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F00.04 — SLO, pruebas y planificación

**Implementación:** Definir indicadores, objetivos iniciales, escenarios negativos, gates y matriz de trazabilidad; estimar capacidad y costes.

**Criterios de aceptación y pruebas:** Revisar que cada requisito tenga prueba y gate; documentar supuestos de capacidad.

**Entregables:** SLO.md; TEST_MATRIX.md

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F00.05 — Aprobación y cierre

**Implementación:** Registrar decisiones aceptadas, pendientes bloqueantes, dependencias externas, alcance de piloto y firma de responsables.

**Criterios de aceptación y pruebas:** No hay decisión crítica abierta sin aceptación explícita; verificar hashes de especificaciones.

**Entregables:** CLOSE_F00.md

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

## Gate de salida

- [ ] Dependencias acreditadas.
- [ ] Todos los bloques implementados y revisados.
- [ ] Pruebas de aceptación y negativas ejecutadas; CI verde del SHA candidato.
- [ ] Contratos, migraciones, runbooks y riesgos actualizados según alcance.
- [ ] Validación externa real si procede, no sustituida por mocks.
- [ ] Acta de cierre firmada y evidencia con SHA256.

Si existe un bloqueo, no marcar la fase como cerrada. Registrar responsable, acción, impacto y condición de desbloqueo.

---

# F01 — Repositorio y arquitectura base

**Dependencias:** F00  
**Objetivo:** Construir base reproducible y automatizada.  
**Estado inicial:** pendiente de implementación y validación.

## Bloques de trabajo

### F01.01 — Monorepo y toolchain

**Implementación:** Crear apps/web, api, worker, collector; packages/contracts, domain, db, integrations, ui, config; fijar Node LTS y pnpm mediante lockfile y engines.

**Criterios de aceptación y pruebas:** Instalación limpia reproducible; lint, format y typecheck por workspace.

**Entregables:** pnpm-workspace.yaml; package.json

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F01.02 — Shell web y API

**Implementación:** Crear Next.js con rutas protegibles, navegación, temas, accesibilidad; NestJS con /health/live y /health/ready; contratos iniciales compartidos.

**Criterios de aceptación y pruebas:** Probar render, rutas desconocidas, health y readiness ante dependencia caída.

**Entregables:** apps/web; apps/api

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F01.03 — Worker y collector

**Implementación:** Inicializar proceso de jobs y collector aislado; shutdown ordenado, validación de entorno, logs JSON sin secretos; no habilitar acciones remotas.

**Criterios de aceptación y pruebas:** Arranque/fallo por env inválido, cierre con jobs en curso; prueba sin credenciales.

**Entregables:** apps/worker; apps/collector

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F01.04 — Docker y desarrollo

**Implementación:** Crear Dockerfiles multi-stage no root, compose con PostgreSQL/Redis locales y .env.example; separar secretos y volúmenes.

**Criterios de aceptación y pruebas:** Build limpio, compose config, readiness y reinicio sin pérdida de datos.

**Entregables:** compose.yaml; Dockerfiles

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F01.05 — CI y calidad

**Implementación:** Configurar GitHub Actions con lockfile, lint, typecheck, unit, integration, build, e2e smoke, auditoría de dependencias y análisis de secretos.

**Criterios de aceptación y pruebas:** Pipeline en PR y main; fallo deliberado impide merge; verificar permisos mínimos de workflow.

**Entregables:** .github/workflows/ci.yml

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F01.06 — Cierre técnico

**Implementación:** Documentar comandos, dependencias, arquitectura real, resultados CI y manifiesto de evidencia.

**Criterios de aceptación y pruebas:** Clon limpio y build en runner verificable; sin secretos ni findings bloqueantes.

**Entregables:** CLOSE_F01.md

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

## Gate de salida

- [ ] Dependencias acreditadas.
- [ ] Todos los bloques implementados y revisados.
- [ ] Pruebas de aceptación y negativas ejecutadas; CI verde del SHA candidato.
- [ ] Contratos, migraciones, runbooks y riesgos actualizados según alcance.
- [ ] Validación externa real si procede, no sustituida por mocks.
- [ ] Acta de cierre firmada y evidencia con SHA256.

Si existe un bloqueo, no marcar la fase como cerrada. Registrar responsable, acción, impacto y condición de desbloqueo.

---

# F02 — Persistencia y aislamiento multi-tenant

**Dependencias:** F01  
**Objetivo:** Persistencia relacional segura y migraciones verificables.  
**Estado inicial:** pendiente de implementación y validación.

## Bloques de trabajo

### F02.01 — Esquemas y migraciones

**Implementación:** Crear organizations, memberships, projects, environments, services con claves UUID y tenant_id; migraciones SQL revisadas; app role no propietario.

**Criterios de aceptación y pruebas:** Aplicar desde vacío y actualizar versión anterior; rechazar claves cruzadas entre tenants.

**Entregables:** packages/db/migrations

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F02.02 — RLS y contexto

**Implementación:** Activar y forzar RLS en tablas tenant; SET LOCAL dentro de transacciones, roles separados para API, workers y migraciones; políticas deny-by-default.

**Criterios de aceptación y pruebas:** Dos tenants con datos idénticos, SELECT/INSERT/UPDATE/DELETE cruzados denegados; pool no fuga contexto.

**Entregables:** policies.sql; rls.integration.test.ts

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F02.03 — Datos operativos

**Implementación:** Crear checks, check_runs, alerts, incidents, tickets, integrations, audit_events, outbox e índices por tenant y fecha; estructurar particiones de eventos.

**Criterios de aceptación y pruebas:** Restricciones de dominio y unicidad; EXPLAIN en consultas críticas y paginación estable.

**Entregables:** operational migrations

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F02.04 — Transacciones e idempotencia

**Implementación:** Implementar repositorios, transacciones, optimistic locking, idempotency keys y outbox; workers reclaman mensajes con bloqueo controlado.

**Criterios de aceptación y pruebas:** Duplicados y fallos entre commit/publicación; concurrencia y reintento no repiten efecto.

**Entregables:** packages/db; outbox worker

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F02.05 — Ciclo de vida

**Implementación:** Implementar exportación acotada, borrado por tenant con confirmación, políticas de retención y backups cifrados; separar datos inmutables de PII.

**Criterios de aceptación y pruebas:** Restauración aislada y pruebas de retención, borrado y recuperación ante migración fallida.

**Entregables:** retention jobs; backup runbook

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F02.06 — Cierre

**Implementación:** Acreditar RLS con usuarios reales de DB, migraciones, rollback/forward-fix y restore en entorno de prueba.

**Criterios de aceptación y pruebas:** Pruebas con PostgreSQL real, no mocks; evidencia de ausencia de accesos cruzados.

**Entregables:** CLOSE_F02.md

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

## Gate de salida

- [ ] Dependencias acreditadas.
- [ ] Todos los bloques implementados y revisados.
- [ ] Pruebas de aceptación y negativas ejecutadas; CI verde del SHA candidato.
- [ ] Contratos, migraciones, runbooks y riesgos actualizados según alcance.
- [ ] Validación externa real si procede, no sustituida por mocks.
- [ ] Acta de cierre firmada y evidencia con SHA256.

Si existe un bloqueo, no marcar la fase como cerrada. Registrar responsable, acción, impacto y condición de desbloqueo.

---

# F03 — Seguridad, identidad y autorización

**Dependencias:** F02  
**Objetivo:** Autenticación federada y privilegio mínimo.  
**Estado inicial:** pendiente de implementación y validación.

## Bloques de trabajo

### F03.01 — OIDC y MFA

**Implementación:** Integrar Keycloak mediante authorization code + PKCE, validar issuer/audience/firma/exp/nonce; cookies HttpOnly Secure SameSite; MFA para roles privilegiados.

**Criterios de aceptación y pruebas:** JWT inválido, replay, login/logout, renovación, MFA y expiración probados con proveedor real.

**Entregables:** auth module; realm export sin secretos

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F03.02 — Roles y autorización

**Implementación:** Implementar RBAC por organización y proyecto, scopes de servicio, matriz de permisos y verificación central de cada handler; roles sin herencia implícita.

**Criterios de aceptación y pruebas:** Pruebas negativas por acción, recurso y tenant; API niega aunque UI oculte botón.

**Entregables:** authorization module

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F03.03 — Sesión y recuperación

**Implementación:** Revocar sesiones locales y proveedor, rotación de refresh, recovery vía IdP, elevación temporal y acceso de emergencia con doble aprobación.

**Criterios de aceptación y pruebas:** Revocar en dos dispositivos; comprobar que tokens antiguos no autorizan tras ventana definida.

**Entregables:** session tests; recovery runbook

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F03.04 — Secretos y webhooks

**Implementación:** Cifrar credenciales con gestor de secretos, rotación, HMAC con timestamp y nonce, rate limit y control de egress; filtrar logs.

**Criterios de aceptación y pruebas:** Firma incorrecta, duplicados, expiración, secreto revocado y SSRF intentado son rechazados.

**Entregables:** secret adapter; webhook middleware

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F03.05 — Auditoría y privacidad

**Implementación:** Registrar actor, tenant, acción, target, resultado, correlación; exportación restringida, redacción, retención y detección de manipulación.

**Criterios de aceptación y pruebas:** Auditar operaciones sensibles y fallos sin registrar tokens ni contenido innecesario.

**Entregables:** audit module

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F03.06 — Cierre seguridad

**Implementación:** Ejecutar threat model, SAST, dependency/secret scans, OWASP DAST en staging y pruebas de abuso; resolver críticos/altos.

**Criterios de aceptación y pruebas:** Sin críticos/altos abiertos no aceptados; prueba de aislamiento, revocación y restauración de secretos.

**Entregables:** CLOSE_F03.md

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

## Gate de salida

- [ ] Dependencias acreditadas.
- [ ] Todos los bloques implementados y revisados.
- [ ] Pruebas de aceptación y negativas ejecutadas; CI verde del SHA candidato.
- [ ] Contratos, migraciones, runbooks y riesgos actualizados según alcance.
- [ ] Validación externa real si procede, no sustituida por mocks.
- [ ] Acta de cierre firmada y evidencia con SHA256.

Si existe un bloqueo, no marcar la fase como cerrada. Registrar responsable, acción, impacto y condición de desbloqueo.

---

# F04 — Catálogo e integraciones de proyectos

**Dependencias:** F03  
**Objetivo:** Inventario independiente de proveedores y onboarding verificable.  
**Estado inicial:** pendiente de implementación y validación.

## Bloques de trabajo

### F04.01 — Inventario CMDB

**Implementación:** CRUD versionado de proyectos, ambientes, servicios, propietarios, dependencias y etiquetas; alta sin secretos.

**Criterios de aceptación y pruebas:** Prueba unicidad, permisos, soft delete y dependencias cíclicas según regla.

**Entregables:** project module; UI catalog

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F04.02 — Conectores

**Implementación:** Definir interfaz capabilities, discover, check, sync, redact y revoke; adaptadores sandbox y simulador; timeouts y circuit breaker.

**Criterios de aceptación y pruebas:** Contract tests comunes, proveedor 429/500, credencial expirada y desconexión.

**Entregables:** packages/integrations

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F04.03 — Onboarding asistido

**Implementación:** Wizard con prueba de conexión, permisos solicitados, validación allowlist, mapping de ambiente y estado inicial desconocido.

**Criterios de aceptación y pruebas:** Onboarding, fallo parcial, reintento, revocación y modificación auditados.

**Entregables:** integration wizard

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F04.04 — Inventario Volantius

**Implementación:** Registrar plantillas de QSS, TAVORA, VINCLEA, BARBETHEUS, AULENTIS, KERN; no marcar activos hasta verificación de titularidad y credenciales.

**Criterios de aceptación y pruebas:** Datos de demo separados; validar que no haya URLs o métricas inventadas en producción.

**Entregables:** seed templates

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F04.05 — Sync y reconciliación

**Implementación:** Sincronización incremental por cursor, snapshot, upsert idempotente y reconciliación de recursos eliminados; mostrar freshness.

**Criterios de aceptación y pruebas:** Desorden, duplicados, paginación, desconexión y reanudación; evitar borrado por fallo temporal.

**Entregables:** sync jobs

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F04.06 — Cierre

**Implementación:** Validar al menos un proyecto piloto en entorno autorizado y documentar limitaciones por conector.

**Criterios de aceptación y pruebas:** Prueba de alta y revocación real; permisos mínimos y tráfico saliente registrado.

**Entregables:** CLOSE_F04.md

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

## Gate de salida

- [ ] Dependencias acreditadas.
- [ ] Todos los bloques implementados y revisados.
- [ ] Pruebas de aceptación y negativas ejecutadas; CI verde del SHA candidato.
- [ ] Contratos, migraciones, runbooks y riesgos actualizados según alcance.
- [ ] Validación externa real si procede, no sustituida por mocks.
- [ ] Acta de cierre firmada y evidencia con SHA256.

Si existe un bloqueo, no marcar la fase como cerrada. Registrar responsable, acción, impacto y condición de desbloqueo.

---

# F05 — Monitoreo de infraestructura y servicios

**Dependencias:** F04  
**Objetivo:** Checks confiables y estado explícito.  
**Estado inicial:** pendiente de implementación y validación.

## Bloques de trabajo

### F05.01 — Checks activos

**Implementación:** Crear checks HTTP(S), DNS, TCP, expiración TLS y heartbeat con intervalos, timeout y validación SSRF; restricción de redes privadas salvo collector autorizado.

**Criterios de aceptación y pruebas:** Pruebas timeout, DNS rebinding, redirect inseguro, cert expirado y status inesperado.

**Entregables:** check engine

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F05.02 — Collector de infraestructura

**Implementación:** Registrar agentes por identidad rotatoria; recibir CPU, RAM, disco, red, container state; spool limitado y heartbeat; salida TLS, sin shell remoto.

**Criterios de aceptación y pruebas:** Rechazo de certificado inválido, spool lleno, desconexión, backpressure y reinicio.

**Entregables:** collector metrics

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F05.03 — Estado de servicios

**Implementación:** Calcular healthy/degraded/down/unknown/maintenance con umbrales y N fallos/N éxitos; mostrar edad del último dato.

**Criterios de aceptación y pruebas:** Flapping, ausencia de datos, mantenimiento y recuperación; nunca convertir unknown en healthy.

**Entregables:** health evaluator

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F05.04 — Schedule y rendimiento

**Implementación:** Distribuir checks con jitter, límites por tenant/host, leasing y deadlines; evitar duplicados y sobrecarga.

**Criterios de aceptación y pruebas:** Carga de 1000 servicios simulados; medir retraso, duplicados y consumo de recursos.

**Entregables:** scheduler; load tests

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F05.05 — Vista infraestructura

**Implementación:** Mostrar históricos, recursos, dependencias y detalle de cada check; filtros y enlaces contextualizados sin secretos.

**Criterios de aceptación y pruebas:** UI mobile y teclado; tiempos UTC almacenados y zona local mostrada; datos stale visibles.

**Entregables:** infra UI

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F05.06 — Cierre

**Implementación:** Ejecutar caída y recuperación controladas en staging y confirmar métricas/gates.

**Criterios de aceptación y pruebas:** Detectar caída simulada en ventana definida, registrar recuperación y no interferir con servicios.

**Entregables:** CLOSE_F05.md

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

## Gate de salida

- [ ] Dependencias acreditadas.
- [ ] Todos los bloques implementados y revisados.
- [ ] Pruebas de aceptación y negativas ejecutadas; CI verde del SHA candidato.
- [ ] Contratos, migraciones, runbooks y riesgos actualizados según alcance.
- [ ] Validación externa real si procede, no sustituida por mocks.
- [ ] Acta de cierre firmada y evidencia con SHA256.

Si existe un bloqueo, no marcar la fase como cerrada. Registrar responsable, acción, impacto y condición de desbloqueo.

---

# F06 — Observabilidad: métricas, logs y trazas

**Dependencias:** F05  
**Objetivo:** Telemetría correlacionada, acotada y aislada.  
**Estado inicial:** pendiente de implementación y validación.

## Bloques de trabajo

### F06.01 — OpenTelemetry

**Implementación:** Instrumentar API, worker y collector con trace_id, service/environment y propagación W3C; aplicar sampling y filtros.

**Criterios de aceptación y pruebas:** Request distribuido rastreable; errores correlacionados y secretos ausentes.

**Entregables:** otel config

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F06.02 — Métricas

**Implementación:** Configurar Prometheus para métricas internas y collector; agregación por tenant mediante gateway autorizado; limitar cardinalidad.

**Criterios de aceptación y pruebas:** Series con etiquetas no permitidas rechazadas; alertas por ingestión y cardinalidad.

**Entregables:** metrics gateway

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F06.03 — Logs

**Implementación:** Ingestar logs estructurados a Loki con quotas, redacción, retención y acceso por tenant; no aceptar etiquetas arbitrarias de tenant.

**Criterios de aceptación y pruebas:** Inyección, token inadvertido, payload gigante y consulta cruzada bloqueados.

**Entregables:** log pipeline

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F06.04 — Trazas

**Implementación:** Tempo con sampling, retención, correlación a logs y truncado de atributos sensibles; gateway que impone ámbito.

**Criterios de aceptación y pruebas:** Trace de varios servicios; spans tardíos y consultas de otro tenant denegados.

**Entregables:** trace pipeline

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F06.05 — SLO y vistas

**Implementación:** Calcular SLIs por servicio, ventanas y error budget con cobertura; panel latencia p50/p95/p99, errores y tráfico.

**Criterios de aceptación y pruebas:** Datos faltantes no reportan 100%; histogramas y ventanas reproducibles.

**Entregables:** SLO evaluator; UI

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F06.06 — Cierre

**Implementación:** Probar saturación, caída de backend de telemetría y purga; operación principal permanece disponible.

**Criterios de aceptación y pruebas:** Pruebas de aislamiento, pérdida controlada y consumo dentro del presupuesto acordado.

**Entregables:** CLOSE_F06.md

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

## Gate de salida

- [ ] Dependencias acreditadas.
- [ ] Todos los bloques implementados y revisados.
- [ ] Pruebas de aceptación y negativas ejecutadas; CI verde del SHA candidato.
- [ ] Contratos, migraciones, runbooks y riesgos actualizados según alcance.
- [ ] Validación externa real si procede, no sustituida por mocks.
- [ ] Acta de cierre firmada y evidencia con SHA256.

Si existe un bloqueo, no marcar la fase como cerrada. Registrar responsable, acción, impacto y condición de desbloqueo.

---

# F07 — DevOps, GitHub y despliegues

**Dependencias:** F04,F06  
**Objetivo:** Trazabilidad de código a producción sin poder de escritura por defecto.  
**Estado inicial:** pendiente de implementación y validación.

## Bloques de trabajo

### F07.01 — GitHub App

**Implementación:** Instalación de solo lectura por repositorio, token temporal y validación de firma; obtener ramas, PRs, commits y checks.

**Criterios de aceptación y pruebas:** Repo no autorizado, token expirado, entrega duplicada y revocación.

**Entregables:** github adapter

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F07.02 — CI/CD

**Implementación:** Ingestar workflow runs, jobs, estados, SHA y links; reconciliación periódica; distinguir queued/running/failed/cancelled.

**Criterios de aceptación y pruebas:** Eventos fuera de orden y rerun; asociación exacta a SHA.

**Entregables:** ci dashboard

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F07.03 — Vercel y otros proveedores

**Implementación:** Adaptadores para deployment, environment, commit y estado; permisos mínimos; modo read-only y reconciliación.

**Criterios de aceptación y pruebas:** Webhook inválido, deploy fallido, rollback informado y límite de API.

**Entregables:** deployment adapters

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F07.04 — Release timeline

**Implementación:** Correlacionar release, check, incidente y cambios; registrar autor y artefactos, no inferir causalidad sin evidencia.

**Criterios de aceptación y pruebas:** Deploy concurrente, SHA desconocido y rollback muestran incertidumbre.

**Entregables:** release timeline

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F07.05 — Políticas operativas

**Implementación:** Definir gates informativos, branch protection y flujos futuros de aprobar despliegue; bloquear acciones mutantes por defecto.

**Criterios de aceptación y pruebas:** Usuario viewer intenta deploy/re-run y se deniega; audit de intentos.

**Entregables:** release policy

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F07.06 — Cierre

**Implementación:** Validar repos y deploy reales autorizados; confirmar no modificación de repositorio ni secreto expuesto.

**Criterios de aceptación y pruebas:** Evidencia de sync, error y revocación por proveedor.

**Entregables:** CLOSE_F07.md

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

## Gate de salida

- [ ] Dependencias acreditadas.
- [ ] Todos los bloques implementados y revisados.
- [ ] Pruebas de aceptación y negativas ejecutadas; CI verde del SHA candidato.
- [ ] Contratos, migraciones, runbooks y riesgos actualizados según alcance.
- [ ] Validación externa real si procede, no sustituida por mocks.
- [ ] Acta de cierre firmada y evidencia con SHA256.

Si existe un bloqueo, no marcar la fase como cerrada. Registrar responsable, acción, impacto y condición de desbloqueo.

---

# F08 — Alertas, incidentes y guardias

**Dependencias:** F05,F06,F07  
**Objetivo:** Convertir señales en respuesta operativa auditable.  
**Estado inicial:** pendiente de implementación y validación.

## Bloques de trabajo

### F08.01 — Reglas de alertas

**Implementación:** Umbrales, ventanas, ausencia de datos, dedup por fingerprint y estado firing/ack/resolved; versiones y dry-run.

**Criterios de aceptación y pruebas:** Falsos positivos por flapping, duplicados y regla inválida.

**Entregables:** alert rules

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F08.02 — Enrutamiento

**Implementación:** Canales email/webhook internos, guardias por zona horaria, quiet hours, retries, DLQ y escalación por tiempo.

**Criterios de aceptación y pruebas:** Simular destinatario no disponible, 429 y aviso duplicado; no fuga tenant.

**Entregables:** notification worker

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F08.03 — Incidentes

**Implementación:** Crear casos P0-P4 con owner, timeline, severidad, evidencia, acciones y estado; vincular alertas sin revelar PII.

**Criterios de aceptación y pruebas:** Transiciones inválidas, concurrencia, reapertura y auditoría.

**Entregables:** incident module

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F08.04 — Respuesta

**Implementación:** Runbooks versionados, tareas, checklist, comunicaciones y postmortem; aprobación humana de acciones mutantes.

**Criterios de aceptación y pruebas:** Drill de caída, escalación y cambio de turno; no ejecución automática de comandos.

**Entregables:** runbook UI

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F08.05 — Mantenimiento y métricas

**Implementación:** Ventanas con alcance y expiración, inhibición justificada; MTTA, MTTR y tiempos de resolución del incidente.

**Criterios de aceptación y pruebas:** Inicio/fin, zona horaria, alertas persistentes y exclusión controlada.

**Entregables:** maintenance module

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F08.06 — Cierre

**Implementación:** Realizar simulacro P0 de extremo a extremo desde check hasta postmortem.

**Criterios de aceptación y pruebas:** Evidencia de notificación, ACK, resolución, tiempos y acciones correctivas.

**Entregables:** CLOSE_F08.md

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

## Gate de salida

- [ ] Dependencias acreditadas.
- [ ] Todos los bloques implementados y revisados.
- [ ] Pruebas de aceptación y negativas ejecutadas; CI verde del SHA candidato.
- [ ] Contratos, migraciones, runbooks y riesgos actualizados según alcance.
- [ ] Validación externa real si procede, no sustituida por mocks.
- [ ] Acta de cierre firmada y evidencia con SHA256.

Si existe un bloqueo, no marcar la fase como cerrada. Registrar responsable, acción, impacto y condición de desbloqueo.

---

# F09 — Service Desk, tickets y conocimiento

**Dependencias:** F08  
**Objetivo:** Soporte multiproducto con trazabilidad.  
**Estado inicial:** pendiente de implementación y validación.

## Bloques de trabajo

### F09.01 — Tickets

**Implementación:** Estados new/open/pending/resolved/closed, prioridad, tipo, solicitante y proyecto; historial y comentarios públicos/privados.

**Criterios de aceptación y pruebas:** Transiciones, visibilidad del cliente, duplicados y asignación concurrente.

**Entregables:** ticket module

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F09.02 — Colas y asignación

**Implementación:** Colas por producto, skill, disponibilidad, round robin configurable y escalación a L2/L3; reasignar con motivo.

**Criterios de aceptación y pruebas:** Agente ausente, cola llena, reasignación y segregación por producto.

**Entregables:** queue engine

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F09.03 — Canales

**Implementación:** Ingreso web y correo autorizado con verificación, threading, límite de adjuntos, cuarentena antivirus y dedup.

**Criterios de aceptación y pruebas:** Correo falsificado, adjunto malicioso y mensaje duplicado.

**Entregables:** channel adapters

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F09.04 — Conocimiento

**Implementación:** Artículos versionados con estados borrador/publicado, permisos por producto y búsqueda; vincular soluciones a tickets.

**Criterios de aceptación y pruebas:** Acceso a artículo privado y publicación/reversión; búsqueda sin cruces.

**Entregables:** knowledge module

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F09.05 — Portal y satisfacción

**Implementación:** Portal cliente con sus tickets, notificaciones, respuesta y encuesta opcional; ocultar notas internas.

**Criterios de aceptación y pruebas:** Cliente no puede ver otro ticket/tenant; exportación y feedback.

**Entregables:** customer portal

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F09.06 — Cierre

**Implementación:** Simular solicitud por canal, asignación, resolución y seguimiento; comprobar historial y tiempos.

**Criterios de aceptación y pruebas:** E2E cliente/agente/supervisor, adjuntos y escalación.

**Entregables:** CLOSE_F09.md

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

## Gate de salida

- [ ] Dependencias acreditadas.
- [ ] Todos los bloques implementados y revisados.
- [ ] Pruebas de aceptación y negativas ejecutadas; CI verde del SHA candidato.
- [ ] Contratos, migraciones, runbooks y riesgos actualizados según alcance.
- [ ] Validación externa real si procede, no sustituida por mocks.
- [ ] Acta de cierre firmada y evidencia con SHA256.

Si existe un bloqueo, no marcar la fase como cerrada. Registrar responsable, acción, impacto y condición de desbloqueo.

---

# F10 — Call center y telefonía

**Dependencias:** F09,F03  
**Objetivo:** Atención telefónica interoperable y segura.  
**Estado inicial:** pendiente de implementación y validación.

## Bloques de trabajo

### F10.01 — Adaptador CTI

**Implementación:** Separar proveedor PBX/SIP (Asterisk o proveedor aprobado), eventos de llamada y control autorizado mediante API; credenciales servidor.

**Criterios de aceptación y pruebas:** Simulador y sandbox SIP, eventos repetidos, firma inválida y caída PBX.

**Entregables:** telephony adapter

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F10.02 — Colas y agentes

**Implementación:** Estados offline/available/busy/wrap-up; colas por producto, horarios, overflow y callback opt-in; marcar abandono.

**Criterios de aceptación y pruebas:** Llamadas simultáneas, transferencia, espera, agente desconectado y abandono.

**Entregables:** call routing integration

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F10.03 — Desktop agente

**Implementación:** Screen pop con identidad verificada, ticket, notas, hold/transfer/hangup según capability; identificación telefónica no da acceso por sí sola.

**Criterios de aceptación y pruebas:** Permisos por llamada, verificación de cliente y fallo de comando.

**Entregables:** agent desktop

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F10.04 — Grabación

**Implementación:** Deshabilitada inicialmente; aviso/consentimiento cuando proceda, cifrado, controles de acceso, retención y auditoría de escucha.

**Criterios de aceptación y pruebas:** Consentimiento ausente impide grabar; enlace expira, permiso denegado y borrado.

**Entregables:** recording policies

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F10.05 — Panel supervisor

**Implementación:** Colas, tiempo de espera, atención, abandono, ocupación y calidad; evitar vigilancia excesiva y acceso indiscriminado.

**Criterios de aceptación y pruebas:** Cálculo con llamadas incompletas y transferidas; visibilidad autorizada.

**Entregables:** call wallboard

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F10.06 — Cierre

**Implementación:** Prueba PSTN/SIP autorizada con números de prueba, transferencia, fallback y bloqueo de fraude; no habilitar llamadas reales antes de aprobación.

**Criterios de aceptación y pruebas:** Proveedor, conectividad, costes, avisos y privacidad verificados.

**Entregables:** CLOSE_F10.md

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

## Gate de salida

- [ ] Dependencias acreditadas.
- [ ] Todos los bloques implementados y revisados.
- [ ] Pruebas de aceptación y negativas ejecutadas; CI verde del SHA candidato.
- [ ] Contratos, migraciones, runbooks y riesgos actualizados según alcance.
- [ ] Validación externa real si procede, no sustituida por mocks.
- [ ] Acta de cierre firmada y evidencia con SHA256.

Si existe un bloqueo, no marcar la fase como cerrada. Registrar responsable, acción, impacto y condición de desbloqueo.

---

# F11 — Clientes, contratos y SLA

**Dependencias:** F09,F10  
**Objetivo:** Relacionar operación y compromisos comerciales.  
**Estado inicial:** pendiente de implementación y validación.

## Bloques de trabajo

### F11.01 — CRM operativo

**Implementación:** Organizaciones cliente, contactos, productos, entitlements y responsables; importar con validación y dedup.

**Criterios de aceptación y pruebas:** Contactos duplicados, revocación y clientes separados.

**Entregables:** customer registry

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F11.02 — Contratos y planes

**Implementación:** Versionar cobertura por producto, horarios, prioridad, vigencias y reglas de SLA; evitar modificar historial.

**Criterios de aceptación y pruebas:** Contrato expira, solapamiento y cambio a mitad del caso.

**Entregables:** contract module

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F11.03 — Relojes SLA

**Implementación:** Calcular first-response y resolution con calendario hábil, pausas explícitas, festivos configurables y timezone.

**Criterios de aceptación y pruebas:** Horario de verano, fin de semana, pausa, vencimiento y actualización de contrato.

**Entregables:** SLA engine

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F11.04 — Avisos y escalación

**Implementación:** Avisar antes de incumplimiento y escalar responsable; distinguir SLA contractual y SLO técnico.

**Criterios de aceptación y pruebas:** Aviso deduplicado, incumplimiento y reintento.

**Entregables:** SLA jobs

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F11.05 — Reportes

**Implementación:** Reporte por cliente y período con numerador/denominador, cobertura, exclusiones y exportación segregada.

**Criterios de aceptación y pruebas:** Reconciliar casos con export; no exponer datos de otro cliente.

**Entregables:** SLA reports

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F11.06 — Cierre

**Implementación:** Validar contratos de prueba y matriz de visibilidad; aprobación comercial de fórmulas.

**Criterios de aceptación y pruebas:** E2E renovación y ticket incumplido; reportes reproducibles.

**Entregables:** CLOSE_F11.md

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

## Gate de salida

- [ ] Dependencias acreditadas.
- [ ] Todos los bloques implementados y revisados.
- [ ] Pruebas de aceptación y negativas ejecutadas; CI verde del SHA candidato.
- [ ] Contratos, migraciones, runbooks y riesgos actualizados según alcance.
- [ ] Validación externa real si procede, no sustituida por mocks.
- [ ] Acta de cierre firmada y evidencia con SHA256.

Si existe un bloqueo, no marcar la fase como cerrada. Registrar responsable, acción, impacto y condición de desbloqueo.

---

# F12 — SOC y gestión de vulnerabilidades

**Dependencias:** F03,F07,F08  
**Objetivo:** Centralizar señales de seguridad, sin escaneo ofensivo no autorizado.  
**Estado inicial:** pendiente de implementación y validación.

## Bloques de trabajo

### F12.01 — Inventario y findings

**Implementación:** Ingestar alertas de dependencias, SAST, secretos y escáneres autorizados; normalizar CVE, severidad, evidencia, recurso y estado.

**Criterios de aceptación y pruebas:** Dedup, actualización contradictoria, falso positivo y acceso cross-tenant.

**Entregables:** security findings

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F12.02 — Priorización

**Implementación:** Clasificar severidad técnica, exposición, criticidad, explotación conocida cuando haya fuente y fecha; asignar owner y vencimiento.

**Criterios de aceptación y pruebas:** Datos ausentes no se inventan; aceptación de riesgo con expiración.

**Entregables:** risk engine

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F12.03 — Eventos de identidad

**Implementación:** Correlacionar login fallido, revocación, cambios de roles y credenciales; reglas limitadas y redacción.

**Criterios de aceptación y pruebas:** Eventos repetidos, timezone, detección de anomalía simulada y falsos positivos.

**Entregables:** identity events

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F12.04 — Respuesta de seguridad

**Implementación:** Incidentes SOC, cadena de custodia, acceso a evidencia, escalación y playbook; aislamiento/revocación solo con autorización específica.

**Criterios de aceptación y pruebas:** Prueba de evidencia alterada y denegación de acciones no aprobadas.

**Entregables:** security runbooks

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F12.05 — Cumplimiento y remediación

**Implementación:** Seguimiento de parches, excepción temporal, SBOM, export de auditoría por alcance; no afirmar certificación sin evaluación.

**Criterios de aceptación y pruebas:** Reabrir hallazgo si reaparece; excepción vencida genera alerta.

**Entregables:** security dashboard

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F12.06 — Cierre

**Implementación:** Ejercicio de credencial comprometida simulada y vulnerabilidad de dependencia; verificar auditoría y escalación.

**Criterios de aceptación y pruebas:** Sin críticos/altos sin tratamiento aprobado; pentest autorizado de staging.

**Entregables:** CLOSE_F12.md

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

## Gate de salida

- [ ] Dependencias acreditadas.
- [ ] Todos los bloques implementados y revisados.
- [ ] Pruebas de aceptación y negativas ejecutadas; CI verde del SHA candidato.
- [ ] Contratos, migraciones, runbooks y riesgos actualizados según alcance.
- [ ] Validación externa real si procede, no sustituida por mocks.
- [ ] Acta de cierre firmada y evidencia con SHA256.

Si existe un bloqueo, no marcar la fase como cerrada. Registrar responsable, acción, impacto y condición de desbloqueo.

---

# F13 — Finanzas operativas y costos

**Dependencias:** F04,F07,F11  
**Objetivo:** Visibilidad de costos, sin sustituir contabilidad fiscal.  
**Estado inicial:** pendiente de implementación y validación.

## Bloques de trabajo

### F13.01 — Ledger de costos

**Implementación:** Importar facturas/consumo por proveedor, moneda, período, importe en minor units y fuente; idempotencia y reversos.

**Criterios de aceptación y pruebas:** Redondeo, moneda incompatible, repetición y correcciones.

**Entregables:** cost ledger

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F13.02 — Asignación

**Implementación:** Mapear costos directos a proyecto y compartir por reglas versionadas (uso, fijo o manual); separar gastos no asignados.

**Criterios de aceptación y pruebas:** Suma de asignaciones coincide con total, residuo determinista y reglas históricas.

**Entregables:** allocation engine

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F13.03 — Presupuestos

**Implementación:** Presupuesto por proyecto y moneda, umbrales y proyección explícitamente estimada; controlar cambios con auditoría.

**Criterios de aceptación y pruebas:** Alertas deduplicadas, presupuesto cero y ausencia de datos.

**Entregables:** budget module

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F13.04 — Ingresos operativos

**Implementación:** Registrar ingresos importados y estado de cobro sin almacenar tarjetas; distinguir ingresos, flujo y margen de contribución.

**Criterios de aceptación y pruebas:** Reversos, pagos parciales, moneda y export conciliable.

**Entregables:** revenue import

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F13.05 — Panel ejecutivo

**Implementación:** Costo por servicio/proyecto y tendencias; mostrar fuente, cobertura, moneda y reglas; FX solo con tasa/fecha registradas.

**Criterios de aceptación y pruebas:** Conciliar total por período y distinguir estimados de realizados.

**Entregables:** finance dashboard

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F13.06 — Cierre

**Implementación:** Conciliar dataset de prueba con facturas y revisar permisos financieros; validar cifras con responsable.

**Criterios de aceptación y pruebas:** Pruebas exactas de dinero, import y export; no afirmaciones fiscales.

**Entregables:** CLOSE_F13.md

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

## Gate de salida

- [ ] Dependencias acreditadas.
- [ ] Todos los bloques implementados y revisados.
- [ ] Pruebas de aceptación y negativas ejecutadas; CI verde del SHA candidato.
- [ ] Contratos, migraciones, runbooks y riesgos actualizados según alcance.
- [ ] Validación externa real si procede, no sustituida por mocks.
- [ ] Acta de cierre firmada y evidencia con SHA256.

Si existe un bloqueo, no marcar la fase como cerrada. Registrar responsable, acción, impacto y condición de desbloqueo.

---

# F14 — Asistente IA operativo

**Dependencias:** F06,F08,F09,F12  
**Objetivo:** Asistencia contextual con control humano.  
**Estado inicial:** pendiente de implementación y validación.

## Bloques de trabajo

### F14.01 — Gateway y políticas

**Implementación:** Abstraer proveedor de modelo, límites de tokens/coste, allowlist de datos, redacción y no entrenar con datos sin acuerdo; desactivar por tenant.

**Criterios de aceptación y pruebas:** Timeout, presupuesto agotado, proveedor caído y PII filtrada.

**Entregables:** ai gateway

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F14.02 — RAG y permisos

**Implementación:** Indexar runbooks y conocimiento con tenant/proyecto y ACL; retrieval autorizado antes del prompt; citas a evidencias con fecha.

**Criterios de aceptación y pruebas:** Prompt injection documental, cross-tenant, fuente borrada y respuestas sin evidencia.

**Entregables:** retrieval module

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F14.03 — Diagnóstico

**Implementación:** Resumir alertas, hipótesis separadas de hechos, sugerir pasos verificables y borradores de incidentes/tickets; no ejecutar acciones.

**Criterios de aceptación y pruebas:** Casos sin datos, datos contradichos y evaluación contra fixtures.

**Entregables:** assistant tools read-only

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F14.04 — Propuestas y aprobación

**Implementación:** Flujo de propuesta, preview, revisión humana y autorización separada; proteger contra tool injection; no shell arbitrario.

**Criterios de aceptación y pruebas:** Intento de exfiltración, aprobación expirada y scope no autorizado.

**Entregables:** approval workflow

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F14.05 — Evaluación

**Implementación:** Dataset anonimizados, rúbrica precisión/citas/abstención/seguridad/latencia, evaluación regresión y feedback.

**Criterios de aceptación y pruebas:** Resultados bajo umbral bloquean release; prueba de redacción y auditoría.

**Entregables:** eval suite

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F14.06 — Cierre

**Implementación:** Validar asistente en piloto limitado con kill switch; documentar riesgos y costo real.

**Criterios de aceptación y pruebas:** Cero fugas en pruebas adversariales; humano confirma acciones de riesgo.

**Entregables:** CLOSE_F14.md

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

## Gate de salida

- [ ] Dependencias acreditadas.
- [ ] Todos los bloques implementados y revisados.
- [ ] Pruebas de aceptación y negativas ejecutadas; CI verde del SHA candidato.
- [ ] Contratos, migraciones, runbooks y riesgos actualizados según alcance.
- [ ] Validación externa real si procede, no sustituida por mocks.
- [ ] Acta de cierre firmada y evidencia con SHA256.

Si existe un bloqueo, no marcar la fase como cerrada. Registrar responsable, acción, impacto y condición de desbloqueo.

---

# F15 — Command Center y modo multipantalla

**Dependencias:** F05,F06,F08,F09,F10,F11,F12,F13  
**Objetivo:** Vista unificada de operaciones por rol.  
**Estado inicial:** pendiente de implementación y validación.

## Bloques de trabajo

### F15.01 — API de agregación

**Implementación:** Read models tenant-scoped para KPIs, filtros por proyecto, ambiente y rango; snapshots con fecha y cobertura.

**Criterios de aceptación y pruebas:** Resultados comparados con fuentes; datos incompletos y timeout parcial.

**Entregables:** command center API

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F15.02 — Realtime

**Implementación:** SSE/WebSocket autorizado, ventanas, secuencias y recuperación por cursor; no enviar PII a wallboards.

**Criterios de aceptación y pruebas:** Reconexión, orden, revocación y suscripciones cruzadas denegadas.

**Entregables:** realtime gateway

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F15.03 — Consola NOC/SOC

**Implementación:** Mapa de estado, alertas, errores, despliegues, SLO y hallazgos; drilldown y accesibilidad.

**Criterios de aceptación y pruebas:** Alertas stale visibles, navegación teclado, escalado móvil y filtros persistentes por sesión.

**Entregables:** operations pages

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F15.04 — Consola atención y dirección

**Implementación:** Wallboard de colas, SLA, incidentes y métricas financieras según rol; ocultar identificadores en pantallas compartidas.

**Criterios de aceptación y pruebas:** Viewer wallboard no ve PII ni costo restringido; datos mock etiquetados.

**Entregables:** supervisor views

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F15.05 — Multipantalla

**Implementación:** Perfiles de pantalla solo lectura con sesión rotatoria, layouts, auto-refresh, recuperación y modo degradado; sin controles destructivos.

**Criterios de aceptación y pruebas:** Recuperación tras desconexión, revocación y sesiones prolongadas.

**Entregables:** wallboard mode

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F15.06 — Cierre

**Implementación:** Prueba operativa en escritorio, móvil y pantallas 1080p/4K; revisión de cobertura y accesibilidad.

**Criterios de aceptación y pruebas:** Carga prolongada, memoria estable y degradación visible.

**Entregables:** CLOSE_F15.md

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

## Gate de salida

- [ ] Dependencias acreditadas.
- [ ] Todos los bloques implementados y revisados.
- [ ] Pruebas de aceptación y negativas ejecutadas; CI verde del SHA candidato.
- [ ] Contratos, migraciones, runbooks y riesgos actualizados según alcance.
- [ ] Validación externa real si procede, no sustituida por mocks.
- [ ] Acta de cierre firmada y evidencia con SHA256.

Si existe un bloqueo, no marcar la fase como cerrada. Registrar responsable, acción, impacto y condición de desbloqueo.

---

# F16 — Pruebas integrales, resiliencia y rendimiento

**Dependencias:** F14,F15  
**Objetivo:** Acreditar capacidad, aislamiento y recuperación.  
**Estado inicial:** pendiente de implementación y validación.

## Bloques de trabajo

### F16.01 — E2E multidominio

**Implementación:** Probar alta proyecto→check→alerta→incidente→ticket→SLA→reporte; telefonía y deployments con sandbox.

**Criterios de aceptación y pruebas:** Flujo completo con roles y dos tenants; evidencias por escenario.

**Entregables:** tests/e2e

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F16.02 — Carga y límites

**Implementación:** Medir throughput, p95, backlog y costos con perfil piloto y estrés; quotas por tenant y protección de noisy neighbor.

**Criterios de aceptación y pruebas:** Resultados reproducibles; sin superar presupuesto aceptado ni perder aislamiento.

**Entregables:** load suite

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F16.03 — Chaos y resiliencia

**Implementación:** Presionar pérdida Redis, DB, telemetría, provider rate limit, caída worker y red; probar circuit breakers y DLQ.

**Criterios de aceptación y pruebas:** Recuperación sin pérdida silenciosa y alertas de degradación; no pruebas destructivas en prod.

**Entregables:** chaos runbook

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F16.04 — Seguridad integral

**Implementación:** DAST, abuso de autorización, RLS, SSRF, replay, secret scan, supply chain y pentest autorizado; remediación.

**Criterios de aceptación y pruebas:** Repetir pruebas tras fix; críticos y altos no resueltos bloquean lanzamiento.

**Entregables:** security evidence

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F16.05 — DR y accesibilidad

**Implementación:** Restaurar backups en entorno aislado, medir RPO/RTO, ejecutar pruebas de accesibilidad WCAG objetivo y navegadores.

**Criterios de aceptación y pruebas:** Restore real con datos sintéticos, teclado y contraste; validar failover documentado.

**Entregables:** DR evidence

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F16.06 — Cierre

**Implementación:** Consolidar matriz requisitos-pruebas, resultados, riesgos, capacidad y aprobación de readiness.

**Criterios de aceptación y pruebas:** Todos gates verificables por SHA; ninguna prueba requerida omitida.

**Entregables:** CLOSE_F16.md

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

## Gate de salida

- [ ] Dependencias acreditadas.
- [ ] Todos los bloques implementados y revisados.
- [ ] Pruebas de aceptación y negativas ejecutadas; CI verde del SHA candidato.
- [ ] Contratos, migraciones, runbooks y riesgos actualizados según alcance.
- [ ] Validación externa real si procede, no sustituida por mocks.
- [ ] Acta de cierre firmada y evidencia con SHA256.

Si existe un bloqueo, no marcar la fase como cerrada. Registrar responsable, acción, impacto y condición de desbloqueo.

---

# F17 — Despliegue, documentación y cierre formal

**Dependencias:** F16  
**Objetivo:** Lanzamiento controlado y transferencia operativa.  
**Estado inicial:** pendiente de implementación y validación.

## Bloques de trabajo

### F17.01 — Entornos e IaC

**Implementación:** Provisionar dev/staging/prod separados, redes privadas, certificados, secretos, DB y observabilidad; infra reproducible.

**Criterios de aceptación y pruebas:** Plan IaC revisado, smoke staging, separación de cuentas y credenciales.

**Entregables:** infra/

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F17.02 — Entrega segura

**Implementación:** Build reproducible, SBOM, artefactos versionados, despliegue gradual, migración expand-contract y rollback probado.

**Criterios de aceptación y pruebas:** Deploy y rollback staging; verificar SHA, readiness y datos preservados.

**Entregables:** release pipeline

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F17.03 — Operación 24/7

**Implementación:** Runbooks, guardias, escalaciones, contactos, backup/restore, alertas del propio OPSENTIS, mantenimiento y status page sanitizada.

**Criterios de aceptación y pruebas:** Simulacro de caída de OPSENTIS; canal externo de alerta funciona.

**Entregables:** operations handbook

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F17.04 — Piloto Volantius

**Implementación:** Onboarding progresivo de proyectos autorizados, validación de scopes, cobertura, costes y formación; aceptación por dueño de cada proyecto.

**Criterios de aceptación y pruebas:** Pilot checklists, incident drill y feedback; rollback de integración sin afectar producto.

**Entregables:** pilot evidence

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F17.05 — Go-live

**Implementación:** Revisión de privacidad/telefonía/contratos, capacidad, SLO, seguridad, DR, budget y lista go/no-go; publicar solo tras aprobación explícita.

**Criterios de aceptación y pruebas:** Firmas de responsables, métricas iniciales y plan de contingencia probado.

**Entregables:** GO_LIVE.md

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

### F17.06 — Cierre y transferencia

**Implementación:** Acta final con commits, checks, artefactos, evidencia, riesgos, backlog y responsable operativo; versionar documentación.

**Criterios de aceptación y pruebas:** Auditoría final de trazabilidad y restauración; ningún cierre ficticio.

**Entregables:** CLOSE_F17.md

**Evidencia exigida:** PR/commit, resultados de pruebas aplicables y enlaces o artefactos verificables; registrar las limitaciones del entorno.

**Estado:** pendiente.

## Gate de salida

- [ ] Dependencias acreditadas.
- [ ] Todos los bloques implementados y revisados.
- [ ] Pruebas de aceptación y negativas ejecutadas; CI verde del SHA candidato.
- [ ] Contratos, migraciones, runbooks y riesgos actualizados según alcance.
- [ ] Validación externa real si procede, no sustituida por mocks.
- [ ] Acta de cierre firmada y evidencia con SHA256.

Si existe un bloqueo, no marcar la fase como cerrada. Registrar responsable, acción, impacto y condición de desbloqueo.
