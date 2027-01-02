# Revisión — API de composiciones, parties y roles de combate (`composition-management-api`)

**Veredicto:** APPROVED

## Trazabilidad de requisitos ↔ pruebas

Se contrastaron las aserciones de las pruebas con los 46 requisitos EARS de la especificación aprobada. Las rutas de archivo corresponden a `apps/bot/`, salvo indicación expresa. Los títulos citados corresponden a las pruebas ejecutadas.

| Requisito | Resultado y evidencia concreta |
| --- | --- |
| R1 | [x] `test/composition.e2e-spec.ts` — `protects all routes before accessing persistence`: las cinco rutas devuelven 401 sin sesión o con sesión revocada. |
| R2 | [x] `test/composition.e2e-spec.ts` — `protects all routes before accessing persistence`: las cinco rutas rechazan con 403 al miembro que ha salido del gremio. |
| R3 | [x] `test/composition.e2e-spec.ts` — `grants creation only, immediately applies revocation and fails closed`: PATCH y DELETE devuelven 403 aun con permiso individual de creación y no ejecutan persistencia. |
| R4 | [x] `test/composition.e2e-spec.ts` — `protects all routes before accessing persistence`: escrituras con origen ausente, ajeno o combinado devuelven 403 y no llaman al repositorio. |
| R5 | [x] `test/composition.e2e-spec.ts` — `protects all routes before accessing persistence` y `creates, queries, renames and removes via the public contract`: cabeceras de no caché y referencia en respuestas denegadas y correctas. |
| R6 | [x] `test/composition.e2e-spec.ts` — `creates, queries, renames and removes via the public contract` y `grants creation only, immediately applies revocation and fails closed`: POST 201 como administrador y como miembro delegado. La integración `creates ordered trees including duplicate names and batched capacity, and lists in deterministic order` comprueba la persistencia real. |
| R7 | [x] `test/composition.integration.ts` — `creates ordered trees including duplicate names and batched capacity, and lists in deterministic order`: posiciones consecutivas verificadas en parties, roles y las 1001 plazas de un rol. |
| R8 | [x] `test/composition.e2e-spec.ts` — `creates, queries, renames and removes via the public contract`: party sin nombre devuelve `Party 1`; integración comprueba el árbol persistido. |
| R9 | [x] `test/composition.e2e-spec.ts` — `creates, queries, renames and removes via the public contract`: segunda party conserva `Flank`. |
| R10 | [x] `test/composition.integration.ts` — `creates ordered trees including duplicate names and batched capacity, and lists in deterministic order`: 1005 plazas persistidas, IDs individuales y capacidades verificadas. |
| R11 | [x] `src/composition/composition.service.spec.ts` — `rejects empty structure`; `test/composition.e2e-spec.ts` — `validates inputs and maps expected and unexpected repository errors`: arreglos de parties o roles vacíos devuelven 400. |
| R12 | [x] `src/composition/composition.service.spec.ts` — `rejects invalid capacity`: cero, negativo, fracción y cadena rechazados. El caso HTTP devuelve 400. |
| R13 | [x] `src/composition/composition.service.spec.ts` — `rejects invalid names` y `normalizes names and accepts technical limits`: verifica cadenas vacías, nulas, superiores a 100 y normalización en los distintos niveles. E2E comprueba 400. |
| R14 | [x] `src/composition/composition.service.spec.ts` — `normalizes names and accepts technical limits` y `rejects invalid capacity`: acepta el máximo PostgreSQL Int y rechaza el superior; `test/composition.e2e-spec.ts` comprueba 400 del exceso. |
| R15 | [x] `src/composition/composition.service.spec.ts` — `rejects unknown fields at all levels`: objetos estrictos para composición, party, rol y cambio de nombre; E2E verifica error 400. |
| R16 | [x] `test/composition.integration.ts` — `creates ordered trees including duplicate names and batched capacity, and lists in deterministic order`: dos composiciones con igual nombre, parties repetidas y roles repetidos, cada composición con su ID independiente. |
| R17 | [x] `test/composition.integration.ts` — `rolls back the full tree if a subsequent slot write fails`: trigger de prueba provoca fallo y el recuento de las cuatro tablas queda idéntico. |
| R18 | [x] `test/composition.integration.ts` — `creates ordered trees including duplicate names and batched capacity, and lists in deterministic order`: listado vacío, orden descendente temporal y desempate ascendente por ID; E2E consulta HTTP 200 como miembro. |
| R19 | [x] `test/composition.integration.ts` — `creates ordered trees including duplicate names and batched capacity, and lists in deterministic order`: lectura completa coincide con el árbol creado; E2E comprueba GET 200. |
| R20 | [x] `test/composition.e2e-spec.ts` — `creates, queries, renames and removes via the public contract`: PATCH 200 con nombre normalizado y árbol intacto; integración confirma persistencia. |
| R21 | [x] `test/composition.integration.ts` — `renames only the available template name and preserves CTA and signup data`: intento de cambio de estructura rechazado y lectura posterior idéntica. |
| R22 | [x] `test/composition.integration.ts` — `soft deletes an unused composition without affecting other templates and rolls back a failed deletion`: marca temporal y rollback ante fallo; `test/composition.e2e-spec.ts` confirma DELETE 204 sin cuerpo. |
| R23 | [x] `test/composition.integration.ts` — `preserves past CTA in %s and rejects present and future CTA`: igualdad exacta del instante y fecha futura se comprueban por separado en los tres estados. E2E confirma 409. |
| R24 | [x] `test/composition.integration.ts` — `renames only the available template name and preserves CTA and signup data`: comparación exacta de CTA e inscripción antes y después. |
| R25 | [x] `test/composition.integration.ts` — `serializes CTA %s before deletion and rejects deletion` y `serializes deletion before CTA %s and rejects CTA write`: conexiones independientes, detección de espera por bloqueo y verificación del resultado y estado final para inserción y reprogramación en ambas órdenes. |
| R26 | [x] `test/composition.e2e-spec.ts` — `validates inputs and maps expected and unexpected repository errors`: GET, PATCH y DELETE de UUID inválido devuelven 400. |
| R27 | [x] `test/composition.e2e-spec.ts` — `validates inputs and maps expected and unexpected repository errors`, y `test/composition.integration.ts` — `preserves past CTA in %s and rejects present and future CTA`: los tres métodos devuelven error de recurso ausente y la integración comprueba los tres sobre una composición eliminada. |
| R28 | [x] `src/composition/composition.service.spec.ts` — `preserves domain errors and translates storage failures for every operation`: cada operación convierte errores inesperados a error de dominio 503; E2E verifica ausencia de detalles privados. |
| R29 | [x] `test/composition.e2e-spec.ts` — `grants creation only, immediately applies revocation and fails closed`: creación sin autorización individual devuelve 403 antes de llamar a persistencia. |
| R30 | [x] `test/auth.integration.ts` — `persists, preserves and revokes individual grants`: la concesión se persiste y se recupera mediante un servicio y repositorio nuevos. |
| R31 | [x] `test/auth.integration.ts` — `persists, preserves and revokes individual grants`: actualización mediante lista vacía revoca la concesión y se verifica en nueva lectura. |
| R32 | [x] `test/auth.e2e-spec.ts` — `grants and revokes a member permission without another session`: GET y PUT administrativos se deniegan con 403 al miembro. |
| R33 | [x] `src/auth/guild-permission.service.spec.ts` — `rejects invalid, duplicate, external and role grants and stale writes`; `test/auth.e2e-spec.ts` — `grants and revokes a member permission without another session`: se prueban ID incorrecto, duplicado, usuario externo, entrada vacía, permiso desconocido y estado de revisión sin modificar. |
| R34 | [x] `test/auth.integration.ts` — `persists, preserves and revokes individual grants`: escritura con revisión obsoleta no prospera; prueba unitaria de permisos verifica una sola escritura ganadora entre dos simultáneas. |
| R35 | [x] `test/auth.integration.ts` — `persists, preserves and revokes individual grants`: política histórica sin campo individual se lee como lista vacía. |
| R36 | [x] `test/auth.integration.ts` — `persists, preserves and revokes individual grants`: actualización que omite `userGrants` conserva concesión; E2E comprueba la revisión incrementada. |
| R37 | [x] `test/auth.e2e-spec.ts` — `grants and revokes a member permission without another session`: GET me devuelve los permisos efectivos del miembro y administrador. |
| R38 | [x] `test/composition.e2e-spec.ts` — `grants creation only, immediately applies revocation and fails closed`: misma cookie, creación denegada antes del grant, permitida después y denegada tras revocación. |
| R39 | [x] `test/auth.e2e-spec.ts` — `grants and revokes a member permission without another session`: `composition.create` concedido mediante roleGrants devuelve 400. |
| R40 | [x] `test/composition.integration.ts` — `preserves past CTA in %s and rejects present and future CTA`: se conservan CTA pasados de todos los estados, inscripción, identificadores de plazas y marca temporal. |
| R41 | [x] `test/composition.integration.ts` — `preserves past CTA in %s and rejects present and future CTA`: la lista posterior excluye la composición retirada y su detalle devuelve error de no encontrada. |
| R42 | [x] `test/composition.integration.ts` — `rejects new and changed CTA relationships to a retired template while permitting historical edits`: INSERT SQL PostgreSQL falla mediante SQLSTATE 23514 y restricción `Cta_composition_available`. |
| R43 | [x] `test/composition.integration.ts` — `rejects new and changed CTA relationships to a retired template while permitting historical edits`: UPDATE SQL de composición y de fecha rechaza la reutilización; actualizar estado histórico sigue siendo posible. |
| R44 | [x] `test/auth.integration.ts` — `upgrade a populated guild and Albion catalog preserving historical relationships`: migración sobre árbol poblado con CTA, signup, catálogo y política histórica; todas las relaciones conservadas y deletedAt nulo. Se verifica asimismo el historial completo mediante las suites de dominio, importador y Docker. |
| R45 | [x] `test/auth.e2e-spec.ts` — `serves defaults, validates role and revisions atomically, and filters obsolete grants` y `grants and revokes a member permission without another session`: GET devuelve el permiso con scope user y las concesiones vigentes. |
| R46 | [x] `test/composition.e2e-spec.ts` — `grants creation only, immediately applies revocation and fails closed`: fallo de lectura de la política devuelve 503 y no invoca la creación. |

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

