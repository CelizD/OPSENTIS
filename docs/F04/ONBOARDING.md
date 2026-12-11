# F04.03 — Onboarding asistido (sandbox)

El catálogo /projects permite elegir proyecto, ambiente y adaptador local,
revisar permisos de lectura y guardar borrador. El API reutiliza la sesión
humana, autorización de propietario, Origin exacto y RLS de CMDB.

- POST CMDB: kind integration y action create, modify, test o revoke.
- Create: projectId, environmentId, adapter (sandbox o simulated).
- Modify: mismos datos, id y version; vuelve a draft.
- Test: id y version; simulador admite escenarios ok, 429, 500, expired,
  offline, slow y partial (check correcto, discover falla).
- Revoke: id y version; estado terminal, no se permite reactivar.
- GET CMDB: colección onboarding paginada, sin credenciales ni URLs.

La migración 011 conserva mapeo compuesto de organización/proyecto/ambiente,
versión optimista, estado draft/tested/failed/revoked, fallo normalizado y
salud unknown. No crea integraciones productivas ni habilita tráfico externo.
Las acciones quedan auditadas en la misma transacción. Modificaciones
concurrentes obsoletas se rechazan. No se puede crear o probar un mapeo
con padre archivado.

Prueba HTTP: tests/db/rbac.integration.mjs, incluyendo rechazo cross-tenant,
allowlist, fallo parcial, reintento, modificación y revocación. Los
adaptadores son locales; no se acreditan permisos reales de proveedor.
Pendiente CI del candidato y validación real en F04.06.
