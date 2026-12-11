# F04.04 — Inventario Volantius

Registro de planificación inmutable, compartido por API y web, en
packages/contracts/src/volantius.ts. Incluye QSS, TAVORA, VINCLEA,
BARBETHEUS, AULENTIS y KERN. Las categorías son descriptivas y no acreditan
propiedad intelectual, infraestructuras, disponibilidad ni titularidad.

Cada plantilla declara titularidad y credenciales no verificadas,
conexión no establecida, salud desconocida y métricas nulas. No contiene
URLs, endpoints, repositorios, tokens, cuentas, ni identificadores externos.

## Alta voluntaria

En /projects, un propietario de organización autenticado consulta el
catálogo y elige Importar. POST CMDB acepta exclusivamente kind template,
action import y templateKey de la lista cerrada. El servidor crea un
proyecto CMDB con slug y nombre fijos, owner_id null y etiquetas
volantius-template y unverified. La transacción registra
catalog.template_imported. Si el slug existe se devuelve 409 sin
sobrescribirlo. La plantilla no es un recurso real ni activa conexiones.

No se crean ambientes, servicios, credenciales ni integraciones.
La vista overview cuenta plantillas, no proyectos activos; no presenta
métricas reales sin evidencia. No hay seed global ni importación automática
a organizaciones. Las etiquetas no son evidencia formal de titularidad.

## Evidencias y límites

Pruebas unitarias verifican catálogo exacto, inmutabilidad, estados y
rechazo de entradas ajenas. Pruebas HTTP de RBAC verifican importación,
duplicados, aislamiento, ausencia de conexiones y auditoría. Playwright
verifica la separación visible de plantillas y métricas reales.

La verificación de titularidad, credenciales y conexión externa requiere
autorización específica y un piloto real en F04.06. No se realiza aquí.
