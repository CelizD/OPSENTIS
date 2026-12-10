# Arquitectura técnica y decisiones propuestas v1.0

## Topología
```mermaid
flowchart TD
  W[Web Next.js] --> A[API NestJS]
  A --> P[(PostgreSQL)]
  A --> Q[(Redis / BullMQ)]
  A --> I[Keycloak]
  Q --> J[Worker]
  J --> G[Conectores autorizados]
  C[Collector aislado] --> T[Gateway de telemetría]
  T --> O[Prometheus / Loki / Tempo]
  A --> O
  J --> P
```
El cliente nunca accede a secretos, cola ni bases de proveedores. El gateway deriva tenant del principal autenticado, no de una etiqueta suministrada. En producción se restringen redes, se utiliza TLS y almacenamiento persistente; integración de Vercel/hosting web es posible, pero worker, collector y telefonía necesitan procesos persistentes. Se evita exponer Redis, PostgreSQL o PBX directamente a internet.

## Límites de componentes
- apps/web: interfaz y BFF de sesión; sin lógica financiera o autorización exclusiva en cliente.
- apps/api: autorización, contratos HTTP, transacciones, auditoría, ingestión webhook.
- apps/worker: acciones programadas, outbox, reconciliación, notificaciones, retención.
- apps/collector: checks/telemetría local con spool limitado; identidad por instalación.
- packages/domain: máquinas de estado, SLO, SLA, dinero, asignación, invariantes.
- packages/contracts: DTO, esquemas, eventos y errores; versionado semántico.
- packages/db: migraciones, repositorios y aislamiento.
- packages/integrations: capabilities, SDK/adaptadores, pruebas de contrato.
- packages/ui y config: tokens, componentes y políticas compartidas no secretas.
- infra, tests, docs, evidence: infraestructura, validaciones y trazabilidad.

## ADR a ratificar en F00
| ADR | Decisión propuesta | Razón / alternativa / riesgo |
|---|---|---|
| 001 | Monorepo TS, Node LTS fijado, pnpm | Contratos compartidos; evitar microservicios prematuros |
| 002 | Next.js + React | UI y BFF; procesos persistentes fuera del entorno serverless |
| 003 | NestJS modular | API consistente; extra complejidad frente a handlers directos |
| 004 | PostgreSQL portable | Transacciones y RLS; servicio gestionado o self-hosted según presupuesto |
| 005 | RLS + validación de dominio | Defensa en profundidad; riesgo de bypass por propietario |
| 006 | Keycloak OIDC | Federación/MFA; carga operativa; proveedor alternativo solo por ADR |
| 007 | Redis/BullMQ + outbox | Entrega al menos una vez; exige idempotencia y reconciliación |
| 008 | OpenTelemetry | Evita acoplar instrumentación; controlar volumen |
| 009 | Prometheus/Loki/Tempo | Observabilidad separada de OLTP; gateway multi-tenant obligatorio |
| 010 | Checks con collector aislado | Reduce exposición SSRF; alta y rotación de agentes |
| 011 | GitHub App de lectura | Menor alcance que PAT global |
| 012 | Adaptadores por proveedor | Evitar SDK dentro de dominio; pruebas contractuales |
| 013 | SSE inicial, WebSocket solo si bidireccional | Simplicidad, reconexión por secuencia |
| 014 | S3-compatible object store | Adjuntos/evidencias cifrados; links expirables |
| 015 | Telefonía por CTI/PBX | Interoperabilidad; proveedor y números sujetos a aprobación |
| 016 | IA read-only y RAG ACL | Evitar acciones no autorizadas e inyección |
| 017 | Dinero en enteros minor units + moneda | Evita precisión float; FX explícito |
| 018 | UTC persistido, IANA al presentar | Calendarios SLA con DST; America/Tijuana inicial configurable |
| 019 | Entornos y credenciales separados | Minimiza radio de impacto |
| 020 | OpenAPI y eventos versionados | Evolución compatible y contract tests |
| 021 | Retención configurable y mínima | Costos/privacidad; obligaciones por cliente pendientes |
| 022 | IaC + contenedores, release gradual | Repetibilidad; coste operativo de orquestación |
| 023 | SaaS multi-tenant con límites por org | Escalabilidad; plan para aislamiento dedicado posterior |
| 024 | No mutaciones externas por defecto | Reduce riesgo; acciones futuras con doble control |
| 025 | Licencia y nombre pendientes | No asumir permiso de comercializar ni publicar repositorio |

## Flujos
1. Webhook: verificar bytes originales, firma y fecha → dedup persistido → outbox → respuesta 2xx tras persistencia → worker normaliza → read model.
2. Check: scheduler obtiene lease → valida destino → ejecuta con deadline → almacena resultado → evaluador cambia estado → evento alerta.
3. Incidente: señal → regla → alerta → ACK → caso → resolución → postmortem.
4. Telemetría: collector mTLS/token de corta duración → gateway con quotas/redacción → backend → API consulta con scope.
5. Sesión: OIDC → backend valida y establece cookie → scope por membresía activa → revocación y expiración. No confiar en roles de interfaz.
6. Archivo: autorización → upload limitado a cuarentena → análisis → almacenamiento privado → descarga autorizada con enlace corto.

## Disponibilidad y evolución
No prometer alta disponibilidad con un solo VPS. Piloto puede usar una instancia por componente y backup independiente; alta disponibilidad requiere redundancia, failover probado y presupuesto. Migraciones expand/contract compatibles con despliegues coexistentes; los cambios incompatibles requieren ventana y recuperación validada. El propio OPSENTIS tiene watchdog externo.
