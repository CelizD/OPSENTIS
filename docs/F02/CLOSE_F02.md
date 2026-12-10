# F02 — Acta de cierre técnico sandbox

Aprobación del owner: completar F02 e integrar main con CI aprobado.
Evidencia candidata acreditada: commit 17f2fb8728b69384751ad14502a9f1a61e920003,
CI 48478837058 (19/19). PR #4. F02.01–03 integradas en PR #2, CI de main
48477247514; F02.04 integrada en PR #3, CI de main 48478654105.

| Bloque | Evidencia                                                                           |
| ------ | ----------------------------------------------------------------------------------- |
| F02.01 | Migraciones, claves compuestas, checksum                                            |
| F02.02 | RLS real, roles independientes y pool sin fuga                                      |
| F02.03 | Tablas operativas, particiones, cursor y EXPLAIN                                    |
| F02.04 | Idempotencia, concurrencia, rollback, outbox y Redis                                |
| F02.05 | Exportación acotada, retención, legal hold, cifrado autenticado y borrado sintético |
| F02.06 | Restauración en base separada, migración fallida revertida, regresión integral      |

SHA256SUMS verifica el árbol. La integración de este acta exige CI verde
del nuevo SHA; consultar el PR y su merge para evidencia posterior.

Cierre técnico limitado a sandbox bajo reserva: protección administrativa
de main aún no acreditada, así como identidad y scopes F03, orquestación
de tenants, reconciliación de broker, backups externos, retención legal,
borrado de proveedores y RPO/RTO productivos. No hay cierre administrativo
sin reservas ni autorización para operaciones reales de borrado o producción.
