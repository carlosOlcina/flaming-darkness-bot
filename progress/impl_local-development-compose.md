# Implementación — local-development-compose

**Estado:** `in_progress` (T1–T6 implementadas y verificadas; pendiente revisión independiente y aceptación humana). Las pruebas que requieren el daemon Docker se acreditan con las salidas completas aportadas por el usuario desde el host, no con ejecuciones en el sandbox del agente.

## Cambios realizados

- `compose.yaml`: PostgreSQL 17 de desarrollo persistente, PostgreSQL 17 descartable en el perfil `test`, RustFS 1.1.0 con persistencia y consola, rclone 1.76.1 efímero en el perfil `tools`; imágenes versionadas y puertos publicados únicamente en loopback.
- `.env.example`: configuración predeterminada de desarrollo con credenciales exclusivamente ficticias. La configuración rclone usa el remoto S3 `assets`, proveedor genérico, endpoint interno y las credenciales de RustFS; no necesita servicios ni cuentas de AWS, ni monta perfiles personales del host.
- `tools/dev/compose-config.test.mjs`: 17 pruebas de contrato, regresiones y documentación, mediante `node:test` y configuración Compose normalizada sin daemon.
- `tools/dev/compose-smoke-support.mjs`: auxiliares de disponibilidad con límite de reintentos, consultas por DNS de Compose y validación HTTP de la consola.
- `tools/dev/compose-smoke.test.mjs`: pruebas explícitas de PostgreSQL autenticado por TCP, acceso a API y consola RustFS, acceso autenticado con rclone y ciclo de objeto en un bucket aislado con comprobación byte a byte y limpieza. No ejecutadas contra los servicios reales en este entorno.
- `package.json`: scripts raíz optativos `dev:infra:check` y `dev:infra:smoke`; `dev`, `lint`, `test` y `build` conservan sus comandos originales.
- `AGENTS.md`, `README.md`, `docs/verification.md`, `apps/bot/README.md`, `tools/game-data-importer/README.md` y `tools/asset-importer/README.md`: instrucciones del ciclo de vida, acceso local, comprobaciones, pruebas secuenciales y preservación de volúmenes.
- `specs/local-development-compose/tasks.md`: marcadas T1–T6 con evidencia registrada.
- `feature_list.json` y `progress/current.md`: registran el estado `in_progress` y la continuación necesaria para la revisión. No se han modificado módulos de aplicación ni dependencias, ni se han realizado commits.

## Verificación inicial ejecutada en el sandbox (historial)

| Comando | Resultado |
| --- | --- |
| `pnpm dev:infra:check` | PASS, código 0; 13/13 casos. Valida Compose con perfiles por defecto, `test`, `tools` y todos sin daemon. |
| `node --check tools/dev/compose-smoke.test.mjs` | PASS, código 0; sintaxis, no prueba de ejecución real. |
| `pnpm lint` | PASS, código 0; 9/9 tareas Turbo, 0 errores y advertencias de oxlint. |
| `pnpm --filter bot exec tsc --noEmit` | PASS, código 0. |
| `pnpm --filter web exec tsc -b` | PASS, código 0. |
| `pnpm test` | PASS, código 0; 8/8 tareas Turbo, 76 pruebas unitarias (bot 29, web 15, database 13, albion-sdk 12, image-renderer 2, game-data-importer 5). |
| `pnpm --filter bot test:e2e` | PASS, código 0; 1/1 prueba. |
| `pnpm build` | PASS, código 0; 7/7 tareas Turbo. |
| `docker info --format '{{.ServerVersion}}'` | FAIL, código 1; acceso al daemon denegado. |
| `docker compose up -d` | FAIL, código 1; acceso al daemon denegado, sin inicio comprobado de servicios. |
| `docker compose --profile test up -d postgres-test` | NO EJECUTADO; mismo daemon inaccesible. |
| `pnpm dev:infra:smoke` | NO EJECUTADO; los tres servicios no se pudieron iniciar, precondición explícita. |
| `pnpm --filter bot test:integration` | NO EJECUTADO; base descartable no disponible. |
| `pnpm --filter @flaming-darkness/game-data-importer test:integration` | NO EJECUTADO; base descartable no disponible. |
| `git diff --check` | PASS, código 0. |

La cadena de verificación ordinaria exigida en `docs/verification.md` terminó con código 0 tras los cambios de implementación y documentación. Se utilizó la caché normal de Turbo donde había hits; no se ha atribuido a la caché ninguna comprobación real Docker. El aviso del perfil PowerShell sobre `oh-my-posh` no afectó a los códigos de salida ni a las suites. Docker Compose v5.8.1 está disponible.

## Trazabilidad de requisitos (evidencia final)