## Verificación independiente

Se repitieron los comandos sobre el árbol final, tras el ajuste de la prueba de igualdad temporal. La caché ordinaria de Turborepo reutilizó resultados asociados a las entradas actuales. Las pruebas nuevas de integración, E2E y Docker se ejecutaron realmente. Los dos comandos PostgreSQL se ejecutaron secuencialmente sobre la instancia descartable y con la URL de prueba explícita.

| Comando | Resultado |
| --- | --- |
| `pnpm lint` | PASS — 10/10 tareas Turbo, cero errores y avisos. |
| `pnpm --filter bot exec tsc --noEmit` | PASS |
| `pnpm --filter web exec tsc -b` | PASS |
| `pnpm test` | PASS — 141 pruebas, 91 del bot, 9/9 tareas Turbo. |
| `pnpm --filter bot test:e2e` | PASS — 36/36 pruebas en cuatro archivos. |
| `pnpm build` | PASS — 7/7 tareas. |
| `pnpm --filter bot test:integration` | PASS — 35/35 pruebas en cuatro archivos, 148,45 s. |
| `pnpm --filter @flaming-darkness/game-data-importer test:integration` | PASS — 14/14 pruebas, 139,09 s. |
| `pnpm bot:docker:check` | PASS — 9/9 pruebas. |
| `pnpm bot:docker:smoke` | PASS — 15/15 pruebas, 332,45 s. |
| `docker compose stop postgres-test` y `docker compose rm -f postgres-test` | PASS — instancia descartable retirada. |
| `git diff --check` | PASS — cambios rastreados sin errores. |

