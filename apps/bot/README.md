<p align="center">
  <a href="http://nestjs.com/" target="blank"><img src="https://nestjs.com/img/logo-small.svg" width="120" alt="Nest Logo" /></a>
</p>

[circleci-image]: https://img.shields.io/circleci/build/github/nestjs/nest/master?token=abc123def456
[circleci-url]: https://circleci.com/gh/nestjs/nest

  <p align="center">A progressive <a href="http://nodejs.org" target="_blank">Node.js</a> framework for building efficient and scalable server-side applications.</p>
    <p align="center">
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/v/@nestjs/core.svg" alt="NPM Version" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/l/@nestjs/core.svg" alt="Package License" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/dm/@nestjs/common.svg" alt="NPM Downloads" /></a>
<a href="https://circleci.com/gh/nestjs/nest" target="_blank"><img src="https://img.shields.io/circleci/build/github/nestjs/nest/master" alt="CircleCI" /></a>
<a href="https://discord.gg/G7Qnnhy" target="_blank"><img src="https://img.shields.io/badge/discord-online-brightgreen.svg" alt="Discord"/></a>
<a href="https://opencollective.com/nest#backer" target="_blank"><img src="https://opencollective.com/nest/backers/badge.svg" alt="Backers on Open Collective" /></a>
<a href="https://opencollective.com/nest#sponsor" target="_blank"><img src="https://opencollective.com/nest/sponsors/badge.svg" alt="Sponsors on Open Collective" /></a>
  <a href="https://paypal.me/kamilmysliwiec" target="_blank"><img src="https://img.shields.io/badge/Donate-PayPal-ff3f59.svg" alt="Donate us"/></a>
    <a href="https://opencollective.com/nest#sponsor"  target="_blank"><img src="https://img.shields.io/badge/Support%20us-Open%20Collective-41B883.svg" alt="Support us"></a>
  <a href="https://twitter.com/nestframework" target="_blank"><img src="https://img.shields.io/twitter/follow/nestframework.svg?style=social&label=Follow" alt="Follow us on Twitter"></a>
