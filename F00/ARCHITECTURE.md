# F00.02 — Arquitectura y límites
Complementa 00-specifications/02_ARCHITECTURE_ADR.md.

## Zonas de confianza
```mermaid
flowchart TD
  U[Operador / cliente] --> E[Edge TLS]
  E --> W[Web / BFF]
  W --> A[API privada]
  A --> I[IdP OIDC]
  A --> D[(PostgreSQL)]
  A --> Q[(Redis)]
  Q --> J[Worker]
  J --> G[Gateway egress]
  G --> P[Proveedor autorizado]
  C[Collector aislado] --> T[Gateway ingestión]
  T --> O[Backends telemetría]
  A --> T
  A --> S[Object storage privado]
```
| Origen | Destino | Canal / permiso | Denegar |
|---|---|---|---|
| Navegador | Edge/BFF | HTTPS, sesión, CSRF mutaciones | Acceso DB/Redis/secretos |
| BFF | API | identidad de usuario y service auth | Cabecera tenant no validada |
| API/worker | PostgreSQL | roles mínimos, transacción RLS | rol owner / BYPASSRLS |
| API/worker | Redis | TLS en producción, namespace, auth | acceso público y payload secreto |
| Worker | proveedor | egress allowlist, token acotado | SSH, destinos arbitrarios, write default |
| Collector | gateway | identidad por agente, mTLS o token corto | acceso directo a DB/telemetría |
| Gateway | backend telemetría | namespace/tenant impuesto | selector tenant del cliente |
| API | storage | identidad propia, prefijo autorizado | bucket público |
| Webhook proveedor | ingress específico | firma raw body y freshness | confiar en IP sola |

## Despliegue
Sandbox: compose local, DB y Redis persistentes, web/API/worker/collector; fixtures y secretos desechables. IdP y telemetría reales se incorporan en fases correspondientes. Staging separado por red, secretos y datos de producción; producción requiere IaC, TLS, backup fuera del host, monitor externo, rotación y rollback acreditado. Vercel opcional solo para web compatible, no para jobs/collector/PBX persistentes. No elegir proveedor comercial en F00.
## Contratos
API v1 bajo /api/v1, error uniforme, scopes por operación, cursor opaco firmado o verificado, versionado de recurso y idempotencia en mutaciones. Identidad del tenant se valida en servidor; payload jamás autoriza. El schema JSON de envelope de eventos es un contrato candidato; validación de cada payload concreto se añade por dominio. No aceptar campos arbitrarios en DTO sensibles. Webhooks: firma sobre bytes originales, timestamp, nonce/delivery ID y persistencia antes de ACK; duplicado válido responde éxito sin repetir efectos. 
## Resiliencia
Outbox transaccional; entrega al menos una vez; lease con expiración y fencing; retry exponencial con jitter, max intentos y DLQ; no reejecutar efectos sin idempotencia. Cola no constituye fuente de verdad. Ante pérdida de Redis reconstruir desde outbox. Telemetría saturada degrada consulta sin bloquear tickets. Collector spool acotado y métricas de pérdida. Timeouts y circuit breaker por proveedor.
## Amenazas y dependencias
Usar matriz de threat model original y registro de riesgos F00. Ninguna ruta requiere conexión a las bases de los productos externos. Exclusión de redes privadas (incl. metadata, loopback, IPv6 mapped) en checks públicos, validación de destino por conexión y cada redirect; collector privado con destinos autorizados y egress restringido. No se ha ejecutado prueba de red, DAST, ni evaluación de proveedor; son gates de fases respectivas.
