# Revisión — feature albion-asset-import

**Verdict:** APPROVED

## Trazabilidad de requisitos ↔ pruebas

Las rutas `tests/` y `src/source.rs` de la tabla son relativas a `tools/asset-importer/`. Se inspeccionaron las aserciones de las pruebas, además de ejecutar las suites completas.

| Requisito | Pruebas concretas y evidencia revisada |
| --- | --- |
| R1 | [x] `tools/game-data-importer/test/catalog.integration.ts` → `asset R1/R18 exports exact available identities from a consistent current revision`. Comprueba revisión, listas exactas, exclusión de retirados y resultado consistente cuando concurre una importación. |
| R2 | [x] `tools/game-data-importer/test/catalog.integration.ts` → `asset R2 rejects empty and inconsistent provenance, accepts an empty skill list`. `tools/game-data-importer/test/cli.test.ts` → `asset R1/R2 exports only from the database, closes the client and sanitizes errors`, código 5 y error saneado si falla la lectura. |
| R3 | [x] `tests/manifest.rs` → `malformed_manifest_is_rejected`, `manifest_validates_and_orders_identities`. `tests/cli.rs` → `executable_help_and_invalid_preflight_exit_codes`, manifiesto ausente y preflight erróneo sin contactar al origen. |
| R4 | [x] `tests/cli.rs` → `executable_help_and_invalid_preflight_exit_codes`. `tests/batch.rs` → `reexecution_skips_identical_and_updates_changed_without_removing_retired_assets`, flujo independiente con entrada JSON y adaptadores sintéticos. |
| R5 | [x] `tests/source.rs` → `exact_paths_and_interval`, rutas exactas, codificación de @4 y caracteres Unicode, clase y parámetros aprobados. |
| R6 | [x] `tests/source.rs` → `exact_paths_and_interval`, `rejects_nonretryable_responses_and_excess_wait`, `rejects_oversized_streamed_body_without_content_length`. `src/source.rs` → `request_timeout_covers_the_body`. Comprueba intervalo, rechazo de redirección, cuerpo sobredimensionado y timeout de lectura. |
| R7 | [x] `tests/source.rs` → `retries_temporary_errors_and_honors_rate_limit`, `persistent_rate_limit_fails_after_three_attempts`, `rejects_nonretryable_responses_and_excess_wait`. `src/source.rs` → `parses_retry_after_seconds_and_http_dates`. |
| R8 | [x] `tests/source.rs` → `rejects_nonretryable_responses_and_excess_wait`, `tests/processing.rs` → `rejects_invalid_signature_corrupt_png_and_excess_dimensions`, `tests/batch.rs` → `bucket_failure_prevents_source_requests_and_bad_images_prevent_writes`. |
| R9 | [x] `tests/processing.rs` → `preserves_alpha_and_centers_without_cropping_or_upscaling`, `scales_rectangle_and_preserves_opaque_white_pixels`. Comprueba dimensiones, alfa, bordes, conservación de blanco opaco, relación de aspecto y salida determinista. |
| R10 | [x] `tests/key.rs` → `shared_key_vectors_are_exact`, valida claves exactas, unicidad y límites de identidad. |
| R11 | [x] `packages/albion-sdk/test/render.test.ts` → `R10/R11 matches the shared key vectors exactly`, `R3 rejects malformed Unicode and overlong identities`. Comparte vectores JSON con Rust y comprueba unicidad y rechazo de entradas inválidas. |
| R12 | [x] `tests/config.rs` → `explicit_configuration_and_invalid_values`, `tests/storage.rs` → `head_and_put_use_path_style_signature_and_integrity_metadata`. Verifica endpoint, bucket, región, firma SigV4 y path-style. |
| R13 | [x] `tests/config.rs` → `explicit_configuration_and_invalid_values`, `tests/cli.rs` → `executable_help_and_invalid_preflight_exit_codes`, rechazo de parámetros incompletos sin recurrir a perfiles externos. |
| R14 | [x] `tests/storage.rs` → `head_and_put_use_path_style_signature_and_integrity_metadata`, verifica 404, ruta efectiva PUT, bytes íntegros, longitud, MIME y SHA-256. |
| R15 | [x] `tests/batch.rs` → `reexecution_skips_identical_and_updates_changed_without_removing_retired_assets`. Comprueba las tres omisiones y que el total de escrituras permanece en tres. |
| R16 | [x] Misma prueba de lote, cambia imagen y metadatos de forma independiente, comprueba actualizaciones y número constante de claves. |
| R17 | [x] `tests/storage.rs` → `denies_unauthorized_head_and_reports_failed_put`, `tests/batch.rs` → `partial_failures_report_each_identity_and_recover_on_retry`. Comprueba errores HEAD/PUT, ausencia de PUT ante HEAD fallido y recuperación posterior. El adaptador solo expone verificación, HEAD y PUT. |
| R18 | [x] `tests/batch.rs` → `reexecution_skips_identical_and_updates_changed_without_removing_retired_assets`; conserva el objeto retirado con la misma huella. `tools/game-data-importer/test/catalog.integration.ts` excluye identidades retiradas del manifiesto. |
| R19 | [x] `tests/batch.rs` → `partial_failures_report_each_identity_and_recover_on_retry`, `bucket_failure_prevents_source_requests_and_bad_images_prevent_writes`; `tests/cli.rs` → `executable_reports_bucket_failure_as_partial_without_leaking_credentials`. Comprueba sumas, diagnósticos por ID, aborto y error global de bucket. |
| R20 | [x] `tests/cli.rs` → `executable_help_and_invalid_preflight_exit_codes`, `executable_reports_bucket_failure_as_partial_without_leaking_credentials`; el lote parcial devuelve 3 y las pruebas de lote verifican 0 al concluir correctamente. |
| R21 | [x] `tests/config.rs` y `tests/cli.rs`, verifican que secretos ficticios, valores de otros perfiles y respuestas crudas no aparecen en los diagnósticos. |
| R22 | [x] Suite Cargo completa con 21 pruebas, PNG generados, manifiestos y HTTP/S3 simulados en loopback. |

