# Verification — Proving the Work Functions

> Golden rule: **an agent never claims "it works" — it proves it**.
> Every feature ends with executable evidence, never bare assertions.
> This file is the single source of truth for the project's verification commands.

## Project Commands (flaming-darkness-bot)

| Check | Command | Status |
|---|---|---|
| **Lint / static analysis** | `pnpm lint` | Mandatory, active |
| **Typecheck / compilation** | `pnpm --filter bot exec tsc --noEmit && pnpm --filter web exec tsc -b` | Mandatory, active |
| **Tests** | `pnpm test && pnpm --filter bot test:e2e` | Mandatory, active |
| **PostgreSQL integration** | `pnpm --filter bot test:integration` | Obligatoria para features de persistencia |
| **Importador PostgreSQL** | `pnpm --filter @flaming-darkness/game-data-importer test:integration` | Obligatoria para features de importación del catálogo |
| **Build** | `pnpm build` | Mandatory when applicable or before release |
| **Configuración Compose** | `pnpm dev:infra:check` | Obligatoria para features de infraestructura Compose; sin daemon |
| **Infraestructura real** | `pnpm dev:infra:smoke` | Obligatoria para features de infraestructura Compose; requiere servicios iniciados |
| **Configuración de imagen backend** | `pnpm bot:docker:check` | Obligatoria para features de empaquetado Docker del backend; sin daemon |
| **Imagen backend real** | `pnpm bot:docker:smoke` | Obligatoria para features de empaquetado Docker del backend; requiere daemon Linux y acceso a registros de imágenes/dependencias |

## Suites de pruebas

- `pnpm test` ejecuta las pruebas unitarias de `apps/web`, `apps/bot`, `packages/database`, `packages/albion-sdk`, `packages/image-renderer` y `tools/game-data-importer` a través de Turborepo.
- `pnpm --filter web test` ejecuta las pruebas del frontend. Las pruebas de React utilizan `jsdom` y Testing Library, y las pruebas TypeScript sin DOM utilizan el entorno Node de Vitest.
- `pnpm --filter bot test:e2e` ejecuta la suite E2E del backend de forma independiente, mediante su propia configuración de Vitest. Mantener esta suite al día y ejecutarla junto con las pruebas unitarias en cada feature que afecte al bot o a la API.
- Los E2E de Discord comprueban el módulo real de Necord con dobles de las conexiones de Discord, el modo simulado HTTP, la autorización por servidor, el registro exclusivo y el fallo de arranque. No necesitan un token de bot real.
- `pnpm --filter bot test:integration` compila el backend y ejecuta la suite real de PostgreSQL, independiente de las suites ordinarias. Requiere `TEST_DATABASE_URL` explícita para la base local descartable `flaming_darkness_test`, según el procedimiento de `apps/bot/README.md`. Ejecutarla y registrar los resultados en cada feature que afecte a la persistencia o a las migraciones. Fallará si la URL está ausente, no es válida o PostgreSQL no está disponible.

La suite `pnpm --filter @flaming-darkness/game-data-importer test:integration` se ejecuta tras el build, con la misma TEST_DATABASE_URL local explícita, y utiliza datos sintéticos, migraciones reales y esquemas de prueba aislados. Ejecuta esta suite y la del bot secuencialmente en features del importador.

La API de composiciones incorpora `apps/bot/test/composition.integration.ts` a la suite PostgreSQL del bot. Comprueba el árbol transaccional, los lotes de plazas, el borrado lógico con corte temporal, la preservación del historial, los triggers de disponibilidad y las carreras de CTA. Las pruebas ordinarias de HTTP comprueban además la concesión y revocación del permiso individual, incluso manteniendo la misma sesión. Para cambios en estas migraciones, ejecutar también la integración del importador después de la del bot y las comprobaciones `pnpm bot:docker:check` y `pnpm bot:docker:smoke`.

### Infraestructura local con Docker Compose

