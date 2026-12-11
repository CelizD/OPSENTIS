# F04.06 — Piloto GitHub público

Proveedor seleccionado por el owner: GitHub. Alcance conservador: repositorio
público CelizD/OPSENTIS (ID 1490676404); sin tocar los proyectos de terceros.
El conector ChatGPT confirmó titular y visibilidad del repositorio, no scopes
de una credencial de OPSENTIS.

## ADR piloto público

Se permite únicamente GET HTTPS al endpoint fijo
https://api.github.com/repos/CelizD/OPSENTIS. El adaptador no recibe URL,
token, cursor ni tenant; no sigue redirecciones, no transmite credenciales,
aplica timeout de 15 s, límite de 64 KiB y detiene la instancia al recibir
403/429. Valida identidad y visibilidad pública. Proyecta únicamente evidencia
mínima; disponibilidad del proyecto sigue unknown. No se habilita en API
multi-tenant ni se sustituye el adaptador existente. No hay escritura.
El registro de salida en CI es de aplicación, no captura de red ni firewall.

Ejecutar tras build: node tests/db/github-public-pilot.mjs.
El script prueba descubrimiento real y revocación local sin ejecutar otro
GET. El CI incluye un job independiente para esta prueba; un fallo no acredita
el piloto. Los tests unitarios usan respuestas simuladas.

## Pendientes

La revocación local es terminal, pero no revoca permisos de GitHub: no existe
credencial remota. Para el piloto autenticado queda pendiente una GitHub App
dedicada instalada únicamente en un repositorio de pruebas autorizado, con
Metadata: read, credencial efímera en gestor externo, auditoría de egreso a
nivel infraestructura, revocación remota y prueba 401/403 posterior.
No utilizar la instalación de ChatGPT como identidad de OPSENTIS.
Integrar en onboarding, reconciliación y jobs programados con aislamiento por
tenant antes de operación. No se declara F04 cerrada.

## Evidencia local

2026-12-11T13:37:03.873Z: GET al endpoint permitido, HTTP 200,
ID 1490676404 confirmado, simulated=false, health=unknown.
La primera ejecución con timeout de 5 s expiró; ajustado a 15 s, la
segunda ejecución completó descubrimiento y denegación post-revocación.
No se realizaron operaciones de escritura ni se usaron tokens.
