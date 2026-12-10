# F00.05 — Riesgos, decisiones y gobierno
| ID | Riesgo | Nivel | Tratamiento / condición de desbloqueo | Dueño / gate |
|---|---|---|---|---|
| R01 | Fuga entre tenants | Crítico | RLS+FK+ACL y negativos reales | Seguridad F02/F03 |
| R02 | SSRF y acceso a red privada | Crítico | Egress aislado, destinos verificados y pruebas | NOC F05 |
| R03 | Credenciales GitHub/Vercel excesivas | Alto | scopes read-only, revocación y firma | DevOps F04/F07 |
| R04 | Single VPS como punto de falla | Alto | backup externo, watchdog y RTO/RPO | Operaciones F16 |
| R05 | Volumen telemetría/costo | Alto | límites, retención, sampling y presupuestos | NOC F06/F16 |
| R06 | Fraude/privacidad telefonía | Alto | apagada sandbox, proveedor y política aprobados | Supervisor F10 |
| R07 | Exfiltración IA | Alto | RAG ACL, redacción, read-only y evaluaciones | Seguridad F14 |
| R08 | Licencia, marca y dominio | Medio | verificar titularidad y licencia antes de publicar | Owner F00/F17 |
| R09 | Sin autorización por proyecto | Alto | fixtures únicamente hasta permiso | Owner F04 |
| R10 | Recuperación de cuentas/IdP | Alto | validar proveedor y revocación | Seguridad F03 |
| R11 | Costes comerciales desconocidos | Medio | fijar presupuesto antes de contratar | Finanzas F17 |
| R12 | Sin repositorio ni CI | Alto para implementación | crear repo autorizado y validar CI F01 | Desarrollo F01 |
| R13 | Datos obsoletos mal interpretados | Alto | cobertura y freshness; desconocido explícito | NOC F05/F15 |
| R14 | Retención y eliminación incompletas | Alto | prueba de borrado, restore y política real aprobada | Datos F02/F17 |

## Autoridad y cambios
Owner de producto: Daniel / Volantius (propuesta de responsable basada en titularidad declarada, no firma). Responsable técnico, seguridad, datos, operaciones y soporte por asignar formalmente. Toda excepción requiere alcance, motivo, fecha expiración, mitigación, aprobador distinto del ejecutor y evidencia. No aceptar riesgo crítico de fuga tenant, credencial o acceso no autorizado como permiso para desplegar.
F00 limita sandbox a datos sintéticos y procesos locales. Licencia, disponibilidad de opsentis.dev, proveedor de hosting/telefonía/IA, identidad de dueños de proyectos y presupuesto son pendientes explícitos; no autorizan compra, publicación o acceso a producción. F01 puede iniciar solo tras aprobación de los ADR para sandbox y autorización de la vía de repositorio.
