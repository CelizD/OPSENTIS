# Modelo de datos, contratos y API v1.0

## Convenciones
UUID, timestamps timestamptz UTC, tenant_id NOT NULL en datos de organización, version para concurrencia, created_at/updated_at, actor en operaciones críticas. PK o UNIQUE (tenant_id,id) y FK compuesta (tenant_id, foreign_id) impiden relaciones entre tenants. Índices empiezan por tenant_id donde aplica. Las tablas globales de plataforma son excepción explícita. Retención y borrado respetan integridad, legal hold y minimización. Credenciales únicamente referencia al secreto cifrado.

| Dominio | Entidades | Invariantes |
|---|---|---|
| Identidad | organizations, users, memberships, role_assignments, service_accounts, sessions | subject+issuer únicos; scopes explícitos; revocación |
| Catálogo | projects, environments, services, dependencies, owners | slug único por organización; entorno pertenece a proyecto |
| Integración | integrations, integration_resources, sync_cursors, webhook_deliveries | proveedor+external_id único en alcance; dedup |
| Monitoreo | checks, check_runs, service_states, maintenance_windows, agents | horario, timeout, status, timestamp; nunca healthy sin muestra |
| Observabilidad | telemetry_sources, slo_definitions, slo_windows | referencias a backend; no payload completo en OLTP |
| Incidentes | alert_rules, alerts, incidents, incident_events, on_call_shifts, notification_deliveries | fingerprint, transiciones, owner, severidad |
| Soporte | customers, contacts, queues, tickets, ticket_messages, attachments, knowledge_articles, knowledge_versions | mensajes privados no visibles al cliente |
| Telefonía | call_sessions, call_legs, call_events, recording_refs, consent_events | proveedor+call_id único; sesiones y legs separados |
| SLA | contracts, contract_versions, sla_policies, calendars, sla_clocks | versión aplicable congelada al abrir caso |
| SOC | findings, finding_events, risk_acceptances, security_events, evidence_refs | aceptación con fecha y aprobador |
| FinOps | cost_entries, allocation_rules, allocations, budgets, revenue_entries, fx_rates | enteros, moneda ISO, reversos y conciliación |
| IA | ai_requests, ai_feedback, knowledge_index_refs, approval_requests | scopes, fuente, versión y costo |
| Plataforma | audit_events, outbox, idempotency_keys, retention_policies, wallboard_profiles | eventos append-only; hash y export externo |

## API v1
Base /api/v1. Identidad derivada de sesión/token; tenant activo verificado en servidor. Paginación cursor opaco por (timestamp,id), filtros allowlist, máximo 100 registros. ETag/If-Match o version en actualización para detectar conflicto. Idempotency-Key en mutaciones repetibles ligado a actor, scope y hash de cuerpo. Respuestas con request_id, errores estructurados (code,message,request_id,fields seguros). HTTP 401 sin identidad, 403 no autorizado, 404 para recurso inexistente/no visible, 409 conflicto, 422 validación, 429 cuota, 503 degradación.

| Ruta | Métodos | Scope mínimo |
|---|---|---|
| /organizations, /memberships | GET/POST/PATCH | org:admin |
| /projects, /environments, /services | GET/POST/PATCH/DELETE | catalog:read/write |
| /integrations, /integrations/:id/test | GET/POST/PATCH/DELETE | integration:manage |
| /checks, /checks/:id/runs | GET/POST/PATCH | monitor:read/write |
| /telemetry/query | POST | telemetry:read |
| /releases, /ci/runs | GET | devops:read |
| /alerts, /alerts/:id/ack | GET/POST | incident:respond |
| /incidents, /incidents/:id/transitions | GET/POST/PATCH | incident:read/write |
| /tickets, /tickets/:id/messages | GET/POST/PATCH | ticket:scope |
| /knowledge, /queues | GET/POST/PATCH | support:scope |
| /calls, /calls/:id/actions | GET/POST | call:assigned |
| /customers, /contracts, /sla | GET/POST/PATCH | customer:scope |
| /findings, /risks | GET/POST/PATCH | security:scope |
| /costs, /budgets, /allocations | GET/POST/PATCH | finance:scope |
| /assistant/requests | POST | ai:use + permisos originales |
| /dashboard, /stream | GET | dashboard:scope |
| /audit | GET | audit:read |
| /webhooks/:provider/:integration | POST | firma validada, secreto por integración |
| /health/live, /health/ready | GET | sanitizado, sin detalles sensibles |

Cada endpoint se completa en su fase con esquemas OpenAPI, ejemplos, errores y pruebas; las rutas anteriores son contratos de diseño, no endpoints implementados.

## Eventos
Envelope: event_id, type, schema_version, occurred_at, tenant_id derivado, resource_id, correlation_id, causation_id, payload mínimo. Eventos: project.registered, integration.revoked, check.completed, service.state_changed, alert.fired, alert.acknowledged, incident.opened/resolved, ticket.created/resolved, call.started/ended, sla.breached, deployment.updated, finding.detected/resolved, cost.imported, budget.exceeded. Entrega al menos una vez, consumers idempotentes, retries exponenciales con jitter, DLQ, replay autorizado. No orden global; versionar por agregado.

## Privacidad y retención inicial (propuesta)
Telemetría cruda 14–30 días; agregados 90 días; auditoría 365 días; grabaciones deshabilitadas; tickets según contrato; costos según política contable aprobada. No guardar secretos, PAN, contraseñas ni contenido ajeno innecesario. Cifrado, exportación acotada, borrado por trabajo auditable, backup con expiración y procedimiento de re-borrado tras restore. Verificar requisitos reales de privacidad y telecomunicaciones antes de producción.
