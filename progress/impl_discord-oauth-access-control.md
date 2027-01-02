# Implementación de discord-oauth-access-control

## Alcance implementado

- Módulo `apps/bot/src/auth/` con configuración, autorización por ID de rol actual, adaptadores Discord real y mock, OAuth con PKCE y state de navegador, persistencia de sesiones, rotación y revocación, protección de origen, cookies y API de permisos.
- Contratos HTTP exportados desde `packages/contracts/src/auth.ts` y consumidos por el backend. Se incorpora el enlace del workspace y la preparación del build.
- Migración aditiva `packages/database/prisma/migrations/20261231000000_discord_oauth_access_control/migration.sql` y modelos Prisma de OAuthTransaction, AuthSession, AuthRefreshToken y GuildPermissionConfiguration.
- Pruebas unitarias en `apps/bot/src/auth/`, E2E en `apps/bot/test/auth.e2e-spec.ts`, repositorio doble de pruebas, integración real en `apps/bot/test/auth.integration.ts` y adaptación de fixtures existentes.
- Dockerfile y comprobaciones de Docker, configuración privada, ejemplos de entorno y Turbo. Documentación del backend, infraestructura, flujo OAuth web y deployment de mismo origen. La interfaz React y la definición de capacidades delegables corresponden a las futuras features aprobadas.

## Trazabilidad de requisitos

Los nombres a continuación corresponden a pruebas concretas incorporadas o ampliadas.

