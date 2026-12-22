# Informe de implementación — prisma-postgresql

- Fecha 2026-12-22
- Agente `implementer`
- Estado `in_progress`, pendiente de revisión independiente y aceptación humana.
- T1–T7 completadas conforme a la especificación aprobada.

## Resultado

El backend dispone de Prisma ORM 7.10.1 integrado con NestJS. El esquema versionado configura PostgreSQL y el generador ESM de Prisma Client, y el directorio de migraciones queda preparado para las futuras features de dominio. El cliente se genera durante la instalación y en los comandos normales del backend, sin conexión a una base de datos. El servicio inyectable valida `DATABASE_URL`, comprueba la conexión al inicializarse y libera los recursos cuando Nest se cierra. Los fallos de configuración, conexión y limpieza exponen mensajes fijos sin las credenciales de la conexión.

Las suites ordinarias emplean dobles de prueba. La suite independiente exige una URL explícita para PostgreSQL local dedicado y comprueba la consulta real desde el backend compilado, el despliegue del esquema actual y una migración temporal generada mediante `migrate diff`. El segundo despliegue conserva el único registro de la migración y el dato insertado. La fixture temporal y su esquema aislado se eliminan al terminar.

## Archivos

| Ruta | Cambio |
| --- | --- |
| `apps/bot/package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml` | Prisma CLI, Client y adaptador PostgreSQL 7.10.1 fijados; pg, dotenv y tipos pg; scripts de preparación, generación, migraciones y prueba real. Pnpm 12 exigió declarar explícitamente los scripts oficiales de instalación de `@prisma/engines` y `prisma`. |
| `apps/bot/prisma/schema.prisma`, `apps/bot/prisma/migrations/.gitkeep`, `apps/bot/prisma.config.ts` | Configuración PostgreSQL, generador ESM y ruta de migraciones. |
| `apps/bot/src/prisma/database-url.ts`, `prisma.module.ts`, `prisma.service.ts` | Validación de configuración, proveedor de persistencia y ciclo de vida. |
| `apps/bot/src/app.module.ts`, `apps/bot/src/main.ts` | Registro del módulo, carga de entorno y hooks de cierre. |
| `turbo.json` | Tarea `bot#dev` persistente y sin caché con paso de `DATABASE_URL` limitado al bot en modo estricto. |
| `.gitignore`, `apps/bot/.oxlintrc.json` | Exclusión del cliente derivado del control de versiones y del lint de código propio. |
| `apps/bot/src/prisma/database-url.spec.ts`, `prisma.service.spec.ts` | Pruebas unitarias de configuración, conexión, cierre y fallos. |
| `apps/bot/test/prisma-cli.ts`, `prisma-workspace.spec.ts`, `app.e2e-spec.ts` | Pruebas de generación, comandos, entorno privado y aislamiento E2E; ejecución compartida de CLI entre pruebas. |
| `apps/bot/test/prisma-test-database.ts`, `prisma-test-database.spec.ts`, `prisma.integration.ts`, `apps/bot/vitest.config.integration.ts` | Validación y suite real independiente con PostgreSQL. |
| `apps/web/test/workspace.test.ts` | Ajusta dos expectativas de la feature Vitest al nuevo script del bot que genera el cliente antes de invocar Vitest. Conserva la trazabilidad del testing previo. |
| `apps/bot/.env.example`, `apps/bot/README.md`, `docs/verification.md` | Configuración, comandos de migración, preparación de base local y verificación real. |
| `specs/prisma-postgresql/tasks.md` | T1–T7 completadas. |

## Trazabilidad de requisitos

| Requisito | Archivo | Prueba |
| --- | --- | --- |
| R1 | `apps/bot/test/prisma-workspace.spec.ts` | `generates the client without database credentials` |
| R2 | `apps/bot/test/prisma.integration.ts` | `resolves one compiled Prisma service through Nest and queries PostgreSQL` |
| R3 | `apps/bot/src/prisma/prisma.service.spec.ts`, `apps/bot/test/prisma-workspace.spec.ts` | `passes DATABASE_URL to the PostgreSQL adapter`, `passes DATABASE_URL only to the backend development task in strict Turbo mode` |
| R4 | `apps/bot/src/prisma/database-url.spec.ts`, `apps/bot/src/prisma/prisma.service.spec.ts` | `rejects missing database URLs`, `rejects malformed database URLs without exposing credentials`, `rejects startup with a missing URL before constructing the adapter` |
| R5 | `apps/bot/test/prisma.integration.ts`, `apps/bot/test/prisma-workspace.spec.ts` | `resolves one compiled Prisma service through Nest and queries PostgreSQL`, `passes DATABASE_URL only to the backend development task in strict Turbo mode` (complementada por la prueba real de `pnpm dev`) |
| R6 | `apps/bot/src/prisma/prisma.service.spec.ts` | `rejects startup and disconnects when PostgreSQL is unavailable during %s`, `reports a cleanup failure without exposing the driver error` |
| R7 | `apps/bot/src/prisma/prisma.service.spec.ts` | `connects once, queries PostgreSQL and disconnects Prisma when Nest closes its module`, `reports a closing failure without exposing credentials` |
| R8 | `apps/bot/test/prisma-workspace.spec.ts` | `configures PostgreSQL and a versionable migrations directory with no business models` |
| R9 | `apps/bot/test/prisma-workspace.spec.ts` | `exposes the Prisma migrate dev command` (comprobación CLI y adicionalmente ejecución real en terminal) |
| R10 | `apps/bot/test/prisma.integration.ts` | `deploys the current schema without domain migrations`, `applies a temporary migration only once and preserves its data` |
| R11 | `apps/bot/test/app.e2e-spec.ts` | `GET / works with isolated persistence` |
| R12 | `apps/bot/test/prisma-test-database.spec.ts` | `rejects unsafe integration targets before connecting`, `accepts a dedicated local database URL` |
| R13 | `apps/bot/test/prisma-workspace.spec.ts` | `provides private database environment placeholders` |

