# Implementación — albion-game-data-import

## Alcance y cambios

- SDK: `packages/albion-sdk/src/game-data/{index,types,source,schemas,normalize}.ts`, manifest, README y pruebas en `packages/albion-sdk/test/`. Fuente fijada por SHA, validación de orden por comparación Git, integridad SHA-256, validación Zod y normalización de los nueve modelos. Las habilidades y traducciones se limitan a la unión de IDs definidos y vinculados explícitamente a equipables con ranura efectiva; los candidatos sin ranura efectiva quedan excluidos y las traducciones se limitan a EN-US y ES-ES.
- Importador: `tools/game-data-importer/src/{cli,index,types,persist-catalog}.ts`, manifest, README, pruebas unitarias, suite `test/catalog.integration.ts` y configuración Vitest. CLI independiente, transacción PostgreSQL con bloqueo consultivo, cargas masivas parametrizadas, reintento sin cambios y reconciliación de elementos activos/retirados, incluyendo revisiones sin habilidades disponibles y retirada por pérdida del último vínculo equipable.
- Database: opción explícita de esquema en `src/prisma-adapter.ts`, test unitario y export `test-support` para `src/test-database-url.ts`. El helper del bot reexporta la misma validación. Las migraciones y modelos se conservan.
- Tooling: `apps/web/test/monorepo-structure.test.ts` comprueba el grafo real del importador y utiliza un plazo coherente con la operación CLI de Turbo.  `pnpm-lock.yaml` y `turbo.json` incorporan la dependencia real del importador y el build previo a lint. `docs/verification.md` y el README de database documentan la nueva suite.
- Los datos de prueba son sintéticos y compartidos a través de `packages/albion-sdk/test/fixtures/catalog.ts`. No se versionaron volcados ni credenciales.

## Trazabilidad

| Requisito | Archivo | Prueba automatizada |
|---|---|---|
| R1 | tools/game-data-importer/test/cli.test.ts; apps/web/test/monorepo-structure.test.ts | runs explicit revision independently and forwards expected revision; orders database before bot and excludes Cargo from general tasks (incluye las dependencias de build, lint y test del importador) |
| R2 | tools/game-data-importer/test/cli.test.ts | displays equivalent default and explicit help without I/O |
| R3 | packages/albion-sdk/test/source.test.ts | downloads exactly four paths from one pinned revision |
| R4 | packages/albion-sdk/test/source.test.ts; tools/game-data-importer/test/catalog.integration.ts | accepts identical or descendant revisions and rejects other orders; rejects changed bytes under registered revision and old or unexpected revision |
| R5 | tools/game-data-importer/test/catalog.integration.ts | imports a normalized snapshot on an empty migrated schema with exact provenance |
| R6 | packages/albion-sdk/test/source.test.ts; packages/albion-sdk/test/game-data.test.ts; tools/game-data-importer/test/cli.test.ts | rejects source failure and invalid reference hash; rejects inconsistent hashes, missing files, bad JSON, invalid shapes and duplicate IDs; maps source, invalid data and revision conflict errors without persistence |
| R7 | packages/albion-sdk/test/game-data.test.ts | preserves variant IDs and explicit tier, enchantment and equipment fields (excluye candidatos sin ranura); normalizes the exact union of explicitly linked equippable spells |
| R8 | packages/albion-sdk/test/game-data.test.ts | preserves complete category paths and distinct parent identities |
| R9 | packages/albion-sdk/test/game-data.test.ts; tools/game-data-importer/test/catalog.integration.ts | normalizes the exact union of explicitly linked equippable spells; permits zero selected skills with a complete raw spell index; imports a normalized snapshot on an empty migrated schema with exact provenance |
| R10 | packages/albion-sdk/test/game-data.test.ts; tools/game-data-importer/test/catalog.integration.ts | resolves localized names by exact key and supplied locale; imports a normalized snapshot on an empty migrated schema with exact provenance (excluye traducciones de NPC y definiciones ajenas) |
| R11 | packages/albion-sdk/test/game-data.test.ts; tools/game-data-importer/test/catalog.integration.ts | groups and orders explicit per-variant associations; normalizes the exact union of explicitly linked equippable spells; imports a normalized snapshot on an empty migrated schema with exact provenance |
| R12 | packages/albion-sdk/test/game-data.test.ts | excludes unclassified items and skips unresolved optional links |
| R13 | tools/game-data-importer/test/catalog.integration.ts; packages/database/src/prisma-adapter.spec.ts | imports a normalized snapshot on an empty migrated schema with exact provenance; scopes Prisma and raw PostgreSQL writes to the explicit schema |
| R14 | tools/game-data-importer/test/catalog.integration.ts | retries identical current revision without modifying any stored row; permits an empty selected skill set on first import, retry and subsequent update |
| R15 | tools/game-data-importer/test/catalog.integration.ts; tools/game-data-importer/test/cli.test.ts | rejects changed bytes under registered revision and old or unexpected revision; maps source, invalid data and revision conflict errors without persistence |
| R16 | tools/game-data-importer/test/catalog.integration.ts | reconciles changed names and relationships, retires and reactivates identities |
| R17 | tools/game-data-importer/test/catalog.integration.ts | reconciles changed names and relationships, retires and reactivates identities; retires and reactivates a spell by its last equippable link while its definition remains; permits an empty selected skill set on first import, retry and subsequent update |
| R18 | tools/game-data-importer/test/catalog.integration.ts | preserves restrictive external references and unrelated rows |
| R19 | tools/game-data-importer/test/catalog.integration.ts | rolls back first import and update after a late PostgreSQL write error |
| R20 | tools/game-data-importer/test/catalog.integration.ts | serializes competing imports and rejects stale expected revisions |
| R21 | tools/game-data-importer/test/cli.test.ts; tools/game-data-importer/test/catalog.integration.ts | rejects malformed arguments and emits structured errors; maps source, invalid data and revision conflict errors without persistence; permits an empty selected skill set on first import, retry and subsequent update; retires and reactivates a spell by its last equippable link while its definition remains (contrasta recuentos con las filas) |
| R22 | tools/game-data-importer/test/cli.test.ts | validates DATABASE_URL before download and closes initialized clients |