| Requisito | Archivo y prueba |
|---|---|
| R1 | `apps/bot/src/auth/auth.config.spec.ts`, «validates mandatory admin and local origin»; `apps/bot/test/discord.e2e-spec.ts`, «refuses invalid OAuth startup configuration before HTTP or a Discord connection». |
| R2 | `apps/bot/src/auth/auth.config.spec.ts`, «refuses insecure origins, invalid URLs, missing client and production mocks»; prueba de arranque anterior. |
| R3 | `apps/bot/src/auth/discord-auth.gateway.spec.ts`, «authorizes with only identify and PKCE, exchanges code with confidential authentication». |
| R4 | `apps/bot/test/auth.e2e-spec.ts`, «rejects missing, mismatched, expired, reused and duplicated states before contacting Discord»; `apps/bot/src/auth/oauth.service.spec.ts`, «rejects duplicate and foreign issuer, ignores mock profile, accepts issuer and exchanges once»; `apps/bot/test/auth.integration.ts`, «consumes an OAuth transaction once, verifies nonce and expiry, and persists state and nonce hashes». |
| R5 | `apps/bot/src/auth/discord-auth.gateway.spec.ts`, «authorizes with only identify and PKCE, exchanges code with confidential authentication». |
| R6 | `apps/bot/test/auth.e2e-spec.ts`, «links state to browser and issues scoped cookies with no provider data» y «verifies fresh role and membership, distinguishes transient outage and revokes on guild departure». |
| R7 | `apps/bot/test/auth.e2e-spec.ts`, «mock profile outsider returns safe error GUILD_MEMBERSHIP_REQUIRED without creating a session». |
| R8 | `apps/bot/src/auth/discord-auth.gateway.spec.ts`, «distinguishes absent members from invalid roles, identity, network and Discord errors»; `apps/bot/test/auth.e2e-spec.ts`, casos parametrizados denied, unavailable e invalid-response. |
| R9 | `apps/bot/src/auth/auth-token.spec.ts`, «issues independent opaque tokens, hashes and exact session limits»; `apps/bot/test/auth.integration.ts`, «persists hashes, invalidates the old access token and atomically revokes on concurrent refresh reuse». |
| R10 | Misma prueba unitaria de emisión y prueba de integración de expiración/rotación R9, además de «races refresh and logout without resurrecting sessions, and expires at the absolute limit». |
| R11 | `apps/bot/test/auth.integration.ts`, «consumes an OAuth transaction once, verifies nonce and expiry, and persists state and nonce hashes» y «persists hashes, invalidates the old access token and atomically revokes on concurrent refresh reuse». |
| R12 | `apps/bot/test/auth.e2e-spec.ts`, «links state to browser and issues scoped cookies with no provider data» y «keeps callback, cookies and no-cache headers through a same-origin HTTP proxy». |
| R13 | `apps/bot/test/auth.e2e-spec.ts`, «rotates and revokes sessions, preserving absolute expiry and rejecting CSRF»; `apps/bot/test/auth.integration.ts`, «persists hashes, invalidates the old access token and atomically revokes on concurrent refresh reuse». |
| R14 | Mismas pruebas de rotación y reutilización R13. |
| R15 | `apps/bot/test/auth.e2e-spec.ts`, «rotates and revokes sessions, preserving absolute expiry and rejecting CSRF» y «verifies fresh role and membership, distinguishes transient outage and revokes on guild departure». |
| R16 | `apps/bot/test/auth.e2e-spec.ts`, «links state to browser and issues scoped cookies with no provider data». |
| R17 | `apps/bot/test/auth.integration.ts`, «races refresh and logout without resurrecting sessions, and expires at the absolute limit»; `apps/bot/test/auth.e2e-spec.ts`, «revokes previous session only after successful replacement and handles persistence faults without leaking data». |
| R18 | `apps/bot/test/auth.e2e-spec.ts`, «rotates and revokes sessions, preserving absolute expiry and rejecting CSRF». |
| R19 | `apps/bot/test/auth.e2e-spec.ts`, «verifies fresh role and membership, distinguishes transient outage and revokes on guild departure». |
| R20 | `apps/bot/src/auth/oauth.service.spec.ts`, «grants administration only for the configured guild role ID»; `apps/bot/test/auth.e2e-spec.ts`, prueba de rol y pertenencia actual R19. |
| R21 | `apps/bot/test/auth.e2e-spec.ts`, «verifies fresh role and membership, distinguishes transient outage and revokes on guild departure» y «serves defaults, validates role and revisions atomically, and filters obsolete grants». |
| R22 | `apps/bot/test/auth.e2e-spec.ts`, «rotates and revokes sessions, preserving absolute expiry and rejecting CSRF». |
| R23 | `apps/bot/test/auth.e2e-spec.ts`, prueba de rol y pertenencia actual R19; `apps/bot/src/auth/discord-auth.gateway.spec.ts`, prueba de errores R8. |
| R24 | `apps/bot/test/auth.e2e-spec.ts`, «serves defaults, validates role and revisions atomically, and filters obsolete grants». |
| R25 | Misma prueba R24, y `apps/bot/src/auth/discord-auth.gateway.spec.ts`, prueba de consulta de roles y errores R8. |
| R26 | `apps/bot/test/auth.integration.ts`, «persists permission policy, handles initial creation and revision races without overwriting»; prueba E2E R24. |
| R27 | `apps/bot/test/auth.e2e-spec.ts`, misma prueba R24 (entradas inválidas y política inalterada). |
| R28 | `apps/bot/test/auth.integration.ts`, prueba R26 de conflictos de revisión inicial y actualización concurrente. |
| R29 | `apps/bot/test/auth.e2e-spec.ts`, pruebas de los perfiles admin, member, outsider, denied, unavailable e invalid-response con red real deshabilitada; `apps/bot/src/auth/oauth.service.spec.ts`, prueba de issuer real y perfil mock ignorado. |
| R30 | `apps/bot/src/auth/auth.config.spec.ts`, prueba de orígenes y producción R2; `apps/bot/test/discord.e2e-spec.ts`, prueba de arranque inválido R1. |
| R31 | `apps/bot/test/discord-configuration.spec.ts`, «document private settings and same-origin OAuth»; `apps/bot/test/prisma-workspace.spec.ts`, «forward private configuration only to bot development»; `apps/bot/test/auth.e2e-spec.ts`, prueba de proxy R12. |
| R32 | `apps/bot/src/discord/discord-logger.spec.ts`, «redacts literal Discord bot and OAuth secrets from messages and diagnostics»; `apps/bot/test/auth.e2e-spec.ts`, pruebas R12 y R17 de ausencia de filtraciones; `tools/dev/backend-docker-config.test.mjs`, comprobación del empaquetado. |
| R33 | `apps/bot/test/auth.integration.ts`, «upgrades a previously migrated guild and Albion catalog, preserving existing identities and compositions»; `tools/game-data-importer/test/catalog.integration.ts`, prueba de actualización de catálogo ya importado a la migración del gremio y autenticación. |
| R34 | `apps/bot/test/discord.e2e-spec.ts`, suite de Discord real/mock y prueba de arranque inválido; `apps/bot/test/app.e2e-spec.ts`, «GET / works with isolated persistence»; `tools/dev/backend-docker-smoke.test.mjs`, «mandatory admin role and protected auth routes in runtime». |

