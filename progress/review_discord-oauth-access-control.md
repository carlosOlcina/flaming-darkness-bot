# Review — feature `discord-oauth-access-control`

**Verdict:** APPROVED

## Requisitos ↔ trazabilidad de pruebas

Se contrastaron los requisitos, el diseño aprobado, las implementaciones y las aserciones de las pruebas, además de la matriz de implementación.

- R1: [x] `apps/bot/src/auth/auth.config.spec.ts` — `validates mandatory admin and local origin`, comprueba ID obligatorio, límites e incompatibilidad con @everyone; `apps/bot/test/discord.e2e-spec.ts` — `refuses invalid OAuth startup configuration before HTTP or a Discord connection`.
- R2: [x] `apps/bot/src/auth/auth.config.spec.ts` — `refuses insecure origins, invalid URLs, missing client and production mocks`; la E2E de arranque verifica que no se invoca HTTP ni Discord con configuración inválida.
- R3: [x] `apps/bot/src/auth/discord-auth.gateway.spec.ts` — `authorizes with only identify and PKCE, exchanges code with confidential authentication`, comprueba URL, scope, tipo de respuesta y challenge S256.
- R4: [x] `apps/bot/test/auth.e2e-spec.ts` — `rejects missing, mismatched, expired, reused and duplicated states before contacting Discord`, comprueba ausencia de intercambio; `apps/bot/src/auth/oauth.service.spec.ts` comprueba emisor y unicidad de parámetros, y `apps/bot/test/auth.integration.ts` consumo atómico y expiración.
- R5: [x] `apps/bot/src/auth/discord-auth.gateway.spec.ts` — `authorizes with only identify and PKCE, exchanges code with confidential authentication`, valida POST, Basic, verifier y consulta autenticada de identidad.
- R6: [x] `apps/bot/test/auth.e2e-spec.ts` — `links state to browser and issues scoped cookies with no provider data` y `verifies fresh role and membership, distinguishes transient outage and revokes on guild departure`, comprueban sesiones para miembro y admin.
- R7: [x] `apps/bot/test/auth.e2e-spec.ts` — `mock profile outsider returns safe error GUILD_MEMBERSHIP_REQUIRED without creating a session`, comprueba ausencia de sesión y tokens.
- R8: [x] `apps/bot/src/auth/discord-auth.gateway.spec.ts` — `distinguishes absent members from invalid roles, identity, network and Discord errors`; `apps/bot/test/auth.e2e-spec.ts` — variantes denied, unavailable e invalid-response, comprueban códigos distintos sin sesión creada.
- R9: [x] `apps/bot/src/auth/auth-token.spec.ts` — `issues independent opaque tokens, hashes and exact session limits`, comprueba diferencia temporal exacta; `apps/bot/test/auth.integration.ts` — `persists hashes, invalidates the old access token and atomically revokes on concurrent refresh reuse`.
- R10: [x] `apps/bot/src/auth/auth-token.spec.ts` — `issues independent opaque tokens, hashes and exact session limits`; `apps/bot/test/auth.integration.ts` — `races refresh and logout without resurrecting sessions, and expires at the absolute limit`, verifica expiración de la sesión sin prórroga.
- R11: [x] `apps/bot/test/auth.integration.ts` — `persists hashes, invalidates the old access token and atomically revokes on concurrent refresh reuse`, consulta las huellas almacenadas en PostgreSQL y comprueba que no coinciden con los secretos.
- R12: [x] `apps/bot/test/auth.e2e-spec.ts` — `links state to browser and issues scoped cookies with no provider data` y `keeps callback, cookies and no-cache headers through a same-origin HTTP proxy`, verifican las cookies y sus atributos; `apps/bot/src/auth/auth.config.spec.ts` verifica HTTPS y excepción loopback.
- R13: [x] `apps/bot/test/auth.e2e-spec.ts` — `rotates and revokes sessions, preserving absolute expiry and rejecting CSRF`; `apps/bot/test/auth.integration.ts` — `persists hashes, invalidates the old access token and atomically revokes on concurrent refresh reuse`, comprueban ambos tokens, invalidación del anterior, caducidad y concurrencia.
- R14: [x] `apps/bot/test/auth.integration.ts` — `persists hashes, invalidates the old access token and atomically revokes on concurrent refresh reuse`, comprueba sesión revocada tras la carrera y rechazo de la nueva generación; E2E equivalente para reutilización secuencial.
- R15: [x] `apps/bot/test/auth.e2e-spec.ts` — `links state to browser and issues scoped cookies with no provider data`, `rotates and revokes sessions, preserving absolute expiry and rejecting CSRF` y `verifies fresh role and membership, distinguishes transient outage and revokes on guild departure`, comprueban 401 por ausente, inválido, expirado y revocado.
- R16: [x] `apps/bot/test/auth.e2e-spec.ts` — `links state to browser and issues scoped cookies with no provider data`, compara la respuesta completa de identidad y autorización.
- R17: [x] `apps/bot/test/auth.integration.ts` — `races refresh and logout without resurrecting sessions, and expires at the absolute limit`; `apps/bot/test/auth.e2e-spec.ts` — `rotates and revokes sessions, preserving absolute expiry and rejecting CSRF`, comprueban revocación persistente, idempotencia, rechazo de renovación y carrera.
- R18: [x] `apps/bot/test/auth.e2e-spec.ts` — `rotates and revokes sessions, preserving absolute expiry and rejecting CSRF`, verifica expiración de cookies de acceso y refresh con los paths correctos.
- R19: [x] `apps/bot/test/auth.e2e-spec.ts` — `verifies fresh role and membership, distinguishes transient outage and revokes on guild departure`, verifica 403 cuando la pertenencia se pierde y 401 posterior debido a revocación.
- R20: [x] `apps/bot/src/auth/oauth.service.spec.ts` — `grants administration only for the configured guild role ID`; E2E anterior verifica pérdida de privilegio después de cambiar roles.
- R21: [x] `apps/bot/test/auth.e2e-spec.ts` — `verifies fresh role and membership, distinguishes transient outage and revokes on guild departure` y `serves defaults, validates role and revisions atomically, and filters obsolete grants`, comprueban 403 de miembro para GET/PUT, y acceso admin.
- R22: [x] `apps/bot/test/auth.e2e-spec.ts` — `rotates and revokes sessions, preserving absolute expiry and rejecting CSRF`, verifica origen distinto, ausente y null sin consumir refresh ni revocar sesión. El guard común también precede las operaciones PUT de permisos.
- R23: [x] `apps/bot/test/auth.e2e-spec.ts` — `verifies fresh role and membership, distinguishes transient outage and revokes on guild departure`, verifica 503 y recuperación posterior; `apps/bot/src/auth/discord-auth.gateway.spec.ts` comprueba errores de red, roles inválidos y respuesta de Discord.
- R24: [x] `apps/bot/test/auth.e2e-spec.ts` — `serves defaults, validates role and revisions atomically, and filters obsolete grants`, verifica política, versión, revision 0 y catálogo vacío; smoke valida presencia del JSON compilado.
- R25: [x] `apps/bot/test/auth.e2e-spec.ts` — `serves defaults, validates role and revisions atomically, and filters obsolete grants`, verifica política efectiva, admin fijo, catálogo y filtrado por roles vigentes; `apps/bot/src/auth/discord-auth.gateway.spec.ts` verifica el contrato de consulta de roles de Discord.
- R26: [x] `apps/bot/test/auth.integration.ts` — `persists permission policy, handles initial creation and revision races without overwriting`, comprueba persistencia y actualización transaccional; E2E comprueba la operación de Maestro de gremio.
- R27: [x] `apps/bot/test/auth.e2e-spec.ts` — `serves defaults, validates role and revisions atomically, and filters obsolete grants`, prueba administrador y @everyone inmutables, campo desconocido, rol ajeno o inválido, duplicado y capacidad no registrada, con almacenamiento intacto.
- R28: [x] `apps/bot/test/auth.integration.ts` — `persists permission policy, handles initial creation and revision races without overwriting`, comprueba que un solo escritor gana y el otro recibe conflicto, con incremento unitario de revisión.
- R29: [x] `apps/bot/test/auth.e2e-spec.ts` — los seis perfiles se ejercitan con un stub de fetch que rechaza conexión real y se verifica que no fue llamado; `apps/bot/src/auth/oauth.service.spec.ts` verifica que selección de perfil no afecta autorización real.
- R30: [x] `apps/bot/src/auth/auth.config.spec.ts` — `refuses insecure origins, invalid URLs, missing client and production mocks`, comprueba rechazo explícito en producción antes de iniciar. Smoke Docker también verifica el arranque en modo de configuración no permitido.
- R31: [x] `apps/bot/test/discord-configuration.spec.ts` — `document private settings and same-origin OAuth`; `apps/bot/test/prisma-workspace.spec.ts` — `forward private configuration only to bot development`; prueba E2E de proxy simulado confirma contrato.
- R32: [x] `apps/bot/src/discord/discord-logger.spec.ts` — `redacts literal Discord bot and OAuth secrets from messages and diagnostics`, verifica redacción; `apps/bot/test/auth.e2e-spec.ts` comprueba ausencia de secretos en cuerpos, retornos sanitizados y encabezados de protección frente a caché; Docker config y smoke verifican exclusión de secretos de artefactos y entorno.
- R33: [x] `apps/bot/test/auth.integration.ts` — `upgrades a previously migrated guild and Albion catalog, preserving existing identities and compositions`, comprueba que filas previas se conservan; `tools/game-data-importer/test/catalog.integration.ts` valida catálogo previamente importado e historial completo de migraciones.
- R34: [x] `apps/bot/test/discord.e2e-spec.ts`, suite de Discord real/mock y arranque inválido; `apps/bot/test/app.e2e-spec.ts` — `GET / works with isolated persistence`; `tools/dev/backend-docker-smoke.test.mjs` comprueba salud HTTP, configuración y rutas protegidas en imagen construida.

