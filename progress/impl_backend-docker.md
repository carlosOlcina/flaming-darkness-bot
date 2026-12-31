# Implementación — Imagen Docker del backend y bot de Discord

- **Feature:** `backend-docker`
- **Estado:** `in_progress`
- **Especificación:** aprobación humana de la revisión R1–R19 y T1–T7.

## Cambios realizados

- `.dockerignore` y `apps/bot/Dockerfile` incorporan el contexto restringido, compilación Linux, instalación de producción, runtime y comprobación HTTP de salud.
- `packages/database/package.json` y `pnpm-lock.yaml` trasladan la dependencia existente Prisma CLI 7.10.1 a producción sin actualizar sus resoluciones.
- `apps/bot/scripts/docker-entrypoint.sh` valida la URL existente, ejecuta las migraciones versionadas de Prisma, aborta ante fallo y sustituye el proceso mediante `exec` tras éxito.
- `package.json` raíz, `tools/dev/backend-docker-config.test.mjs` y `tools/dev/backend-docker-smoke.test.mjs` incorporan las verificaciones explícitas estática y real.
- `README.md`, `apps/bot/README.md`, `apps/bot/.env.example` y `docs/verification.md` documentan el procedimiento de construcción, arranque, permisos, migraciones y verificación.
- `specs/backend-docker/tasks.md` registra T1–T7 completadas.

## Verificación

| Comando | Resultado observado |
| --- | --- |
| `docker buildx imagetools inspect node:24.14.0-bookworm-slim` | Correcto, digest OCI `sha256:d8e448a56fc63242f70026718378bd4b00f8c82e78d20eefb199224a4d8e33d8`. |
| `docker build --target build --progress plain -f apps/bot/Dockerfile -t flaming-darkness-bot:backend-build-check .` | Código 0, cliente Prisma generado y NestJS compilado en Linux. |
| `docker build --target runtime --progress plain -f apps/bot/Dockerfile -t flaming-darkness-bot:backend-runtime-check .` | Código 0, instalación productiva y reconstrucción selectiva de Prisma CLI y motor realizadas en Linux. |
| `pnpm install --frozen-lockfile` | Código 0, lockfile actualizado solo por reclasificación de Prisma CLI, verificación de políticas de suministro y generación del cliente correctas. |
| `pnpm bot:docker:check` | Código 0, 7/7 pruebas. |
| `pnpm bot:docker:smoke` | Código 0, 13/13 pruebas (12 subpruebas y su prueba principal), duración aproximada 207 s. |
| `pnpm lint` | 9/9 tareas, cero avisos y errores. |
| `pnpm --filter bot exec tsc --noEmit` | Código 0. |
| `pnpm --filter web exec tsc -b` | Código 0. |
| `pnpm test` | 8/8 tareas, 79 pruebas unitarias correctas. |
| `pnpm --filter bot test:e2e` | 1/1 pruebas. |
| `pnpm build` | 7/7 tareas. |
| `docker compose --profile test up -d --wait postgres-test` y `docker compose exec -T postgres-test pg_isready -h postgres-test -U prisma_test -d flaming_darkness_test` | Instancia descartable healthy, acepta conexiones. |
| `pnpm --filter bot test:integration` | 17/17 PostgreSQL, ejecutada tras build con `TEST_DATABASE_URL` local descartable. |
| `pnpm --filter @flaming-darkness/game-data-importer test:integration` | 14/14 PostgreSQL, ejecutada secuencialmente después de la suite del bot con la misma URL de pruebas dedicada. |
| `docker compose stop postgres-test`, `docker compose rm -f postgres-test` | Códigos 0, retirada la instancia descartable. `docker compose ps -a postgres-test` no devuelve contenedores. |
| `git diff --check` | Código 0. |

Docker Desktop estaba detenido inicialmente. Se inició mediante `docker desktop start --detach`, se verificó el servidor Linux amd64 y se utilizaron permisos escalados para acceder al daemon y al registro de dependencias durante las verificaciones.

La primera ejecución de pnpm después del cambio de dependencias quedó esperando la verificación de políticas de suministro con red restringida. Se interrumpió ese intento y se ejecutó correctamente `pnpm install --frozen-lockfile` con acceso al registro. No se desactivaron las políticas de pnpm ni se alteraron las versiones fijadas.

