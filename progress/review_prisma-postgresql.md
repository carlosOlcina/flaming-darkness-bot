# Revisión — prisma-postgresql

**Veredicto:** APPROVED

Fecha: 2026-12-22. Segunda revisión independiente de la implementación de la especificación aprobada por el usuario. Incluye la comprobación de la corrección solicitada en la primera revisión.

## Trazabilidad de requisitos ↔ pruebas

- R1: [x] `apps/bot/test/prisma-workspace.spec.ts` → `generates the client without database credentials`; genera realmente el cliente en una ruta temporal y comprueba su exportación y sus imports ESM.
- R2: [x] `apps/bot/test/prisma.integration.ts` → `resolves one compiled Prisma service through Nest and queries PostgreSQL`; importa los artefactos compilados y comprueba la identidad del proveedor.
- R3: [x] `apps/bot/src/prisma/prisma.service.spec.ts` → `passes DATABASE_URL to the PostgreSQL adapter` comprueba la inyección directa. `apps/bot/test/prisma-workspace.spec.ts` → `passes DATABASE_URL only to the backend development task in strict Turbo mode` ejecuta la CLI real y comprueba que la URL privada llega al bot mediante `pnpm dev` y se excluye del entorno web y global.
- R4: [x] `apps/bot/src/prisma/database-url.spec.ts` → casos ausentes, vacíos, inválidos y protocolos incompatibles; verifica el mensaje seguro. `prisma.service.spec.ts` comprueba el rechazo antes de construir el adaptador.
- R5: [x] `apps/bot/test/prisma.integration.ts` → `resolves one compiled Prisma service through Nest and queries PostgreSQL` comprueba el resultado exacto de la consulta. El informe de implementación recoge además la prueba exitosa del arranque real `pnpm dev` con la URL del PostgreSQL descartable suministrada mediante el entorno.
- R6: [x] `apps/bot/src/prisma/prisma.service.spec.ts` → `rejects startup and disconnects when PostgreSQL is unavailable during %s`; comprueba tanto fallo de conexión como fallo de consulta, desconexión y mensaje seguro. También comprueba el fallo de limpieza.
- R7: [x] `apps/bot/src/prisma/prisma.service.spec.ts` → `connects once, queries PostgreSQL and disconnects Prisma when Nest closes its module` comprueba la desconexión real del doble mediante el ciclo de vida de Nest y el mensaje ante fallo de cierre.
- R8: [x] `apps/bot/test/prisma-workspace.spec.ts` → `configures PostgreSQL and a versionable migrations directory with no business models`; ejecuta la validación del esquema, inspecciona el proveedor y la carpeta de migraciones. Se comprobó que contiene únicamente `.gitkeep`.
- R9: [x] `apps/bot/test/prisma-workspace.spec.ts` → `exposes the Prisma migrate dev command` verifica la declaración del script y la ayuda ejecutada de Prisma CLI. El informe de implementación recoge el resultado de `migrate dev` en una base descartable, sin cambios de esquema.
- R10: [x] `apps/bot/test/prisma.integration.ts` → `deploys the current schema without domain migrations` y `applies a temporary migration only once and preserves its data`; la migración temporal se genera desde una fixture, se aplica y se verifica su historial único y la conservación del dato al repetir el despliegue. La fixture se limpia en `finally`.
- R11: [x] `apps/bot/test/app.e2e-spec.ts` → `GET / works with isolated persistence` comprueba HTTP 200 y contenido anterior sin `DATABASE_URL`, con el proveedor sustituido. Las suites ordinarias pasaron sin las dos variables de persistencia.
- R12: [x] `apps/bot/test/prisma-test-database.spec.ts` → `rejects unsafe integration targets before connecting` y `accepts a dedicated local database URL`; comprueba destino explícito, host, puerto, base y ausencia de parámetros, incluso con `DATABASE_URL` presente. La suite evalúa el guard antes de construir el contexto Nest o invocar migraciones.
- R13: [x] `apps/bot/test/prisma-workspace.spec.ts` → `provides private database environment placeholders`; comprueba las variables vacías y los patrones de exclusión de Git.

La adaptación de `apps/web/test/workspace.test.ts` conserva R3 y R4 de `vitest-workspace` y comprueba que los nuevos scripts del bot generan el cliente antes de ejecutar las mismas suites. Se conserva R5 de aquella feature mediante la prueba HTTP con el cuerpo original. Se revisó el conjunto de pruebas y no se detectaron otros requisitos sin trazabilidad.

## Tareas completadas

