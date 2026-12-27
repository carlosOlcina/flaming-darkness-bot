# Revisión — feature albion-game-data-schema

**Verdict:** APPROVED

## Trazabilidad de requisitos ↔ pruebas

Todos los casos indicados a continuación pertenecen a `apps/bot/test/prisma.integration.ts` y se ejecutaron contra PostgreSQL 17 durante esta revisión.

- R1: [x] `R1: records a source revision, individual file and SHA-256 without duplicate provenance` — comprueba el origen persistido, la revisión, el archivo, la huella y el rechazo de duplicados y huellas inválidas.
- R2: [x] `R2/R4: persists exact item identity, optional attributes, hierarchical categories, slot and skill groups` — verifica identidad exacta y única, tier, encantamiento y atributos opcionales.
- R3: [x] `R3/R4/R5: stores localized names by locale, rejects duplicate translations and permits missing translations` — verifica nombres distintos en español e inglés, unicidad por entidad e idioma y traducciones ausentes.
- R4: [x] `R2/R4: persists exact item identity, optional attributes, hierarchical categories, slot and skill groups` — comprueba la jerarquía, ranuras y asociaciones de habilidades con grupos y orden.
- R5: [x] `R5: enforces referenced category, slot, release and skill identities and unique skill associations` y `R3/R4/R5: stores localized names by locale, rejects duplicate translations and permits missing translations` — comprueban claves foráneas inválidas, asociaciones duplicadas, traducciones duplicadas y eliminación restrictiva.
- R6: [x] `R6/R9: deploys versioned catalog tables from empty and reruns the migration without duplicating history` — aplica la migración en el esquema vacío, comprueba los índices y la entrada del historial y verifica reejecución y estado de migraciones.
- R7: [x] `R7/R9: preserves retired identities, release provenance and external references across a new revision` — conserva un objeto con su traducción, revisión previa y referencia externa al marcarlo retirado; rechaza borrar o reciclar el identificador referenciado.
- R8: [x] `R8: the migrated schema contains only the catalog tables and their declared fields` — compara exhaustivamente las tablas y columnas migradas.
- R9: [x] `R6/R9: deploys versioned catalog tables from empty and reruns the migration without duplicating history` y `R7/R9: preserves retired identities, release provenance and external references across a new revision` junto con las pruebas de claves, restricciones y relaciones anteriores.

`apps/bot/test/prisma-workspace.spec.ts` verifica adicionalmente la presencia de los modelos, la configuración PostgreSQL y el archivo de migración versionado, asociándolo a R2, R3, R4 y R8.

## Tareas completadas

- T1: [x] Fuente, revisión Git y huellas de los cuatro JSON documentados en el diseño.
- T2: [x] Nueve modelos, relaciones y restricciones coherentes entre Prisma y SQL.
- T3: [x] Migración versionada comprobada sobre un esquema vacío y en reejecución.
- T4: [x] Pruebas reales de persistencia, integridad, localización y conservación de referencias.
- T5: [x] Documentación operativa y del modelo actualizada.
- T6: [x] Verificación completa y trazabilidad registradas.

## Ejecución independiente de verificación

- `pnpm lint`: PASS. 8/8 tareas, 0 errores y 0 advertencias.
- `pnpm --filter bot exec tsc --noEmit`: PASS. Código de salida 0.
- `pnpm --filter web exec tsc -b`: PASS. Código de salida 0.
- `pnpm test --force`: PASS. 6/6 tareas, 60 pruebas sin caché.
- `pnpm --filter bot test:e2e`: PASS. 1/1 pruebas.
- `pnpm build`: PASS. 7/7 tareas.
- `pnpm --filter bot test:integration`: PASS. 9/9 pruebas sobre PostgreSQL 17 dedicado. Primer intento en sandbox devolvió un error de conexión TCP a 127.0.0.1:55432; la reejecución con permiso explícito para conexión local completó las nueve pruebas y devolvió código 0, sin cambios de código.
- `git diff --check`: PASS. Código de salida 0.

## Checkpoints

- C1: [x] Harness configurado, archivos y documentos presentes y lint satisfactorio.
- C2: [x] Única feature en `in_progress`; las suites existentes y nuevas pasan. `progress/current.md` refleja la sesión activa.
- C3: [x] Persistencia centralizada en `packages/database`; convenciones de nombres, tipos y errores respetadas. No se detectaron TODO sin contexto, dependencias circulares ni logs de depuración introducidos.
- C4: [x] Las pruebas y las comprobaciones obligatorias se ejecutaron satisfactoriamente.
- C5: [x] Sin archivos temporales ni secretos sin ignorar detectados en el estado Git; historial previo y estado activo coherentes. El cierre y la PR quedan pendientes de la aceptación humana según el flujo SDD.
- C6: [x] Las cuatro features SDD activas o terminadas contienen sus tres documentos, las tareas están marcadas y R1–R9 de esta feature cuentan con pruebas ejecutables.

## Cambios requeridos

Ninguno. La feature está aprobada para aceptación humana según `docs/specs.md`. La importación de datos reales corresponde a la siguiente feature.
