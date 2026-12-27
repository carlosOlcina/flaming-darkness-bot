# Implementación — albion-game-data-schema

## Resultado

T1–T6 completadas. Se conserva `in_progress` hasta la revisión y aceptación humana.

## Cambios realizados

- `specs/albion-game-data-schema/design.md`: revisión Git fijada `d277a5cf8a76535f1dccadbf35b36350ae2665aa` y SHA-256 de los cuatro JSON examinados. Se confirmó el mapeo de identificadores, variantes, categorías de ruta completa, ranuras, nombres localizados y asociaciones explícitas de habilidades. Los cuatro archivos originales se eliminaron del directorio temporal una vez finalizada la inspección.
- `packages/database/prisma/schema.prisma`: nueve modelos con sus claves primarias y foráneas, traducciones por idioma, asociaciones de habilidades, índices de acceso y procedencia por archivo.
- `packages/database/prisma/migrations/20261223000000_albion_catalog/migration.sql`, `packages/database/prisma/migrations/migration_lock.toml`: migración PostgreSQL inicial versionada, transaccional con restricciones de integridad, checksum, tier y encantamiento.
- `apps/bot/test/prisma.integration.ts`: siete pruebas del catálogo migrado en un esquema de prueba aislado, con datos ficticios. Se conservan las pruebas de conexión Nest y migración temporal anteriores.
- `apps/bot/test/prisma-workspace.spec.ts`: sustituye la aserción histórica de ausencia de modelos por comprobación de los nueve modelos y migración versionada.
- `packages/database/README.md`, `apps/bot/README.md`: actualizan catálogo, comandos y pruebas.
- `specs/albion-game-data-schema/tasks.md`, `progress/current.md`, `progress/impl_albion-game-data-schema.md`: seguimiento, trazabilidad y resultados.

## Trazabilidad de requisitos

Todas las pruebas de la tabla son casos concretos de `apps/bot/test/prisma.integration.ts`, ejecutados contra PostgreSQL 17 mediante el comando de integración.

| Requisito | Caso de prueba |
|---|---|
| R1 | `R1: records a source revision, individual file and SHA-256 without duplicate provenance` |
| R2 | `R2/R4: persists exact item identity, optional attributes, hierarchical categories, slot and skill groups` |
| R3 | `R3/R4/R5: stores localized names by locale, rejects duplicate translations and permits missing translations` |
| R4 | `R2/R4: persists exact item identity, optional attributes, hierarchical categories, slot and skill groups`; `R3/R4/R5: stores localized names by locale, rejects duplicate translations and permits missing translations` |
| R5 | `R5: enforces referenced category, slot, release and skill identities and unique skill associations`; `R3/R4/R5: stores localized names by locale, rejects duplicate translations and permits missing translations` |
| R6 | `R6/R9: deploys versioned catalog tables from empty and reruns the migration without duplicating history` |
| R7 | `R7/R9: preserves retired identities, release provenance and external references across a new revision` |
| R8 | `R8: the migrated schema contains only the catalog tables and their declared fields` |
| R9 | `R6/R9: deploys versioned catalog tables from empty and reruns the migration without duplicating history`; `R7/R9: preserves retired identities, release provenance and external references across a new revision` |

La prueba unitaria de `apps/bot/test/prisma-workspace.spec.ts`, `configures PostgreSQL and the versioned Albion catalog models (R2, R3, R4, R8)`, comprueba adicionalmente el esquema Prisma, los modelos y la ruta de migración versionada.

## Verificación

| Comando | Resultado |
|---|---|
| `pnpm --filter @flaming-darkness/database prisma:validate` | Código 0, esquema válido. |
| `pnpm --filter bot prisma:generate` | Código 0, cliente Prisma 7.10.1 generado y compilado. |
| `pnpm --filter bot prisma:migrate:deploy` | Código 0, aplicada `20261223000000_albion_catalog` en PostgreSQL descartable vacío. |
| `pnpm --filter bot prisma:migrate:status` | Código 0, esquema actualizado. |
| `pnpm lint` | Código 0, 8/8 tareas, 0 errores y 0 advertencias de lint. |
| `pnpm --filter bot exec tsc --noEmit` | Código 0, sin diagnósticos. |
| `pnpm --filter web exec tsc -b` | Código 0, sin diagnósticos. |
| `pnpm test --force` | Código 0, 6/6 tareas y caché desactivada, 60 pruebas (bot 29, web 15, database 12, image-renderer 2, game-data-importer 2). |
| `pnpm --filter bot test:e2e` | Código 0, 1 prueba superada. |
| `pnpm build` | Código 0, 7/7 tareas. |
| `pnpm --filter bot test:integration` | Código 0, 9/9 pruebas superadas en PostgreSQL 17 real tras la última edición de código. |
| `git diff --check` | Código 0, sin errores de espacios. |

Se inició Docker Desktop porque el motor estaba inicialmente detenido. La imagen `postgres:17-alpine` ya estaba presente localmente. Se creó el contenedor dedicado `flaming-darkness-prisma-test` (127.0.0.1:55432) siguiendo el README del backend. El contenedor queda disponible temporalmente para la revisión independiente; su URL utiliza las credenciales ficticias del README. Se debe detener después de la revisión. El contenedor de otra aplicación que ya estaba en ejecución se mantuvo intacto.

Durante el trabajo, la primera comprobación de tipos detectó que `Object.groupBy` requiere ES2024. Se sustituyó por agrupación tipada compatible con ES2023 y se repitieron todas las verificaciones obligatorias, incluida la suite de PostgreSQL, con resultado satisfactorio.

## Límites

El esquema acepta los datos correspondientes a la versión de catálogo vigente y mantiene los IDs de elementos retirados. La importación se realizará en la feature siguiente, incluidos los cambios idempotentes, validación de procedencia y decisión sobre derechos de uso del volcado comunitario. Las dos rutas de categoría sin correspondencia completa y la referencia de habilidad a un ID de prueba ausente se documentaron en el diseño. No se incluyen los archivos de datos originales ni se ejecutó una carga del catálogo real.

## Siguiente paso

Revisión independiente y aceptación humana según `docs/specs.md`.

## Verificación de cierre tras aceptación humana

El usuario aceptó explícitamente la implementación después de la revisión `APPROVED`. Se repitieron los comandos obligatorios de cierre sin editar código:

| Comando | Resultado |
|---|---|
| `pnpm lint` | 8/8 tareas, 0 errores y advertencias (caché de la revisión independiente). |
| `pnpm --filter bot exec tsc --noEmit` | Código 0. |
| `pnpm --filter web exec tsc -b` | Código 0. |
| `pnpm test` | 6/6 tareas, 60 pruebas (resultados de la revisión independiente en caché). |
| `pnpm --filter bot test:e2e` | 1/1 prueba, ejecutada. |
| `pnpm build` | 7/7 tareas. |
| `pnpm --filter bot test:integration` | 9/9 pruebas ejecutadas contra PostgreSQL 17 dedicado. |

Se detuvo el contenedor `flaming-darkness-prisma-test` y se verificó su retirada. La feature pasa a `done`. Se actualizan el historial y la plantilla de sesión para entregar a `commiter` el cierre Git y la PR.
