# Implementación — albion-asset-import

**Resultado:** implementación completada, pendiente de `reviewer` y aceptación humana. Estado `in_progress`.

## Alcance implementado

- Resolución inyectiva de claves S3 por clase e identidad exacta, compartida entre Rust y `@flaming-darkness/albion-sdk/render` mediante vectores JSON sintéticos comunes.
- Exportación `export-assets` del catálogo vigente mediante la misma comprobación de procedencia del persistidor, lectura PostgreSQL Repeatable Read y validación de identidades. Solo se exportan los elementos disponibles. No hay migraciones ni escrituras añadidas a PostgreSQL.
- CLI Cargo independiente, con manifiesto versionado y preflight de configuración S3 explícita, cliente Render HTTP con origen fijo de producción, límites de tiempo/tamaño, reintentos y política 429.
- Procesamiento PNG RGBA 128 × 128 con conservación de alfa y de píxeles opacos, sin recorte ni eliminación de fondo. Redimensionamiento proporcional Lanczos3 cuando procede; centrado con relleno transparente y hash SHA-256 de los bytes de salida.
- Cliente S3 SigV4, `HeadBucket`, `HeadObject`, `PutObject`, claves literales y metadatos de integridad; omite reescrituras iguales, actualiza en la misma clave y conserva retirados. Informe JSON con recuentos, fallos parciales y errores saneados. No se descargaron iconos reales ni se contactó con buckets de producción.

## Archivos

| Ruta | Cambio |
| --- | --- |
| `packages/albion-sdk/src/render/index.ts`, `test/render.test.ts`, `test/fixtures/asset-key-cases.json` | Contrato TypeScript puro y pruebas compartidas. |
| `tools/game-data-importer/src/catalog-revision.ts`, `src/export-asset-manifest.ts` | Auxiliar de procedencia extraído y exportador consistente. |
| `tools/game-data-importer/src/cli.ts`, `src/types.ts`, `src/persist-catalog.ts` | Nuevo comando y reutilización de verificación del catálogo. |
| `tools/game-data-importer/test/cli.test.ts`, `test/catalog.integration.ts` | Exportación, cierre, errores, ausencia de descarga, revisión concurrente y datos retirados. |
| `tools/asset-importer/Cargo.toml`, `Cargo.lock` | Dependencias Cargo explícitas y lock reproducible. |
| `tools/asset-importer/src/main.rs`, `lib.rs`, `key.rs`, `manifest.rs`, `config.rs` | Entrada de CLI, validación y claves. |
| `tools/asset-importer/src/source.rs`, `processing.rs`, `storage.rs`, `batch.rs`, `report.rs` | Obtención, procesamiento, publicación e informe. |
| `tools/asset-importer/tests/{key,manifest,config,source,processing,storage,batch,cli}.rs`, `tests/common/mod.rs` | Pruebas Rust y servidores HTTP/S3 simulados en loopback. |
| `.gitignore`, `tools/asset-importer/README.md`, `tools/game-data-importer/README.md`, `docs/verification.md` | Exclusión del manifiesto operativo y procedimiento de uso, credenciales, verificación y límites. |
| `specs/albion-asset-import/tasks.md`, `progress/current.md`, `progress/impl_albion-asset-import.md` | Trazabilidad de siete tareas y evidencia de ejecución. |

## Trazabilidad R1–R22

Las rutas Rust abreviadas de esta matriz son relativas a `tools/asset-importer/`.

