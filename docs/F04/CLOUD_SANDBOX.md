# F04 — Sandbox persistente en la nube

Alcance: una VM Linux dedicada de pruebas, Docker Engine + Compose v2,
sin panel público, datos de clientes ni integración de producción. Primera
estimación de capacidad: 4 vCPU, 8 GiB RAM y 80 GiB SSD para construir y
ejecutar el piloto; no es un benchmark ni un requisito contractual.
Proveedor, precio y región deben aprobarse antes de contratar. El piloto
no necesita dominio, TLS público ni Docker Desktop en la PC del owner.

## Preparación de la VM (operador)

- VM con acceso SSH por clave, sistema actualizado, usuario no root
  autorizado para Docker (su grupo concede control equivalente a root).
  Firewall del proveedor: SSH solo desde IP de administración o VPN; no
  abrir 3000, 3001, 5432, 6379, 8080. Permitir la salida necesaria para
  descargar dependencias/imágenes y para HTTPS de GitHub; la red interna
  del observador fuerza su proxy de destino fijo.
- Instalar Docker Engine y Compose v2 desde el repositorio oficial del SO
  soportado por Docker. Verificar `docker version`, `docker compose version`,
  acceso al daemon local unix:///var/run/docker.sock y `openssl version`.
- Clonar `https://github.com/CelizD/OPSENTIS.git`, usar únicamente un SHA
  aprobado en main y comprobar `sha256sum -c SHA256SUMS --quiet`.
- Guardar fuera del checkout una copia de la clave de la App privada
  previamente autorizada (no crear otra App), mediante SSH/SFTP privado.
  Nunca pegar el PEM en una terminal compartida, un issue, el chat,
  GitHub Actions logs o un archivo dentro del repositorio.

## Inicio

En la VM, desde la raíz del checkout:

```bash
bash scripts/sandbox/f04-cloud-pilot.sh init ID_DE_LA_APP ID_DE_INSTALACION
```

El instalador no llama a GitHub ni a Docker durante init. Crea una
configuración fuera del repo, en `~/.config/opsentis-f04-cloud/sandbox.env`
(0600, directorio 0700), con siete contraseñas aleatorias distintas y
cuatro UUID nuevos para el tenant, proyecto, ambiente y vínculo. Nunca
sobrescribe una configuración existente. Los IDs de GitHub se toman de
las configuraciones previas, no son el PEM.

Copiar el PEM mediante un canal privado a
`~/.config/opsentis-f04-cloud/pilot.pem` con modo 0600 y dueño UID 1000
(el usuario no root del contenedor). Si es necesario, el administrador
de la VM ajusta la propiedad; no colocar la clave en el checkout. Una
VM dedicada y el control de acceso a Docker son obligatorios porque
quien controla ese daemon puede inspeccionar secretos de contenedores.

```bash
bash scripts/sandbox/f04-cloud-pilot.sh deploy --confirm-dedicated-sandbox
bash scripts/sandbox/f04-cloud-pilot.sh status
```

El despliegue usa un daemon local y un nombre Compose fijo; primero
comprueba el manifiesto, aplica migraciones y crea el vínculo administrativo
solo para el repositorio 1490676404. No re-habilita un vínculo revocado ni
reemplaza uno existente. Inicia PostgreSQL, sync (sin tenants generales),
proxy, observador e importador; no inicia web/API/Redis, porque este
sandbox específico valida F04 sin exposición pública. Tras reinicio de la VM
los procesos tienen restart unless-stopped; los volúmenes se conservan.
No es la infraestructura final del SaaS ni un servicio de alta disponibilidad.

## Acreditar y pausar

Tras la observación inicial:

```bash
bash scripts/sandbox/f04-cloud-pilot.sh check
```

El check exige procesos activos, observación real fresca, revisión positiva,
un evento de auditoría por revisión y registros de conexión y cierre del
proxy hacia api.github.com:443. No imprime claves, tokens ni contraseñas.
La salida debe conservarse junto al SHA, fecha UTC y autorización del
servidor. Un único check acredita una publicación, no la programación:
repetir después del intervalo configurado (por defecto seis horas) y
confirmar una revisión posterior sin duplicados. Verificar recuperación
tras reinicio únicamente en la VM de pruebas, nunca producción. No cambiar
timestamps ni insertar observaciones manuales para pasar la prueba.
El proxy registra conexiones y volumen de bytes por túnel, no inspecciona
TLS y no sustituye una auditoría general de firewall de producción.

```bash
bash scripts/sandbox/f04-cloud-pilot.sh stop
```

El comando para el piloto y la base sin borrar volúmenes. No usar
`down -v` si deben conservarse datos. Ante revocación: detener el
observador y retirar autorización/clave dedicada según el runbook; el
administrador debe deshabilitar el vínculo en DB, no modificar el importador
ni reutilizar otra credencial. Para rotar el PEM, recrear el observador
solo con autorización; no sobrescribir la configuración de DB.

## Criterios y limitaciones

CI comprueba la generación local de configuración y pruebas sintéticas
existentes de aislamiento y persistencia. No puede acreditar una VM que no
se ha contratado ni un workflow protegido no ejecutado. F04 permanece
abierta hasta verificar reconciliación real, evidencia de egreso,
programación persistente en la nube y revisar el acta con el owner.