## Verificación

La primera ejecución de integración sintética del importador, antes de la revisión de alcance, pasó 7/7 pruebas. El usuario acotó después la selección a habilidades de equipables; se adaptaron R9, R10, R11 y R17 y los casos de pruebas asociados. La normalización revisada de los cuatro JSON fijados en la revisión d277a5cf8a76535f1dccadbf35b36350ae2665aa, únicamente en memoria y con las huellas SHA-256 aprobadas, produjo 12.255 objetos, 1.105 categorías, 10 ranuras, 1.023 habilidades distintas y 7.060 asociaciones. En el primer intento de verificación final, el test de grafo Turborepo del frontend agotó su plazo de 5 s al tardar 5,053 s. Se extendió al mismo plazo de 30 s de la operación CLI y se añadieron aserciones de las dependencias del importador. La repetición secuencial superó todas las comprobaciones ordinarias.


Habilidades distintas por ranura en la revisión fijada (los IDs compartidos se cuentan una sola vez en el total general): armor 83, bag 3, cape 44, food 188, head 91, mainhand 404, mount 17, offhand 0 (sin asociación explícita en la fuente fijada), potion 124 y shoes 82.

### Verificación final tras la revisión de alcance

| Comando | Resultado |
|---|---|
| `pnpm lint` | Código 0, 9 tareas exitosas, 0 errores y advertencias |
| `pnpm --filter bot exec tsc --noEmit` | Código 0 |
| `pnpm --filter web exec tsc -b` | Código 0 |
| `pnpm test` | Código 0, 75/75 pruebas unitarias (29 bot, 15 web, 13 database, 11 SDK, 5 importador y 2 renderer) |
| `pnpm --filter bot test:e2e` | Código 0, 1/1 pruebas |
| `pnpm build` | Código 0, 7 tareas exitosas |
| `pnpm --filter bot test:integration` | Código 0, 9/9 pruebas PostgreSQL |
| `pnpm --filter @flaming-darkness/game-data-importer test:integration` | Código 0, 9/9 pruebas PostgreSQL, incluidas selección vacía, reintento y retirada/reactivación por último vínculo |
| CLI `import --revision d277a5cf8a76535f1dccadbf35b36350ae2665aa` | Código 0, estado `imported`, 56,7 s; reintento `unchanged`, 18,237 s, con recuentos y filas de procedencia idénticos |