- T1: [x] Dependencias fijadas en Prisma 7.10.1, generación ESM, esquema, migraciones y exclusión de la salida generada.
- T2: [x] Módulo, servicio, validación, conexión y hooks de cierre integrados. Paso exclusivo de `DATABASE_URL` al proceso de desarrollo del bot comprobado en Turbo.
- T3: [x] Scripts Prisma, ejemplos y documentación de migraciones presentes.
- T4: [x] Pruebas unitarias, del workspace y HTTP E2E implementadas.
- T5: [x] Suite independiente, validación previa y documentación del PostgreSQL descartable.
- T6: [x] Integración del cliente compilado y despliegue idempotente verificados en PostgreSQL real. El informe incluye evidencia de `migrate dev` en terminal.
- T7: [x] Trazabilidad e informe presentes; la instalación limpia y la ejecución de los comandos obligatorios se documentaron. Se ejecutó la verificación independiente indicada a continuación.

Las siete casillas de `tasks.md` están marcadas y se verificó la resolución del hallazgo que afectaba a T2 y T4.

## Ejecución de verificación

- `pnpm lint --force`: PASS, 0 errores y avisos en ambas aplicaciones, sin caché.
- `pnpm --filter bot exec tsc --noEmit`: PASS.
- `pnpm --filter web exec tsc -b`: PASS.
- `pnpm test --force`: PASS, 34 pruebas bot y 8 web en 7 archivos, sin caché.
- `pnpm --filter bot test:e2e`: PASS, 1 prueba HTTP.
- `pnpm build --force`: PASS, ambas aplicaciones compiladas sin reutilizar caché.
- `pnpm --filter bot test:integration`: PASS, 3 pruebas reales (PostgreSQL 17 dedicado local, URL de test explícita). La suite compiló nuevamente el bot. Acceso a loopback autorizado para esta verificación.
- `git diff --check`: PASS, avisos de conversión de LF a CRLF de Windows sin errores de whitespace.

Los comandos ordinarios se ejecutaron con `DATABASE_URL` y `TEST_DATABASE_URL` ausentes. Los comandos obligatorios finalizaron con código 0. Se ejecutó la integración real de PostgreSQL por última vez a las 14:26 tras la corrección. La comprobación complementaria independiente `pnpm exec turbo run dev --dry=json`, con una URL ficticia en el entorno, mostró `envMode: strict`, `bot#dev.environmentVariables.passthrough` con `DATABASE_URL` y su hash, y `web#dev.environmentVariables.passthrough: null`. La configuración global carece de esa variable. Ambas tareas conservan `persistent: true` y `cache: false`.

## Checkpoints

- C1: [x] Archivos del harness y cuatro documentos principales presentes. Lint pasa sin avisos.
- C2: [x] Una única feature `in_progress`; feature anterior y sus pruebas conformes. El progreso actual describe solamente esta sesión.
- C3: [x] Arquitectura de módulos y código ESM conformes, sin dependencias cíclicas, logs de depuración ni TODOs pendientes. El contrato de configuración privada se conserva en el punto de entrada habitual del monorepo.
- C4: [x] Pruebas unitarias, E2E y PostgreSQL real ejecutadas con resultados concretos y todos los comandos obligatorios en verde.
- C5: [x] Los archivos nuevos corresponden a la feature y no aparecen artefactos temporales ni secretos sin ignorar. Historial y PR de la sesión anterior presentes. Pendiente el cierre de la feature tras la aceptación humana.
- C6: [x] Los documentos SDD están presentes y usan EARS con IDs secuenciales. Las tareas están marcadas, R1–R13 cuentan con trazabilidad automatizada y se verifica R3 a través de la resolución real del punto de entrada del monorepo.

## Resolución de la revisión anterior

En la primera revisión se detectó que `pnpm dev` perdía `DATABASE_URL` porque Turbo filtra variables de entorno en modo estricto. `turbo.json:31` incorpora ahora `bot#dev` con `passThroughEnv: ["DATABASE_URL"]` y conserva la tarea persistente y sin caché. El README documenta la entrega exclusiva al backend. La nueva prueba del workspace verifica el plan resuelto por Turbo con una URL ficticia y se ejecutó correctamente en la segunda revisión. El informe de implementación documenta además que `pnpm dev` inició el backend y la web con PostgreSQL dedicado y devolvió HTTP 200 para ambos servidores, sin archivos `.env` locales.

## Cambios requeridos

Ninguno. Los 13 requisitos, siete tareas y seis checkpoints cumplen los criterios de aceptación. Se puede solicitar la segunda aprobación humana del flujo SDD.
