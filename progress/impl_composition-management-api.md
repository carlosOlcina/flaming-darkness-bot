# Implementación — API de composiciones, parties y roles de combate

- **Feature:** `composition-management-api`
- **Estado:** `in_progress`
- **Especificación:** aprobación humana registrada en `progress/current.md`.

## Cambios realizados

- `packages/contracts/src/composition.ts` e `index.ts` exportan esquemas de entrada estrictos y contratos de salida; `auth.ts` incorpora concesiones individuales compatibles con la política histórica.
- `apps/bot/src/composition/` contiene controlador, módulo, servicio, errores, repositorio Prisma y pruebas unitarias. Las cinco rutas HTTP reutilizan los guards de autenticación y se registran en AppModule.
- `apps/bot/src/auth/` incorpora `composition.create`, concesiones individuales en GET/PUT, guard de creación, persistencia JSON y permisos efectivos en GET me. Se mantienen los roles administrativos configurados, los tokens y su ciclo de vida.
- `packages/database/prisma/schema.prisma` y `migrations/20270101000000_composition_management_api/migration.sql` incorporan la marca de borrado y el trigger de CTA. La transacción de borrado y el trigger toman el mismo bloqueo de fila de composición.
- `apps/bot/test/composition.e2e-spec.ts` y `composition.integration.ts` añaden pruebas HTTP y PostgreSQL. Se ampliaron `auth.e2e-spec.ts`, `auth.integration.ts` y `guild-domain.integration.ts`; `vitest.config.integration.ts` incorpora la suite de composición.
- `tools/game-data-importer/test/catalog.integration.ts` y `tools/dev/backend-docker-smoke.test.mjs` comprueban la nueva migración junto al historial existente.
- `apps/bot/README.md` y `docs/verification.md` documentan el contrato y su verificación. `specs/composition-management-api/tasks.md` refleja las tareas ejecutadas.

## Trazabilidad automatizada

Los identificadores corresponden a `specs/composition-management-api/requirements.md`. Los títulos de las pruebas incluyen sus identificadores.

| Requisitos | Archivo y casos de prueba |
| --- | --- |
| R1–R5 | `apps/bot/test/composition.e2e-spec.ts` — `R1/R2/R3/R4/R5/R29 protects all routes before accessing persistence` |
| R6–R10 | `apps/bot/test/composition.integration.ts` — `R6–R10/R14/R16/R18/R19 creates ordered trees including duplicate names and batched capacity, and lists in deterministic order`; `apps/bot/test/composition.e2e-spec.ts` — `R5–R10/R18–R22/R27/R41 creates, queries, renames and removes via the public contract` |
| R11–R15 | `apps/bot/src/composition/composition.service.spec.ts` — `R11/R13/R14 normalizes names and accepts technical limits`, `R11 rejects empty structure %#`, `R12/R14/R15 rejects invalid capacity %s`, `R13 rejects invalid names %#`, `R15/R21 rejects unknown fields at all levels`, `R11–R15/R21/R26 validates before touching persistence`; `apps/bot/test/composition.e2e-spec.ts` — `R11–R15/R23/R26–R28 validates inputs and maps expected and unexpected repository errors` |
| R16 | `apps/bot/test/composition.integration.ts` — `R6–R10/R14/R16/R18/R19 creates ordered trees including duplicate names and batched capacity, and lists in deterministic order` |
| R17 | `apps/bot/test/composition.integration.ts` — `R17/R28 rolls back the full tree if a subsequent slot write fails` |
| R18–R19 | `apps/bot/test/composition.integration.ts` — `R6–R10/R14/R16/R18/R19 creates ordered trees including duplicate names and batched capacity, and lists in deterministic order`; `apps/bot/test/composition.e2e-spec.ts` — `R5–R10/R18–R22/R27/R41 creates, queries, renames and removes via the public contract` |
| R20–R21, R24 | `apps/bot/test/composition.integration.ts` — `R20/R21/R24/R27 renames only the available template name and preserves CTA and signup data` |
| R22–R23, R40–R41 | `apps/bot/test/composition.integration.ts` — `R22/R23/R40/R41 preserves past CTA in %s and rejects present and future CTA`, `R22/R28/R41 soft deletes an unused composition without affecting other templates and rolls back a failed deletion`; `apps/bot/test/composition.e2e-spec.ts` — `R5–R10/R18–R22/R27/R41 creates, queries, renames and removes via the public contract` y `R11–R15/R23/R26–R28 validates inputs and maps expected and unexpected repository errors` |
| R25, R42–R43 | `apps/bot/test/composition.integration.ts` — `R25 serializes CTA %s before deletion and rejects deletion`, `R25/R42/R43 serializes deletion before CTA %s and rejects CTA write`, `R42/R43 rejects new and changed CTA relationships to a retired template while permitting historical edits` |
| R26–R28 | `apps/bot/src/composition/composition.service.spec.ts` — `R26 validates UUID format independent of case`, `R23/R27/R28 preserves domain errors and translates storage failures for every operation`; `apps/bot/test/composition.e2e-spec.ts` — `R11–R15/R23/R26–R28 validates inputs and maps expected and unexpected repository errors` |
| R29–R32, R37–R38, R45–R46 | `apps/bot/test/composition.e2e-spec.ts` — `R6/R29–R32/R37/R38/R45/R46 grants creation only, immediately applies revocation and fails closed`; `apps/bot/test/auth.e2e-spec.ts` — `composition-management-api R30–R39/R45/R46 grants and revokes a member permission without another session` |
| R30–R31, R34–R36 | `apps/bot/test/auth.integration.ts` — `composition-management-api R30/R31/R34/R35/R36 persists, preserves and revokes individual grants`; `apps/bot/src/auth/guild-permission.service.spec.ts` — `R30/R31/R35/R36/R37/R38/R45 normalizes historical policy and preserves or revokes explicit grants` |
| R33–R34, R39 | `apps/bot/src/auth/guild-permission.service.spec.ts` — `R33/R34/R39 rejects invalid, duplicate, external and role grants and stale writes`, `R33/R46 handles Discord and storage failures without granting access`; `apps/bot/test/auth.e2e-spec.ts` — `composition-management-api R30–R39/R45/R46 grants and revokes a member permission without another session` |
| R44 | `apps/bot/test/auth.integration.ts` — `R33 and composition-management-api R44 upgrade a populated guild and Albion catalog preserving historical relationships`; `apps/bot/test/guild-domain.integration.ts` — `R17: deploys and reapplies all migrations with complete history`; `tools/game-data-importer/test/catalog.integration.ts` comprueba la actualización completa del catálogo y la repetición de migrate deploy. |

