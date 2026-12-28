# Diseño — Entorno de desarrollo local con Docker Compose

## Decisión y límites

Un único `compose.yaml` en la raíz ofrece infraestructura de desarrollo para procesos que se ejecutan en el host, preservando `pnpm dev` y los contratos actuales. No incorpora Dockerfiles de aplicaciones, migraciones automáticas ni funciones del importador de assets. Las bases gestionadas y el almacenamiento compatible con S3 de producción permanecen fuera del Compose de desarrollo. S3 es el protocolo, no una decisión de proveedor: este entorno no requiere servicios ni una cuenta de AWS. No se añaden dependencias npm ni Rust.

## Servicios

| Servicio | Imagen fijada | Perfil | Publicación host → contenedor | Almacenamiento |
| --- | --- | --- | --- | --- |
| `postgres` | `postgres:17.12-alpine` | Por defecto | `127.0.0.1:5432` → `5432` | Volumen `postgres-data` en `/var/lib/postgresql/data` |
| `postgres-test` | `postgres:17.12-alpine` | `test` | `127.0.0.1:55432` → `5432` | `tmpfs` en `/var/lib/postgresql/data`, sin volumen compartido |
| `rustfs` | `ghcr.io/rustfs/rustfs:1.1.0` | Por defecto | `127.0.0.1:9000` → `9000`; `127.0.0.1:9001` → `9001` | Volumen `rustfs-data` en `/data` |
| `s3-client` | `rclone/rclone:1.76.1` | `tools` | Ninguna | Sin volumen persistente ni configuración del host |

`postgres` y `postgres-test` tendrán comprobación de salud con `pg_isready`. RustFS escuchará en los puertos de API y consola mediante `RUSTFS_ADDRESS=:9000`, `RUSTFS_CONSOLE_ADDRESS=:9001` y `RUSTFS_CONSOLE_ENABLE=true`, con el volumen `/data`; se verificará su disponibilidad mediante `GET http://127.0.0.1:9000/health` desde el host. No se presupone que una imagen contenga `curl` o `wget`. No se fijarán nombres globales de contenedor ni se expondrán puertos a toda la red.

El cliente (`s3-client`) es un contenedor desechable de ejecución explícita, no un servicio permanente. Se invocará con `docker compose run --rm s3-client <argumentos-rclone>` cuando RustFS esté disponible. rclone configura un único remoto `assets` mediante las variables de entorno siguientes, sin ficheros auxiliares ni montajes de la configuración personal del host:

| Variable del contenedor | Valor |
| --- | --- |
| `RCLONE_CONFIG_ASSETS_TYPE` | `s3` |
| `RCLONE_CONFIG_ASSETS_PROVIDER` | `Other` |
| `RCLONE_CONFIG_ASSETS_ENV_AUTH` | `false` |
| `RCLONE_CONFIG_ASSETS_ACCESS_KEY_ID` | Valor local de `DEV_S3_ACCESS_KEY` |
| `RCLONE_CONFIG_ASSETS_SECRET_ACCESS_KEY` | Valor local de `DEV_S3_SECRET_KEY` |
| `RCLONE_CONFIG_ASSETS_ENDPOINT` | `http://rustfs:9000` |
| `RCLONE_CONFIG_ASSETS_REGION` | `us-east-1` |
| `RCLONE_CONFIG_ASSETS_FORCE_PATH_STYLE` | `true` |

Las únicas credenciales del cliente proceden de la configuración de RustFS de desarrollo. La región forma parte de la firma del protocolo S3, no representa una ubicación de despliegue en un proveedor. Los clientes que corren en el host usan `http://127.0.0.1:9000`, la misma región y direccionamiento `path`.

## Configuración pública

Crear `.env.example` en la raíz como referencia para copiar a `.env` local, ya excluido por `.gitignore`. Compose utilizará los mismos valores ficticios como valores predeterminados, sin exigir un archivo `.env` para arrancar. Se admiten variables locales `DEV_*` propias, sin reutilizar valores de producción:

