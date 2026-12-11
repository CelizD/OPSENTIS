# F04.01 — Inventario CMDB (candidato parcial)

La migración 010 agrega propietarios por membresía, etiquetas, archivo lógico y
un grafo de servicios restringido a una organización y proyecto. Las
dependencias usan claves compuestas y rechazan ciclos. El endpoint GET
`/api/v1/organizations/:tenant/cmdb` es exclusivo de propietarios de
organización con sesión humana; no admite tokens de servicio.

La consulta distingue recursos archivados y devuelve hasta 100 elementos por
colección. No almacena credenciales ni datos de proveedores.

## Pendientes de cierre

- CRUD versionado, archivo lógico y validación de etiquetas en la API.
- Interfaz de catálogo y paginación consistente.
- Pruebas HTTP negativas y concurrentes del grafo.
- Verificación de CI y de la fase F03 antes de integrar a main.

No constituye cierre formal ni autorización productiva.
