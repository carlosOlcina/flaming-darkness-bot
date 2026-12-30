# Revisión — feature `backend-docker`

**Veredicto**: `APPROVED`

## Trazabilidad de requisitos ↔ pruebas

Se inspeccionaron las aserciones efectivas de `tools/dev/backend-docker-config.test.mjs` (config) y `tools/dev/backend-docker-smoke.test.mjs` (smoke). Cada prueba nueva contiene sus IDs de requisito; las dos suites finalizaron correctamente en esta revisión independiente.

- R1 [x] config → `uses exact base image and locked project dependencies`; smoke → `builds runtime image without database or service credentials` y `packages compiled ESM, Prisma CLI and migrations without dev tooling`. Verifica digest, pnpm fijo, instalación congelada, construcción real y Node 24 Linux.
- R2 [x] config → `runtime copies only its required compiled workspace and production dependencies`; smoke → `packages compiled ESM, Prisma CLI and migrations without dev tooling`. Inspecciona los archivos compilados, imports ESM, versión Prisma CLI 7.10.1 y los SQL versionados; el arranque real utiliza su motor.
- R3 [x] smoke → `packages compiled ESM, Prisma CLI and migrations without dev tooling`. Comprueba ausencia de frontend, importadores, fuentes y módulos exclusivamente de desarrollo; config verifica las copias específicas y las dependencias.
- R4 [x] smoke → `builds runtime image without database or service credentials`. Construye antes de crear PostgreSQL y con entorno de prueba sin variables de servicios; devuelve estado exitoso.
- R5 [x] smoke → `does not include synthetic secret files in build or runtime`. Comprueba contexto Docker con señuelos en rutas raíz/anidadas y ausencia del marcador en archivos e historial; config comprueba los patrones de exclusión.
- R6 [x] smoke → `reports healthy and runs Node as PID 1 with non-root user` y `restarts idempotently preserving data and migrations, including manual deployment`. Verifica UID, PID 1, comando efectivo y parada acotada por SIGTERM.
- R7 [x] smoke → `packages compiled ESM, Prisma CLI and migrations without dev tooling`, `automatically deploys migrations on first server startup with no imported data` y `rejects missing URL, invalid URL and rejected database connection`. Comprueba metadata sin variables privadas, lectura de credenciales de ejecución y ausencia de las contraseñas sintéticas en los logs de error.
- R8 [x] smoke → `automatically deploys migrations on first server startup with no imported data` y `serves API on overridden internal port`. Ambos puertos devuelven 200 y `Hello World!`.
- R9 [x] smoke → `rejects missing URL, invalid URL and rejected database connection`. Verifica estado de salida distinto de cero, ausencia de HTTP y mensajes de error esperados.
- R10 [x] config → `defines an HTTP healthcheck with bounded timeout and retries`; smoke → `reports healthy and runs Node as PID 1 with non-root user` y `reports unhealthy with no listener`. Comprueba los estados reales de Docker.
- R11 [x] smoke → `automatically deploys migrations on first server startup with no imported data` y `restarts idempotently preserving data and migrations, including manual deployment`. Historial de las dos migraciones finalizadas y nueva ejecución del despliegue durante el reinicio.
- R12 [x] smoke → `automatically deploys migrations on first server startup with no imported data`. Consulta con Prisma, desde la imagen, los modelos `albionItem`, `albionCatalogRelease` y `composition`.
- R13 [x] config → `waits for successful migrate deploy before executing server`; smoke → `automatically deploys migrations on first server startup with no imported data` y `packages compiled ESM, Prisma CLI and migrations without dev tooling`. Ausencia de importadores en la imagen y recuentos cero después de desplegar el esquema.
- R14 [x] config → `documents reproducible build, migration, import, startup and validation commands`; smoke ejecuta la construcción, los arranques y el despliegue manual documentados.
- R15 [x] config → `Docker verification is explicit and not chained to ordinary project commands`. Se ejecutaron los comandos ordinarios del monorepo independientemente de las dos suites Docker.
- R16 [x] smoke → `does not serve HTTP while migrations are blocked`. Un bloqueo exclusivo de PostgreSQL espera la ejecución de Prisma; el servidor permanece sin HTTP hasta liberar el bloqueo, y después responde correctamente.
- R17 [x] smoke → `aborts startup when PostgreSQL accepts login but migration lacks schema permissions`. Credenciales funcionales sin CREATE en el esquema, código no cero, sin HTTP ni tablas creadas.
- R18 [x] smoke → `restarts idempotently preserving data and migrations, including manual deployment`. Compara las entradas completas del historial, los datos de una composición sintética y el resultado de migración manual.
- R19 [x] smoke → `coordinates concurrent server startups against an empty database`. Dos arranques simultáneos de la misma imagen, modelo consultable e historial con un único registro exitoso por migración; recuperación contemplada ante fallo de bloqueo.

## Tareas completadas