`pnpm dev:infra:check` utiliza `docker compose config --format json`, sin contactar al daemon ni iniciar servicios. `pnpm dev:infra:smoke` requiere los servicios de desarrollo y de pruebas en ejecución y realiza consultas autenticadas a ambas instancias PostgreSQL, comprueba los endpoints locales de RustFS y verifica la escritura, lectura y eliminación de un objeto de prueba aislado mediante rclone. Las suites son explícitas, no forman parte de las tareas ordinarias de Turbo.

Para preparar la verificación real, ejecuta desde la raíz `docker compose up -d --wait` y `docker compose --profile test up -d --wait postgres-test`, y comprueba su disponibilidad según [README.md](../README.md). El smoke test espera de forma acotada a PostgreSQL y comprueba las credenciales por TCP a través de los nombres de servicio de Compose, no usando loopback del contenedor. La consola requiere una respuesta HTML exitosa en `http://127.0.0.1:9001/rustfs/console/auth/login/`; su endpoint de salud no sustituye al documento web. En las features de infraestructura Compose, ejecuta después de las comprobaciones específicas y del build las dos suites de integración de PostgreSQL secuencialmente con `TEST_DATABASE_URL=postgresql://prisma_test:prisma_test@127.0.0.1:55432/flaming_darkness_test`, según los ejemplos de PowerShell y shell del README raíz. No uses credenciales de producción. No sustituyas estas pruebas por una comprobación de sintaxis; si falta acceso al daemon o los servicios no funcionan, documenta el bloqueo.

Para finalizar las comprobaciones, utiliza `docker compose stop postgres-test` y `docker compose rm -f postgres-test`. Para detener toda la infraestructura, `docker compose --profile test --profile tools down` conserva los volúmenes de desarrollo; añadir `--volumes` elimina deliberadamente esos datos y no debe formar parte de las verificaciones.

### Imagen Docker del backend

`pnpm bot:docker:check` comprueba los manifiestos, lockfile, Dockerfile, punto de entrada, exclusión de secretos, documentación y separación de los comandos ordinarios. `pnpm bot:docker:smoke` construye la imagen Linux sin credenciales de servicios, inspecciona el contenido y contexto con señuelos sintéticos, y ejecuta el backend real contra PostgreSQL 17 en una red de Docker aislada. Verifica consultas Prisma a las tablas del catálogo y gremio, migraciones automáticas en cada arranque, disponibilidad HTTP posterior al éxito de las migraciones, bloqueo durante una migración pendiente, fallo sin servidor, salud, puerto configurable, reinicio idempotente, concurrencia y migración manual utilizando la misma imagen. La suite elimina sus contenedores, etiquetas de imágenes y red temporal. No requiere iniciar los servicios de desarrollo ni usa sus datos o credenciales.

En features de empaquetado Docker se ejecutan también las verificaciones ordinarias y, después de `pnpm build`, las dos integraciones PostgreSQL secuencialmente (bot primero, importador después), sobre el perfil dedicado `postgres-test` con `TEST_DATABASE_URL` explícita según el README raíz, independientemente de la base descartable que crea la suite Docker. Si alguna verificación real falla o no se dispone del daemon, registra el bloqueo.

En la integración base de Discord y en la autenticación OAuth2 se ejecutan también `pnpm bot:docker:check` y `pnpm bot:docker:smoke` para comprobar el arranque en el contenedor. El smoke usa explícitamente `NODE_ENV=test`, `DISCORD_MODE=mock`, IDs sintéticos diferentes para el servidor y el rol administrador, y un `WEB_ORIGIN` HTTP de loopback para los casos exitosos. Comprueba el rechazo del modo simulado en producción, la obligatoriedad del rol administrador, las migraciones de autenticación y permisos, el empaquetado del contrato compartido y el JSON de permisos por defecto. Los casos con credenciales reales se verifican mediante dobles de Discord y los secretos sintéticos se comprueban fuera de la imagen.

