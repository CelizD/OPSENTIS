# OPSENTIS — Master Specification v1.0
VOLANTIUS · Propuesta base · 09 diciembre 2026

## 1. Propósito
Centro unificado de operaciones de software (NOC, SOC, DevOps, Service Desk, CTI y FinOps). OPSENTIS observa productos independientes, consolida señales, coordina respuesta y ofrece trazabilidad. No reemplaza los sistemas de negocio ni copia sus bases de datos.

## 2. Alcance y usuarios
Piloto: QSS, TAVORA, VINCLEA, BARBETHEUS, AULENTIS y KERN, sujetos a titularidad, conectores y accesos autorizados. Cada organización podrá añadir proyectos, ambientes y servicios arbitrarios. Volantius es la primera organización; producto preparado para SaaS B2B sin mezclar datos de clientes. Una organización de OPSENTIS puede administrar varios clientes comerciales sin convertirlos automáticamente en miembros de la organización.
- Administrador de plataforma: aprovisiona organizaciones, sin acceso implícito a sus datos.
- Owner de organización: miembros, configuración y conectores.
- NOC: checks, SLO, alertas, incidentes operativos.
- SOC: hallazgos, eventos de seguridad, respuesta autorizada.
- DevOps: repositorios, releases, CI; lectura por defecto.
- Agente y supervisor: colas, tickets, telefonía y conocimiento.
- Finanzas: costos, presupuestos, conciliación.
- Cliente: únicamente sus propios tickets, servicios y reportes autorizados.
- Wallboard: lectura sanitizada por pantalla y alcance.
- Service account: token de propósito limitado, caducidad y revocación.
- Auditor: lectura de evidencias permitidas, no secretos.

## 3. Requisitos funcionales
| ID | Capacidad | Fase | Criterio verificable |
|---|---|---|---|
| OPS-01 | Inventario de proyectos/ambientes/servicios | F04 | Alta, modificación, revocación y discovery verificables |
| OPS-02 | Estado y disponibilidad | F05 | Caída y recuperación detectadas sin falsificar datos |
| OPS-03 | Logs/métricas/trazas | F06 | Correlación por trace_id y aislamiento |
| OPS-04 | CI/CD y releases | F07 | SHA y estado reconciliados con proveedor |
| OPS-05 | Alertas, incidentes y guardias | F08 | Simulacro P0 desde señal hasta postmortem |
| OPS-06 | Service Desk | F09 | Ticket de cliente a resolución con historial |
| OPS-07 | Telefonía | F10 | Llamada de prueba, transferencia, registro y fallback |
| OPS-08 | Clientes y SLA | F11 | Cálculo reproducible conforme a contrato versionado |
| OPS-09 | SOC | F12 | Hallazgo y remediación trazables |
| OPS-10 | FinOps | F13 | Conciliación monetaria exacta y asignación |
| OPS-11 | IA | F14 | Respuestas autorizadas, citas verificadas y abstención |
| OPS-12 | Wallboards | F15 | Reconexión, datos stale, sesiones limitadas |
| OPS-13 | Tenancy | F02 | Todas las pruebas de separación pasan |
| OPS-14 | Identidad | F03 | MFA, revocación y recuperación probadas |
| OPS-15 | Continuidad | F16–17 | Restore real y lanzamiento aprobado |

## 4. No objetivos
No control remoto de servidores ni ejecución libre de comandos. No escritura automática en GitHub/Vercel, acceso directo a bases ajenas, monitoreo encubierto de usuarios, cobranza fiscal, grabación de llamadas por defecto, ni acciones autónomas de IA. Integración mutante futura requiere ADR, autorización explícita, revisión de seguridad y rollback.

## 5. Entrega incremental
Fundación F00–03; piloto NOC F04–08; soporte F09–11; seguridad, costos e IA F12–14; consola F15; acreditación F16–17. Cada fase tiene un acta individual. El MVP operativo comprende F00–09 con conectores piloto; telefonía y funciones adicionales se incorporan después. No publicar servicio comercial hasta acreditar F17.

## 6. Indicadores
Disponibilidad, cobertura de muestras, latencia p95, errores, backlog, MTTA/MTTR, tickets abiertos, SLA, tiempo de espera, abandono, costo, presupuesto, hallazgos abiertos. Todos presentan unidad, ventana, versión de cálculo, fuente y freshness. Cero registros no implica cero errores. Excluir únicamente ventanas de mantenimiento registradas conforme a política. Sin datos: estado desconocido.

## 7. Gobierno
Cambios de alcance por ADR y revisión del owner. Requisitos críticos no se omiten. Cada release conserva SHA, tag, build, migración y evidencia. Los nombres y módulos son propuestas de diseño; disponibilidad comercial del nombre OPSENTIS, licencia y dominio quedan pendientes de revisión.
