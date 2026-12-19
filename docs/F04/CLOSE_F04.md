# F04 — Acta candidata de cierre parcial sandbox

Fecha: 11 de diciembre de 2026 (Tijuana).

## Evidencias previas acreditadas

- F04.01 CMDB: CI #36, PR #11 fusionado.
- F04.02 conectores: CI #39, PR #12 fusionado.
- F04.03 onboarding: CI #40, PR #13 fusionado.
- F04.04 inventario: CI #41, PR #14 fusionado.
- F04.05 sync: CI #45, [ejecución 48783083613](https://github.com/CelizD/OPSENTIS/actions/runs/48783083613),
  SHA 5199f882701355dd34b2d356cc443500e6ad7d54,
  PR #15 fusionado a main en 36dad8fd206d888839b3b1ae2a52ed2e18dae586.

## Piloto autorizado en sandbox

QSS es una plantilla sin titularidad ni credenciales verificadas. El piloto
usa un proyecto de catálogo y un ambiente sintético, no QSS real.
Pruebas: alta, test, cursor, concurrencia, snapshot, revocación terminal,
bloqueo post-revocación, aislamiento y falta de privilegios del worker.
El gate pilot-ci.sh ejecuta los adaptadores en Docker con --network none
y verifica que solo existan interfaces internas. Esto acredita aislamiento
del contenedor de prueba, no un registro de tráfico productivo.

## Pendientes y riesgos

- R04-01 (bloqueante para cierre integral): no existe adaptador proveedor
  real ni credenciales autorizadas. Responsable integraciones/owner:
  seleccionar proveedor y ambiente de prueba, autorización específica,
  verificar titularidad, scopes de mínimo privilegio, alta y revocación
  reales, con evidencia de egreso. No usar credenciales de producción.
- R04-02: sincronización manual por página. Responsable integraciones:
  programar y acreditar jobs automáticos antes de operación real.
- R04-03: sin evidencia de disponibilidad real. Mantener estado unknown,
  separar fixtures y prohibir métricas no verificadas.
- R04-04: CI F04.06 pendiente; no acreditar resultados antes del SHA.

F04.01–F04.05 están integradas para sandbox. F04.06 no se declara cerrada:
falta CI del candidato y validación externa, exigida por el gate de F04.
No constituye autorización de producción ni firma del propietario.

## Procedimiento piloto real

Seleccionar recurso de prueba no productivo con titularidad confirmada;
registrar permiso de lectura específico y autorización de revocación;
implementar adaptador con egress allowlist, redacción, timeout y auditoría;
probar alta, descubrimiento, sincronización, revocación y denegación
posterior; conservar evidencia sin secretos. Revisar resultados, riesgos
y SHA256SUMS antes de firmar acta definitiva.

## Ampliación: GitHub como proveedor piloto

El owner seleccionó GitHub. Se prepara un piloto público de metadatos del
propio OPSENTIS, aislado del API multi-tenant y sin token. Consultar
[GITHUB_PILOT.md](GITHUB_PILOT.md). No sustituye los criterios de revocación
remota, sincronización automatizada ni auditoría de egreso de infraestructura.

## Evidencia posterior y decisión de cierre