**Cobertura:** 34 de 34 requisitos con pruebas automatizadas concretas.

## Tareas completadas

- T1: [x]
- T2: [x]
- T3: [x]
- T4: [x]
- T5: [x]
- T6: [x]
- T7: [x]
- T8: [x]
- T9: [x]
- T10: [x]

Las diez tareas están marcadas como completas en `specs/discord-oauth-access-control/tasks.md`.

## Verificación

Repetición independiente y secuencial efectuada por reviewer sobre el árbol final, con salida 0. Se aprovechó la caché válida de Turbo para sus tareas y se ejecutaron directamente el typecheck, E2E y Docker config.

| Comando | Resultado |
| --- | --- |
| `pnpm lint` | PASS — 10 tareas Turbo, 0 errores y 0 avisos |
| `pnpm --filter bot exec tsc --noEmit` | PASS |
| `pnpm --filter web exec tsc -b` | PASS |
| `pnpm test --concurrency=1` | PASS — 9 tareas Turbo, 121 pruebas (bot 71, web 15, SDK 14, database 13, importador 6, renderer 2) |
| `pnpm --filter bot test:e2e` | PASS — 3 archivos, 31 pruebas, 19,64 s |
| `pnpm build` | PASS — 7 tareas Turbo |
| `pnpm bot:docker:check` | PASS — 9 pruebas |
| `git diff --check` | PASS — sin errores de espacios |

