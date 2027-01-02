# Implementación — Integración base del bot con Discord y el gremio

- **Feature:** `discord-bot-foundation`
- **Estado SDD:** `in_progress`
- **Aprobación de spec:** recibida y registrada por leader.

## Alcance implementado

- Configuración validada y tipada de Discord, modo real predeterminado y modo mock únicamente en desarrollo o pruebas. El identificador se preserva como cadena decimal de 64 bits positivos y el token no se incluye en errores de configuración.
- Composición dinámica de modules NestJS y Necord con intents mínimos, ciclo de vida de login y cierre, registro de `/ping` exclusivo en el servidor autorizado, delimitación previa a la delegación y respuesta privada.
- Controlador simulado con contrato de diagnóstico HTTP, reutilización del dispatcher y sin instanciar un cliente Discord. Se conservó `GET /` en ambos modos.
- Transferencia privada del entorno en Turbo, documentación real y simulada, preservación de la integración PostgreSQL y adaptación de las comprobaciones del contenedor.

El E2E incluyó la emisión de `clientReady` desde el login. Detectó que Necord 7.1 ejecuta su ajuste de guilds de `development` después del login, por lo que se fijó también el guild del comando descubierto durante `onModuleInit`, antes de iniciar la conexión. Esta medida mantiene el diseño guild-only y evita una ventana de registro global. Se conserva `development: [guildId]` en la configuración de Necord.

## Archivos

| Operación | Ruta |
| --- | --- |
| Crear | `apps/bot/src/bootstrap.ts` |
| Crear | `apps/bot/src/discord/discord.config.ts`, `discord.module.ts`, `discord-interaction.service.ts`, `discord-diagnostics.service.ts`, `discord.interactions.ts`, `discord-mock.controller.ts` |
| Crear | `apps/bot/src/discord/discord.config.spec.ts`, `discord-interaction.service.spec.ts` |
| Crear tras revisión | `apps/bot/src/discord/discord-logger.ts`, `discord-logger.spec.ts` |
| Crear | `apps/bot/test/discord.e2e-spec.ts`, `discord-configuration.spec.ts` |
| Modificar | `apps/bot/src/app.module.ts`, `apps/bot/src/main.ts` |
| Modificar | `apps/bot/test/app.e2e-spec.ts`, `prisma-workspace.spec.ts`, `prisma.integration.ts` |
| Modificar | `turbo.json`, `apps/bot/.env.example`, `README.md`, `apps/bot/README.md`, `docs/verification.md` |
| Modificar | `tools/dev/backend-docker-config.test.mjs`, `tools/dev/backend-docker-smoke.test.mjs` |
| Modificar | `specs/discord-bot-foundation/tasks.md`, `progress/current.md` |

El helper de arranque permite ejecutar la aplicación real desde el E2E con dobles de red y persistencia. Se actualizó también el punto de creación de `AppModule` compilado en `prisma.integration.ts` para utilizar modo simulado, de acuerdo con el diseño.

## Trazabilidad

Los archivos de pruebas se citan relativos al repositorio, con el nombre del caso automatizado.