## Tareas completadas

- T1 [x] Contrato y vectores compartidos Rust/TypeScript.
- T2 [x] Exportación consistente y procedencia del catálogo PostgreSQL.
- T3 [x] CLI, validación de manifiesto y configuración.
- T4 [x] Obtención de iconos y procesamiento PNG RGBA.
- T5 [x] Publicación S3 por objeto, idempotencia y conservación de retirados.
- T6 [x] Lote, resultado JSON y recuperación tras errores.
- T7 [x] Documentación operativa, pruebas y evidencia.

Las siete casillas de `specs/albion-asset-import/tasks.md` están marcadas. Las 22 identidades EARS tienen pruebas concretas trazables.

## Alcance y calidad

Se revisaron los archivos nuevos y modificados, incluyendo los contratos de manifiesto y clave, la extracción del auxiliar de procedencia, los módulos Rust de origen, decodificación, almacenamiento y lote, pruebas y documentación. El exportador usa `RepeatableRead` y conserva las comprobaciones del persistidor; no modifica el esquema ni introduce escrituras de catálogo. Los límites de arquitectura permanecen vigentes: Rust recibe una instantánea JSON, opera independientemente del backend y consume únicamente el origen fijo y destino S3 configurado. El SDK expone una función pura de clave en su subpath existente. El procesamiento conserva los píxeles opacos y el canal alfa, centra la imagen y la reduce proporcionalmente cuando procede. Las operaciones de S3 permanecen limitadas a `HeadBucket`, `HeadObject` y `PutObject`. La configuración valida entradas, usa credenciales explícitas y reporta errores mediante códigos saneados; no se introdujeron secretos reales, archivos de iconos obtenidos externamente, dependencias circulares ni TODO sin contexto.

La documentación declara la mutabilidad del proveedor y el alcance de la comprobación de imágenes, así como la necesidad de verificar derechos de uso antes de operar, los permisos del bucket, los límites del lote y la recuperación por reejecución. La comprobación de RustFS real es adicional en esta feature. El protocolo S3 efectivo de la CLI se verificó con un servidor HTTP local, firma y contenido sintéticos, según R22 y `design.md`.

## Verificación independiente

| Comando | Resultado |
| --- | --- |
| `pnpm lint` | PASS, 9/9 tareas, cero errores y avisos. |
| `pnpm --filter bot exec tsc --noEmit` | PASS, código 0. |
| `pnpm --filter web exec tsc -b` | PASS, código 0. |
| `pnpm test --force` | PASS, 8/8 tareas, 0 tareas restauradas de caché, 79 pruebas unitarias (SDK 14, datos 6, database 13, renderer 2, bot 29, web 15). |
| `pnpm --filter bot test:e2e` | PASS, 1/1. |
| `pnpm build` | PASS, 7/7 tareas. |
| `pnpm --filter @flaming-darkness/asset-importer cargo:build` | PASS, `cargo build --locked`. |
| `pnpm --filter @flaming-darkness/asset-importer cargo:test` | PASS, 21/21, `cargo test --locked`, sin avisos. |
| `pnpm --filter bot test:integration` | PASS, 9/9, PostgreSQL real dedicado, 24,15 s. |
| `pnpm --filter @flaming-darkness/game-data-importer test:integration` | PASS, 12/12, PostgreSQL real dedicado, 36,82 s. |
| `git diff --check` | PASS, código 0; avisos de normalización LF/CRLF de Git sin errores de espacios. |

La secuencia ordinaria terminó con código 0 y la suite de pruebas unitarias se repitió sin caché. Los comandos Cargo se ejecutaron con escalado para acceder a las dependencias instaladas. Mediante escalado se inició `postgres-test`, se comprobó su estado healthy y se ejecutaron ambas suites PostgreSQL de forma secuencial con la URL descartable explícita. Al finalizar se detuvo y retiró únicamente `postgres-test` mediante los comandos documentados. No se descargaron iconos de Albion ni se modificaron los servicios persistentes de desarrollo.

## Checkpoints

- C1 [x] Harness y cuatro documentos principales presentes; lint y tipos verdes.
- C2 [x] Única feature `in_progress`, seis anteriores `done`; sesión activa coherente y verificación de regresiones superada.
- C3 [x] Arquitectura, convenciones, separación de responsabilidades, contratos y errores conformes.
- C4 [x] Pruebas concretas de éxito y error, verificaciones obligatorias repetidas con resultados verdes.
- C5 [x] Estado preciso y archivos nuevos propios de la feature, sin artefactos temporales ni secretos; cierre limpio final, commits y PR pendientes de aceptación humana.
- C6 [x] Tres archivos de spec presentes para las siete features activas o completadas, 22 requisitos EARS de la feature con pruebas, siete tareas completadas y tareas de features anteriores cerradas.

## Cambios requeridos

Ninguno. Pendiente aceptación humana antes de marcar `done` y delegar el cierre atómico a `commiter`.
