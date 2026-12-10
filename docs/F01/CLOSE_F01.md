# OPSENTIS — F01 cierre candidato v0.1.0
Estado: IMPLEMENTADA EN SANDBOX; CIERRE FORMAL PENDIENTE DE VALIDAR DOCKER Y CI REMOTO.
F00 cerrada para sandbox con aprobación del owner. Código local inicial commit 82694a7d465333db257d28e5570d267057b875d7. Sin repositorio remoto creado ni publicación realizada.
## Bloques
| ID | Evidencia | Estado |
|---|---|---|
| F01.01 | 11 workspaces (raíz + 4 apps + 6 paquetes), lockfile, Node/pnpm fijados; install frozen, lint, format, typecheck y build | Verificado local |
| F01.02 | Next shell, navegación, modo claro/oscuro, accesibilidad básica, 404; API NestJS live/ready 503 ante dependencias caídas; Playwright smoke | Verificado local (readiness positiva pendiente) |
| F01.03 | BullMQ worker, collector simulado, configuración fail-closed y logs mínimos; collector start/heartbeat/stop | Implementado; worker real y shutdown con jobs pendientes |
| F01.04 | Docker multi-stage sin root, compose DB/Redis persistentes, .env.example | Implementado; Docker no disponible para probar |
| F01.05 | Workflow pull_request/main, pruebas, audit, búsqueda básica patrones de secretos y smoke compose | Implementado; CI remoto no ejecutado, branch protection pendiente |
| F01.06 | Acta, evidencia, manifiesto, fuentes y lockfile | Candidato; gate no satisfecho |
## Validaciones locales
- Node 24.22.3 y pnpm 11.25.0.
- pnpm install --frozen-lockfile: PASS.
- pnpm build: PASS en 10 workspaces.
- pnpm lint / format:check / typecheck: PASS.
- pnpm test: 7/7; 4 unit + 3 integración de procesos.
- pnpm test:e2e: 1/1 con Chromium Playwright descargado.
- pnpm audit y pnpm audit --prod: sin vulnerabilidades conocidas reportadas por auditoría en este momento. Dos avisos moderados minimatch y uno bajo posterior se corrigieron con override específico a 11.0.10; revalidado.
- Búsqueda restringida de tres patrones de secreto en archivos Git: sin coincidencias (no es auditoría completa).
- msgpackr-extract: build nativo opcional deshabilitado explícitamente; probar worker con fallback JS en CI.
## Pendientes obligatorios
1. Docker compose config/build/up, API readiness positiva, persistencia tras reinicio y worker heartbeat/shutdown con Redis real: entorno sin Docker; ejecutar workflow, no sustituir.
2. GitHub: crear o autorizar repo remoto, push, ejecutar workflow sobre SHA exacto, branch protection y prueba de gate ante fallo; no se ha realizado.
3. Seguridad: escaneo integral y SAST/DAST en fases asignadas; grep no sustituye scanner formal.
4. Identidad, RLS, conectores, datos reales, hosting/IA/telefonía, licencias y dominio siguen pendientes según F00. UI no tiene identidad real ni datos protegidos todavía; no publicar.
5. Revisar avisos de deprecación de dependencias de desarrollo/transitivas en siguiente ciclo, sin confundir con vulnerabilidad reportada.
No se declara F01 cerrada ni se adelanta F02. No hay acceso real a proyectos externos.

Clon local limpio sin hardlinks: pnpm install --frozen-lockfile --offline y pnpm build, PASS; evidencia clean-install.log y clean-build.log. No equivale a CI remoto.