## Checkpoints

- C1: [x] Archivos base, documentos, entradas activas y configuraciones de plataformas disponibles. Verificación estática y tipos verdes.
- C2: [x] Una única feature `in_progress`, con progreso e informe coherentes. Las regresiones de las features previas pasan.
- C3: [x] Contratos compartidos, módulo NestJS con servicios y repositorio inyectables, migración en el paquete database, guards de miembro/origen y permiso individual. Se verificó el CAS de la política, la consulta vigente después de cada autorización, la validación estricta, la transacción completa del árbol y el bloqueo común con el trigger de CTA. Sin dependencias circulares ni código de depuración añadido.
- C4: [x] Todas las suites obligatorias ejecutadas y verdes, incluidos PostgreSQL y humo real de Docker.
- C5: [x] Los archivos nuevos pertenecen a la feature, sin artefactos temporales ni secretos. Sigue `in_progress` hasta la segunda aceptación humana. Historial y registro de commits/PR se completan después de esa aceptación.
- C6: [x] Los SDD activos y cerrados tienen sus tres documentos, las tareas de features cerradas están marcadas y la presente feature cubre los 46 requisitos numerados en EARS, con sus diez tareas completadas.

## Cambios requeridos

Ninguno. La feature cumple la especificación aprobada y está preparada para la segunda aprobación humana del flujo SDD.
