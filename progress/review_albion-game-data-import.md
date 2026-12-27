# Revisión — feature albion-game-data-import

**Verdict:** APPROVED

Revisión independiente de la implementación posterior a la segunda revisión de alcance aprobada. La feature continúa en `in_progress` hasta la aceptación humana.

## Trazabilidad de requisitos ↔ pruebas

Se inspeccionaron las aserciones efectivas en las pruebas, el contrato de CLI, los cuatro esquemas de entrada, la normalización y la operación transaccional.

- R1 [x] `tools/game-data-importer/test/cli.test.ts` → `runs explicit revision independently and forwards expected revision`. Comprueba llamadas y revisión, salida y cierre sin arrancar el bot. El grafo del importador se comprueba en `apps/web/test/monorepo-structure.test.ts`.
- R2 [x] `tools/game-data-importer/test/cli.test.ts` → `displays equivalent default and explicit help without I/O`. Comprueba ayuda y ausencia de acceso a configuración, fuente y persistencia.
- R3 [x] `packages/albion-sdk/test/source.test.ts` → `downloads exactly four paths from one pinned revision`. Comprueba URLs exactas, archivos, contenido y hashes de la revisión.
- R4 [x] `packages/albion-sdk/test/source.test.ts` → `accepts identical or descendant revisions and rejects other orders`. `tools/game-data-importer/test/catalog.integration.ts` → `rejects changed bytes under registered revision and old or unexpected revision`. Se prueban divergencia, comparación malformada y conflicto con revisión vigente, incluyendo estado persistido idéntico tras el rechazo.
- R5 [x] `tools/game-data-importer/test/catalog.integration.ts` → `imports a normalized snapshot on an empty migrated schema with exact provenance`. Comprueba las cuatro filas de procedencia, fuente, SHA, ruta y claves de procedencia de objetos y habilidades.
- R6 [x] `packages/albion-sdk/test/source.test.ts` → `rejects source failure and invalid reference hash`. `packages/albion-sdk/test/game-data.test.ts` → `rejects inconsistent hashes, missing files, bad JSON, invalid shapes and duplicate IDs`. `tools/game-data-importer/test/cli.test.ts` → `maps source, invalid data and revision conflict errors without persistence`. El caso `rejects nonempty raw catalogs with no equippable objects` verifica el rechazo de una selección vacía. La integración `retires slotless candidates, reconciles allowed locales and rejects an empty selection` confirma que el catálogo previo permanece intacto incluso si se llama a persistencia con una selección vacía. Aserciones concretas de errores y ausencia de conexión en caso de invalidación.
- R7 [x] `packages/albion-sdk/test/game-data.test.ts` → `preserves variant IDs and explicit tier, enchantment and equipment fields`. Comprueba identificadores, tier, encantamiento, categoría, ranura heredada y exclusión de material sin ranura, incluidos candidatos traducidos. Las pruebas de unión de habilidades cubren las diez ranuras observadas y una adicional, y las de variante verifican sustitución efectiva de ranura.
- R8 [x] `packages/albion-sdk/test/game-data.test.ts` → `preserves complete category paths and distinct parent identities`. Comprueba rutas completas, padres y deduplicación de ranuras.
- R9 [x] `packages/albion-sdk/test/game-data.test.ts` → `normalizes the exact union of explicitly linked equippable spells`, `permits zero selected skills with a complete raw spell index`. `tools/game-data-importer/test/catalog.integration.ts` → `imports a normalized snapshot on an empty migrated schema with exact provenance`. Comprueba exclusión de NPC, definiciones no vinculadas y objetos sin ranura, selección por ranura efectiva, asociación a variantes, unión exacta, habilidades compartidas y conjunto vacío válido.
- R10 [x] `packages/albion-sdk/test/game-data.test.ts` → `resolves localized names by exact key and supplied locale`. `tools/game-data-importer/test/catalog.integration.ts` → `imports a normalized snapshot on an empty migrated schema with exact provenance`. Comprueba nombres exactos EN-US/ES-ES, exclusión de FR-FR, DE-DE y en-us en fixtures, ausencia de traducciones de habilidades descartadas y ambigüedad. La integración `retires slotless candidates, reconciles allowed locales and rejects an empty selection` verifica reconciliación de traducciones externas en categorías vigentes y en objetos y habilidades reactivados, con conservación de las históricas mientras están retiradas.
- R11 [x] `packages/albion-sdk/test/game-data.test.ts` → `groups and orders explicit per-variant associations`, `normalizes the exact union of explicitly linked equippable spells`. Comprueba grupos activos, pasivos y de consumo, orden, herencia, sustitución de lista por variante y exclusión de asociaciones de objetos sin ranura. La prueba de primera importación compara todas las filas de asociaciones.
- R12 [x] `packages/albion-sdk/test/game-data.test.ts` → `excludes unclassified items and skips unresolved optional links`. Comprueba exclusión de candidatos sin ranura, conservación de equipables con categoría opcional ausente, vínculo sin destino y diagnósticos. Las demás pruebas de normalización y persistencia cubren traducciones opcionales sin fallback y equipables sin tier o encantamiento explícito.
- R13 [x] `tools/game-data-importer/test/catalog.integration.ts` → `imports a normalized snapshot on an empty migrated schema with exact provenance`. Compara las nueve tablas y sus relaciones. `packages/database/src/prisma-adapter.spec.ts` → `scopes Prisma and raw PostgreSQL writes to the explicit schema` cubre configuración del aislamiento.
- R14 [x] `tools/game-data-importer/test/catalog.integration.ts` → `retries identical current revision without modifying any stored row`, `permits an empty selected skill set on first import, retry and subsequent update`. Compara filas completas de antes y después y estado `unchanged`.
- R15 [x] `tools/game-data-importer/test/catalog.integration.ts` → `rejects changed bytes under registered revision and old or unexpected revision`. Comprueba rechazo de la misma revisión con otros hashes y que la procedencia y todos los datos permanecen iguales. La prueba CLI verifica código de salida 4 para conflictos.
- R16 [x] `tools/game-data-importer/test/catalog.integration.ts` → `reconciles changed names and relationships, retires and reactivates identities`. Comprueba cambio de ranura, asociaciones, traducciones, altas y permanencia de entidades ausentes. El nuevo caso de retirada por pérdida de ranura verifica reconciliación de idiomas, conservación histórica y restauración.
- R17 [x] `tools/game-data-importer/test/catalog.integration.ts` → `reconciles changed names and relationships, retires and reactivates identities`, `retires and reactivates a spell by its last equippable link while its definition remains`, `permits an empty selected skill set on first import, retry and subsequent update`. Comprueba última procedencia de retirados, disponibilidad mientras queda un vínculo, pérdida y recuperación del último vínculo y restauración con la misma clave. El caso `retires slotless candidates, reconciles allowed locales and rejects an empty selection` demuestra retirada de objetos que permanecen en el listado formateado pero pierden ranura, conservación de filas históricas y restauración de sus identidades al recuperarla.
- R18 [x] `tools/game-data-importer/test/catalog.integration.ts` → `preserves restrictive external references and unrelated rows`. Comprueba una tabla externa con FK restrictivas a objetos y habilidades y persistencia de referencias, categorías, ranuras y procedencia tras actualizar.
- R19 [x] `tools/game-data-importer/test/catalog.integration.ts` → `rolls back first import and update after a late PostgreSQL write error`. Impone restricciones PostgreSQL artificiales y compara todas las filas antes/después, tanto en primera carga como en actualización.
- R20 [x] `tools/game-data-importer/test/catalog.integration.ts` → `serializes competing imports and rejects stale expected revisions`. Usa clientes separados y verifica bloqueo ocupado, reintento compatible sin duplicados, estado intacto y revisión esperada obsoleta rechazada.
- R21 [x] `tools/game-data-importer/test/cli.test.ts` → `rejects malformed arguments and emits structured errors` y `maps source, invalid data and revision conflict errors without persistence`. Las pruebas de conjunto vacío y retirada por último vínculo contrastan recuentos de salida con las filas del catálogo. La comprobación de ejecución real de la CLI confirma códigos de salida 0 y 1.
- R22 [x] `tools/game-data-importer/test/cli.test.ts` → `validates DATABASE_URL before download and closes initialized clients`. Comprueba configuraciones inválidas antes de red o conexión, persistencia con error sin credenciales expuestas y cierre tanto en éxito como en error.

