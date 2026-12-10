# F00.04 — Trazabilidad de aceptación
Pruebas de aplicación planificadas; no se han ejecutado porque F01+ aún no existen. Cada fila incluye caso positivo y negativo; la evidencia deberá señalar SHA, runner, fecha, ambiente, resultado y artefacto.

| ID | Requisito | Escenario positivo | Escenario negativo | Fase efectiva |
|---|---|---|---|---|
| AT01 | OPS-01 | Alta, sync y revocación de proyecto | Credencial inválida y recurso fuera de scope | F04 |
| AT02 | OPS-02 | Check falla 3 veces y recupera | Sin datos no healthy; SSRF rechazado | F05 |
| AT03 | OPS-03 | Trace correlaciona logs autorizados | Tenant falso y secreto rechazados | F06 |
| AT04 | OPS-04 | Webhook y reconciliación por SHA | Replay y evento tardío sin regresión | F07 |
| AT05 | OPS-05 | P0→ACK→incidente→postmortem | Duplicado y ACK sin permiso | F08 |
| AT06 | OPS-06 | Ticket asignado y resuelto | Nota privada/adjunto cross-tenant denegados | F09 |
| AT07 | OPS-07 | Llamada sandbox y transferencia | Destino no autorizado; grabación apagada | F10 |
| AT08 | OPS-08 | SLA con pausa autorizada y DST | Pausa no contractual ni contrato ajeno | F11 |
| AT09 | OPS-09 | Detectar, remediar, verificar | Falso positivo sin razón y excepción vencida | F12 |
| AT10 | OPS-10 | Asignaciones suman costo original | Mezcla moneda/duplicación de import denegada | F13 |
| AT11 | OPS-11 | Resumen con fuente permitida | Inyección, fuente de otro tenant y acción mutante | F14 |
| AT12 | OPS-12 | Wallboard reconecta cursor | PII y suscripción revocada bloqueadas | F15 |
| AT13 | OPS-13 | Dos tenants con IDs externos iguales | RLS CRUD, FK, pool, export, job y stream cruzados | F02,F03,F16 |
| AT14 | OPS-14 | MFA, recovery y logout | Token expirado, revocado o issuer incorrecto | F03 |
| AT15 | OPS-15 | Restore aislado, rollback y readiness | Caída Redis/DB/proveedor, backup corrupto | F16,F17 |

## Gates transversales
G01 repositorio reproducible: instalación frozen, lint/format, typecheck, build, unit; F01.
G02 migración/aislamiento: PostgreSQL real, scope y restore; F02.
G03 seguridad: análisis dependencias, secretos, SAST, DAST staging y negativos de permisos; F03/F12/F16.
G04 integración: contract tests, simuladores identificados y validación real autorizada; F04–F14.
G05 capacidad/accesibilidad: perfil SLO, carga, soak, teclado, contraste; F15/F16.
G06 release: SBOM, SHA, CI, IaC, backup/restore, go/no-go, rollback; F17.
Excepciones: no desactivar pruebas para pasar CI; no sustituir validación real por mocks; no cerrar si un requisito crítico queda sin evidencia. Para F00 únicamente revisión documental, consistencia y hashes, no CI de aplicación.
