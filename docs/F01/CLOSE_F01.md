# OPSENTIS — Acta F01: cierre técnico para sandbox
Estado: CIERRE TÉCNICO SANDBOX ACREDITADO; control administrativo de protección de rama pendiente de verificación.
Repositorio público autorizado: CelizD/OPSENTIS. Rama main. F00 aprobada para sandbox.
## Evidencia CI
- Primer run 48455055651, commit edb537d41fa43c85544c19d63d4bfd511150a330: falló instalación Playwright por ubuntu-latest (26.04 no compatible).
- Corrección: runner ubuntu-24.04, sin deshabilitar pruebas; smoke de worker reforzado.
- Run 48455206953, commit 76cc8d251430b8acad6364e4eaef89b3615f5cd0, job 148841360224: SUCCESS, 19/19 pasos.
- Evidencia: https://github.com/CelizD/OPSENTIS/actions/runs/48455206953
- Instalación frozen, build, lint, formato, typecheck, Vitest 7/7, Playwright E2E, auditoría y patrones de secretos: PASS.
- Docker Compose config/build/up, PostgreSQL y Redis saludables, API readiness HTTP 200, persistencia tras restart (1 registro), worker heartbeat y parada con exit 0: PASS.
- Permisos del workflow contents:read; credenciales persistentes desactivadas. Advertencia de deprecación Node20 en actions v4 no bloqueante.
## Bloques
F01.01 toolchain: acreditado. F01.02 web/API: acreditado. F01.03 worker/collector: acreditado en alcance heartbeat. F01.04 Docker: acreditado. F01.05 CI: acreditado en push; política administrativa de branch protection no acreditada. F01.06 acta y evidencias: completa para el alcance técnico.
## Pendientes explícitos
Protección obligatoria de main y prueba de rechazo de merge con CI rojo requieren acceso autenticado a Settings; el conector no expone esa función y browser sin sesión devuelve 404. No se afirma protección ni bloqueo de merge configurados. Debe resolverse antes de declarar cierre administrativo sin reservas. Para sandbox, se conserva el control procedimental de revisar CI exacto antes de integrar cambios. No autoriza producción, credenciales ni acceso real. F02 puede prepararse en sandbox sin eludir controles; cierre administrativo sigue pendiente.