CI #48 aprobado en ccfc2786614f611a3bda87ff7f6131f884d14238
([ejecución 48793948136](https://github.com/CelizD/OPSENTIS/actions/runs/48793948136)).
PR #16 fusionado a main en bada8b4faec70653eae40e4a9e91f27c58077055.
R04-04 queda acreditado para ese SHA. R04-01 se reduce: existe piloto
público real; queda pendiente instalación dedicada y prueba autenticada.
R04-02: workflow de consulta pública programada candidato; reconciliación
multi-tenant automática no acreditada. R04-03 sigue abierto.
Se mantiene acta parcial, sin firma de cierre integral.

## Evidencia del schedule (13 de diciembre de 2026)

CI #51 aprobado en main, SHA 7b3f2cd680ed243fd64d3f96b5b3ccb72daf07d2
([ejecución](https://github.com/CelizD/OPSENTIS/actions/runs/48830528184)).
Las ejecuciones programadas #1 y #2 del piloto público finalizaron con
éxito en ese SHA. Ver GITHUB_PILOT.md. R04-02 se reduce a la reconciliación
automática por tenant todavía pendiente. R04-01 sigue bloqueado por la
configuración de la App dedicada y la validación real; R04-03 permanece
abierto. F04.06 sigue abierta.

## Acreditación real parcial (13 de diciembre de 2026)

- Piloto autenticado dedicado:
  [run 49154182751](https://github.com/CelizD/OPSENTIS/actions/runs/49154182751),
  SHA 7b3f2cd680ed243fd64d3f96b5b3ccb72daf07d2, conclusión success.
- Emisión HTTP 201; listado HTTP 200 con el repositorio autorizado;
  scope metadata: read y expiración declarada verificados;
  revocación HTTP 204 y denegación posterior HTTP 401.
- Pruebas sintéticas del contrato: CI #52,
  [run 49139848156](https://github.com/CelizD/OPSENTIS/actions/runs/49139848156),
  SHA 344acf684ea1c7f0ab7298131677941545f0aa4e, conclusión success.
  Esta evidencia no equivale a validar en red ese SHA.

Estado vigente de los riesgos:

- R04-01: validación autenticada, permisos mínimos y revocación del token
  acreditados. Sigue bloqueante el control y evidencia de egreso de
  infraestructura y la incorporación segura al conector multi-tenant.
- R04-02: schedule público acreditado; reconciliación automática por tenant
  pendiente.
- R04-03: sin medición de disponibilidad; mantener unknown.
- R04-04: CI #52 aprobado para su SHA; exigir CI del nuevo candidato.

Responsables: integraciones y seguridad/infraestructura deben acreditar
aislamiento, egreso y reconciliación antes de proponer cierre. F04.06
continúa abierta y no habilita producción ni autoriza F05 por sí sola.

## Candidato de reconciliación automática sandbox

El servicio dedicado `sync` usa el rol `opsentis_sync` (migración 013), sin
permisos de onboarding, identidades, secretos ni CMDB operativo de escritura.
La red Docker interna solo lo conecta a la base de datos. La lista
`SYNC_TENANT_IDS` vacía deshabilita el procesamiento; configurar UUIDs de
tenants autorizados y una contraseña distinta `SYNC_DB_PASSWORD` mediante
el entorno sandbox. El owner debe activar cada mapping probado en la UI.
Pausar, volver a probar, modificar o revocar detiene la autorización;
archivar ambiente/proyecto excluye la reconciliación. Se reutilizan las
revisiones, cursors, lock por tenant y generaciones completas de F04.05.
El job revisa cada tenant por turno, un mapping vencido cada segundo;
cada mapping tiene intervalo mínimo de un minuto. Eventos de sistema
`integration.sync_automatic` registran éxito/fallo sin credenciales.
No se exige ni se usa la GitHub App en este proceso.

Gate candidato: `tests/db/sync-ci.sh` usa dos tenants sintéticos con el mismo
UUID de mapping, prueba alcance, permisos, concurrencia, revocación y
archivo, verifica la configuración de red interna; no es un registro de
tráfico de una integración remota. Acreditación pendiente del CI exacto.
R04-02: implementación automática sandbox candidata. R04-01 sigue abierto:
conector GitHub multi-tenant real, host/egress de infraestructura y
auditoría de tráfico todavía pendientes. R04-03: salud unknown; sin
disponibilidad medida. No se autoriza producción ni se cierra F04.

CI #53 ([run 49154488436](https://github.com/CelizD/OPSENTIS/actions/runs/49154488436)) aprobado; PR #18 integrado a main en 1d5fa1d43310fd1f291ad924edd2c58a7bb6131b. CI #54 ([run 49155241441](https://github.com/CelizD/OPSENTIS/actions/runs/49155241441)) falló en la prueba F02.02: 13 migraciones aplicadas frente a 12 esperadas. Se actualizó la expectativa de la prueba al incorporar 013; se mantienen todas las comprobaciones de RLS. Requiere nuevo CI verde.

### Candidato de reconciliación autenticada (migración 014)

Se implementa una ruta de importación de metadatos GitHub con vínculo
explícito, modo real o sintético separado, RLS, revisión monotónica y
auditoría; workflow protegido manual en sandbox desechable. La CLI recibe
solo la observación mínima tras revocación del token, no credenciales.
Faltan CI exacto del candidato, ejecución protegida real, infraestructura
persistente autorizada con programación y evidencia independiente de egreso.
Consúltese GITHUB_PILOT.md. No se declara F04 cerrada.

## Evidencias CI y candidato de persistencia (13 de diciembre de 2026)

- PR #19 fusionado (main 5013fe12b6b321817afcda616d850c05fab9bfa6);
  CI #56 [49156666200](https://github.com/CelizD/OPSENTIS/actions/runs/49156666200)
  y CI #58 [49161594449](https://github.com/CelizD/OPSENTIS/actions/runs/49161594449)
  aprobados, ambos con Docker smoke. El segundo es CI general en main,
  no el workflow protegido de reconciliación autenticada.
- PR #20 fusionado (main 37d6ce31b411aa84c0c79c3557d4af046e945953);
  CI #57 [49157042204](https://github.com/CelizD/OPSENTIS/actions/runs/49157042204)
  aprobado con Docker smoke. La validación de reconciliación fue sintética.
- CI de main [49161636994](https://github.com/CelizD/OPSENTIS/actions/runs/49161636994)
  falló inicialmente por límites API y HTTP 403 del repositorio de paquetes
  de Microsoft durante la instalación de Playwright; reintento solicitado.
- El workflow protegido de reconciliación todavía no presenta una ejecución
  verificada. No confundirlo con CI #58 ni con el piloto de autenticación #5.

Candidato: overlay optativo de Docker local, observación programada,
proxy fijo y registros independientes del cliente, importación local
persistente y prueba de reinicio; ver GITHUB_PILOT.md. No se ha desplegado
con credenciales reales.

R04-01: permisos mínimos y revocación del token acreditados; queda verificar
egreso por proxy y reconciliación protegida real. R04-02: reconciliación
automática general acreditada en sandbox sintético, piloto GitHub persistente
candidato pendiente CI y prueba local real. R04-03: health unknown.
R04-04: CI del candidato nuevo pendiente. F04.06 y gate integral permanecen
abiertos, sin declaración de producción o firma del owner.

Verificación local del candidato: lint, formato, typecheck, 73 pruebas
Vitest, build, SAST (29 archivos), 13 pruebas Node de contrato/proxy,
sintaxis shell y verificación del manifiesto satisfactorios. Docker no
disponible en el entorno local de desarrollo; el gate Compose/DB y la
prueba real requieren CI y sandbox autorizados.

### CI #60 — primera ejecución del candidato persistente

[49165836454](https://github.com/CelizD/OPSENTIS/actions/runs/49165836454),
SHA e2acb76ff025c392ed6467a354b104167eb7fa91: el gate sintético de proxy,
aislamiento, publicación y reimportación tras reinicio de PostgreSQL pasó
(revisión 1 y un evento de auditoría). El smoke general falló después
porque la API se detuvo al interrumpir la base compartida y no se restauró
antes de las pruebas posteriores. Se ajusta la secuencia: detener clientes
de DB antes del reinicio, restaurarlos y exigir readiness antes de continuar.
El job de consulta pública falló por rate_limited; no se omite el gate.
El CI completo del nuevo SHA sigue pendiente.

## Integración del piloto persistente y cambio de entorno (13 diciembre 2026)

- PR #21 integrado a main en b9df0093dfc00cfb146d325422d810eb8a2b1a01.
- CI #61 [49166662585](https://github.com/CelizD/OPSENTIS/actions/runs/49166662585),
  SHA 39240c79f2e60f6b250cae7517f244441e74293b, aprobado. Verificados
  aislamiento, publicación y reimportación sintética después del reinicio,
  una revisión y un evento de auditoría, denegación por proxy y restauración
  de readiness. CI #62 [49168112785](https://github.com/CelizD/OPSENTIS/actions/runs/49168112785)
  en el commit de fusión igualmente aprobado.
- Piloto público programado #3
  [49168514774](https://github.com/CelizD/OPSENTIS/actions/runs/49168514774)
  aprobado; sigue siendo consulta pública, no reconciliación autenticada.
- No hay ejecución protegida de reconciliación verificable en la lista
  consultada: falta URL exacta y registro de resultados.

El owner solicita un sandbox en la nube en lugar de Docker Desktop local.
Se prepara una VM dedicada headless (sin exposición pública ni producción)
con un instalador opcional y runbook CLOUD_SANDBOX.md. El proveedor/VM aún
no están acreditados. Triada observador, proxy e importador conserva los
volúmenes; el procedimiento no modifica la credencial de GitHub.
R04-01: pendiente evidencia de reconciliación real y egreso por proxy;
R04-02: prueba persistente real en VM pendiente; R04-03: health unknown;
R04-04: CI #62 verde del candidato anterior, nuevo CI requerido.
No se cierra la fase.

Verificación local de la preparación cloud: lint, formato, typecheck, build,
73 Vitest, SAST (29 archivos), 16 pruebas Node (incluidas 3 del instalador),
sintaxis shell y SHA256 aprobados. La configuración Compose cloud se añade
al gate sintético Docker de CI; no se ha ejecutado localmente por ausencia
del daemon. Tampoco se ha desplegado una VM ni probado la credencial real
desde ella.

## Candidato de corrección de cuota API (19 diciembre 2026)

- PR #22 integrado (main 92d788116583822c61cd2a4fdb9f2524fb6a7a4e);
  CI #63 ([49176622830](https://github.com/CelizD/OPSENTIS/actions/runs/49176622830))
  y #64 ([49198154918](https://github.com/CelizD/OPSENTIS/actions/runs/49198154918))
  aprobados para sandbox. El instalador cloud no acredita una VM real.
- El piloto público programado #12 falló por rate_limited; #15 aprobado.
  Se incorpora el token efímero de solo lectura del runner y un máximo de
  un reintento respetando el plazo de GitHub. Ver ADR en GITHUB_PILOT.md.
  El gate sigue fallando si no obtiene evidencia real y se conserva la
  revocación local. No se confunde con la App dedicada.
- Pendientes: CI del candidato exacto, workflow protegido de reconciliación
  real (manual, main), validación persistente en VM autorizada, revisión de
  riesgos y aprobación formal del owner. F04.06 continúa abierta; no F05.

Verificación local: lint, formato, typecheck, build, 84 pruebas Vitest,
16 pruebas Node (App, proxy e instalador), análisis estático (29 archivos)
y SHA256 satisfactorios. No se ejecutó Docker ni una consulta autenticada
real en el entorno local; se exige CI y ejecución protegida.
