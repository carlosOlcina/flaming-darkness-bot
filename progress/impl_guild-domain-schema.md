# Implementación — guild-domain-schema

## Cambios realizados

- `packages/database/prisma/schema.prisma`: siete modelos, `CtaStatus`, relaciones restrictivas compuestas, índices y tipos nativos.
- `packages/database/prisma/migrations/20261230000000_guild_domain/migration.sql`: migración aditiva transaccional, claves y restricciones CHECK.
- `packages/database/src/index.ts`: export público de `CtaStatus`.
- `packages/database/README.md`: contrato del dominio, transacciones previstas y verificación PostgreSQL.
- `apps/bot/test/guild-domain.integration.ts`: nuevas pruebas de integración de los modelos propios del gremio.
- `apps/bot/vitest.config.integration.ts`: incluye la suite nueva.
- `apps/bot/test/prisma-workspace.spec.ts` y `apps/bot/test/prisma.integration.ts`: las comprobaciones exactas del catálogo conservan su alcance tras añadir el nuevo dominio.
- `tools/game-data-importer/test/catalog.integration.ts`: prueba real de migración sobre catálogo importado y prueba de aislamiento de los siete modelos durante una actualización.
- `specs/guild-domain-schema/tasks.md` y `progress/current.md`: seguimiento del plan y verificaciones.

La migración histórica de Albion se mantiene intacta. El importador productivo conserva su código. No se introducen servicios de negocio.

## Trazabilidad automatizada

| Requisitos | Archivo y caso de prueba |
|---|---|
| R1–R4, R20 | `apps/bot/test/guild-domain.integration.ts` — `R1–R4/R20: persists ordered composition tree and rejects blank names` |
| R5 | mismo archivo — `R5: rejects non-positive and duplicate positions under each parent` |
| R6, R11 | mismo archivo — `R6/R11: rejects incoherent references and restricts parent changes` |
| R7–R9, R20 | mismo archivo — `R7–R9/R20: stores Discord identities, CTA scheduling and publication states` |
| R10, R12, R16 | mismo archivo — `R10/R12/R16: keeps occupancy independent and preserves signups after cancellation` |
| R13–R14 | mismo archivo — `R13/R14: rejects duplicate players and concurrent slot or player conflicts` |
| R15 | mismo archivo — `R15: rolls back a conflicting move and permits a valid move` |
| R17 | mismo archivo — `R17: deploys and reapplies both migrations with complete history` |
| R17–R18 | `tools/game-data-importer/test/catalog.integration.ts` — `guild R17/R18: preserves imported catalog rows when deploying the additive migration` |
| R19 | mismo archivo — `guild R19: preserves all guild rows through catalog import and revision update` |

La prueba concurrente usa dos transacciones independientes y consulta `pg_blocking_pids` desde una tercera conexión hasta confirmar que la segunda escritura espera realmente a la primera. Verifica el error 23505 y el estado de la base de datos tras el conflicto.

## Verificación

Verificaciones ordinarias repetidas después de incorporar la barrera explícita de concurrencia (código de salida 0):

| Comando | Resultado |
|---|---|
| `pnpm lint` | 9/9 tareas, cero errores y advertencias. |
| `pnpm --filter bot exec tsc --noEmit` | Correcto, sin diagnósticos. |
| `pnpm --filter web exec tsc -b` | Correcto, sin diagnósticos. |
| `pnpm test` | 8/8 tareas, 79 pruebas unitarias correctas (bot 29, web 15, SDK 14, database 13, importador 6, renderer 2). |
| `pnpm --filter bot test:e2e` | 1/1 pruebas. |
| `pnpm build` | 7/7 tareas. |
| `git diff --exit-code -- packages/database/prisma/migrations/20261223000000_albion_catalog/migration.sql` | Correcto; sin modificación de la migración histórica. |

Prisma `format`, `validate` y `prisma:generate` correctos. La primera verificación PostgreSQL sobre `postgres-test` pasó 17/17 pruebas del bot y 14/14 del importador. El acceso desde el entorno inicialmente restringido se obtuvo mediante autorización de herramienta para levantar el servicio descartable y ejecutar estas suites.

Verificación PostgreSQL final, repetida después del ajuste de concurrencia, con `TEST_DATABASE_URL` explícita de la instancia descartable y código de salida 0:

| Comando | Resultado |
|---|---|
| `docker compose --profile test up -d --wait postgres-test` | Servicio `Healthy`. |
| `pnpm --filter bot test:integration` | 2 archivos, 17/17 pruebas (29,15 s). |
| `pnpm --filter @flaming-darkness/game-data-importer test:integration` | 1 archivo, 14/14 pruebas (68,86 s). |
| `docker compose stop postgres-test` | Correcto, contenedor de pruebas detenido. |
| `docker compose rm -f postgres-test` | Correcto, contenedor de pruebas eliminado. |
| `docker compose --profile test ps -a postgres-test` | Sin contenedores de pruebas. |

Todas las tareas T1–T7 están completadas y R1–R20 cubiertos. La feature continúa en `in_progress`, pendiente de revisión independiente y aceptación humana.
