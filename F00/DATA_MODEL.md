# F00.03 — Modelo lógico y propiedad
Modelo de diseño, no migraciones ejecutadas. Completa modelo de entidades de la especificación original.

## Tenancy y claves
organizations.id es tenant_id. users es identidad global (issuer,subject), sin datos de negocio. memberships(tenant_id,user_id) única; todas las asignaciones derivan de membresía activa. Tablas de dominio usan PK (tenant_id,id) o UUID global más UNIQUE(tenant_id,id). FK siempre incluye tenant_id. Si se referencia ambiente y proyecto simultáneamente, usar clave compuesta adicional (tenant_id,project_id,id) para impedir mismo tenant pero distinto proyecto. Aplicar FORCE RLS, rol runtime sin owner/BYPASSRLS, contexto por transacción y reset al devolver conexión al pool. Funciones SECURITY DEFINER excepcionales, search_path fijo y permisos revisados. API verifica scope además de RLS.

| Agregado raíz | Hijos / vínculos | Restricción principal | Propietario funcional |
|---|---|---|---|
| organizations | memberships, roles, accounts | membership activa + rol acotado | Owner |
| projects | environments, services, dependencies | scope de proyecto y ambientes coherentes | Owner |
| integrations | resources, cursors, deliveries | unique tenant+integration+external_id | Integraciones |
| checks | check_runs, service_states | unique check+scheduled_at; orden medición | NOC |
| services | slo_definitions, slo_windows, maintenance | intervalos válidos y versión | NOC |
| alerts | incidents, incident_events, notifications | fingerprint activo único; vínculo de mismo ámbito | NOC |
| customers | contacts, contracts, entitlements | cliente no equivale a tenant | Soporte |
| tickets | messages, attachments, SLA clocks | cliente y contrato coherentes; privacidad mensaje | Soporte |
| call_sessions | legs, events, recording/consent refs | provider_call_id por integración | Supervisor |
| findings | evidence_refs, risk_acceptances | expiry y aprobador | SOC |
| cost_entries | allocations, rules, budgets, FX | moneda, minor units, reversos; suma exacta | Finanzas |
| ai_requests | feedback, index references, approvals | ACL y uso mínimo | Seguridad |
| audit_events | outbox, retention policies | append-only; export protegido | Auditor |

## Invariantes adicionales
- Referencias a objetos: identificador aleatorio, tenant, clasificación, checksum, estado de cuarentena; nunca URL pública permanente.
- Eventos: no orden global; aggregate_version monotónica por agregado; consumidor ignora duplicado, reconcilia gap.
- Dinero: bigint minor units, moneda ISO, FX decimal exacta por par y fecha; importes via strings en JSON para evitar pérdida de precisión.
- Timestamps UTC; distinción observed_at, received_at, occurred_at; reloj SLA basado en calendario versionado.
- Borrado lógico para entidades con referencias activas; eliminación física por workflow autorizado, no cascada indiscriminada de evidencias.
- Índices por tenant+fecha, tenant+status y claves de dedup; particionado temporal evaluado con carga. Jobs no usan SELECT sin scope.

## Casos de comprobación futura F02
Dos tenants comparten external_id sin colisión; FK a otro tenant falla; FK a ambiente de otro proyecto del mismo tenant falla; RLS niega SELECT/INSERT/UPDATE/DELETE; pool no hereda contexto; rol runtime no puede alterar RLS; outbox duplicado no multiplica efectos; restore no reintroduce datos previamente borrados. Todas pendientes de ejecución PostgreSQL real.
