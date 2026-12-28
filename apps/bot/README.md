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

Al ejecutar `pnpm dev` desde la raíz, Turborepo entrega `DATABASE_URL` del entorno al backend de desarrollo de forma exclusiva.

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

El despliegue no requiere base sombra. Cuando existan migraciones de dominio, el segundo comando comprueba el historial de migraciones. El backend no realiza migraciones durante su arranque.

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