| Requisito | Archivo y casos concretos | Evidencia actual |
| --- | --- | --- |
| R1 | `compose-config.test.mjs`: `default services are postgres and rustfs`, `readiness checks retry a starting PostgreSQL over the Compose network`, `readiness fails after bounded attempts and stops on a daemon access error`; `compose-smoke.test.mjs`: `local development services respond` | Configuración y regresiones PASS en sandbox; smoke PASS aportado desde el host |
| R2 | `compose-config.test.mjs`: `all images use the approved pinned tags` | PASS en sandbox; servicios y cliente operativos acreditados por smoke en host |
| R3 | `compose-config.test.mjs`: `publishes exclusively to IPv4 loopback` | PASS |
| R4 | `compose-config.test.mjs`: `development services use separate named volumes` | PASS |
| R5 | `compose-config.test.mjs`: `test postgres is opt-in and uses the existing test URL contract`; `apps/bot/test/prisma.integration.ts` y `tools/game-data-importer/test/catalog.integration.ts` | Configuración PASS en sandbox; integración PASS aportada desde host, 9/9 y 10/10 respectivamente |
| R6 | `compose-config.test.mjs`: `test postgres stores data in tmpfs` | PASS |
| R7 | `compose-config.test.mjs`: `local credentials are illustrative and configurable` | PASS |
| R8 | `compose-config.test.mjs`: `S3 API publishes loopback port 9000`; `compose-smoke.test.mjs`: `S3 health responds` | Configuración PASS en sandbox; smoke PASS aportado desde host |
| R9 | `compose-config.test.mjs`: `the console is enabled on loopback port 9001`, `console checks the documented UI route and requires an HTML document`; `compose-smoke.test.mjs`: `console responds locally` | Configuración y regresión PASS en sandbox; smoke PASS aportado desde host |
| R10 | `compose-config.test.mjs`: `client is opt-in with local endpoint and credentials only`; `compose-smoke.test.mjs`: `client performs authenticated operations against rustfs` | Configuración PASS en sandbox; smoke PASS aportado desde host |
| R11 | `compose-smoke.test.mjs`: `round trips an isolated S3 object and removes it` | Smoke PASS aportado desde host |
| R12 | `compose-config.test.mjs`: `valid and invalid password queries use the service DNS name, not loopback`; `compose-smoke.test.mjs`: `both postgres instances accept their configured credentials` y `postgres rejects invalid credentials` | Regresión PASS en sandbox; ambos casos smoke PASS aportados desde host |
| R13 | `compose-config.test.mjs`: `compose config is valid for default and optional profiles` | PASS sin daemon |
| R14 | `compose-config.test.mjs`: `infrastructure checks are opt-in scripts`; cadena de verificaciones ordinarias | PASS sin daemon |
| R15 | `compose-config.test.mjs`: `documentation contains the reproducible local workflow` | PASS |

## Bloqueo inicial del sandbox (historial)

El daemon no permite acceso desde la sesión actual:

```text
permission denied while trying to connect to the docker API at npipe:////./pipe/dockerDesktopLinuxEngine
```

Se necesita acceso a un daemon funcional para iniciar los servicios aprobados, verificar disponibilidad, ejecutar `pnpm dev:infra:smoke`, y ejecutar secuencialmente las suites del bot e importador con `TEST_DATABASE_URL=postgresql://prisma_test:prisma_test@127.0.0.1:55432/flaming_darkness_test`, según el README raíz. Al finalizar se debe comprobar de nuevo toda la verificación obligatoria, completar T6 y devolver el resultado al `leader` para la revisión. No se ha acreditado la ejecución de los contenedores, ni se ha declarado la feature completada.

## Reanudación tras comprobación manual del usuario

El usuario ejecutó el smoke en el host: 4/7 casos superados. R8 (salud S3), R10 (rclone autenticado), R11 (ciclo completo del objeto) y el caso de credenciales válidas de R12 (ambas instancias PostgreSQL) pasaron. R1 falló con código 2 en su primera consulta PostgreSQL a unos 720 ms; la consulta autenticada posterior de R12 pasó tras unos 16 s. R9 falló con una respuesta HTTP no exitosa en la raíz del listener 9001 (el diagnóstico anterior no mostraba su estado concreto). El caso de credenciales inválidas de R12 devolvió código 0 en PostgreSQL. El usuario confirmó después de forma visual que la interfaz de inicio de sesión RustFS está disponible en `http://127.0.0.1:9001/rustfs/console/auth/login/`.

Hipótesis fundamentadas, no confirmadas por acceso directo al daemon: R1 se ejecutó antes de que terminara la inicialización de PostgreSQL, y la consulta de R12 por `127.0.0.1` dentro del contenedor pudo coincidir con una regla loopback `trust` de su `pg_hba.conf`. Se confirmó que el test anterior consultaba por loopback y que la contraseña inválida no provocó rechazo; no se ha inspeccionado ni modificado el fichero de autorización de un volumen existente.

