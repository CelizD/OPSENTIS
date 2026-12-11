# Acta de cierre candidata — F03

Fecha: 10 de diciembre de 2026 (Tijuana). Responsable técnico: OPSENTIS / Volantius. Estado: candidato sandbox, no cierre productivo ni aprobación del owner registrada para riesgos residuales.

## Evidencias de entrada

| Bloque | Evidencia CI aprobada | Alcance |
| --- | --- | --- |
| F03.01 | [48485059826](https://github.com/CelizD/OPSENTIS/actions/runs/48485059826) | Keycloak real, OIDC PKCE, TLS/MFA |
| F03.02 | [48548950262](https://github.com/CelizD/OPSENTIS/actions/runs/48548950262) | RBAC por organización/proyecto, RLS, scopes |
| F03.03 | [48558005975](https://github.com/CelizD/OPSENTIS/actions/runs/48558005975) | Dos dispositivos, revocación, recuperación, aprobación dual |
| F03.04 | [48677610944](https://github.com/CelizD/OPSENTIS/actions/runs/48677610944) | Vault temporal, ACL Redis, rotación, verificador HMAC |
| F03.05 | [48683179943](https://github.com/CelizD/OPSENTIS/actions/runs/48683179943) | Auditoría, exportación, integridad, checkpoints |

Base integrada: 63c3d1a9ff2344a7794a69c179c73f8d827f6e39. F03.06: rama codex/f03-06-security; SHA y ejecución exactos se consignarán en el PR al finalizar CI. No se atribuye aprobación a una ejecución aún pendiente.

## Threat model y verificación

Activos: sesiones, identidad, credenciales de servicio, datos de tenant, eventos de auditoría. Límites: navegador/API, API/Keycloak, API/Redis, API/PostgreSQL, worker/Redis/PostgreSQL, operador/Vault y exportación de auditoría. Actores hostiles: anónimo, autenticado sin permiso, servicio revocado, operador comprometido.

| Amenaza | Control y prueba |
| --- | --- |
| Suplantación o replay OIDC | PKCE/state/nonce/JWT/MFA y callback consumido una vez; Keycloak TLS CI |
| Confusión de cookie y CSRF | Cookie estricta y Origin en mutaciones; pruebas HTTP de duplicado y sufijo |
| IDOR y escalamiento | RBAC deny-by-default, contexto RLS por transacción, servicio con scope; integración real |
| Elevación de emergencia | Dos Owners distintos y MFA reciente, expiración/revocación; pruebas negativas |
| Robo de claves | Keyring versionado AES-GCM, archivo privado, expiración, CAS y Vault scoped |
| Replay de webhook / SSRF | HMAC, nonce Redis y egress deshabilitado; no ruta de recepción activa |
| Manipulación de auditoría | Trigger inmutable, digest y checkpoint firmado; prueba de alteración/borrado revertido |
| Fugas por errores | Respuestas genéricas, logger allowlist y cabeceras de seguridad |
| Dependencias y código inseguro | pnpm audit high, secret checks, lint, reglas AST y DAST HTTP sandbox |

SAST dirigido: scripts/security/sast.sh inspecciona AST TypeScript de aplicaciones y paquetes para ejecución dinámica, TLS desactivado, SQL no literal en API y anotación de autorización en rutas. No sustituye análisis de flujo completo ni revisión manual. DAST dirigido: tests/auth/security-dast.sh utiliza HTTP real contra Compose local, sin destinos externos, con cabeceras, identidad falsificada, bearer inválido, mutación anónima, CSRF y webhook inexistente. No se acredita escaneo OWASP ZAP ni staging permanente.

## Riesgos residuales y decisiones

| ID | Riesgo / impacto | Control sandbox | Responsable / gate |
| --- | --- | --- | --- |
| R03-01 | Alto en producción: revocación externa de IdP no coordinada; ventana hasta 5 min | TTL y revocación local; no producción | Seguridad: backchannel/admin y prueba real |
| R03-02 | Alto en producción: Vault/Redis/SMTP permanentes sin TLS y operación acreditada | Proveedores efímeros, sin datos reales | Infraestructura: configurar y validar staging |
| R03-03 | Alto si se habilita webhook/egress sin control | No hay recepción ni salida habilitada | Integraciones: rate limit, HMAC, allowlist, DNS pinning, SSRF y prueba real antes de activar |
| R03-04 | Alto en producción: administrador puede borrar checkpoint o recomputar digest | Ed25519 separado, detección en sandbox | Seguridad: WORM externo y alertas |
| R03-05 | Medio: pruebas AST dirigidas no exhaustivas, sin DAST staging | Gates CI y pruebas HTTP | Seguridad: SAST completo y OWASP DAST real antes de producción |

No relajar los gates. No usar credenciales reales ni habilitar tráfico externo. Los riesgos de producción no se aceptan implícitamente; el cierre formal sandbox requiere CI verde del candidato y aprobación explícita del alcance restringido. El cierre productivo permanece bloqueado.

## Procedimiento de cierre y restauración

Ejecutar CI completo, revisar las conclusiones y los logs, comprobar SHA y manifiesto SHA256SUMS. Revertir el PR si el nuevo gate falla; no borrar ni modificar migraciones ya aplicadas. Restaurar copia cifrada únicamente en entorno autorizado y validar aislamiento y recuentos. Ante compromiso revocar credenciales y sesiones, conservar evidencia, restaurar mediante procedimiento de F03.04 y confirmar privilegio mínimo. No reactivar claves comprometidas.

## Preparación F04

F04.01 inventario CMDB: CRUD versionado de proyectos, ambientes y servicios; propietarios, etiquetas, relaciones y detección de ciclos. Mantener RLS, autorización central, auditoría e idempotencia. F04.02 conectores sandbox: ninguna credencial ni salida real se habilita hasta cumplir R03-03. F04 está preparada para planificación, no comenzada en este PR.
