# Revisión — feature discord-bot-foundation

**Veredicto:** APPROVED

La revisión independiente de la implementación aprobada verifica la integración real con dobles de Discord, el modo simulado, la preservación de HTTP y PostgreSQL y el arranque en Docker. En la primera revisión se solicitó un cambio por divulgación del token en el diagnóstico de fallo de registro de comandos (R17). La corrección y sus dos nuevas regresiones están comprobadas en la segunda revisión, con los veinte requisitos y todos los comandos obligatorios conformes. El fallo original y su resolución se conservan al final del informe.

## Trazabilidad de requisitos ↔ pruebas

- R1: [x] `apps/bot/test/discord.e2e-spec.ts` → `R1 R3 logs in through the real Necord module and starts HTTP`: una llamada a login con el token configurado y HTTP 200.
- R2: [x] `apps/bot/test/discord.e2e-spec.ts` → `R2 destroys the Discord client on Nest shutdown`: una llamada a destroy tras el cierre.
- R3: [x] `apps/bot/test/app.e2e-spec.ts` → `R3 GET / works with isolated persistence` y `apps/bot/test/discord.e2e-spec.ts` → `R3 preserves GET / in mock mode`: contrato exacto HTTP 200 y Hello World!; también comprobado en el modo real.
- R4: [x] `apps/bot/src/discord/discord.config.spec.ts` → `R4 R5 resolves guild ID and bot token from the provided environment`: valor exacto del ID y conservación de precisión hasta el máximo unsigned.
- R5: [x] `apps/bot/src/discord/discord.config.spec.ts` → `R4 R5 resolves guild ID and bot token from the provided environment`: resolución del token exacto, modo real predeterminado y explícito.
- R6: [x] `apps/bot/src/discord/discord.config.spec.ts` → `R6 rejects invalid guild ID %s`: diez valores inválidos rechazados, incluyendo ausencia y desbordamiento de 64 bits. `bootstrap` valida antes de crear NestJS.
- R7: [x] `apps/bot/src/discord/discord.config.spec.ts` → `R7 requires a valid real-mode token (%s)`: rechazo de ausencia, vacío y espacios antes de crear el cliente.
- R8: [x] `apps/bot/src/discord/discord.config.spec.ts` → `R8 rejects unsupported integration mode %s`: tres valores inválidos rechazados.
- R9: [x] `apps/bot/test/discord.e2e-spec.ts` → `R9 registers ping only in the authorized guild`: intercepta el registro real de Necord en un `clientReady` emitido durante login, comprueba los argumentos exactos y descarta el registro global.
- R10: [x] `apps/bot/src/discord/discord-interaction.service.spec.ts` → `R10 R12 delegates allowed ping and replies privately` y `apps/bot/test/discord.e2e-spec.ts` → `R10 delegates allowed ping and replies privately`: respuesta derivada del servicio inyectado y flag privado reales.
- R11: [x] `apps/bot/src/discord/discord-interaction.service.spec.ts` y `apps/bot/test/discord.e2e-spec.ts` → `R11 denies foreign and direct-message interactions before delegation (%s)`: respuesta negativa y ninguna llamada al servicio de diagnóstico.
- R12: [x] `apps/bot/test/discord.e2e-spec.ts` → `R12 R13 runs the mock flow without a Discord client or token`: autorizaciones y denegaciones HTTP con llamadas exactas al dispatcher compartido.
- R13: [x] `apps/bot/test/discord.e2e-spec.ts` → `R12 R13 runs the mock flow without a Discord client or token`: sin proveedor `Client`, sin login y sin peticiones REST.
- R14: [x] `apps/bot/src/discord/discord.config.spec.ts` → `R14 rejects mock outside development and test (%s)`, `apps/bot/test/discord.e2e-spec.ts` → `R14 rejects mock outside development and test before starting HTTP` y smoke Docker → `discord-bot-foundation R13, R14: mock starts without token only outside production`: rechazo antes de HTTP y fallo real del contenedor con `NODE_ENV=production`.
- R15: [x] `apps/bot/test/discord.e2e-spec.ts` → `R15 does not expose the mock route in real mode`: HTTP 404.
- R16: [x] `apps/bot/test/discord.e2e-spec.ts` → `R16 R17 aborts bootstrap if Discord login fails without exposing its token`: código 1, limpieza Discord/PostgreSQL y listener HTTP sin invocaciones.
- R17: [x] `apps/bot/src/discord/discord.config.spec.ts` → `R17 omits token contents from configuration errors`; `apps/bot/test/discord.e2e-spec.ts` → `R16 R17 aborts bootstrap if Discord login fails without exposing its token` y `R17 redacts the token from Necord command registration diagnostics and stack`; `apps/bot/src/discord/discord-logger.spec.ts` → `R17 redacts literal tokens from formatted messages and preserves diagnostics`. La regresión reproduce la vía real de Necord con mensaje y stack que contienen un centinela sintético, comprueba el intento de registro exclusivo del servidor, el evento de error, HTTP 200 y cierre de ambos clientes; el centinela no aparece en ninguna salida. El unitario comprueba redacción literal de apariciones repetidas y valores con metacaracteres en mensajes normales, estructurados y trazas. Los tests Docker verifican que el token no se incorpora al contexto ni la imagen.
- R18: [x] `apps/bot/test/discord-configuration.spec.ts` → `R18 documents safe configuration` y `tools/dev/backend-docker-config.test.mjs`: plantilla sin token, modos, variables y ejemplos documentados.
- R19: [x] `apps/bot/test/prisma-workspace.spec.ts` → `R19 forwards Discord variables and DATABASE_URL only to bot development`: plan Turbo strict con transferencia exclusiva al bot y variables privadas fuera de las claves globales.
- R20: [x] `apps/bot/test/discord.e2e-spec.ts` → `R20 rejects malformed mock interaction %j`: seis entradas inválidas obtienen HTTP 400 sin invocar el dispatcher.