Cobertura comprobada para los 22 requisitos. Se seleccionan exclusivamente los objetos y variantes con ranura efectiva del catálogo formateado y la unión de IDs de habilidades válidamente enlazadas a ellos. Las traducciones de las tres entidades se limitan a EN-US y ES-ES exactos. La persistencia retira objetos si pierden la ranura y habilidades si pierden el último vínculo, preserva sus datos históricos y admite cero habilidades cuando existen objetos equipables. Una selección vacía de equipables se rechaza sin escrituras.

## Tareas completadas

- T1 [x]
- T2 [x]
- T3 [x]
- T4 [x]
- T5 [x]
- T6 [x]
- T7 [x]
- T8 [x]
- T9 [x]

Las nueve tareas constan marcadas en `specs/albion-game-data-import/tasks.md`.

## Verificación independiente

Ejecución secuencial sobre los cambios finales, tras comprobar el informe del implementador. La suite unitaria se ejecutó forzando la invalidación de caché de Turborepo.

| Comando | Resultado |
|---|---|
| `pnpm lint` | PASS, 9/9 tareas, cero errores o avisos |
| `pnpm --filter bot exec tsc --noEmit` | PASS, código 0 |
| `pnpm --filter web exec tsc -b` | PASS, código 0 |
| `pnpm test --force` | PASS, 76/76 pruebas unitarias, caché desactivada (29 bot, 15 web, 13 database, 12 SDK, 5 importador y 2 renderer) |
| `pnpm --filter bot test:e2e` | PASS, 1/1 |
| `pnpm build` | PASS, 7/7 tareas |
| `pnpm --filter bot test:integration` | PASS, 9/9 sobre PostgreSQL dedicado |
| `pnpm --filter @flaming-darkness/game-data-importer test:integration` | PASS, 10/10 sobre PostgreSQL dedicado |
| `node tools/game-data-importer/dist/index.js --help` | PASS, ayuda documentada y código 0 |
| `node tools/game-data-importer/dist/index.js import --revision main` | PASS, JSON con `INVALID_ARGUMENTS` y código 1 |
| `git diff --check` | PASS, sin errores de espacios |