La comprobación manual de volumen ejecutó la CLI compilada contra un esquema aleatorio migrado de la base local descartable. El programa descargó las cuatro rutas fijadas sin guardar los volcados y realizó la carga íntegra. La consulta independiente de las tablas PostgreSQL confirmó 12.255 objetos disponibles, 1.023 habilidades disponibles y 0 retiradas, 1.105 categorías, 10 ranuras, 196.714 traducciones y 7.060 asociaciones. La unión de habilidades enlazadas a equipables disponibles contiene exactamente 1.023 IDs; no se encontró ninguna habilidad vigente sin vínculo equipable ni asociación de un objeto sin ranura. La ejecución repetida conservó los recuentos y metadatos de procedencia, y se eliminó exclusivamente el esquema aleatorio al terminar. No se cargó ninguna base persistente de desarrollo o producción.

Estado del trabajo: T1–T9 completadas con trazabilidad R1–R22. La feature permanece en `in_progress`, pendiente de revisión automatizada y aceptación humana.
### Segunda revisión de alcance (equipables y locales)

El SDK valida todas las identidades formateadas y selecciona exclusivamente objetos y variantes con ranura efectiva. Una selección vacía produce INVALID_SNAPSHOT; se conserva el comportamiento válido de cero habilidades. Los contratos normalizados restringen slotCode a string no nulo y LocalizedName.locale a SupportedLocale (EN-US o ES-ES). El filtro de idiomas se aplica a los tres tipos de entidad y la reconciliación elimina filas de otros idiomas en las entidades vigentes. Los valores históricos de objetos o habilidades retirados se conservan.

Trazabilidad ampliada:

- R6: game-data.test.ts, rejects nonempty raw catalogs with no equippable objects; catalog.integration.ts, retires slotless candidates, reconciles allowed locales and rejects an empty selection (comprueba ausencia de escrituras).
- R7/R12: game-data.test.ts, preserves variant IDs and explicit tier, enchantment and equipment fields; excludes unclassified items and skips unresolved optional links; normalizes the exact union of explicitly linked equippable spells.
- R10/R16: game-data.test.ts, resolves localized names by exact key and supplied locale; catalog.integration.ts, retires slotless candidates, reconciles allowed locales and rejects an empty selection (datos históricos de terceros idiomas, actualización y reactivación).
- R17/R18: catalog.integration.ts, retires slotless candidates, reconciles allowed locales and rejects an empty selection, y los casos previos de retirada y referencias externas.
- R13/R21: importación sintética confirma 2 equipables seleccionados, 3 habilidades, 9 traducciones admitidas y ninguna fila para el material traducido sin ranura.

La normalización real de la revisión fijada produjo 8.155 objetos equipables, 1.023 habilidades, 1.105 categorías, diez ranuras, 7.060 asociaciones y 19.654 traducciones. Objetos por ranura: armor 962, bag 52, cape 618, food 260, head 979, mainhand 3565, mount 109, offhand 472, potion 184, shoes 954. Traducciones EN-US/ES-ES: objetos 8.104/8.089, habilidades 635/630, categorías 1.105/1.091.

Verificación secuencial después del último cambio de código:

| Comando | Resultado |
|---|---|
| pnpm lint | 0 errores/advertencias, código 0 |
| pnpm --filter bot exec tsc --noEmit | Código 0 |
| pnpm --filter web exec tsc -b | Código 0 |
| pnpm test | 76/76 unitarias, código 0 |
| pnpm --filter bot test:e2e | 1/1, código 0 |
| pnpm build | 7 tareas exitosas, código 0 |
| pnpm --filter bot test:integration | 9/9, código 0 |
| pnpm --filter @flaming-darkness/game-data-importer test:integration | 10/10, código 0 |
La CLI real importó la revisión fijada en 18,797 s (código 0, imported). Las consultas SQL independientes confirmaron los seis recuentos, las tres distribuciones de idiomas, cero objetos sin ranura y 1.023 habilidades distintas vinculadas. El reintento devolvió unchanged en 13,241 s, con exactamente los mismos recuentos y filas de procedencia. El esquema PostgreSQL aleatorio descartable se eliminó al terminar. No se guardaron volcados ni se cargó ninguna base persistente.

T1–T9 completadas; trazabilidad R1–R22. Estado in_progress hasta revisión y aceptación humana.
