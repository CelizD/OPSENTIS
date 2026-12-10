# F00.01 — Catálogo, alcance y gobierno del producto
Versión 1.0.1 candidata · OPSENTIS / Volantius

## Propósito y límites
Plataforma de coordinación operativa de múltiples productos, con telemetría, gestión de incidentes, soporte, telefonía, seguridad y costos. El centro no es el sistema de registro comercial de cada producto. No sustituye su autenticación, base de datos, facturación, ni infraestructura. Los sistemas conservan independencia incluso si OPSENTIS se cae.

| Entorno | Alcance | Datos |
|---|---|---|
| Sandbox | Fixtures sintéticos, dos organizaciones ficticias, conectores simulados, sin proveedores reales | Exclusivamente sintéticos |
| Piloto | Volantius y proyectos expresamente autorizados; observación de lectura | Metadatos y telemetría mínima |
| Producción | SaaS multi-tenant con contratos aprobados, operación y SLA acreditados | Datos autorizados y segregados |

## Inventario inicial
El catálogo siguiente es de intención, no un descubrimiento real. Owner y permisos de cada repositorio se confirman F04; ningún proyecto se marca operativo al sembrarlo.

| Producto | Dominio | Señales prioritarias | Límite |
|---|---|---|---|
| QSS | Mantenimiento industrial | endpoint, uptime, errores, deploy, tickets | No importar OT, fotos o datos de plantas |
| TAVORA | Gastronomía y POS | disponibilidad, API, worker, despliegue | No importar ventas, inventario o tarjetas |
| VINCLEA | Finanzas conductores | API, auth, CI y disponibilidad | No importar viajes, ubicación o finanzas personales |
| BARBETHEUS | Barberías | disponibilidad, reservas API, soporte | No importar agenda ni teléfonos salvo ticket autorizado |
| AULENTIS | Automatización | worker, backlog, errores de proceso | No importar hojas o documentos de clientes |
| KERN | Proyecto tecnológico | repo y salud de servicios confirmados | No presumir stacks ni URLs |
| OPSENTIS | Operación propia | watchdog externo, cola, DB, uptime | Monitorearse sin dependencia circular |

## Casos de uso y responsables funcionales
Los responsables son roles propuestos; no se presupone personal contratado.

| ID | Actor / dueño | Flujo esperado | Requisito |
|---|---|---|---|
| UC01 | Owner | Alta de proyecto, ambiente y servicio; probar conector y revocarlo | OPS-01 |
| UC02 | NOC | Detectar caídas y recuperar estado con muestras válidas | OPS-02 |
| UC03 | NOC | Correlacionar una traza con logs redaccionados | OPS-03 |
| UC04 | DevOps | Identificar SHA, ejecución CI y deployment afectado | OPS-04 |
| UC05 | NOC lead | Recibir alerta, ACK, abrir incidente y postmortem | OPS-05 |
| UC06 | Supervisor soporte | Recibir ticket, asignar y responder sin revelar notas privadas | OPS-06 |
| UC07 | Agente | Recibir llamada, verificar identidad, transferir y registrar resultado | OPS-07 |
| UC08 | Supervisor | Aplicar contrato vigente y calcular relojes SLA | OPS-08 |
| UC09 | SOC | Clasificar hallazgo, remediar y verificar recurrencia | OPS-09 |
| UC10 | Finanzas | Conciliar costos y asignar a proyectos sin mezclar divisas | OPS-10 |
| UC11 | Operador | Solicitar resumen IA con evidencia autorizada y abstención | OPS-11 |
| UC12 | Supervisor | Mostrar estado en pantalla sin PII y detectar datos stale | OPS-12 |
| UC13 | Seguridad | Impedir acceso o asociación entre dos organizaciones | OPS-13 |
| UC14 | Seguridad | MFA, logout, revocación y recuperación | OPS-14 |
| UC15 | Operaciones | Restaurar datos, verificar RPO/RTO y liberar versión autorizada | OPS-15 |

## Matriz de roles (baseline)
R=lectura, W=operación acotada, A=administración, -=denegado. Requiere scope de organización/proyecto y, donde corresponda, cliente asignado. Una persona puede tener múltiples asignaciones explícitas, nunca privilegios implícitos.

| Rol | Catálogo | Telemetría | DevOps | Incidente | Ticket | Llamada | SOC | FinOps | Usuarios |
|---|---|---|---|---|---|---|---|---|---|
| Platform admin | - | - | - | - | - | - | - | - | aprovisionar org |
| Owner | A | R | R | R | R | - | R | - | A |
| NOC | R | R | R | W | R | - | - | - | - |
| DevOps | R | R | R | W | - | - | - | - | - |
| SOC | R | R | R | W | - | - | W | - | - |
| Agente | R | estado sanitizado | - | R sanitizado | W asignado | W asignado | - | - | - |
| Supervisor | R | estado sanitizado | - | R sanitizado | A | A colas | - | - | - |
| Finanzas | R | - | - | - | - | - | - | A | - |
| Cliente | R contratado | estado público | - | R sanitizado | W propio | - | - | - | - |
| Wallboard | R sanitizado | R agregado | R agregado | R agregado | R agregado | R agregado | - | - | - |
| Auditor | R autorizado | - | - | R autorizado | - | - | R autorizado | - | - |

Service accounts no reciben roles humanos: permisos granulares y destino fijo. Administrar organización no concede lectura de grabaciones, datos financieros ni secretos. Toda ampliación requiere asignación explícita y auditoría.

## Entrega y aceptación
F00–F03 fundación; F04–F08 NOC; F09 MVP de soporte; F10–F14 ampliaciones; F15 consola; F16–F17 readiness. MVP sandbox no implica servicio público. En F04 se selecciona un proyecto piloto con autorización real. Sin acceso disponible se mantiene simulador, con banner y sin mezclar fuentes.

Fuera del alcance: acceso directo a DB de productos; comandos arbitrarios; pagos/custodia; acciones autónomas IA; vigilancia encubierta; grabación default; telefonía saliente sin autorización; escribir o desplegar en repositorios externos. Cambios mediante ADR.
