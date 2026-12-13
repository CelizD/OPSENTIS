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
credencial remota. Para el piloto autenticado se requería una GitHub App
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

## Automatización y credencial dedicada

CI #48 (48793948136) acreditó quality y github-public-pilot; PR #16
fusionado a main en bada8b4faec70653eae40e4a9e91f27c58077055.

El workflow github-pilot-schedule ejecuta la consulta real de metadatos
cada seis horas y permite ejecución manual. No publica estado en CMDB:
el resultado queda en el registro de GitHub Actions. Las ejecuciones
programadas [#1](https://github.com/CelizD/OPSENTIS/actions/runs/48959194699)
y [#2](https://github.com/CelizD/OPSENTIS/actions/runs/49067367303) finalizaron
correctamente en main, SHA 7b3f2cd680ed243fd64d3f96b5b3ccb72daf07d2.
No acreditan reconciliación multi-tenant.

Para prueba autenticada, registrar una GitHub App privada OPSENTIS,
sin webhook, sin OAuth de usuario, permisos Repository Metadata: Read only,
sin otros permisos. Instalar exclusivamente en CelizD/OPSENTIS.
Crear environment github-pilot restringido a main; configurar variables
OPSENTIS_GITHUB_APP_ID y OPSENTIS_GITHUB_INSTALLATION_ID y secreto
OPSENTIS_GITHUB_PRIVATE_KEY directamente en GitHub, nunca en el repositorio
o chat. Ejecutar manualmente OPSENTIS dedicated GitHub App pilot.

El script solicita token efímero limitado al ID del repositorio y metadata,
comprueba alcance y expiración declarada, revoca mediante DELETE y exige
401 posterior en el endpoint autenticado de instalaciones. No se intenta
revocar ninguna instalación de ChatGPT. Registra método, host, ruta, código
HTTP y fecha, sin cuerpo o credenciales. La prueba de expiración efectiva
requiere una ejecución independiente tras el vencimiento; la declaración de
expiración no equivale a comprobar rechazo tras una hora. El registro no
constituye auditoría de firewall ni captura de tráfico.

## Pruebas del contrato autenticado (sintéticas)

Ejecutar `node --test tests/github-app-pilot.test.mjs`. Las pruebas generan
una clave RSA efímera en memoria e interceptan todas las solicitudes.
Verifican firma JWT, alcance mínimo, repositorio permitido, expiración
declarada, revocación, limpieza ante errores y rechazo posterior. No usan
credenciales reales ni red. CI ejecuta este gate sin secretos; no sustituye
la validación manual autenticada ni acredita auditoría de infraestructura.

## Validación autenticada real — 13 de diciembre de 2026

El owner instaló OPSENTIS Volantius Pilot en CelizD/OPSENTIS con acceso
exclusivo al repositorio piloto y Metadata: Read. La ejecución manual
[49154182751](https://github.com/CelizD/OPSENTIS/actions/runs/49154182751),
en main (SHA 7b3f2cd680ed243fd64d3f96b5b3ccb72daf07d2), terminó correctamente.

| Prueba                          | Evidencia de aplicación (UTC) | Resultado                                |
| ------------------------------- | ----------------------------- | ---------------------------------------- |
| Emisión del token limitado      | 19:35:51                      | HTTP 201                                 |
| Listado de instalación          | 19:35:52                      | HTTP 200; único ID autorizado 1490676404 |
| Permisos y expiración declarada | 19:35:52                      | Solo metadata: read; expira 20:35:51 UTC |
| Revocación del token            | 19:35:52                      | HTTP 204                                 |
| Consulta con token revocado     | 19:35:52                      | HTTP 401                                 |

El workflow verificó el alcance efectivo del token y su revocación remota.
Los registros de aplicación no contienen credenciales. No se acredita la
expiración efectiva por tiempo, la revocación de toda la instalación, un
gestor permanente externo ni el registro de egreso de infraestructura.
No se ha publicado el resultado en CMDB ni probado el aislamiento de
sincronización automática multi-tenant.

Las ejecuciones fallidas previas estuvieron relacionadas con configuración
de variables e instalación sin acceso al repositorio piloto. Se corrigieron
en el environment protegido y no se cambió el código de producción para
forzar la validación.

## ADR — Reconciliación de metadatos GitHub en sandbox desechable

La migración 014 crea vínculos piloto explícitos y separados de los snapshots
simulados de F04.05. Un administrador autorizado debe asociar el único ID de
repositorio permitido a un proyecto y ambiente del tenant. No hay alta desde
la API ni descubrimiento de otros repositorios. El índice impide dos vínculos
reales activos para el mismo repositorio; RLS forzado, FK compuesta y el rol
de sincronización limitado impiden publicar fuera del contexto autorizado.
El rol no puede crear, habilitar ni reasignar vínculos. La UI solo presenta
metadatos observados del tenant autenticado y mantiene salud desconocida.

El workflow manual **OPSENTIS GitHub pilot reconciliation**, solo en main y
environment protegido `github-pilot`, construye una base desechable. Tras
la consulta autenticada y la revocación confirmada, el script entrega un
JSON de seis campos, sin token, clave, URL suministrada ni tenant. Un step
posterior sin secretos importa el JSON por stdin en el contenedor sync,
con red interna, tenant y vínculo explícitos. Un timestamp vencido, otro
repositorio, scope incorrecto, datos extra o falta de revocación se rechazan.
La transacción revalida el vínculo; un duplicado no incrementa la revisión.
La prueba usa dos organizaciones sintéticas, una autorizada y otra denegada;
comprueba también aislamiento RLS, desactivación de vínculo y archivo.

CI de PR usa exclusivamente observaciones simuladas, marcadas en DB, sin
secretos ni tráfico al proveedor. La ejecución protegida debe demostrar los
datos reales y las pruebas negativas; todavía no se acredita esa ejecución.
Los datos persistidos sobreviven durante el job, no a la destrucción
intencional de la base de prueba. No constituye un despliegue persistente
multi-cliente, ni crea inventario operativo real, ni habilita programación
del proveedor; se requiere una infraestructura autorizada y secret store
para eso. No sustituye una captura o auditoría independiente de egreso.