La verificación manual de volumen del implementador queda recogida en `progress/impl_albion-game-data-import.md`. El informe acredita la carga de referencia desde la CLI en un esquema PostgreSQL descartable, 8.155 objetos equipables, 1.105 categorías, 10 ranuras, 1.023 habilidades vinculadas, 7.060 asociaciones y 19.654 traducciones exclusivamente EN-US/ES-ES. Las consultas SQL independientes del implementador verificaron cero objetos sin ranura y la unión de 1.023 habilidades vinculadas. La segunda ejecución devolvió `unchanged` con recuentos y procedencia idénticos y el esquema fue eliminado. Esta revisión independiente repitió todas las comprobaciones obligatorias, incluidas las suites de base de datos real con datos sintéticos, y revisó la trazabilidad y la entrada CLI compilada.

## Checkpoints

- C1 [x] Harness y documentos centrales presentes. Lint y tipos verdes.
- C2 [x] Solo `albion-game-data-import` está en `in_progress`. Specs y estados anteriores coherentes con las suites verdes. `progress/current.md` contiene exclusivamente la sesión activa.
- C3 [x] SDK independiente de Prisma y NestJS, importador independiente del bot, dependencias workspace reales y sin ciclos. Entradas validadas, ESM e identificadores en inglés. Persistencia parametrizada, transacción íntegra, bloqueo consultivo, claves estables y retirada lógica. No se encontraron logs de depuración ni TODO ajenos. El `console.log` del ejecutable es la salida CLI prevista.
- C4 [x] Pruebas concretas unitarias, E2E e integración y todos los comandos obligatorios superados después de los cambios.
- C5 [x] Estado `in_progress` correcto. Historial de sesiones anteriores presente y árbol de trabajo contiene únicamente los cambios de feature y artefactos SDD esperados. Cierre, commits y PR pendientes de aceptación humana.
- C6 [x] Specs en español, requisitos EARS secuenciales, trazabilidad R1–R22 y T1–T9 completadas. Las cuatro features anteriores con estado `done` contienen sus tres documentos SDD y tareas completadas.

## Cambios requeridos

Ninguno. La feature queda aprobada técnicamente, pendiente de aceptación humana antes de cerrar su estado y preparar los commits y PR.