| Requisito | Archivo | Test y comprobación |
| --- | --- | --- |
| R1 | `apps/bot/test/discord.e2e-spec.ts` | `R1 R3 logs in through the real Necord module and starts HTTP` — login exacto con token configurado y GET real 200. |
| R2 | `apps/bot/test/discord.e2e-spec.ts` | `R2 destroys the Discord client on Nest shutdown` — una llamada al destroy durante cierre. |
| R3 | `apps/bot/test/app.e2e-spec.ts`, `apps/bot/test/discord.e2e-spec.ts` | `R3 GET / works with isolated persistence`, `R1 R3 logs in through the real Necord module and starts HTTP` y `R3 preserves GET / in mock mode` — HTTP 200 y Hello World! en ambos modos. |
| R4, R5 | `apps/bot/src/discord/discord.config.spec.ts` | `R4 R5 resolves guild ID and bot token from the provided environment` — igualdad de valores, límite unsigned y modo predeterminado. |
| R6 | `apps/bot/src/discord/discord.config.spec.ts` | `R6 rejects invalid guild ID %s` — diez casos de rechazo de IDs inválidos. |
| R7 | `apps/bot/src/discord/discord.config.spec.ts` | `R7 requires a valid real-mode token (%s)` — cinco casos de tokens ausentes, vacíos o con espacios. |
| R8 | `apps/bot/src/discord/discord.config.spec.ts` | `R8 rejects unsupported integration mode %s` — tres modos rechazados. |
| R9 | `apps/bot/test/discord.e2e-spec.ts` | `R9 registers ping only in the authorized guild` — registro exacto de ping en ese guild, sin registro global, con evento ready en el login. |
| R10 | `apps/bot/src/discord/discord-interaction.service.spec.ts`, `apps/bot/test/discord.e2e-spec.ts` | `R10 R12 delegates allowed ping and replies privately`, `R10 delegates allowed ping and replies privately` — delegación, respuesta derivada del servicio y flag privado. |
| R11 | `apps/bot/src/discord/discord-interaction.service.spec.ts`, `apps/bot/test/discord.e2e-spec.ts` | `R11 denies foreign and direct-message interactions before delegation (%s)` — servidor externo, null, undefined e inválido en servicio y rechazo en interacción real. |
| R12, R13 | `apps/bot/src/discord/discord.config.spec.ts`, `apps/bot/test/discord.e2e-spec.ts` | `R12 R13 R14 resolves token-free mock configuration in %s`, `R12 R13 runs the mock flow without a Discord client or token` — descarta token, DI sin cliente, cero solicitudes/login, HTTP autorizado y rechazado. |
| R14 | `apps/bot/src/discord/discord.config.spec.ts`, `apps/bot/test/discord.e2e-spec.ts`, `tools/dev/backend-docker-smoke.test.mjs` | `R14 rejects mock outside development and test (%s)`, `R14 rejects mock outside development and test before starting HTTP`, `discord-bot-foundation R13, R14: mock starts without token only outside production` — rechazo antes de HTTP y prueba en contenedor. |
| R15 | `apps/bot/test/discord.e2e-spec.ts` | `R15 does not expose the mock route in real mode` — HTTP 404. |
| R16 | `apps/bot/test/discord.e2e-spec.ts` | `R16 R17 aborts bootstrap if Discord login fails without exposing its token` — entrada main real, fallo con código 1, limpieza Discord y PostgreSQL e imposibilidad de escuchar HTTP. |
| R17 | `apps/bot/src/discord/discord.config.spec.ts`, `apps/bot/src/discord/discord-logger.spec.ts`, `apps/bot/test/discord.e2e-spec.ts`, `tools/dev/backend-docker-config.test.mjs`, `tools/dev/backend-docker-smoke.test.mjs` | `R17 omits token contents from configuration errors`, `R17 redacts literal tokens from formatted messages and preserves diagnostics`, `R16 R17 aborts bootstrap if Discord login fails without exposing its token`, `R17 redacts the token from Necord command registration diagnostics and stack`, `discord-bot-foundation R14, R17, R18: runtime defaults to production without a Discord token`, `R5: does not include synthetic secret files in build or runtime` — sin token en errores de configuración, mensajes estructurados, trazas de login o registro, stdout, stderr, imagen o contexto. |
| R18 | `apps/bot/test/discord-configuration.spec.ts`, `tools/dev/backend-docker-config.test.mjs` | `R18 documents safe configuration`, `discord-bot-foundation R14, R17, R18: runtime defaults to production without a Discord token` — plantilla sin token y documentación de ambos modos y Docker. |
| R19 | `apps/bot/test/prisma-workspace.spec.ts` | `R19 forwards Discord variables and DATABASE_URL only to bot development` — plan Turbo strict, variables exclusivas del backend y fuera de la cache global. |
| R20 | `apps/bot/test/discord.e2e-spec.ts` | `R20 rejects malformed mock interaction %j` — seis entradas inválidas con HTTP 400 y cero delegaciones. |

## Verificación

Todos los comandos de T8 finalizaron correctamente tras las correcciones y últimas modificaciones.

