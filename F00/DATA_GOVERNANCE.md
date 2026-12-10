# F00.03 — Gobierno de datos
Política candidata para sandbox y diseño. No constituye aprobación legal o contractual.

| Clase | Ejemplos | Acceso | Retención propuesta piloto |
|---|---|---|---|
| Pública | estado público sanitizado | anónimo solo si se publica | según publicación |
| Interna | nombres de servicio, estado, SHA | roles autorizados | 90 días agregados |
| Confidencial | logs, trazas, tickets, costos | scope, redacción y auditoría | telemetría cruda 14 días, ampliable a 30 bajo revisión; tickets/costos según política aprobada |
| Restringida | contacto, grabación, evidencia SOC | rol específico, mínimo privilegio | grabación apagada; periodo sujeto a contrato/privacidad |
| Secreto | claves API, token, contraseña | referencia a gestor; nunca log/cliente | rotación/revocación; no duplicar |

Owner de organización autoriza fuentes y finalidad; responsable de datos valida campos, transferencias, retención y solicitudes de acceso/borrado; Seguridad controla permisos, incidente y evidencias; operador no aprueba su propia excepción. Nombres de personas y contratos reales no se infieren.

## Ingestión
Lista permitida por conector, redacción antes de persistencia, parámetro tenant derivado, no copiar payload completo ni datos de negocio. No guardar información de tarjetas, contraseñas, tokens, ubicación de conductores, fotos industriales, archivos de clientes. Rechazo/cuarentena por clasificación no admitida. Grabación de llamada desactivada; habilitación exige evaluación y aceptación posterior.
## Solicitudes y borrado
1. Recibir solicitud autenticada y verificar alcance.
2. Clasificar registros, dependencias, obligación de conservación y hold autorizado.
3. Generar plan de borrado/export acotado y revisión de responsable.
4. Revocar integración/tokens; eliminar PII, blobs, índices IA, cachés y telemetría aplicable; pseudonimizar auditoría cuando proceda.
5. Conservar registro mínimo de ejecución y tombstone sin PII innecesaria; verificar conteos y permisos.
6. Backup expira según política; tras restore re-aplicar tombstones antes de abrir acceso.
## Seguridad
Cifrado en tránsito y reposo, acceso temporal, secretos en vault/referencia, adjuntos en cuarentena, URL firmada corta y autorización previa a descarga; no PII en wallboard. Revisar proveedores y obligaciones aplicables antes del piloto real y producción.
## Escenarios de diseño
- Borrar tenant A no toca B, aunque compartan identificadores externos.
- Hold de evidencia suspende eliminación de ese registro, no impide purgar datos ajenos al hold.
- Revocar conector impide nueva ingestión; conservación previa se decide por política.
- Borrado de artículo retira referencias RAG y caché.
- Grabación sin autorización permanece deshabilitada.
Ejecución real en F02/F03/F06/F10/F14/F16.