## Tareas completadas

- T1: [x]
- T2: [x]
- T3: [x]
- T4: [x]
- T5: [x]
- T6: [x]
- T7: [x]
- T8: [x]

Las ocho tareas están marcadas en `specs/discord-bot-foundation/tasks.md` e identificadas en el informe de implementación. Se repitieron todas las verificaciones tras solucionar R17 y se ampliaron las regresiones unitarias y E2E.

## Verificación ejecutada independientemente tras la corrección

| Comando | Resultado |
| --- | --- |
| `pnpm lint` | PASS, 9/9 tareas, cero errores y cero advertencias. |
| `pnpm --filter bot exec tsc --noEmit` | PASS. |
| `pnpm --filter web exec tsc -b` | PASS. |
| `pnpm test --force` | PASS, 112 pruebas unitarias, sin caché de pruebas: bot 62, web 15, database 13, albion-sdk 14, image-renderer 2, importador 6. |
| `pnpm --filter bot test:e2e` | PASS, 19/19. |
| `pnpm build` | PASS, 7/7 tareas. |
| `pnpm bot:docker:check` | PASS, 8/8. |
| `pnpm bot:docker:smoke` | PASS, 14/14, 161 s, Docker real. |
| `pnpm --filter bot test:integration` | PASS, 17/17, PostgreSQL local descartable. |
| `git diff --check` | PASS. |
| Prueba dirigida de fallo de registro durante el arranque con credencial sintética sobre el backend compilado | PASS, `registrationErrorLeakedSyntheticToken: false`, `unhandled: false`, mensaje y stack redactados. |

El acceso a Docker dentro del sandbox produjo `permission denied` en el named pipe del daemon durante la primera revisión. Las dos ejecuciones Docker reales se realizaron con autorización, sin sustituir sus comprobaciones. En ambas revisiones se verificó la integración PostgreSQL adicional contra el perfil `postgres-test` con su URL de prueba explícita y se retiró exclusivamente la instancia descartable al terminar (`docker compose stop postgres-test`, `docker compose rm -f postgres-test`). Se confirmó que no quedaba dicho contenedor.

## Checkpoints

