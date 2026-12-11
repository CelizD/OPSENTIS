# F04.02 — Contrato de conectores

API TypeScript en packages/integrations. Dos fábricas aisladas:
sandboxConnector (fixture local) y createSimulatedConnector (escenarios
deterministas). Ninguna acepta URLs, tokens o tráfico de red.

## Contrato

- capabilities: operaciones admitidas y egress deshabilitado.
- discover y sync: páginas de recursos sintéticos, cursor opaco y fin null.
- check: estado unknown y simulated true, nunca disponibilidad real.
- redact: proyección fija sin copiar datos de entrada.
- revoke: idempotente y terminal por instancia, cancela operación pendiente.
- Errores normalizados: rate_limited (429), unavailable (500),
  credential_expired, disconnected, timeout, circuit_open, invalid_cursor.

## Operación

Timeout por operación por defecto 1000 ms, tres fallos transitorios
consecutivos abren circuito durante 30 segundos. Una operación en vuelo por
instancia, un intento al acabar cooldown. Sin reintentos automáticos ni
credenciales reales. Crear instancia separada por conexión/tenant; no
compartir el singleton de compatibilidad en operación multi-tenant.

Pruebas contractuales en tests/connectors.test.ts: ambos adaptadores,
paginación, redacción, revocación, escenarios 429/500/expirada/desconexión,
timeout y reapertura del circuito, concurrencia y cancelación.

## Límites y riesgos

Sin proveedor externo, persistencia de circuito o revocación remota;
sin tratamiento de Retry-After real. F04.03 debe aplicar autorización,
allowlist y mapping al onboarding; F04.05 persistirá cursor y reconciliación.
No activar egress ni credenciales reales antes de controles y piloto
autorizado. El CI del SHA candidato es requisito de cierre sandbox.