La suite Docker aplicó ambas migraciones sobre PostgreSQL 17 vacío, verificó los modelos reales desde Prisma, comprobó la composición sintética y las filas de historial idénticas después del reinicio y de la ejecución manual, esperó a liberar el bloqueo de la tabla de migraciones antes de responder por HTTP, rechazó una cuenta válida sin permiso de creación y verificó los arranques concurrentes. La suite terminó con todas las aserciones correctas; se verificó también la ausencia de contenedores, redes y etiquetas temporales `backend-smoke-*`. Las dos etiquetas de imágenes de las comprobaciones intermedias (`backend-build-check`, `backend-runtime-check`) se eliminaron expresamente.

## Trazabilidad de requisitos

Los nombres abreviados **config** y **smoke** corresponden a `tools/dev/backend-docker-config.test.mjs` y `tools/dev/backend-docker-smoke.test.mjs`, respectivamente. Ambas suites registraron código 0.

| Requisito | Suite y caso automatizado ejecutado |
| --- | --- |
| R1 | config — `uses exact base image and locked project dependencies`; smoke — `builds runtime image without database or service credentials`; `packages compiled ESM, Prisma CLI and migrations without dev tooling`. |
| R2 | config — `runtime copies only its required compiled workspace and production dependencies`; smoke — `packages compiled ESM, Prisma CLI and migrations without dev tooling`; `automatically deploys migrations on first server startup with no imported data`. |
| R3 | config — `runtime copies only its required compiled workspace and production dependencies`; smoke — `packages compiled ESM, Prisma CLI and migrations without dev tooling`. |
| R4 | config — `Docker context excludes local environment and generated artifacts`; smoke — `builds runtime image without database or service credentials`. |
| R5 | config — `Docker context excludes local environment and generated artifacts`; smoke — `does not include synthetic secret files in build or runtime`. |
| R6 | config — `waits for successful migrate deploy before executing server`; smoke — `reports healthy and runs Node as PID 1 with non-root user` y comprobación de parada en `restarts idempotently preserving data and migrations, including manual deployment`. |
| R7 | config — `waits for successful migrate deploy before executing server`; smoke — `packages compiled ESM, Prisma CLI and migrations without dev tooling`; `automatically deploys migrations on first server startup with no imported data`; `rejects missing URL, invalid URL and rejected database connection`. |
| R8 | smoke — `automatically deploys migrations on first server startup with no imported data`; `serves API on overridden internal port`. |
| R9 | smoke — `rejects missing URL, invalid URL and rejected database connection`. |
| R10 | config — `defines an HTTP healthcheck with bounded timeout and retries`; smoke — `reports healthy and runs Node as PID 1 with non-root user`; `reports unhealthy with no listener`. |
| R11 | config — `waits for successful migrate deploy before executing server`; smoke — `automatically deploys migrations on first server startup with no imported data`; `restarts idempotently preserving data and migrations, including manual deployment`. |
| R12 | smoke — `automatically deploys migrations on first server startup with no imported data`; contiene las consultas Prisma a `albionItem`, `albionCatalogRelease` y `composition`. |
| R13 | config — `waits for successful migrate deploy before executing server`; smoke — `automatically deploys migrations on first server startup with no imported data`; `packages compiled ESM, Prisma CLI and migrations without dev tooling`. |
| R14 | config — `documents reproducible build, migration, import, startup and validation commands`; smoke — `builds runtime image without database or service credentials`; `restarts idempotently preserving data and migrations, including manual deployment`. |
| R15 | config — `Docker verification is explicit and not chained to ordinary project commands`; suites ordinarias del monorepo. |
| R16 | config — `waits for successful migrate deploy before executing server`; smoke — `does not serve HTTP while migrations are blocked`. |
| R17 | config — `waits for successful migrate deploy before executing server`; smoke — `aborts startup when PostgreSQL accepts login but migration lacks schema permissions`. |
| R18 | smoke — `restarts idempotently preserving data and migrations, including manual deployment`. |
| R19 | smoke — `coordinates concurrent server startups against an empty database`. |
