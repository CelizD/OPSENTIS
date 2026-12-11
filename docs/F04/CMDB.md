# F04.01 — Inventario CMDB

## Contrato y operación

- GET `/api/v1/organizations/:tenant/cmdb?page=1`: hasta 100 registros por
  colección; páginas 1–9999, orden por UUID (dependencias por origen/destino).
  La paginación no es un snapshot: durante modificaciones puede variar.
- POST al mismo recurso: comandos JSON con `kind` y `action`. Tipos:
  project, environment, service, dependency. Acciones: create, update, archive.
- Alta: slug, name (excepto ambiente), ownerId (membresía o null), labels;
  projectId para ambiente/servicio y environmentId para servicio.
- Edición: id, version, ownerId, labels, name (excepto ambiente). El slug
  y los padres son inmutables. Archivo: id y version.
- Dependencias: projectId, sourceId, targetId; create o archive. Son vínculos
  inmutables; archive elimina el vínculo, no los servicios. Los recursos
  conservan archivo lógico y su slug reservado.
- Respuestas: 201 alta/cambio; 400 formato o vínculo inválido; 403 acceso u
  origen prohibido; 409 duplicado, versión obsoleta o padre no disponible.
- No se aceptan secretos, credenciales ni campos no reconocidos.
- La interfaz /projects permite consultar y administrar usando comandos JSON.
  En sandbox requiere sesión humana de propietario y origen configurado.
  El proxy exige CMDB_API_INTERNAL_URL y CMDB_PUBLIC_ORIGIN del servidor;
  debe coincidir con el origen de OIDC. No se permite un destino de usuario.

## Seguridad y evidencia

RLS forzada, claves compuestas de tenant, rol de propietario de organización,
CSRF por origen exacto, SQL estático parametrizado, bloqueo transaccional y
auditoría de cambios sin payload. El grafo impide ciclos y vínculos fuera del
proyecto. Archivo oculta descendientes y aristas; no elimina registros.

Pruebas: catalog-ci.sh y cmdb.sql, rbac.integration.mjs (HTTP, Redis,
PostgreSQL, concurrencia de versiones y aristas opuestas), Playwright
(navegación). El CI del SHA candidato debe ser verde antes de cerrar.

## Riesgos residuales

- Paginación por desplazamiento: puede variar con escrituras concurrentes.
- Administración web inicial mediante JSON, no asistente de alta.
- Sin conexión real a proveedores; corresponde a F04.02–F04.06.
- No se acredita despliegue de producción, ni se permite cerrar sin CI.
