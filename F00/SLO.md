# F00.04 — SLO, capacidad y presupuesto
Objetivos candidatos, no mediciones reales ni SLA contractual.

| Indicador | Objetivo sandbox/piloto | Medición / gate |
|---|---|---|
| API CRUD | p95 ≤500 ms | F16, carga nominal, histogramas por operación |
| Dashboard | p95 ≤2 s | F15/F16, lectura agregada |
| Webhook ACK | p95 ≤1 s | F07/F16, desde recepción hasta persistencia |
| Detección caída | ≤4 min nominal | F05/F08, 3 fallos, intervalo 60s |
| Disponibilidad API | 99.9% mensual objetivo piloto | F17, probe externo, cobertura ≥95% |
| RPO | ≤24 h | F02/F16, restore sombra y diferencia temporal |
| RTO | ≤4 h | F16, reloj desde declaración a servicio funcional |
| Seguridad | 0 críticos/altos sin remediación o tratamiento formal permitido | F03/F12/F16, sin excepciones de aislamiento |
| Aislamiento | 0 accesos cruzados | F02/F03/F16, DB real + API + exports/stream |
| UI | teclado y contraste objetivo WCAG AA | F15/F16, comprobación automática y manual |

## Perfil y cálculo
6 proyectos x 3 ambientes; hasta 1,000 checks totales (no 1,000 por ambiente), 25 usuarios concurrentes, 10 agentes. 1,000/60=16.67 checks/s, 1.44 millones ejecuciones/día. Con timeout 10 s, peor caso estable aproximado 167 concurrentes antes de margen; probar límites, jitter y backpressure, no asumir capacidad del VPS. Probar 1x durante 30 min y 2x 10 min con datos sintéticos; soak 24 h en F16. Medir CPU/memoria/IO, cola, tasa de errores, latencia y recuperación. 
Para tamaño hipotético 1 KiB por resultado: ~1.37 GiB/día de datos sin índices, ~19.2 GiB/14 días; medir overhead e índices reales, no usar este número como tamaño de disco final. Logs y trazas se presupuestan por bytes/día y sampling; separar de checks. Agregación, partición, TTL y cuotas obligatorios.
Disponibilidad = éxitos/observaciones válidas; cobertura = válidas/esperadas; exclusiones registradas. 99.9% en ventana continua 30 días equivale a 43.2 min de error budget temporal, no confundir con proporción de checks. Si cobertura insuficiente: desconocido/no evaluable.

## Presupuesto
No se contratan servicios en F00. Estimar mediante hoja de variables por proveedor: compute mensual, DB/Redis/storage, retención y egress, ingestión, backup, IdP, telefonía por minuto/número, IA por tokens, soporte y guardias. Total mensual = suma por moneda; convertir únicamente con tasa registrada. Medir 1x y 2x, fijar techo por tenant antes de piloto; alerta 70/90/100% de presupuesto aprobado. Importes comerciales no verificados: pendientes de F00 aprobación de techo y F17 cotización real. Sandbox sin telefonía, IA externa ni datos reales, sin compras.