</p>
  <!--[![Backers on Open Collective](https://opencollective.com/nest/backers/badge.svg)](https://opencollective.com/nest#backer)
  [![Sponsors on Open Collective](https://opencollective.com/nest/sponsors/badge.svg)](https://opencollective.com/nest#sponsor)-->

## Description

[Nest](https://github.com/nestjs/nest) framework TypeScript starter repository.

## Project setup

```bash
$ pnpm install
```

## Persistencia PostgreSQL

Desde la raíz del monorepo, inicia la infraestructura de desarrollo con `docker compose up -d --wait` según el [README raíz](../../README.md), copia `apps/bot/.env.example` a `apps/bot/.env` y configura `DATABASE_URL`. En Windows PowerShell, usa `Copy-Item apps/bot/.env.example apps/bot/.env`; en shell, `cp apps/bot/.env.example apps/bot/.env`. La conexión local predeterminada es `postgresql://flaming_darkness_dev:flaming_darkness_dev@127.0.0.1:5432/flaming_darkness_dev`; si modificas las credenciales locales de Compose, adapta esta URL. Los valores del entorno del proceso prevalecen sobre `.env`. En despliegues, suministra la URL privada mediante el gestor de configuración, incluyendo las opciones SSL que requiera PostgreSQL.

Al ejecutar `pnpm dev` desde la raíz, Turborepo entrega `DATABASE_URL` y las variables privadas `DISCORD_MODE`, `DISCORD_GUILD_ID` y `DISCORD_BOT_TOKEN` del entorno al backend de desarrollo de forma exclusiva.

El backend consume @flaming-darkness/database y comprueba la conexión al iniciar. El paquete centraliza Prisma; los comandos del bot delegan en ese paquete. Ante una URL incorrecta o una base inaccesible, el arranque falla. La instalación y los comandos habituales de compilación y pruebas generan el cliente sin conectarse a la base. Si se edita el esquema, regenera el cliente antes de invocar directamente TypeScript.

```bash
pnpm --filter bot prisma:generate
pnpm --filter bot prisma:validate
```

En desarrollo, con `DATABASE_URL` apuntando a una base de desarrollo, modifica `packages/database/prisma/schema.prisma`, genera y aplica una migración, regenera el cliente y revisa el SQL de `packages/database/prisma/migrations/` antes de versionarlo junto con el esquema.

```bash
pnpm --filter bot prisma:migrate:dev --name nombre_de_migracion
pnpm --filter bot prisma:generate
```

`migrate dev` precisa permisos para crear una base de datos sombra, o una base sombra separada configurada en Prisma Config. El catálogo de Albion tiene su migración de dominio versionada en packages/database.

En un PostgreSQL gestionado, utiliza su conexión directa con permisos de migración, configura `DATABASE_URL` y aplica las migraciones versionadas antes de iniciar la aplicación, manteniendo la CLI disponible durante esta fase.

```bash
pnpm --filter bot prisma:migrate:deploy
pnpm --filter bot prisma:migrate:status
```

El despliegue no requiere base sombra. El segundo comando comprueba el historial de migraciones. Cuando se ejecuta directamente desde el host, se deben migrar las tablas antes de iniciar el backend. La imagen Docker automatiza este paso.

## Integración de Discord

El backend integra el cliente Discord mediante Necord en el mismo proceso NestJS que HTTP. Configura las variables siguientes en el entorno privado de `apps/bot` (o en su `.env` local, excluido del repositorio).

| Variable | Configuración |
| --- | --- |
| `DISCORD_MODE` | `real` por defecto o `mock` explícito. |
| `DISCORD_GUILD_ID` | Identificador decimal del servidor autorizado. Obligatorio en ambos modos. |
| `DISCORD_BOT_TOKEN` | Token privado requerido en modo real. El modo mock no lo utiliza. |
| `NODE_ENV` | `mock` solo se admite en `development` o `test`. |

Para la integración real, crea o abre la aplicación del bot en el portal de desarrolladores de Discord, obtén su token privado y copia el identificador de Flamming Darkness. Invita al bot únicamente a dicho servidor mediante los ámbitos `bot` y `applications.commands`, sin permisos privilegiados. Suministra las variables mediante el gestor privado de configuración, fija `DISCORD_MODE=real` y ejecuta `pnpm --filter bot start` (o `pnpm dev` desde la raíz en desarrollo). El comando privado `/ping` responde `Pong!` dentro del servidor autorizado. El registro de comandos queda limitado a ese servidor y las interacciones ajenas o en mensajes directos se rechazan.

Para el desarrollo local sin Discord, usa la plantilla `apps/bot/.env.example`, configura `DATABASE_URL` y conserva `NODE_ENV=development`, `DISCORD_MODE=mock`, `DISCORD_GUILD_ID=123456789012345678` y el token vacío. Ejecuta `pnpm dev` desde la raíz. Con el backend disponible en localhost, el recorrido de diagnóstico se simula mediante HTTP.

```powershell
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:3000/discord/mock/interactions -ContentType 'application/json' -Body '{"command":"ping","guildId":"123456789012345678"}'
```

```bash
curl --fail-with-body --json '{"command":"ping","guildId":"123456789012345678"}' http://127.0.0.1:3000/discord/mock/interactions
```

La respuesta HTTP 200 es `{"status":"ok","content":"Pong!","ephemeral":true}`. Otro servidor o `guildId: null` devuelve HTTP 403. Un cuerpo malformado devuelve HTTP 400. La ruta solo existe en modo simulado, que está prohibido en producción. Las pruebas ordinarias usan valores sintéticos y conexiones de Discord controladas.

## Imagen Docker del backend

Desde la raíz del monorepo:

```bash
docker build --target runtime -f apps/bot/Dockerfile -t flaming-darkness-bot:local .
```

La imagen utiliza Node.js 24.14.0 Bookworm slim (`sha256:d8e448a56fc63242f70026718378bd4b00f8c82e78d20eefb199224a4d8e33d8`), pnpm 12.16.1 y las dependencias congeladas del lockfile. Incluye el backend NestJS compilado, la totalidad del cliente Prisma compilado, Prisma CLI 7.10.1 y las migraciones de la misma revisión. Se ejecuta como usuario `node` sin privilegios de root. La construcción genera los artefactos en Linux sin usar el cliente generado en el host, secretos o conexiones a la base.

### Configuración y arranque

| Variable | Configuración |
| --- | --- |
| `DATABASE_URL` | Obligatoria. URL privada `postgresql://` o `postgres://`, codificando caracteres reservados e incluyendo las opciones TLS del proveedor. Debe estar disponible tanto para Prisma CLI como para NestJS. |
| `NODE_ENV` | `production` por defecto. |
| `PORT` | Puerto TCP interno del servidor, 3000 por defecto. |
| `DISCORD_MODE`, `DISCORD_GUILD_ID`, `DISCORD_BOT_TOKEN` | Modo real por defecto, servidor autorizado y token privado obligatorio en modo real. Consulta la integración de Discord. |
| `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET` | Credenciales privadas reservadas para OAuth2. El arranque actual no las requiere. |

Los secretos se suministran en tiempo de ejecución a través del entorno, mediante la configuración privada del orquestador o del proceso que invoca Docker. La API y la CLI reciben la misma URL. Los archivos `.env`, incluidas sus plantillas, las claves locales y los artefactos del host se excluyen del contexto de construcción.

Para un PostgreSQL externo accesible desde el contenedor y Discord real, configura `DATABASE_URL`, `DISCORD_GUILD_ID` y `DISCORD_BOT_TOKEN` mediante el entorno privado e inicia la imagen desde PowerShell o shell:

```bash
docker run --rm --env DATABASE_URL --env DISCORD_GUILD_ID --env DISCORD_BOT_TOKEN -p 127.0.0.1:3000:3000 flaming-darkness-bot:local
```

En desarrollo, con el PostgreSQL de Compose, inicia desde la raíz `docker compose up -d --wait postgres`. El contenedor debe compartir la red de Compose y utilizar el nombre del servicio `postgres`, pues `127.0.0.1` dentro del contenedor apunta a sí mismo. Si utilizas un nombre de proyecto Compose personalizado, adapta el nombre de red `flaming-darkness-bot_default`. Ejemplo con credenciales exclusivamente locales en PowerShell:

```powershell
$env:DATABASE_URL = 'postgresql://flaming_darkness_dev:flaming_darkness_dev@postgres:5432/flaming_darkness_dev'
docker run --rm --network flaming-darkness-bot_default --env DATABASE_URL --env NODE_ENV=development --env DISCORD_MODE=mock --env DISCORD_GUILD_ID=123456789012345678 -p 127.0.0.1:3000:3000 flaming-darkness-bot:local
Remove-Item Env:DATABASE_URL
```

En shell:

```bash
export DATABASE_URL='postgresql://flaming_darkness_dev:flaming_darkness_dev@postgres:5432/flaming_darkness_dev'
docker run --rm --network flaming-darkness-bot_default --env DATABASE_URL --env NODE_ENV=development --env DISCORD_MODE=mock --env DISCORD_GUILD_ID=123456789012345678 -p 127.0.0.1:3000:3000 flaming-darkness-bot:local
unset DATABASE_URL
```

El ejemplo ejecuta las migraciones contra la base local persistente de desarrollo. Para configurar otro puerto interno, añade `--env PORT=4321` y publica `-p 127.0.0.1:4321:4321`. Comprueba `GET /`, que devuelve HTTP 200 y `Hello World!`, con `Invoke-WebRequest http://127.0.0.1:3000/` en PowerShell o `curl --fail http://127.0.0.1:3000/` en shell. Docker comprueba también el endpoint HTTP mediante HEALTHCHECK. Si las migraciones demoran, configura un período de gracia suficiente para que el orquestador permita terminar el arranque.

### Migraciones y concurrencia

Cada arranque valida `DATABASE_URL`, ejecuta `prisma migrate deploy` en primer plano y espera a que termine con éxito. Solo después se inicia Node como PID 1 para gestionar las señales de cierre de NestJS y Prisma. Un error de configuración o de migración produce una salida no exitosa sin iniciar el servidor HTTP. Las migraciones aplicadas se conservan y únicamente se aplican las pendientes al volver a arrancar la misma revisión.

Provisiona PostgreSQL antes de arrancar la imagen, con una conexión directa compatible con el bloqueo consultivo de Prisma. La cuenta de `DATABASE_URL` requiere CONNECT y los permisos efectivos USAGE, CREATE y modificación de objetos en el esquema de destino, incluida la tabla `_prisma_migrations`. Los objetos que una migración modifique deben pertenecer a la cuenta o a un rol cuyos permisos pueda asumir. No necesita ser superusuario. Si el proveedor ofrece un pooler incompatible con los bloqueos consultivos, configura la conexión directa tanto para la API como para migrar.

Prisma coordina arranques concurrentes de la misma revisión mediante su bloqueo consultivo. Si una ejecución excede el tiempo de adquisición del bloqueo, la instancia correspondiente termina con error. El supervisor puede realizar un reintento tras un intervalo; cuando exista una migración fallida, revisa `migrate status` y los logs, corrige el problema y resuelve expresamente su estado con el procedimiento de Prisma antes de reintentar. No borres el historial ni reinicies la base para resolverlo. Coordina la compatibilidad del esquema cuando convivan réplicas de distintas revisiones.

La misma imagen permite desplegar las migraciones anticipadamente o diagnosticar su historial. Usa el mismo entorno privado de ejecución y, si corresponde, añade `--network` con la red PostgreSQL:

```bash
docker run --rm --env DATABASE_URL --workdir /workspace/packages/database --entrypoint node flaming-darkness-bot:local node_modules/prisma/build/index.js migrate deploy --config prisma.config.ts
docker run --rm --env DATABASE_URL --workdir /workspace/packages/database --entrypoint node flaming-darkness-bot:local node_modules/prisma/build/index.js migrate status --config prisma.config.ts
```

El servidor vuelve a llamar a `migrate deploy` al iniciarse incluso si se migró anticipadamente. Si trabajas desde un checkout de esa revisión, puedes utilizar igualmente `pnpm --filter @flaming-darkness/database prisma:migrate:deploy` y `pnpm --filter @flaming-darkness/database prisma:migrate:status`.

### Importadores y verificaciones

La importación del catálogo se ejecuta explícitamente desde el host una vez migrado PostgreSQL, con `DATABASE_URL` accesible al host y siguiendo [game-data-importer](../../tools/game-data-importer/README.md). Para la importación inicial se puede usar su revisión documentada:

```bash
pnpm build
pnpm --filter @flaming-darkness/game-data-importer start import --revision d277a5cf8a76535f1dccadbf35b36350ae2665aa
node tools/game-data-importer/dist/index.js export-assets > catalog-assets.json
```

La herramienta [asset-importer](../../tools/asset-importer/README.md) recibe el manifiesto y las credenciales S3 de un bucket preparado. Ejecuta `pnpm --filter @flaming-darkness/asset-importer cargo:run import --manifest <ruta-absoluta>` desde el host, según sus ejemplos de PowerShell y shell. El arranque del contenedor no invoca ninguno de los importadores.

Desde la raíz, ejecuta las comprobaciones del empaquetado:

```bash
pnpm bot:docker:check
pnpm bot:docker:smoke
```

La comprobación estática no contacta con el daemon. La prueba real necesita Docker Linux operativo y acceso a los registros de imágenes y dependencias, crea PostgreSQL 17 descartable en una red privada con credenciales sintéticas y publica la API solo en loopback. Comprueba migración previa al primer HTTP, fallos sin API, salud, puerto configurable, idempotencia, concurrencia, migración manual y resolución real de Prisma. Elimina exclusivamente los recursos temporales que crea. Las verificaciones ordinarias no requieren daemon ni servicios externos.

## Compile and run the project

```bash
# development
$ pnpm run start

# watch mode
$ pnpm run start:dev

# production mode
$ pnpm run start:prod
```

## Run tests

```bash
# unit tests
$ pnpm run test

# e2e tests
$ pnpm run test:e2e

# test coverage
$ pnpm run test:cov
```

### Integración real con PostgreSQL

Las suites unitarias y E2E habituales usan dobles de prueba y funcionan sin PostgreSQL. La suite independiente requiere una base local descartable dedicada, en un puerto separado. Desde la raíz, inicia PostgreSQL 17 con el perfil optativo de Compose:

```bash
docker compose --profile test up -d --wait postgres-test
docker compose exec -T postgres-test pg_isready -h postgres-test -U prisma_test -d flaming_darkness_test
```

Tras comprobar que el servidor acepta conexiones, asigna la URL explícitamente. En PowerShell (Windows):

```powershell
$env:TEST_DATABASE_URL = 'postgresql://prisma_test:prisma_test@127.0.0.1:55432/flaming_darkness_test'
pnpm --filter bot test:integration
Remove-Item Env:TEST_DATABASE_URL
```

En shell:

```bash
TEST_DATABASE_URL='postgresql://prisma_test:prisma_test@127.0.0.1:55432/flaming_darkness_test' pnpm --filter bot test:integration
```

La suite comprueba la conexión del backend compilado, el ciclo de una migración temporal y la aplicación de la migración versionada del catálogo de Albion desde un esquema vacío. Comprueba sus relaciones, nombres en varios idiomas, restricciones y retirada de objetos. Utiliza esquemas exclusivos que elimina al finalizar. Rechaza destinos externos, otras bases y parámetros de conexión adicionales, y exige `TEST_DATABASE_URL` en el entorno del proceso. Si ejecutas también la integración del importador, hazlo de forma secuencial. Finaliza el servidor dedicado con `docker compose stop postgres-test` y `docker compose rm -f postgres-test`, sin tocar los datos de desarrollo.

## Deployment

When you're ready to deploy your NestJS application to production, there are some key steps you can take to ensure it runs as efficiently as possible. Check out the [deployment documentation](https://docs.nestjs.com/deployment) for more information.

If you are looking for a cloud-based platform to deploy your NestJS application, check out [Mau](https://mau.nestjs.com), our official platform for deploying NestJS applications on AWS. Mau makes deployment straightforward and fast, requiring just a few simple steps:

```bash
$ pnpm install -g @nestjs/mau
$ mau deploy
```

With Mau, you can deploy your application in just a few clicks, allowing you to focus on building features rather than managing infrastructure.

## Observability

In production applications, observability is essential for understanding how your system behaves, detecting issues early, and maintaining reliable performance.

[NestJS Observe](https://observe.nestjs.com) automatically instruments your NestJS application, giving you deep visibility into your system with minimal setup:

- **Distributed tracing:** Follow requests across services and understand how they flow through your system.
- **Waterfall analysis:** Visualize request execution and identify slow operations, bottlenecks, and unexpected delays.
- **Performance analysis:** Analyze application performance in real time and quickly pinpoint areas that need optimization.
- **Metrics:** Track key application and infrastructure metrics to understand system health and performance trends.
- **Logging:** Centralize and correlate logs with traces and other telemetry to make debugging easier.
- **Error tracking:** Detect errors quickly and investigate their root causes with the surrounding context.
- **SLA monitoring:** Track service-level objectives and identify when your application is approaching or exceeding defined thresholds.
- **Alarms and alerts:** Set up alerts for critical errors, performance degradation, SLA violations, and other anomalies so your team can react quickly.

To add it to this project, run this and approve the code it prints at [observe.nestjs.com/link](https://observe.nestjs.com/link) - signing up for free if you have no account:

```bash
$ npx @nestjs/observe link
```

It installs `@nestjs/observe`, wires it into `AppModule` and `main.ts`, and writes the app key and secret into `.env`, which every `nest start` script (`start`, `start:dev`, `start:debug`) then loads. In production, set `OBSERVE_APP_KEY` and `OBSERVE_APP_SECRET` in the environment instead.

Or do it by hand:

```bash
$ pnpm install @nestjs/observe
```

Then follow the [setup guide](https://docs.nestjs.com/observability/sdk) - it takes a single import and an app key.

The free plan needs no payment details and covers 300,000 events a month. You can also browse the [live demo](https://www.observe-demo.nestjs.com/dashboard) first - the whole dashboard over a busy service's data, with nothing to install.

## Resources

Check out a few resources that may come in handy when working with NestJS:

- Visit the [NestJS Documentation](https://docs.nestjs.com) to learn more about the framework.
- For questions and support, please visit our [Discord channel](https://discord.gg/G7Qnnhy).
- To dive deeper and get more hands-on experience, check out our official video [courses](https://courses.nestjs.com/).
- Deploy your application to AWS with the help of [NestJS Mau](https://mau.nestjs.com) in just a few clicks.
- Auto-instrument your application with [NestJS Observe](https://observe.nestjs.com). Distributed tracing, metrics, and logging made easy. Error tracking and performance monitoring for your NestJS applications.
- Visualize your application graph and interact with the NestJS application in real-time using [NestJS Devtools](https://devtools.nestjs.com).
- Need help with your project (part-time to full-time)? Check out our official [enterprise support](https://enterprise.nestjs.com).
- To stay in the loop and get updates, follow us on [X](https://x.com/nestframework) and [LinkedIn](https://linkedin.com/company/nestjs).
- Looking for a job, or have a job to offer? Check out our official [Jobs board](https://jobs.nestjs.com).

## Support

Nest is an MIT-licensed open source project. It can grow thanks to the sponsors and support by the amazing backers. If you'd like to join them, please [read more here](https://docs.nestjs.com/support).

## Stay in touch

- Author - [Kamil Myśliwiec](https://twitter.com/kammysliwiec)
- Website - [https://nestjs.com](https://nestjs.com/)
- Twitter - [@nestframework](https://twitter.com/nestframework)

## License

Nest is [MIT licensed](https://github.com/nestjs/nest/blob/master/LICENSE).