| Comando | Resultado |
| --- | --- |
| `pnpm lint` | 9/9 tareas, cero errores y cero advertencias. |
| `pnpm --filter bot exec tsc --noEmit` | Código de salida 0. |
| `pnpm --filter web exec tsc -b` | Código de salida 0. |
| `pnpm test` | 8/8 tareas, 111 pruebas unitarias (61 bot, 15 web, 13 database, 14 albion-sdk, 2 image-renderer, 6 game-data-importer). |
| `pnpm --filter bot test:e2e` | 18/18 pruebas en 2 archivos. |
| `pnpm build` | 7/7 tareas. |
| `pnpm bot:docker:check` | 8/8 pruebas. |
| `pnpm bot:docker:smoke` | 14/14 pruebas reales, duración 263 s; recursos de la suite retirados correctamente. |

También se ejecutó `pnpm --filter bot test:integration` con `TEST_DATABASE_URL` sintética del perfil dedicado `postgres-test`, para comprobar explícitamente la adaptación del punto de creación de `AppModule` compilado. Resultado 17/17 pruebas en 2 archivos. Se retiró exclusivamente la instancia descartable con `docker compose stop postgres-test` y `docker compose rm -f postgres-test`, sin eliminar volúmenes.

El primer intento de `pnpm bot:docker:smoke` falló por el daemon Linux detenido y el acceso al lockfile de buildx en el sandbox. Se comprobó el daemon fuera del sandbox, se inició Docker Desktop mediante la escalación autorizada y `docker info --format '{{.OSType}}'` confirmó Linux. Se reejecutó la suite real con el mismo comando, sin sustituir sus verificaciones.

T1–T8 están completadas y sus resultados documentados. La feature continúa en `in_progress`, pendiente de revisión independiente y aceptación humana.

## Ajuste tras revisión CHANGES_REQUESTED (R17)

La regresión `R17 redacts the token from Necord command registration diagnostics and stack` reproduce la divulgación apuntada por reviewer: el cliente real recibe el evento `clientReady` durante login y el registro en el guild autorizado rechaza con un error y una traza que contienen un centinela sintético. Se ejecutó la prueba contra la implementación previa y falló con `stderr.includes(token) === true`, confirmando el hallazgo.

Se instala `DiscordLogger`, una especialización de `ConsoleLogger`, como logger de NestJS desde `NestFactory.create` en modo real. El token solo se conserva en un campo privado. Se filtra el texto renderizado por el logger, incluidos los mensajes estructurados, y la traza independiente que escribe Nest; ambos se redaccionan antes de enviarse a stdout/stderr. Se preservan el contexto, niveles, contenido diagnóstico, registro exclusivo y el handler genérico de errores de Discord. El modo simulado utiliza el logger estándar sin token.

La regresión comprueba que el mecanismo real de registro recibe exactamente el comando y guild autorizados, llega el evento de error, se conservan el mensaje y una traza comprensibles, ninguna salida contiene el centinela, el HTTP sigue disponible según la política aprobada y el cierre libera los clientes. Pasó tras la corrección. La prueba unitaria de `DiscordLogger` verifica mensajes normales y estructurados, sustitución literal con metacaracteres, múltiples apariciones y trazas.

### Verificación posterior al ajuste

| Comando | Resultado |
| --- | --- |
| `pnpm lint` | 9/9 tareas, cero errores y cero advertencias. |
| `pnpm --filter bot exec tsc --noEmit` | Código de salida 0. |
| `pnpm --filter web exec tsc -b` | Código de salida 0. |
| `pnpm test --force` | 8/8 tareas, 112 pruebas unitarias, sin caché (62 bot, 15 web, 13 database, 14 albion-sdk, 2 image-renderer, 6 game-data-importer). |
| `pnpm --filter bot test:e2e` | 19/19 pruebas en 2 archivos, incluye nueva regresión R17. |
| `pnpm build` | 7/7 tareas. |
| `pnpm bot:docker:check` | 8/8 pruebas. |
| `pnpm bot:docker:smoke` | 14/14 pruebas reales, 264 s, con reconstrucción de imagen y limpieza correcta. |
| `git diff --check` | Código de salida 0. |

El ajuste R17 y su regresión están verificados. Las 8 tareas permanecen completadas y la feature conserva `in_progress`, a la espera de la segunda revisión.