Correcciones en el alcance aprobado:

- `compose.yaml` comprueba disponibilidad por los nombres de servicio `postgres` y `postgres-test`, evitando que un servidor temporal de inicialización que solo escuche sockets locales active prematuramente el healthcheck.
- `tools/dev/compose-smoke-support.mjs` centraliza una espera activa de PostgreSQL de máximo 15 sondeos, con timeout por intento y pausa solo si el servicio aún no está preparado; falla inmediatamente si se detecta acceso denegado al daemon. Las consultas válidas e inválidas utilizan el nombre DNS del servicio en la red Compose y no el loopback interno.
- `tools/dev/compose-smoke.test.mjs` espera a cada instancia antes de la consulta y prueba la URL exacta de la consola confirmada por el usuario. Exige HTTP exitoso y documento HTML con script, con diagnóstico del endpoint, código de estado y tipo de contenido. No acepta una respuesta JSON de salud, un 404 o un 403 como evidencia de interfaz de usuario. La ruta coincide con el prefijo recogido en [la documentación oficial de RustFS](https://docs.rustfs.com/en/operations/status-check).
- `compose-config.test.mjs` añade cuatro regresiones sin daemon: espera de arranque, límite y denegación del daemon (R1), uso del nombre DNS para ambas contraseñas (R12), URL y validación de HTML real/rechazo de 404 y JSON (R9). La aserción de configuración del healthcheck de R5 comprueba además el host del servicio.
- La documentación ahora utiliza `docker compose up -d --wait` y `docker compose --profile test up -d --wait postgres-test`, describe los healthchecks por red y apunta a la ruta de consola real. No se elimina ni cambia ningún volumen existente.

Verificación tras la corrección: `pnpm dev:infra:check` PASS, 17/17; `node --check tools/dev/compose-smoke.test.mjs` y `node --check tools/dev/compose-smoke-support.mjs` PASS. Se reejecutó la cadena `pnpm lint && pnpm --filter bot exec tsc --noEmit && pnpm --filter web exec tsc -b && pnpm test && pnpm --filter bot test:e2e && pnpm build`: código 0, todas las comprobaciones ordinarias PASS con la caché normal de Turbo. Estos resultados no sustituyen la ejecución real de las siete pruebas de smoke contra el host. La integración de PostgreSQL sigue pendiente. Próxima comprobación: ejecutar los dos comandos de inicio con `--wait` para aplicar los healthchecks actualizados, `pnpm dev:infra:smoke` y, si está verde, las dos suites de integración con URL explícita. T6 sigue incompleta; la feature retorna a `blocked` a la espera de la nueva ejecución manual.

## Evidencia posterior del host

- `pnpm --filter @flaming-darkness/game-data-importer test:integration`: PASS aportado por el usuario, `test/catalog.integration.ts`, 10/10 pruebas y 1/1 archivo, duración 31,02 s. La salida muestra la integración real del catálogo con PostgreSQL y migraciones Prisma.
- `pnpm dev:infra:smoke`: PASS aportado por el usuario tras la última corrección, 7/7 pruebas, 0 fallos, duración 12,32 s. Incluye las siete comprobaciones R1, R8, R9, R10, R11 y ambos casos de R12 (credenciales válidas e inválidas de ambas instancias PostgreSQL).
- `pnpm --filter bot test:integration`: PASS aportado por el usuario, `test/prisma.integration.ts`, 9/9 pruebas y 1/1 archivo, duración 19,25 s.

## Resultado final de T6

| Comprobación obligatoria | Entorno y resultado |
| --- | --- |
| `pnpm dev:infra:check` | Sandbox, PASS 17/17 |
| `pnpm lint && pnpm --filter bot exec tsc --noEmit && pnpm --filter web exec tsc -b && pnpm test && pnpm --filter bot test:e2e && pnpm build` | Sandbox, PASS, código 0 tras la última corrección |
| `pnpm dev:infra:smoke` | Host del usuario, PASS 7/7, 0 fallos, 12,32 s |
| `pnpm --filter bot test:integration` | Host del usuario, PASS 9/9, 1/1 archivo, 19,25 s |
| `pnpm --filter @flaming-darkness/game-data-importer test:integration` | Host del usuario, PASS 10/10, 1/1 archivo, 31,02 s |

No se han modificado archivos de código desde la última verificación en el sandbox. El daemon permanece inaccesible al agente, pero esta limitación no impide acreditar las ejecuciones reales mediante las salidas íntegras del host aportadas por el usuario, que se distinguen expresamente de las pruebas ejecutadas por el agente. T6 queda completada; la feature permanece `in_progress` y se entrega al `reviewer`, sin anticipar su veredicto ni la aceptación humana.