## Verificación

Comandos ejecutados después de los últimos cambios en código y pruebas, el 2026-12-22, con Node 24.20.0, pnpm 12.16.1 y sin URLs de base de datos para las suites ordinarias.

| Comando | Resultado |
| --- | --- |
| `pnpm lint --force` | PASS, 0 errores y 0 avisos en ambas aplicaciones, sin caché de Turbo. |
| `pnpm --filter bot exec tsc --noEmit` | PASS, código de salida 0. |
| `pnpm --filter web exec tsc -b` | PASS, código de salida 0. |
| `pnpm test --force` | PASS, 34 pruebas bot y 8 web en 7 archivos, caché de Turbo desactivada para los tests. |
| `pnpm --filter bot test:e2e` | PASS, 1 prueba HTTP. |
| `pnpm build --force` | PASS en bot y web, sin caché de Turbo. La prueba independiente vuelve a ejecutar `nest build` en el bot fuera de Turbo. |
| `pnpm --filter bot test:integration` | PASS, 3 pruebas reales contra PostgreSQL 17-alpine local dedicado (tres ejecuciones, última a las 14:24 después de la corrección). |
| `pnpm --filter bot prisma:validate` | PASS, esquema Prisma válido. También cubierto por suite unitaria. |
| `pnpm --filter bot prisma:migrate:dev --name probe` | PASS en terminal contra el esquema descartable `development_probe` de la base `flaming_darkness_test`. Salida `Already in sync, no schema change or pending migration was found.` El directorio versionado conserva exclusivamente `.gitkeep`. |
| `pnpm install --frozen-lockfile` | PASS desde una copia aislada de la configuración del workspace, sin `node_modules`, sin cliente generado y sin credenciales. Instalación de 555 paquetes, verificación de políticas de suministro y generación del cliente 7.10.1 por `postinstall`. |

Se utilizó un PostgreSQL local descartable preparado por `leader` en Docker. Los primeros intentos de borrar la copia aislada de instalación coincidieron con bloqueos transitorios de archivos de Windows tras la instalación, y la limpieza se completó después. No quedan datos ni archivos de la fixture en el schema de producción ni artefactos temporales de la instalación. El contenedor dedicado queda disponible para la revisión independiente, y `leader` se encargará de detenerlo.

Durante la implementación se corrigieron los avisos iniciales de lint de referencias a métodos no ligados en las pruebas, utilizando mocks de Vitest con referencias directas. La verificación final quedó en verde. La instalación de dependencias requirió acceso al registro npm y la ejecución de la suite real acceso al puerto local de PostgreSQL, ambos mediante el permiso de ejecución correspondiente.

## Corrección de la revisión independiente

El hallazgo de R3 en la revisión `CHANGES_REQUESTED` se corrigió declarando `passThroughEnv: ["DATABASE_URL"]` en `bot#dev`, con `persistent: true` y `cache: false`. La tarea `web#dev` conserva la definición general. La prueba automatizada ejecuta la CLI real `turbo run dev --dry=json` bajo una URL de prueba ficticia y comprueba el modo estricto, la presencia de la variable en el entorno resuelto del bot y su ausencia del entorno global y de la web. El README documenta el paso exclusivo al backend.

Se verificó además el punto de entrada real `pnpm dev` desde la raíz con `DATABASE_URL` del PostgreSQL descartable exportada y sin `.env` local en ninguna aplicación. A las 14:22, Turbo inició ambas tareas, Prisma generó el cliente 7.10.1 y Nest notificó arranque correcto tras su consulta inicial de PostgreSQL. `GET http://127.0.0.1:3000/` devolvió HTTP 200 y `Hello World!`. `GET http://localhost:5173/` devolvió HTTP 200 con el elemento raíz de React. Los dos procesos de desarrollo se cerraron y se verificó que los puertos 3000 y 5173 quedaron libres.