Para cambios en la autenticación OAuth2, ejecuta las verificaciones ordinarias y la integración PostgreSQL del bot sobre la instancia descartable, además de las dos comprobaciones Docker anteriores. Cuando se incorpora una migración, ejecuta también la integración del importador de catálogo después de la del bot para verificar la preservación de datos y el historial de migraciones. Las pruebas ordinarias de OAuth2 cubren el proxy local simulado, sesión, cookies y autorización sin necesidad de credenciales de Discord. La instancia de integración comprueba las migraciones, el ciclo de vida persistente de la sesión y la concurrencia.

Las pruebas deben aislar los servicios externos mediante simulaciones cuando sea necesario y ejecutarse sin credenciales reales de Discord. Para verificar de nuevo las suites unitarias sin reutilizar la caché de Turborepo, ejecutar `pnpm test --force`.

La instalación de dependencias y los scripts habituales del backend preparan el cliente Prisma de packages/database sin conexión a PostgreSQL. Turbo ordena la compilación de database y restaura sus outputs en caché. Si se modifica el esquema y se invoca TypeScript directamente, ejecutar previamente `pnpm --filter bot prisma:generate`. Las pruebas unitarias y E2E habituales no necesitan `DATABASE_URL` ni PostgreSQL.

Los paquetes TypeScript y la CLI de datos estáticos verifican los tipos mediante su compilación estricta. El renderer incluye una prueba de composición real con Sharp. La CLI Rust queda fuera de las tareas generales y se verifica explícitamente cuando se dispone de Cargo:

```bash
pnpm --filter @flaming-darkness/asset-importer cargo:build
pnpm --filter @flaming-darkness/asset-importer cargo:test
```

Para features de procesamiento de assets Rust, ambos comandos Cargo son obligatorios. Las pruebas del importador de assets usan imágenes generadas, servidor HTTP y destino S3 simulados en loopback, sin credenciales de producción ni descarga de iconos reales. Los vectores de claves de Rust y TypeScript se comparten y se ejecutan también con `pnpm test`. Cuando se modifica el exportador de manifiestos del catálogo o la lógica compartida de revisión, se ejecutan las dos suites PostgreSQL existentes en orden (bot primero, importador después), tras el build y con `TEST_DATABASE_URL` descartable según el README raíz.

## Verification Levels

### Level 1 — Unit and Integration Tests (Mandatory)

Cada función pública, servicio o módulo nuevo con lógica debe tener pruebas que:

1. Cubran el caso de éxito y comprueben el resultado concreto esperado.
2. Cubran al menos un caso de error o caso límite relevante.

```bash
pnpm test && pnpm --filter bot test:e2e
```

### Level 2 — Static Analysis and Typecheck (Mandatory)

```bash
pnpm lint
pnpm --filter bot exec tsc --noEmit && pnpm --filter web exec tsc -b
```

Both must finish with `0` errors and `0` warnings.

### Level 3 — Build (When Applicable or Before Release)

```bash
pnpm build
```

### Level 4 — Requirement Traceability (Mandatory for `"sdd": true`)

Cada requisito `R<n>` de `specs/<name>/requirements.md` debe estar asociado a al menos una prueba automatizada concreta del proyecto. `reviewer` rechaza la feature si falta cobertura.

## Anti-Patterns (Do Not)

- ❌ "I added the feature, it looks good." → missing executable evidence.
- ❌ A test that only checks no exception was thrown → must assert concrete outputs or side effects.
- ❌ Reporting tests green when the runner does not exist or ran only a partial filter without stating so.
- ❌ Marking a feature `done` while lint, typecheck, build, or tests fail.

## Final Verification Before Closing a Session

```bash
pnpm lint && pnpm --filter bot exec tsc --noEmit && pnpm --filter web exec tsc -b && pnpm test && pnpm --filter bot test:e2e && pnpm build
```

Para features de persistencia, añadir `pnpm --filter bot test:integration` con la base de pruebas dedicada disponible.

If any check fails or required test infrastructure is missing, **do not** mark the feature `done`. Document the blocker in `progress/current.md` and set `"status": "blocked"` in `feature_list.json`.
