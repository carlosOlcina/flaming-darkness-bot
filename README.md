# flaming-darkness-bot

Monorepo gestionado con [Turborepo](https://turborepo.dev) y `pnpm` para el bot de Discord de Flamming Darkness.

## Aplicaciones

- `apps/web`: Frontend en React + Vite + TypeScript.
- `apps/bot`: Backend en NestJS (ESM) con soporte para bot de Discord (`necord` + `discord.js`) y endpoints HTTP.
- `packages/`: Reservado para paquetes compartidos cuando se defina la arquitectura.

## Comandos

```bash
pnpm install
pnpm dev
pnpm build
pnpm lint
pnpm test
```

Para desarrollar el bot sin credenciales de Discord, copia `apps/bot/.env.example` a `apps/bot/.env`, configura la URL privada de PostgreSQL local y conserva `NODE_ENV=development` y `DISCORD_MODE=mock`, los IDs sintéticos del servidor y el rol administrador, y `WEB_ORIGIN=http://127.0.0.1:5173`. Consulta la [configuración de Discord](apps/bot/README.md#integración-de-discord) y los ejemplos de diagnóstico del bot.

La autenticación web se gestiona mediante OAuth2 de Discord. Todos los miembros del servidor configurado pueden iniciar sesión y `DISCORD_ADMIN_ROLE_ID` identifica exclusivamente al Maestro de gremio como administrador. Los access tokens duran hasta dos horas y los refresh tokens rotan durante una sesión de hasta 30 días. El backend mantiene las sesiones y la política editable de permisos en PostgreSQL. Las cookies son propias del origen web y no requieren que el dashboard conozca los secretos. Sigue la [guía de autenticación y proxy web](apps/bot/README.md#autenticación-web-con-discord-oauth2) para diagnosticar el flujo local y preparar el despliegue en Vercel.

## Imagen Docker del backend

Desde la raíz, construye la imagen Linux de `apps/bot` con Docker Desktop o Docker Engine. El Dockerfile fija Node.js 24.14.0 (digest `sha256:d8e448a56fc63242f70026718378bd4b00f8c82e78d20eefb199224a4d8e33d8`), utiliza pnpm 12.16.1 y el lockfile congelado. La construcción genera Prisma y compila NestJS sin necesitar credenciales ni PostgreSQL. El frontend se despliega por separado.

```bash
docker build --target runtime -f apps/bot/Dockerfile -t flaming-darkness-bot:local .
```

Define `DATABASE_URL`, `DISCORD_GUILD_ID`, `DISCORD_ADMIN_ROLE_ID`, `DISCORD_BOT_TOKEN`, `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET` y `WEB_ORIGIN` en el entorno del proceso que ejecuta Docker mediante el gestor de secretos del despliegue. El destino PostgreSQL debe ser accesible desde el contenedor. El modo predeterminado es `DISCORD_MODE=real`. La imagen ejecuta `prisma migrate deploy` automáticamente, espera su éxito y conecta el bot a Discord antes de publicar la API HTTP. Si la configuración, migración o autenticación falla, el contenedor finaliza con un código de error.

```bash
docker run --rm --env DATABASE_URL --env DISCORD_GUILD_ID --env DISCORD_ADMIN_ROLE_ID --env DISCORD_BOT_TOKEN --env DISCORD_CLIENT_ID --env DISCORD_CLIENT_SECRET --env WEB_ORIGIN -p 127.0.0.1:3000:3000 flaming-darkness-bot:local
```

En un entorno de desarrollo aislado también se puede arrancar con `--env NODE_ENV=development --env DISCORD_MODE=mock --env DISCORD_GUILD_ID=123456789012345678 --env DISCORD_ADMIN_ROLE_ID=123456789012345679 --env WEB_ORIGIN=http://127.0.0.1:5173` y sin credenciales de Discord. Consulta los ejemplos de Docker del backend.

Puedes ejecutar manualmente las migraciones o consultar `migrate status` con la misma imagen antes del despliegue, por ejemplo:

```bash
docker run --rm --env DATABASE_URL --workdir /workspace/packages/database --entrypoint node flaming-darkness-bot:local node_modules/prisma/build/index.js migrate deploy --config prisma.config.ts
```

El [README del bot](apps/bot/README.md#imagen-docker-del-backend) describe la conexión de desarrollo con PostgreSQL en Docker, la configuración para PowerShell y shell, el puerto interno opcional `PORT`, el bloqueo consultivo, los permisos de migración, las condiciones de reintento y el diagnóstico. Los importadores de [datos de Albion](tools/game-data-importer/README.md) (`game-data-importer`) y [assets](tools/asset-importer/README.md) (`asset-importer`) se ejecutan independientemente desde un checkout tras migrar la base.

Verificación específica del empaquetado:

```bash
pnpm bot:docker:check
pnpm bot:docker:smoke
```

La primera suite no necesita daemon. La segunda crea y retira sus imágenes etiquetadas, red privada y PostgreSQL descartable, y comprueba el arranque real, las migraciones, la salud HTTP y la concurrencia. Consulta [docs/verification.md](docs/verification.md) para el procedimiento completo de integración.

## Infraestructura local de desarrollo

Desde la raíz, con Docker y Docker Compose disponibles, inicia PostgreSQL 17 y RustFS (almacenamiento compatible con S3). No se necesita una cuenta ni credenciales de un proveedor cloud. Las aplicaciones y las herramientas siguen ejecutándose en el host, no dentro de Compose.

```bash
pnpm dev:infra:check
docker compose up -d --wait
docker compose ps
docker compose exec -T postgres pg_isready -h postgres -U flaming_darkness_dev -d flaming_darkness_dev
```

Comprueba que PostgreSQL acepta conexiones y que `http://127.0.0.1:9000/health` devuelve un estado HTTP exitoso antes de utilizar los servicios. Puedes consultar la URL desde el navegador, mediante `curl --fail http://127.0.0.1:9000/health` en shell o con `Invoke-WebRequest http://127.0.0.1:9000/health` en PowerShell.

Los datos de desarrollo se conservan en dos volúmenes nombrados independientes. Todos los puertos se publican exclusivamente en loopback:

| Servicio | Dirección local | Uso |
| --- | --- | --- |
| PostgreSQL | `127.0.0.1:5432` | Desarrollo |
| PostgreSQL (perfil `test`) | `127.0.0.1:55432` | Integración descartable |
| RustFS API | `http://127.0.0.1:9000` | Protocolo S3 |
| RustFS consola | `http://127.0.0.1:9001/rustfs/console/auth/login/` | Gestión web local |

### Configuración y acceso

El [.env.example](.env.example) raíz documenta las variables `DEV_POSTGRES_*` y `DEV_S3_*` con valores ficticios locales. Compose proporciona estos mismos valores por defecto, sin exigir un fichero `.env`. Si necesitas personalizarlos, copia `.env.example` a `.env` (con `cp .env.example .env` en shell o `Copy-Item .env.example .env` en PowerShell); no reutilices credenciales ni datos de producción. Las imágenes de PostgreSQL solo aplican las credenciales de inicialización a un volumen vacío. No borres un volumen existente para modificar credenciales sin conservar antes los datos necesarios.

Configura `DATABASE_URL` por separado en `apps/bot/.env` (a partir de su propio ejemplo) o en el entorno explícito del importador de datos, con la URL local predeterminada:

```text
postgresql://flaming_darkness_dev:flaming_darkness_dev@127.0.0.1:5432/flaming_darkness_dev
```

Si personalizas el usuario, contraseña o nombre de base de datos, adapta también la URL y el comando `pg_isready`; codifica los caracteres reservados de las credenciales en la URL. El `.env` raíz de Compose no sustituye al del bot. Al ejecutar el backend desde el host, las migraciones se ejecutan explícitamente según el [README del bot](apps/bot/README.md). La imagen Docker las ejecuta durante su arranque.

La consola de RustFS acepta `DEV_S3_ACCESS_KEY` y `DEV_S3_SECRET_KEY` de desarrollo. Abre la ruta de consola indicada en la tabla, no la raíz del listener. La [documentación oficial de RustFS](https://docs.rustfs.com/en/operations/status-check) describe el prefijo `/rustfs/console/` y distingue la consola web de su endpoint de salud. Para un cliente S3 desde el host usa esas mismas credenciales, el endpoint `http://127.0.0.1:9000`, región de firma `us-east-1` y direccionamiento por ruta (`path-style`). La región forma parte del protocolo de firma, no indica ningún proveedor de alojamiento.

Para crear e inspeccionar un bucket de desarrollo, utiliza el contenedor efímero rclone (sin instalarlo en el host ni montar perfiles personales):

```bash
docker compose run --rm s3-client mkdir assets:flaming-darkness-assets-dev
docker compose run --rm s3-client lsf assets:flaming-darkness-assets-dev
```

El nombre es una sugerencia de desarrollo, no un contrato para el futuro importador de assets. La consola permite administrar el bucket y sus objetos.

### Pruebas de integración y funcionamiento

La comprobación `pnpm dev:infra:check` valida la configuración sin contactar al daemon de Docker. La comprobación real es explícita y necesita los servicios de desarrollo y la instancia de pruebas en funcionamiento. Inicia la instancia optativa de pruebas y verifica su disponibilidad:

```bash
docker compose --profile test up -d --wait postgres-test
docker compose exec -T postgres-test pg_isready -h postgres-test -U prisma_test -d flaming_darkness_test
pnpm dev:infra:smoke
pnpm build
```

El almacenamiento PostgreSQL de pruebas está en `tmpfs` y no se comparte con los datos persistentes de desarrollo. El smoke test espera de forma acotada a que PostgreSQL acepte conexiones TCP por el nombre del servicio de Compose, verifica credenciales válidas e inválidas, comprueba el documento HTML de la consola y el ciclo de escritura, lectura y eliminación de un objeto en un bucket aislado. No elimina los volúmenes de desarrollo.

Ejecuta secuencialmente las suites de integración con una URL de pruebas explícita. En PowerShell (Windows):

```powershell
$env:TEST_DATABASE_URL = 'postgresql://prisma_test:prisma_test@127.0.0.1:55432/flaming_darkness_test'
pnpm --filter bot test:integration
pnpm --filter @flaming-darkness/game-data-importer test:integration
Remove-Item Env:TEST_DATABASE_URL
```

En shell:

```bash
export TEST_DATABASE_URL='postgresql://prisma_test:prisma_test@127.0.0.1:55432/flaming_darkness_test'
pnpm --filter bot test:integration
pnpm --filter @flaming-darkness/game-data-importer test:integration
unset TEST_DATABASE_URL
```

Espera a que termine cada suite antes de iniciar la siguiente, y detente si falla una comprobación. Los comandos ordinarios de lint, tipos, tests unitarios, E2E y build no requieren Docker ni servicios iniciados.

### Detención y limpieza

Detén y elimina únicamente la instancia descartable de pruebas cuando hayas terminado:

```bash
docker compose stop postgres-test
docker compose rm -f postgres-test
```

Para detener todo el entorno conservando los volúmenes de desarrollo, ejecuta:

```bash
docker compose --profile test --profile tools down
```

**Limpieza destructiva deliberada:** añadir `--volumes` al comando anterior elimina permanentemente los datos persistentes de desarrollo (base PostgreSQL y objetos S3). No lo uses como forma normal de parada ni en las verificaciones.
