# F04.05 — Sincronización y reconciliación sandbox

POST CMDB: kind sync, action page, id del mapping, version del mapping
y revision de sincronización (0 inicial). Opcional scenario del simulador,
incluido removed para un snapshot con un recurso menos. Solo propietarios
humanos, origen exacto y mapping tested no archivado ni revocado.

La migración 012 persiste cursor, generación, revisión, último éxito y
fallo normalizado. Por cada página, la transacción toma el lock de tenant,
valida el mapping y aplica upsert por clave compuesta. Repetir una revisión
obsoleta devuelve 409 sin efectos. No se publican páginas parciales.
Al completar el cursor, se publica la generación atómicamente y se
eliminan solamente las generaciones previas de fixtures. Si falla una
página, el cursor y el snapshot anterior quedan intactos; reintentar con
la revisión nueva. Cambios de mapping invalidan la vista anterior.

GET CMDB incluye sync: revisión, cursor, última sincronización completa,
fallo y cantidad de recursos publicados (simulados). El catálogo ofrece
un botón de sincronización por página. No se crea ni borra CMDB real.

Pruebas HTTP: cursor, duplicados, desconexión, reanudación, fallo
transitorio, snapshot completo, desaparición de recurso y aislamiento.
El ejecutor es manual por página en sandbox; programación automática
y persistencia de cursores de proveedores reales no se acreditan.