| Requisito | Prueba automatizada concreta |
| --- | --- |
| R1 | `tools/game-data-importer/test/catalog.integration.ts` — `asset R1/R18 exports exact available identities from a consistent current revision`; `test/cli.test.ts` — `asset R1/R2 exports only from the database, closes the client and sanitizes errors`. |
| R2 | `tools/game-data-importer/test/catalog.integration.ts` — `asset R2 rejects empty and inconsistent provenance, accepts an empty skill list`; `test/cli.test.ts` — `asset R1/R2 exports only from the database, closes the client and sanitizes errors`. |
| R3 | `tests/manifest.rs` — `manifest_validates_and_orders_identities`, `malformed_manifest_is_rejected`; `tests/cli.rs` — `executable_help_and_invalid_preflight_exit_codes`; `packages/albion-sdk/test/render.test.ts` — `R3 rejects malformed Unicode and overlong identities`. |
| R4 | `tests/cli.rs` — `executable_help_and_invalid_preflight_exit_codes`; `tests/batch.rs` — `reexecution_skips_identical_and_updates_changed_without_removing_retired_assets` (ejecución independiente por adaptadores). |
| R5 | `tests/source.rs` — `exact_paths_and_interval`, `rejects_nonretryable_responses_and_excess_wait`. |
| R6 | `tests/source.rs` — `exact_paths_and_interval`, `rejects_nonretryable_responses_and_excess_wait`, `rejects_oversized_streamed_body_without_content_length`; `src/source.rs` — `request_timeout_covers_the_body`. |
| R7 | `tests/source.rs` — `retries_temporary_errors_and_honors_rate_limit`, `persistent_rate_limit_fails_after_three_attempts`, `rejects_nonretryable_responses_and_excess_wait`; `src/source.rs` — `parses_retry_after_seconds_and_http_dates`. |
| R8 | `tests/source.rs` — `rejects_nonretryable_responses_and_excess_wait`; `tests/processing.rs` — `rejects_invalid_signature_corrupt_png_and_excess_dimensions`; `tests/batch.rs` — `bucket_failure_prevents_source_requests_and_bad_images_prevent_writes`. |
| R9 | `tests/processing.rs` — `preserves_alpha_and_centers_without_cropping_or_upscaling`, `scales_rectangle_and_preserves_opaque_white_pixels`. |
| R10 | `tests/key.rs` — `shared_key_vectors_are_exact`. |
| R11 | `packages/albion-sdk/test/render.test.ts` — `R10/R11 matches the shared key vectors exactly`, `R3 rejects malformed Unicode and overlong identities`. |
| R12 | `tests/config.rs` — `explicit_configuration_and_invalid_values`; `tests/storage.rs` — `head_and_put_use_path_style_signature_and_integrity_metadata`. |
| R13 | `tests/config.rs` — `explicit_configuration_and_invalid_values`; `tests/cli.rs` — `executable_help_and_invalid_preflight_exit_codes`. |
| R14 | `tests/storage.rs` — `head_and_put_use_path_style_signature_and_integrity_metadata`; `tests/batch.rs` — `reexecution_skips_identical_and_updates_changed_without_removing_retired_assets`. |
| R15 | `tests/batch.rs` — `reexecution_skips_identical_and_updates_changed_without_removing_retired_assets` (segundo lote sin PUT). |
| R16 | `tests/batch.rs` — `reexecution_skips_identical_and_updates_changed_without_removing_retired_assets` (cambio de bytes y metadatos). |
| R17 | `tests/storage.rs` — `denies_unauthorized_head_and_reports_failed_put`; `tests/batch.rs` — `partial_failures_report_each_identity_and_recover_on_retry`. |
| R18 | `tests/batch.rs` — `reexecution_skips_identical_and_updates_changed_without_removing_retired_assets`; `tools/game-data-importer/test/catalog.integration.ts` — `asset R1/R18 exports exact available identities from a consistent current revision`. |
| R19 | `tests/batch.rs` — `partial_failures_report_each_identity_and_recover_on_retry`, `bucket_failure_prevents_source_requests_and_bad_images_prevent_writes`; `tests/cli.rs` — `executable_reports_bucket_failure_as_partial_without_leaking_credentials`. |
| R20 | `tests/cli.rs` — `executable_help_and_invalid_preflight_exit_codes`, `executable_reports_bucket_failure_as_partial_without_leaking_credentials`; `tests/batch.rs` — `partial_failures_report_each_identity_and_recover_on_retry`, `reexecution_skips_identical_and_updates_changed_without_removing_retired_assets`. |
| R21 | `tests/cli.rs` — `executable_help_and_invalid_preflight_exit_codes`, `executable_reports_bucket_failure_as_partial_without_leaking_credentials`; `tests/config.rs` — `explicit_configuration_and_invalid_values`. |
| R22 | Suite `cargo:test` (21 pruebas) con imágenes sintéticas, manifiestos de prueba, almacenamiento de prueba y servidor HTTP de loopback. |

## Verificación

Las verificaciones de TypeScript se ejecutaron después de su última modificación. Las de Cargo se repitieron después de sus últimas modificaciones. Se usó caché normal de Turbo y Cargo.

| Comando | Resultado |
| --- | --- |
| `pnpm lint` | PASS, 9/9 tareas, cero errores y avisos. |
| `pnpm --filter bot exec tsc --noEmit` | PASS, código 0. |
| `pnpm --filter web exec tsc -b` | PASS, código 0. |
| `pnpm test` | PASS, 8/8 tareas, 79 pruebas unitarias (SDK 14, importador datos 6, database 13, renderer 2, bot 29, web 15). |
| `pnpm --filter bot test:e2e` | PASS, 1/1. |
| `pnpm build` | PASS, 7/7 tareas. |
| `pnpm --filter bot test:integration` | PASS, 9/9, PostgreSQL real descartable, 21,38 s. |
| `pnpm --filter @flaming-darkness/game-data-importer test:integration` | PASS, 12/12, PostgreSQL real descartable, 41,66 s. |
| `pnpm --filter @flaming-darkness/asset-importer cargo:build` | PASS, Cargo locked. |
| `pnpm --filter @flaming-darkness/asset-importer cargo:test` | PASS, 21/21, Cargo locked, cero avisos. |
| `git diff --check` | PASS, código 0; avisos de conversión LF/CRLF de Git sin errores de espacios. |

La primera descarga de paquetes Cargo requirió escalado autorizado por resolución DNS de crates.io dentro del sandbox. Docker Desktop estaba detenido; se inició mediante escalado, se levantó y comprobó `postgres-test`, se ejecutaron las dos suites de integración de forma secuencial y se detuvo y retiró únicamente el contenedor descartable. El primer servidor simulado Rust heredaba sockets no bloqueantes al aceptar conexiones bajo Windows; se corrigió y la suite final completa está verde. El smoke de RustFS real es adicional a los requisitos de esta feature; el procedimiento existente se documentó y el protocolo S3 de la CLI se comprobó directamente mediante simulación HTTP firmada y datos sintéticos.

T1–T7 marcadas completas. La sesión queda activa para revisión y posterior aceptación humana; sin commits ni PR todavía.