| Variable | Valor ficticio predeterminado | Destino |
| --- | --- | --- |
| `DEV_POSTGRES_USER` | `flaming_darkness_dev` | `POSTGRES_USER` |
| `DEV_POSTGRES_PASSWORD` | `flaming_darkness_dev` | `POSTGRES_PASSWORD` |
| `DEV_POSTGRES_DB` | `flaming_darkness_dev` | `POSTGRES_DB` |
| `DEV_S3_ACCESS_KEY` | `flaming_darkness_local` | `RUSTFS_ACCESS_KEY` y cliente local |
| `DEV_S3_SECRET_KEY` | `flaming_darkness_local_secret` | `RUSTFS_SECRET_KEY` y cliente local |

Las credenciales de pruebas no se tomarán del entorno de producción: `POSTGRES_USER=prisma_test`, `POSTGRES_PASSWORD=prisma_test`, `POSTGRES_DB=flaming_darkness_test`.

Contratos existentes:

- `DATABASE_URL=postgresql://flaming_darkness_dev:flaming_darkness_dev@127.0.0.1:5432/flaming_darkness_dev` (valor predeterminado de ejemplo para `apps/bot/.env` o el entorno explícito del importador de datos). Las credenciales y base personalizadas deberán reflejarse en esa URL; codificar caracteres reservados cuando corresponda. El `.env` de Compose no sustituye al `.env` del bot.
- `TEST_DATABASE_URL=postgresql://prisma_test:prisma_test@127.0.0.1:55432/flaming_darkness_test` (se establece explícitamente en el entorno del proceso antes de ejecutar las suites y se elimina al terminar; no se modifica su guardia actual).
- Bucket de desarrollo sugerido: `flaming-darkness-assets-dev`. Se crea explícitamente con `docker compose run --rm s3-client mkdir assets:flaming-darkness-assets-dev`, sin automatizar la creación ni imponer ese nombre a un futuro importador. El agente podrá inspeccionarlo en la consola local o listar su contenido con `docker compose run --rm s3-client lsf assets:flaming-darkness-assets-dev`.

## Ciclo de vida y documentación

- `docker compose up -d` inicia solamente los servicios por defecto. Comprobar `docker compose ps`, la salud de PostgreSQL y `http://127.0.0.1:9000/health` antes de usar las aplicaciones.
- `docker compose --profile test up -d postgres-test` inicia exclusivamente la base descartable. Comprobar `docker compose exec -T postgres-test pg_isready -U prisma_test -d flaming_darkness_test` y ejecutar las suites `pnpm --filter bot test:integration` y `pnpm --filter @flaming-darkness/game-data-importer test:integration` de forma secuencial con `TEST_DATABASE_URL` explícita. Documentar ejemplos para PowerShell y shell.
- `docker compose stop postgres-test` y `docker compose rm -f postgres-test` finalizan la instancia temporal sin detener ni eliminar los servicios de desarrollo.
- `docker compose --profile test --profile tools down` detiene la infraestructura local completa sin eliminar los volúmenes nombrados. Añadir `--volumes` elimina deliberadamente los datos persistentes de desarrollo: documentar el efecto destructivo, nunca incluirlo en los comandos normales de parada ni en las verificaciones.

`AGENTS.md` resumirá los comandos y remitirá al README raíz como referencia. `apps/bot/README.md` y `tools/game-data-importer/README.md` utilizarán el perfil optativo de pruebas en lugar de exigir contenedores manuales. `tools/asset-importer/README.md` indicará el endpoint local disponible, sin definir todavía el contrato de la futura CLI. `docs/verification.md` registrará los comandos explícitos de comprobación y verificación real, fuera de las tareas Turbo ordinarias.

## Archivos

| Acción | Ruta | Responsabilidad |
| --- | --- | --- |
| Crear | `compose.yaml` | Servicios, perfiles, volúmenes, puertos y configuración local. |
| Crear | `.env.example` | Variables y credenciales ficticias de desarrollo. |
| Crear | `tools/dev/compose-config.test.mjs` | Comprobaciones automáticas de configuración y documentación con `node:test`. |
| Crear | `tools/dev/compose-smoke.test.mjs` | Comprobaciones reales explícitas de PostgreSQL y S3 con `node:test`. |
| Modificar | `package.json` | Scripts raíz `dev:infra:check` y `dev:infra:smoke`; sin cambios en `dev`, `test`, `build`, `lint`. |
| Modificar | `AGENTS.md`, `README.md`, `docs/verification.md`, `apps/bot/README.md`, `tools/game-data-importer/README.md`, `tools/asset-importer/README.md` | Instrucciones coherentes con Compose y con los contratos existentes. |

