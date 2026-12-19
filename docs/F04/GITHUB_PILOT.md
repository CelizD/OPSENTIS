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

## ADR — Observación persistente y egreso controlado (candidato)

Para el sandbox Docker local solicitado por el owner, el overlay opcional
`compose.github-pilot.yaml` separa tres procesos:

- `github-observer`: ejecuta inmediatamente y cada seis horas (intervalo
  configurable entre 3600 y 86400 segundos); solo lee su clave privada
  montada y escribe la última observación mínima mediante renombrado atómico,
  exclusivamente después de confirmar la revocación y la denegación posterior.
- `github-egress`: proxy CONNECT dedicado; solo `api.github.com:443`, sin
  inspeccionar TLS ni registrar cabeceras, URLs, cuerpos o credenciales.
  Registra conexión/cierre, hora, host, puerto y volumen de bytes; rechaza
  cualquier otro destino. Es la salida de la red interna del observador.
- `github-importer`: lee el volumen de observaciones en solo lectura cada
  diez segundos; solo alcanza PostgreSQL por la red interna y usa el rol
  `opsentis_sync`. Revalida tenant, vínculo, frescura y modo con la misma
  transacción de reconciliación; no dispone de clave GitHub. Los reintentos
  y reinicios no deben incrementar la revisión para una misma observación.

El overlay no se inicia con Compose base. No cambia la política de
un único vínculo real habilitado para el repositorio piloto; el importador
se configura para ese vínculo y el contexto del tenant explícitamente.
El sistema multi-tenant general sigue procesando mappings aislados.
El proxy aporta registros de túnel separados del cliente, no una captura
de paquetes, firewall de producción ni evidencia de disponibilidad del
proyecto. El estado de salud permanece unknown.

### Preparar Docker local

Usar Linux o WSL2 con Docker Compose, sandbox separado de producción.
Configurar las contraseñas de la base y Redis según `.env.example`.
Guardar una copia de la clave de la App ya autorizada fuera del repositorio
y del contexto de build, en el filesystem Linux, propiedad del UID 1000
y permiso 0600; no ponerla en `.env`, Git ni chats. El administrador debe
crear el vínculo de migración 014 para un tenant/proyecto/ambiente de
pruebas existentes y habilitarlo explícitamente, con repository_id
1490676404 y simulated=false. Usar los UUID reales del vínculo y tenant,
no los fixtures de CI. Configurar:

```sh
export OPSENTIS_GITHUB_PRIVATE_KEY_FILE=/ruta/privada/pilot.pem
export OPSENTIS_GITHUB_APP_ID=ID_DE_LA_APP
export OPSENTIS_GITHUB_INSTALLATION_ID=ID_DE_INSTALACION
export GITHUB_PILOT_TENANT_ID=UUID_DEL_TENANT
export GITHUB_PILOT_BINDING_ID=UUID_DEL_VINCULO
export GITHUB_PILOT_MODE=real
export GITHUB_PILOT_INTERVAL_SECONDS=21600
docker compose -f compose.yaml -f compose.github-pilot.yaml config --quiet
docker compose -f compose.yaml -f compose.github-pilot.yaml up -d --build github-egress github-observer github-importer
docker compose -f compose.yaml -f compose.github-pilot.yaml logs --tail 50 github-egress github-observer github-importer
```

La observación y PostgreSQL se guardan en volúmenes persistentes. Para
pausar sin perder datos, usar `docker compose -f compose.yaml -f
compose.github-pilot.yaml stop github-observer github-importer github-egress`.
No usar `down -v` sobre datos que deben conservarse. Para revocar el vínculo
deshabilitarlo vía administrador autorizado y detener el observador si se
retira la autorización al proveedor. Una observación previa no se convierte
en nueva evidencia si falla la consulta. Reemplazar una clave requiere
recrear el observador para que vuelva a cargarla.

El gate CI sintético prueba denegación de destino, red interna, persistencia
tras reinicio de base e idempotencia; el workflow protegido
`OPSENTIS GitHub pilot reconciliation` prepara una clave en archivo
temporal, observa una sola vez por el proxy, verifica registros de conexión
y prueba tenant autorizado, tenant denegado y desactivación con el importador
periódico en modo --once. Destruye exclusivamente el sandbox desechable.
Se requiere CI verde y ejecutar ese workflow real en main; la instalación
local persistente aún no se ha efectuado ni acreditado.

## ADR — Sandbox persistente en la nube (candidato)

El owner sustituyó la prueba en su PC por una VM Linux dedicada en la nube.
No cambia el software del piloto ni se declara listo para producción. La
VM es temporal o persistente según la autorización del owner, sin datos
de clientes, con un único repositorio y credencial dedicada de metadata.
El procedimiento [CLOUD_SANDBOX.md](CLOUD_SANDBOX.md) prepara el entorno
headless sin contratar proveedor ni desplegar infraestructura automáticamente.
El inicio usa un nombre Compose fijo, credenciales distintas, estado privado
fuera del checkout, volúmenes persistentes, red interna y proxy autorizado.
No publica puertos de aplicación, PostgreSQL ni Redis. El panel web,
TLS público, alta disponibilidad y backups de producción quedan fuera de
esta prueba. El gate de salida F04 exige evidencia real de la VM autorizada.

## ADR — Cuota API del piloto de metadatos públicos (19 diciembre 2026)

Sustituye solo la restricción anterior de no usar credenciales en CI:
la ejecución local continúa anónima por defecto. El job público de CI y
el workflow programado inyectan exclusivamente el token automático del
job (`github.token`, `contents: read`) en el step de consulta; no utilizan
la clave privada, ID ni token de instalación de OPSENTIS Volantius Pilot.
No se cambia el endpoint ni el método, no se habilitan redirects, no se
cambia RLS y se sigue validando el ID y visibilidad pública del repositorio.
No se expone el token en evidencia ni se intenta revocarlo remotamente:
GitHub gestiona su vencimiento al terminar el job. La revocación de la
instancia sigue siendo local y terminal. La prueba real de revocación de
la App dedicada es independiente.

Motivación: el schedule público #12
([50299614523](https://github.com/CelizD/OPSENTIS/actions/runs/50299614523))
falló por `rate_limited`; el #15
([50486895493](https://github.com/CelizD/OPSENTIS/actions/runs/50486895493))
terminó correctamente. GitHub limita normalmente las peticiones anónimas
a 60/h por IP y el token automático a 1000/h por repositorio; siguen
existiendo límites secundarios. No se intenta evadir ninguna cuota.
Referencias:

- https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api
- https://docs.github.com/en/actions/concepts/security/github_token

Ante 403/429, únicamente en modo runner, se permite un segundo GET si
`Retry-After` o el reset primario indican una espera válida de hasta 60 s
(más 1 s de margen); si ambos aplican se respeta la espera más larga.
Sin plazo válido, con espera superior al presupuesto o tras un segundo
403/429, falla el gate y se bloquea la instancia. No se cambia de identidad,
no se reintenta 401, no se realizan peticiones adicionales de cuota y se
cancela la espera si se revoca la instancia. Cada GET mantiene timeout
15 s y límite de 64 KiB. El segundo GET debe devolver evidencia real 200;
ningún fallo o throttle se convierte en éxito. La credencial dedicada no
se modifica y sus operaciones de emisión y revocación no se reintentan.

La ejecución protegida `github-pilot-reconciliation.yml` permanece manual
y solo main; necesita evidencia propia. El owner aún no tiene VM contratada.