## Verificación

Todas las verificaciones obligatorias se ejecutaron con la implementación completa. Se reforzó posteriormente una única prueba PostgreSQL para comprobar la igualdad exacta del instante de corte de manera aislada, y se repitieron lint, tipos y las 12 pruebas de la suite modificada. No hubo cambios de código productivo, contratos, migración, empaquetado ni configuración después de las comprobaciones completas.

| Comando | Resultado |
| --- | --- |
| `pnpm lint` | 10/10 tareas correctas, 0 errores y 0 advertencias (repetido tras el ajuste final). |
| `pnpm --filter bot exec tsc --noEmit` | Código de salida 0 (repetido tras el ajuste final). |
| `pnpm --filter web exec tsc -b` | Código de salida 0 (repetido tras el ajuste final). |
| `pnpm test` | 141/141 pruebas unitarias, incluyendo 91 del bot; 9/9 tareas Turbo. |
| `pnpm --filter bot test:e2e` | 36/36 pruebas E2E, 4 archivos. |
| `pnpm build` | 7/7 tareas de build. |
| `docker compose --profile test up -d --wait postgres-test` | Instancia descartable creada y saludable. |
| `pnpm --filter bot test:integration` | 35/35 pruebas en 4 archivos; 106,9 s. |
| `pnpm --filter @flaming-darkness/game-data-importer test:integration` | 14/14 pruebas, ejecutadas después del bot; 115,8 s. |
| `pnpm --filter bot exec vitest run --config vitest.config.integration.ts test/composition.integration.ts` | Suite final reforzada, 12/12 pruebas reales PostgreSQL. |
| `pnpm bot:docker:check` | 9/9 comprobaciones estáticas. |
| `pnpm bot:docker:smoke` | 15/15 comprobaciones de construcción, migración, arranque, credenciales, salud, idempotencia, fallo y concurrencia; 269,7 s. |
| `docker compose stop postgres-test` y `docker compose rm -f postgres-test` | Código de salida 0; instancia descartable retirada. |

Se usó la URL de prueba local explícita requerida por `docs/verification.md`. La ejecución Docker obtuvo acceso al daemon Linux bajo autorización y el smoke utilizó recursos aislados propios. Se preservaron los servicios y datos de desarrollo. No quedan bloqueos ni tareas sin completar. La feature permanece `in_progress` para revisión y posterior aceptación humana.
