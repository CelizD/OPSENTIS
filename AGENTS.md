# AGENTS.md — OPSENTIS

- Lee README, especificaciones y fase activa antes de editar. No cambies alcance sin ADR.
- Implementa solamente el bloque autorizado y dependencias necesarias. No reportes implementación con documentación sola.
- Usa ramas codex/fNN-NN-descripcion y commits atómicos. No integres main sin autorización aplicable y CI verde del SHA exacto.
- Nunca inventes resultados, CI, credenciales, métricas, ni evidencias. Diferencia planificado, implementado, verificado local, verificado CI, validado real, cerrado, bloqueado.
- Respeta aislamiento multi-tenant, autorización central y datos mínimos. No debilites RLS, MFA ni gates.
- No uses producción para pruebas destructivas, ni hagas cambios en proveedores externos sin autorización específica.
- Agrega pruebas de éxito y negativas, actualiza contrato, migraciones, runbook y trazabilidad. Verifica install/lint/typecheck/test/build y gates pertinentes; documenta comandos, fallos y reparación.
- Si una dependencia externa falta, avanza con simulador claramente marcado, sin acreditar la prueba real.
- Cierre: SHA, CI, evidencias, riesgos, aprobación, hash; no cerrar con críticos/altos pendientes no tratados.