- T1 [x] Dockerfile, contexto, compilación Linux y versiones fijadas.
- T2 [x] Dependencias productivas y Prisma CLI con los artefactos necesarios; runtime sin root y HEALTHCHECK.
- T3 [x] Validación de URL, migración automática con bloqueo consultivo, salida inmediata ante fallo y exec del servidor.
- T4 [x] Suite estática y comando explícito.
- T5 [x] Smoke real con PostgreSQL aislado, fallos, reinicio, espera, concurrencia, migración manual y limpieza.
- T6 [x] Documentación operativa y contrato de configuración.
- T7 [x] Verificación completa, evidencia y trazabilidad en `progress/impl_backend-docker.md`.

## Verificación independiente

| Comando | Resultado |
| --- | --- |
| `pnpm lint` | PASS, 9/9 tareas, cero avisos y errores. |
| `pnpm --filter bot exec tsc --noEmit` | PASS, código 0. |
| `pnpm --filter web exec tsc -b` | PASS, código 0. |
| `pnpm test` | PASS, 8/8 tareas, 79 pruebas unitarias, caché normal de Turbo. |
| `pnpm --filter bot test:e2e` | PASS, 1/1 pruebas. |
| `pnpm build` | PASS, 7/7 tareas. |
| `pnpm bot:docker:check` | PASS, 7/7 pruebas. |
| `pnpm bot:docker:smoke` | PASS, 13/13 pruebas, 76 s, código 0. |
| `docker compose --profile test up -d --wait postgres-test` y `pg_isready` | PASS, PostgreSQL descartable healthy y accesible por TCP. |
| `pnpm --filter bot test:integration` | PASS, 17/17 PostgreSQL, 2 archivos. |
| `pnpm --filter @flaming-darkness/game-data-importer test:integration` | PASS, 14/14 PostgreSQL, 1 archivo. |
| `docker compose stop postgres-test` y `docker compose rm -f postgres-test` | PASS, retirada la instancia de prueba; `docker compose ps -a postgres-test` sin contenedores. |
| Inspección Docker posterior a smoke | PASS, sin contenedores, redes ni etiquetas temporales `backend-smoke-*`. |
| `git diff --check` | PASS, código 0. |

Ambas integraciones PostgreSQL se ejecutaron después del build y secuencialmente con la URL local descartable explícita. Las pruebas Docker usaron el daemon Linux mediante acceso escalado, una red aislada y datos sintéticos, sin modificar datos de desarrollo. Las integraciones y las pruebas smoke terminaron con código 0 y retiraron sus recursos. La caché normal de Turbo se utilizó para lint, build y las unitarias ordinarias, sin omitir los comandos. La E2E, smoke, estáticas e integraciones se ejecutaron realmente durante la revisión.

## Checkpoints

### C1 — Harness completo [x]

- [x] Archivos base, entradas de agentes y directorios de plataformas configuradas existentes.
- [x] Cuatro documentos de referencia existentes.
- [x] Lint sin avisos ni errores.

### C2 — Estado coherente [x]

- [x] Única feature `in_progress`, `backend-docker`.
- [x] Features cerradas con pruebas y sus informes de verificación; regresión ordinaria actual correcta.
- [x] `progress/current.md` describe la sesión activa y las dos aprobaciones de especificación.

### C3 — Arquitectura y calidad [x]

- [x] Se mantienen los límites del backend y del paquete database; el runtime contiene el grafo de producción y la CLI necesaria para migración. Prisma CLI cambia de clasificación conservando sus resoluciones del lockfile.
- [x] Dockerfile multietapa, script POSIX con finales LF garantizados por `apps/bot/.gitattributes`, validación de configuración existente, `set -eu`, propagación de código de error y `exec` tras éxito. Sin copias de credenciales ni artefactos del host.
- [x] Bloqueo consultivo de Prisma conservado, documentación de permisos DDL, reintentos y órdenes manuales; importadores independientes. Sin nuevos ciclos, logs de depuración ni TODO sin contexto.

### C4 — Verificación real [x]

- [x] Pruebas estáticas y reales específicas trazadas a requisitos, incluyendo casos de éxito y fallo.
- [x] Comandos obligatorios y específicos completados con éxito según la tabla de verificación.

### C5 — Cierre limpio [x] (cierre posterior a aceptación humana)

- [x] Sin archivos temporales ni secretos sin ignorar; los cambios no rastreados corresponden a los entregables planificados de esta feature.
- [x] La sesión cerrada anterior está registrada en `progress/history.md`.
- [x] Estado `in_progress` coherente con la espera de aceptación.
- [x] Commits y PR se registrarán después de la aceptación humana según `docs/specs.md`.

### C6 — Spec Driven Development [x]

- [x] Todas las features SDD activas o cerradas contienen requirements, design y tasks; la feature actual está en español.
- [x] R1–R19 utilizan EARS en español, con IDs estables y una cláusula normativa.
- [x] T1–T7 marcadas, con trazabilidad y sin desviaciones; las features cerradas no contienen tareas sin marcar.
- [x] Todos los requisitos R1–R19 cuentan con pruebas concretas inspeccionadas y ejecutadas.

## Cambios requeridos

Ninguno. La feature queda aprobada técnicamente y pendiente de la aceptación humana para su cierre.
