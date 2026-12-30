# Review — feature guild-domain-schema

**Verdict:** APPROVED

## Trazabilidad de requisitos y pruebas

- R1: [x] `apps/bot/test/guild-domain.integration.ts:140` — `persists ordered composition tree and rejects blank names`. Persiste y recupera nombre e identidad de composición; rechaza nombres blancos.
- R2: [x] mismo caso — compara el árbol con dos parties, sus nombres y posiciones explícitas.
- R3: [x] mismo caso — comprueba roles de cada party, nombres y orden.
- R4: [x] mismo caso — comprueba plazas individuales con capacidad 2 y 1 bajo distintos roles.
- R5: [x] `apps/bot/test/guild-domain.integration.ts:195` — `rejects non-positive and duplicate positions under each parent`. Rechaza 0, negativos y duplicidad bajo el mismo padre en los tres niveles; el árbol válido prueba reutilización bajo padres distintos.
- R6: [x] `apps/bot/test/guild-domain.integration.ts:233` — `rejects incoherent references and restricts parent changes`. Rechaza referencias inválidas y cruces mediante código 23503; el esquema establece FK compuestas hacia el padre correspondiente.
- R7: [x] `apps/bot/test/guild-domain.integration.ts:279` — `stores Discord identities, CTA scheduling and publication states`. Recupera snowflakes de 20 dígitos, asociaciones y rechaza duplicados o formatos inválidos.
- R8: [x] mismo caso — comprueba fecha exacta, nombre, composición, organizador, estado y dos CTA independientes; rechaza enum inválido.
- R9: [x] mismo caso — comprueba publicación opcional, canal, mensaje y rechazo de mensaje duplicado, formato inválido o sin canal.
- R10: [x] `apps/bot/test/guild-domain.integration.ts:372` — `keeps occupancy independent and preserves signups after cancellation`. Recupera la misma distribución para ambos CTA, permite la misma plaza y jugador en ambos y comprueba su ocupación independiente.
- R11: [x] `apps/bot/test/guild-domain.integration.ts:233` — `rejects incoherent references and restricts parent changes`. Rechaza referencias a padre o usuario inexistente, cruces de composición y borrados/actualizaciones de claves referenciadas.
- R12: [x] `apps/bot/test/guild-domain.integration.ts:372` — comprueba estado `CANCELLED` y permanencia de la inscripción previa.
- R13: [x] `apps/bot/test/guild-domain.integration.ts:476` — `rejects duplicate players and concurrent slot or player conflicts`. Comprueba conflicto por jugador en plazas distintas y contenido exacto de la inscripción superviviente.
- R14: [x] mismo caso — dos transacciones independientes compiten por una plaza, con una tercera conexión que comprueba `pg_blocking_pids` antes de liberar la primera; verifica 23505 y una sola inscripción definitiva.
- R15: [x] `apps/bot/test/guild-domain.integration.ts:500` — `rolls back a conflicting move and permits a valid move`. Comprueba error P2002, igualdad exacta del registro previo tras rollback y cambio válido posterior.
- R16: [x] `apps/bot/test/guild-domain.integration.ts:372` — elimina inscripción, verifica supervivencia de la plaza y reutilización por otro jugador.
- R17: [x] `apps/bot/test/guild-domain.integration.ts:100` — `deploys and reapplies both migrations with complete history`. Aplica migraciones sobre esquema nuevo, repite despliegue, comprueba los 16 modelos y dos entradas del historial; las otras pruebas ejercitan las restricciones reales.
- R18: [x] `tools/game-data-importer/test/catalog.integration.ts:695` — `guild R17/R18: preserves imported catalog rows when deploying the additive migration`. Aplica migración histórica aislada, importa catálogo A, despliega la nueva y compara las filas de nueve tablas y el historial antes y después; repite despliegue.
- R19: [x] `tools/game-data-importer/test/catalog.integration.ts:751` — `guild R19: preserves all guild rows through catalog import and revision update`. Comprueba igualdad exacta de los siete modelos antes y después de importar A y actualizar a B, así como altas y bajas del catálogo.
- R20: [x] `apps/bot/test/guild-domain.integration.ts:140` y `:279` — usa `PrismaClient` y `CtaStatus` importados desde `@flaming-darkness/database` para verificar entidades, relaciones y estados persistidos.

## Tareas completadas

- T1: [x] Modelos y enum, generación y exportación pública.
- T2: [x] Migración aditiva con DDL transaccional y CHECK; historial original intacto.
- T3: [x] Suite PostgreSQL del gremio y comprobaciones de catálogo preservadas.
- T4: [x] Conflictos concurrentes, movimiento, rollback, cancelación y liberación de plaza.
- T5: [x] Integración del catálogo previo y actualización con entidades del gremio existentes.
- T6: [x] Contrato documentado en el README del paquete database.
- T7: [x] Verificación completa, limpieza y matriz R1–R20.

## Verificación independiente

Comandos ejecutados el 2026-12-30 durante la revisión, todos con salida 0.

- `pnpm lint` — PASS, 9/9 tareas, cero errores y advertencias.
- `pnpm --filter bot exec tsc --noEmit` — PASS, sin diagnósticos.
- `pnpm --filter web exec tsc -b` — PASS, sin diagnósticos.
- `pnpm test` — PASS, 8/8 tareas y 79 pruebas unitarias, caché válida de Turbo.
- `pnpm --filter bot test:e2e` — PASS, 1/1.
- `pnpm build` — PASS, 7/7 tareas.
- `docker compose --profile test up -d --wait postgres-test` — PASS, servicio Healthy.
- `pnpm --filter bot test:integration` — PASS, 2 archivos, 17/17 pruebas, 28,10 s.
- `pnpm --filter @flaming-darkness/game-data-importer test:integration` — PASS, 1 archivo, 14/14 pruebas, 65,52 s. Ambas suites ejecutadas secuencialmente con URL de pruebas dedicada.
- `docker compose stop postgres-test` y `docker compose rm -f postgres-test` — PASS. La consulta `docker compose --profile test ps -a postgres-test` confirma ausencia de contenedores de pruebas.
- `git diff --exit-code -- packages/database/prisma/migrations/20261223000000_albion_catalog/migration.sql` — PASS, migración histórica preservada.
- `git diff --check` — PASS.

## Checkpoints

- C1: [x] Archivos del harness y documentación principal presentes, plataformas activas configuradas, lint y tipos correctos.
- C2: [x] Única feature en `in_progress`; pruebas anteriores vigentes conservadas; registro de progreso dedicado a la sesión actual.
- C3: [x] Persistencia en database, dependencias existentes, código y nombres en inglés, documentación en español. Restricciones y claves del SQL coherentes con el esquema Prisma, sin cambios de lógica del importador ni módulos anticipados. Sin código de depuración ni TODO nuevos.
- C4: [x] Pruebas automatizadas con verificación de estado, códigos de error y contención real; comandos obligatorios ejecutados en verde.
- C5: [x] Sin artefactos temporales en el árbol, estado `in_progress` conforme a la fase, última sesión cerrada en historial y PostgreSQL descartable retirado. Cierre definitivo con historial, commits y PR pendiente de aceptación humana.
- C6: [x] Documentos SDD presentes en el idioma acordado, requisitos EARS secuenciales, tareas T1–T7 marcadas, evidencia concreta R1–R20 revisada y ejecutada.

## Cambios requeridos

Ninguno. La feature queda aprobada técnicamente y pendiente de aceptación humana antes del cierre Git.