## Verificaciones ejecutadas

El 1 de enero de 2027 se recuperó Docker Desktop con `docker desktop start`, se verificó la disponibilidad de `postgres-test` y se ejecutaron las dos suites de integración de forma secuencial. Todas las verificaciones finales del árbol actual finalizaron con código 0. El smoke Docker ejecutado con entorno autorizado construyó la imagen y completó las 15 comprobaciones sin fallos, incluidos secretos, empaquetado de contratos y JSON, migraciones, arranque sin token en modo mock, protección de rutas HTTP y concurrencia del contenedor.

En la primera ejecución de integración PostgreSQL los hooks existentes de 10 segundos expiraron debido a la contención durante la ejecución simultánea del smoke Docker y las migraciones Prisma. Se registra esta incidencia en `progress/current.md`; se amplía justificadamente el timeout de hooks a 120 segundos coherente con la configuración de integración y se serializan sus archivos para evitar contención del advisory lock. No se modifica la lógica de pruebas ni la cobertura.

La segunda integración se interrumpió por pérdida del daemon Docker Desktop: `docker compose --profile test ps` confirmó que el pipe `dockerDesktopLinuxEngine` no existía y PostgreSQL devolvía `ECONNREFUSED 127.0.0.1:55432`. Se informa al líder para recuperar el entorno y reanudar las verificaciones.

| Comando | Resultado |
| --- | --- |
| `pnpm lint` | 10/10 tareas Turbo, 0 errores y 0 avisos |
| `pnpm --filter bot exec tsc --noEmit` | Correcto, sin diagnósticos |
| `pnpm --filter web exec tsc -b` | Correcto, sin diagnósticos |
| `pnpm test --concurrency=1` | 9/9 tareas Turbo, 121 pruebas correctas (bot 71, web 15, SDK 14, database 13, importador 6, renderer 2). Se serializó la ejecución para evitar la saturación observada. |
| `pnpm --filter bot test:e2e` | 3 archivos, 31 pruebas correctas (22,16 s) |
| `pnpm build` | 7/7 tareas Turbo, build correcto (21,628 s) |
| `pnpm --filter bot test:integration` | 3 archivos, 22 pruebas correctas (77,66 s), PostgreSQL local real descartable |
| `pnpm --filter @flaming-darkness/game-data-importer test:integration` | 1 archivo, 14 pruebas correctas (121,66 s), mismo PostgreSQL local, ejecución posterior al bot |
| `pnpm bot:docker:check` | 9/9 pruebas correctas |
| `pnpm bot:docker:smoke` | Repetición posterior a los últimos cambios de runtime, 15/15 verificaciones correctas (221,71 s) |
| `git diff --check` | Sin errores de espacios |

El contenedor PostgreSQL descartable se detuvo y retiró al completar las integraciones con `docker compose stop postgres-test` y `docker compose rm -f postgres-test`. Se conservaron los volúmenes de desarrollo. Las tareas T1–T10 están completas. Queda pendiente el veredicto independiente del reviewer y la aceptación del usuario.
