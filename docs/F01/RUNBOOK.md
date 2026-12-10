# Runbook F01
- Instalar Node 24.22.3 y pnpm 11.25.0; ejecutar pnpm install --frozen-lockfile y pnpm build.
- Docker: copiar .env.example → .env; elegir contraseña alfanumérica local, docker compose up --build -d --wait.
- Verificar /health/live y /health/ready en puerto 3001. Readiness 503 indica DB/Redis indisponible; no reiniciar en bucle. Revisar docker compose ps/logs, recuperar dependencia, comprobar nuevamente.
- UI localhost:3000. Banner obligatorio de sandbox. Navegación muestra módulos pendientes, no métricas reales.
- Worker: docker compose logs worker, confirmar heartbeat; validar graceful shutdown con docker compose stop worker. Collector solo heartbeat simulado, no destinos externos.
- Detener sin borrar volúmenes: docker compose down. No ejecutar down -v si se necesitan conservar datos.
- CI: revisar cada gate, resolver errores y ejecutar sobre el mismo commit candidato. No modificar workflow para omitir fallos.
