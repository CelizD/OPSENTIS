# Reglas operativas, seguridad y aceptación v1.0

## Reglas de negocio
- Estados de servicio: UNKNOWN inicial o sin muestras recientes; HEALTHY si N éxitos consecutivos y cobertura vigente; DEGRADED por umbral de degradación; DOWN por N fallos consecutivos; MAINTENANCE durante ventana explícita. Defaults piloto N=3, intervalo 60 s, stale=180 s, timeout 10 s, configurables y versionados. Resolver por timestamp de medición, no llegada. Mantenimiento no borra incidentes.
- SLI disponibilidad = muestras elegibles exitosas / muestras elegibles válidas; mostrar cobertura = válidas / esperadas. Sin cobertura suficiente (objetivo piloto 95%) declarar no evaluable, no 100%. Error budget = (1 − SLO) × eventos elegibles. No confundir disponibilidad por muestreo con tiempo contractual.
- Alertas deduplicadas por tenant+rule+resource+fingerprint, ACK no equivale a resolver. Incidente open → investigating → mitigated → resolved → closed; reapertura justificada. P0 indisponibilidad general o riesgo grave confirmado, P1 servicio clave gravemente afectado, P2 parcial, P3 menor, P4 informativo. P0 requiere owner y escalación inmediata en política configurada.
- MTTA = media de ACK − primera detección; MTTR = media de resolución − inicio confirmado; definir cohortes, excluir pendientes del promedio mostrando su número. No mezclar tiempo de mitigación con cierre.
- Ticket new → open → pending → resolved → closed; pending solo pausa SLA si contrato lo permite. Reapertura conserva historial. Nota interna no se publica.
- SLA: minutos hábiles transcurridos entre inicio y respuesta/resolución menos pausas permitidas; calendario versionado y zona IANA; contrato se congela al alta. Sin contrato marcado no aplicable.
- Telefonía: llamada con legs para transferencias; tiempo espera = conexión agente − entrada cola; abandono = llamada terminada antes de agente, conforme definición de cola; ocupación = tiempo ocupado / tiempo disponible+ocupado+wrap-up. No duplicar llamadas por transferencia.
- Finanzas: cost_total = suma de entradas confirmadas y reversos; alloc_total = costo original por moneda, residuo distribuido determinísticamente. Margen contribución = ingresos reconocidos operativos − costos imputados, misma moneda/período; no equivale a utilidad fiscal. Toda conversión usa tasa explícita, fecha y política de redondeo half-even; no sumar USD y MXN sin FX.
- Seguridad: findings open → triaged → in_progress → resolved; false_positive y risk_accepted requieren justificación, aceptación expira; verificación posterior puede reabrir.
- IA: fuente autorizada, cita, incertidumbre; no acceso adicional por usar asistente. Prompt y respuesta se consideran no confiables.

## Threat model y controles
| Amenaza | Control | Evidencia |
|---|---|---|
| IDOR/tenant escape | RBAC, RLS forzado, FK compuesta, principal derivado | Negativos CRUD, exports, streams y jobs |
| SSRF/DNS rebinding | allowlist, resolución y validación por conexión, red aislada, redirects controlados | localhost, metadata, IPv6, IP privada, redirect |
| Replay webhook | Firma sobre raw body, timestamp, nonce/idempotencia | firma expirada, intento duplicado |
| Robo de credenciales | MFA, tokens cortos, vault, rotación y redacción | revocación, escaneo secretos y logs |
| XSS/CSRF | encoding, CSP, cookies seguras, token CSRF/origin | payload malicioso y petición cross-origin |
| DoS/noisy neighbor | quotas, límites tamaño/tiempo, backpressure, circuit breaker | carga de tenant A no degrada B fuera de objetivo |
| Supply chain | lockfile, SBOM, revisión de deps, CI least privilege | scan y provenance |
| Evidencia alterada | append-only, hash, almacenamiento protegido y verificación | alteración detectada |
| Fuga por IA | ACL en retrieval, redacción, no herramientas mutantes | prompt injection y cross-tenant |
| Fraude telefónico | límites de destinos, permisos y gasto, SIP seguro | destino no autorizado bloqueado |

Principio deny-by-default. Owner no puede otorgar privilegios que no posee. Roles globales sin acceso automático a datos. Acceso break-glass limitado, temporal, doble aprobación y auditado. No credenciales en frontend, repositorio, capturas o logs. Producción no recibe datos demo.

## Objetivos técnicos iniciales, sujetos a F00
Perfil piloto: 6 proyectos, 3 ambientes por proyecto, hasta 1,000 servicios/checks, 25 usuarios concurrentes, 10 agentes; 60 s intervalo por defecto (~17 checks/s si 1,000 activos), 10 s timeout, máximo concurrente dimensionado por prueba. API CRUD p95 ≤500 ms en staging bajo perfil acordado; dashboard p95 ≤2 s usando read models; webhook ACK p95 ≤1 s tras persistencia; detección de caída ≤4 min bajo condiciones nominales; disponibilidad objetivo API 99.9% mensual, no garantía contractual; RPO ≤24 h y RTO ≤4 h para piloto, acreditados mediante restauración. Ajustar según costos y evidencia. No bloquear operación principal por proveedor de telemetría o IA caído. Definir quotas por plan y observar saturación.

## Pruebas y condiciones de cierre
Unit: estado, dinero, SLA, cuotas y validaciones; integration: PostgreSQL real, Redis, IdP, gateways; contracts: adaptadores y errores de proveedor; E2E: roles, dos tenants, flujos completos; security: controles anteriores; chaos: caída y recuperación; load: perfil acordado; accessibility: teclado, contraste, semántica y lector; DR: restore medido. Test data sintético. Los mocks prueban lógica y no acreditan conectividad real.
CI requerido: install frozen, formatting, lint, typecheck, unit, integration, build, E2E, SAST, deps, secrets, SBOM y validación de migraciones cuando correspondan. Gates de seguridad y pruebas no se deshabilitan para pasar CI. Si falla, corregir y repetir; si falta proveedor, marcar bloqueado. Evidencias incluyen fecha, commit, URL/run ID, comando, entorno, resultados, artefactos y SHA256.

## Operación y diseño
Navegación: Overview, Projects, Infrastructure, Observability, DevOps, Incidents, Support, Calls, Customers/SLA, Security, FinOps, AI, Reports, Settings. Tema oscuro/claro y densidad adaptable, color+texto para estado, filtros por proyecto/ambiente, drilldown, siempre mostrar última sincronización. Wallboard no muestra PII. Pantallas loading, empty, error, stale, partial y permission denied.
Runbook estándar: trigger, impacto, owner, diagnóstico read-only, acciones aprobadas, comunicación, mitigación, verificación, rollback, cierre y postmortem. Alertas del propio OPSENTIS por canal externo. Despliegue por staging y producción aislados, rollback probado; backups cifrados y restore periódico. Ninguna prueba de caos destructiva en producción.