No se introducen APIs de aplicación ni excepciones de dominio. El contrato de los nuevos scripts es una salida de `node:test` y un código de salida distinto de cero cuando falle una aserción o no esté disponible la infraestructura correspondiente.

## Verificación y errores

`pnpm dev:infra:check` ejecutará exclusivamente `node --test tools/dev/compose-config.test.mjs`, mediante `docker compose config --format json` (incluyendo perfiles con `--profile '*'` cuando proceda). Analizará el JSON validado y las referencias documentadas, comprobando la selección de servicios, puertos, imágenes, perfiles, almacenamiento y variables con credenciales falsas. Para los casos reproducibles utilizará `.env.example` explícito y aislará las variables `DEV_*` de pruebas del entorno del usuario. No requiere daemon ni inicia contenedores.

`pnpm dev:infra:smoke` ejecutará `node --test tools/dev/compose-smoke.test.mjs` exclusivamente cuando los tres servidores estén iniciados. Confirmará la consulta autenticada a PostgreSQL (`SELECT current_database(), current_user` por TCP usando `psql` dentro del contenedor adecuado), la respuesta del endpoint S3 `/health` y la disponibilidad de la consola por localhost. Con el cliente rclone efímero creará un bucket de nombre aleatorio exclusivo (`mkdir assets:<bucket>`), subirá un fichero de prueba sintético (`copyto /data/source.bin assets:<bucket>/object.bin`), lo descargará al directorio temporal (`copyto assets:<bucket>/object.bin /data/download.bin`), comparará sus bytes, eliminará la clave (`deletefile assets:<bucket>/object.bin`), comprobará su ausencia mediante `lsf assets:<bucket>` y eliminará el bucket vacío (`rmdir assets:<bucket>`). El directorio temporal se montará en `/data` únicamente para las operaciones de copia. Se usarán argumentos explícitos de rclone, sin ejecutar un shell dentro de la imagen ni tocar buckets existentes. Limpiar los recursos de la prueba en `finally`, sin detener los servicios ni borrar volúmenes de desarrollo. Usar ejecución de procesos con argumentos separados y rutas temporales adecuadas para Windows y shell. La verificación no presupone rclone instalado en el host.

Los comandos fallidos, puertos ocupados, autenticación inválida o servicios no disponibles son errores verificables, sin mostrar secretos. Los fallos del daemon y las imágenes inaccesibles no se tratarán como pruebas superadas. Se registrará el resultado real de `pnpm dev:infra:check`, `pnpm dev:infra:smoke`, las dos suites de integración PostgreSQL con la instancia de pruebas y todos los comandos de cierre de `docs/verification.md` antes de solicitar revisión. La verificación real es explícita y queda fuera de `pnpm test`. Si falta el daemon, no se podrá dar por superada ni cerrar esta feature. Durante la redacción, Docker Compose v5.8.1 estaba disponible, pero `docker info` recibió `permission denied` al conectar con `dockerDesktopLinuxEngine`; el acceso debe estar disponible para la comprobación de ejecución real.

## Alternativas descartadas

- Contenedores `docker run` independientes: obligan a repetir parámetros y gestionar manualmente volúmenes y redes; Compose centraliza los contratos.
- MinIO Community: el repositorio comunitario está archivado y no aporta la misma expectativa de mantenimiento que RustFS. RustFS ofrece API S3 y consola separada con una sola instancia local.
- Instalar rclone en el host o incorporar un SDK S3 al proyecto: el cliente efímero fijado permite las operaciones necesarias con un proveedor S3 genérico, sin dependencias de aplicación, instalación global ni acceso a credenciales personales del host.

## Referencias técnicas

- RustFS: [instalación Docker](https://docs.rustfs.com/en/installation/container/docker) e [imagen 1.1.0](https://github.com/rustfs/rustfs/pkgs/container/rustfs/1799661478?tag=latest).
- PostgreSQL: [imagen oficial `17.12-alpine`](https://hub.docker.com/layers/library/postgres/17-alpine/).
- rclone: [imagen 1.76.1](https://hub.docker.com/layers/rclone/rclone/1.76.1/images/sha256-ff655c0214f0a9da103a1e9a59491550f063e70c9121b4f86e2f9716087989cf), [configuración S3](https://rclone.org/s3/) y [documentación](https://rclone.org/docs/).