- C1: [x] Archivos del harness, documentación y plataformas configuradas conservados. Lint sin incidencias.
- C2: [x] Una única feature `in_progress`, estado y progreso coherentes, suites ordinarias y específicas verdes.
- C3: [x] Módulos y adaptadores respetan los límites y los contratos establecidos. El logger protege el token en el diagnóstico de errores de registro y conserva mensajes, trazas y manejo de errores. Sin reglas de lint deshabilitadas, dependencias nuevas, código muerto, TODOs ni ciclos introducidos.
- C4: [x] Todos los comandos ordinarios y específicos pasan; las regresiones del diagnóstico de R17 y la comprobación dirigida del backend compilado pasan tras la corrección.
- C5: [x] Árbol de trabajo limitado a la feature, sin artefactos temporales sospechosos, historial de sesión anterior registrado. El cierre y la PR permanecen pendientes de aceptación humana.
- C6: [x] Todas las features activas/cerradas disponen de los tres archivos de spec; se comprobaron los requisitos EARS y las ocho tareas completadas de la feature activa. R1–R20 cuentan con pruebas concretas, incluida la regresión de registro para R17.

## Historial del hallazgo resuelto de R17

Primera revisión: `CHANGES_REQUESTED`. Los comandos ordinarios, 111 unitarios sin caché, 18 E2E, Docker estático 8/8, smoke real 14/14 (246 s) y PostgreSQL 17/17 pasaron. La prueba dirigida detectó la divulgación descrita a continuación.

1. `apps/bot/src/bootstrap.ts:12`, `apps/bot/src/discord/discord.module.ts:30`, `apps/bot/src/discord/discord.interactions.ts:43–45`: proteger los mensajes y trazas de error originados por el registro de comandos de Necord durante el arranque. En Necord 7.1.1, `node_modules/necord/dist/commands/commands.service.js:56–58`, `registerCommandsInGuild` escribe el objeto de error y su stack antes de relanzarlo. El handler `@On('error')` imprime un mensaje genérico, pero se ejecuta después de que ya se ha escrito el error original. El diseño exige diagnósticos de registro sin credenciales (`specs/discord-bot-foundation/design.md:55`), de acuerdo con R17.

   Reproducción realizada sobre `apps/bot/dist/bootstrap.js`: aislar PostgreSQL con dobles de sus hooks, sustituir `Client.prototype.login` para asignar una aplicación controlada y emitir `clientReady` durante login, y hacer que `application.commands.set` rechace con un `Error` que incluya el token sintético configurado. Capturar stdout y stderr desde antes de `bootstrap`. Esta prueba utilizó un token exclusivamente sintético y ningún contacto con Discord. El resultado fue `registrationErrorLeakedSyntheticToken: true`: el log de `CommandsService` y el stack reprodujeron el centinela. Posteriormente el error genérico de `DiscordInteractions` no evitó la divulgación. La aplicación inició HTTP y el error fue tratado por el evento `error` sin rechazo de promesa sin atender.

   Se solicitó que el flujo produjera un diagnóstico comprensible sin incluir el token ni en el mensaje ni en la traza, conservando el registro exclusivo en el servidor autorizado, la política de arranque y el manejo de errores; también una regresión R17 en `apps/bot/test/discord.e2e-spec.ts` que comprobara el intento de registro, el diagnóstico de fallo sin el centinela tanto en stdout como en stderr y el manejo completo del error, además de conservar la regresión existente del fallo de login.

Segunda revisión: `APPROVED`. `apps/bot/src/discord/discord-logger.ts` especializa `ConsoleLogger`; `apps/bot/src/bootstrap.ts` instala el logger sanitizado al crear NestJS en modo real. El token es un campo privado y se sustituye literalmente antes de emitir los mensajes renderizados y la traza independiente. Se inspeccionaron los hooks de Necord y se confirmó que ambos diagnósticos pasan por ese logger. El modo simulado utiliza `ConsoleLogger` sin token. La misma prueba dirigida de la primera revisión, repetida sin contacto con Discord sobre `dist/bootstrap.js`, produjo `registrationErrorLeakedSyntheticToken: false` y `unhandled: false`; la salida conservó el contexto del error de Necord, el mensaje, la traza (con `[REDACTED]`) y el diagnóstico genérico de `DiscordInteractions`. El E2E nuevo verifica el comportamiento observable del mecanismo real de registro, preserva el servidor exclusivo, HTTP y el cierre. La prueba unitaria nueva verifica la redacción de varias apariciones y en mensajes estructurados. No quedan cambios requeridos. Pendiente de aceptación humana y cierre Git según SDD.