Se verificó la evidencia de ejecuciones reales del implementer sobre el mismo árbol final, registrada en `progress/impl_discord-oauth-access-control.md`. Se reusa esa evidencia para las suites de infraestructura por el acuerdo de ejecución secuencial con el líder y la saturación previa del entorno.

| Comando | Resultado |
| --- | --- |
| `pnpm --filter bot test:integration` | PASS — PostgreSQL local real descartable, 3 archivos, 22 pruebas, 77,66 s |
| `pnpm --filter @flaming-darkness/game-data-importer test:integration` | PASS — PostgreSQL local real, 1 archivo, 14 pruebas, 121,66 s, después del bot |
| `pnpm bot:docker:smoke` | PASS — repetición tras últimos cambios runtime, 15 comprobaciones, 221,71 s |

La integración PostgreSQL ejercita la migración previa y completa, datos existentes, huellas persistidas, control de expiración y carreras de rotación, logout y revisión de permisos. El smoke ejecuta imagen real construida con Docker y verifica configuración obligatoria, salud, migración y rutas.

## Checkpoints

- C1: [x] Harness completo, documentos y configuraciones de plataformas presentes; lint y tipos verdes.
- C2: [x] Una sola feature activa, `discord-oauth-access-control`; el progreso refleja esta sesión. Las suites ordinarias e integraciones de regresión pasan.
- C3: [x] Módulo de autenticación NestJS separado, servicios inyectables compartibles, contratos en paquete de workspace y modelo/migración en database. No se hallaron dependencias circulares ni código de depuración añadido. Inputs de OAuth, Discord y política validados; las rutas administrativas verifican identidad, rol y origen en el servidor. Huellas criptográficas, rotación, revocación, expiraciones y persistencia fueron contrastadas con el diseño aprobado.
- C4: [x] Pruebas unitarias, E2E, integraciones y smoke reales completadas, sin verificaciones obligatorias pendientes.
- C5: [x] Sin archivos temporales ni secretos versionados detectados. La feature continúa `in_progress` y las modificaciones sin commit son las esperadas por la segunda aprobación humana. El historial de la sesión y el registro de commits/PR se completan después de la aceptación del usuario.
- C6: [x] Los once SDD activos o cerrados contienen los tres documentos de especificación. La presente feature reúne 34 requisitos EARS y diez tareas completas; se verifica cobertura concreta de todos los requisitos. Las features cerradas tienen sus tareas completas.

## Cambios requeridos

Ninguno. La feature cumple la especificación aprobada y está preparada para la segunda aprobación humana del flujo SDD.
