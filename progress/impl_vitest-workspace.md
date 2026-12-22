# Implementación — Infraestructura de testing con Vitest

**Feature** `vitest-workspace` · **Estado** `in_progress` · **Fecha** 2026-12-22

Las tareas T1–T7 de la especificación aprobada están completadas. La implementación está lista para la revisión automatizada.

## Archivos

| Archivo | Cambio |
| --- | --- |
| `apps/web/package.json` | Script `test` y dependencias de desarrollo Vitest, jsdom y Testing Library. |
| `pnpm-lock.yaml` | Resolución de las nuevas dependencias. |
| `turbo.json` | Entradas de caché específicas de `web#test` para los archivos externos que leen las pruebas de infraestructura. |
| `apps/web/vite.config.ts` | Configuración Vitest integrada con Vite y React, entorno DOM simulado y patrones de descubrimiento de pruebas. |
| `apps/web/tsconfig.node.json` | Inclusión de pruebas TypeScript en Node en el typecheck. |
| `apps/web/src/App.test.tsx` | Tres pruebas del contador existente, desde su estado inicial hasta el reinicio en otro montaje. |
| `apps/web/test/workspace.test.ts` | Cinco pruebas de infraestructura en Node, con rutas ancladas en `import.meta.url`. |
| `docs/verification.md` | Comandos y propósito de las suites, aislamiento externo, cobertura y trazabilidad. |
| `specs/vitest-workspace/tasks.md` | Tareas T1–T7 completadas. |
| `progress/current.md`, `progress/impl_vitest-workspace.md` | Seguimiento y evidencia verificable. |

Se utilizó Vitest 4.1.12, jsdom 29.1.1, Testing Library React 16.3.3 y DOM 10.4.2. Se eligió jsdom 29 por su rango de Node compatible con el mínimo 22.13 declarado en la raíz. La versión 31 requiere como mínimo 22.22.2 en la rama Node 22. La descarga de las dependencias necesitó acceso al registro de npm fuera del sandbox.

## Trazabilidad de requisitos

| Requisito | Archivo | Prueba concreta |
| --- | --- | --- |
| R1 | `apps/web/src/App.test.tsx` | `renders the counter at zero`, `increments the count on consecutive clicks`, `resets the counter when the component mounts again` |
| R2 | `apps/web/test/workspace.test.ts` | `R2: runs TypeScript tests with Node APIs and no DOM` |
| R3 | `apps/web/test/workspace.test.ts` | `R3: delegates root unit tests to the bot and web packages through Turbo` |
| R4 | `apps/web/test/workspace.test.ts` | `R4: keeps the bot unit and E2E discovery patterns separate` |
| R5 | `apps/bot/src/app.controller.spec.ts`, `apps/bot/test/app.e2e-spec.ts` | `should return "Hello World!"`, `/ (GET)` |
| R6 | `apps/web/src/App.test.tsx`, `apps/bot/src/app.controller.spec.ts`, `apps/bot/test/app.e2e-spec.ts` | Las tres pruebas del contador, la prueba unitaria de `Hello World!` y la prueba E2E `/ (GET)` superadas en ejecuciones repetidas con variables `DISCORD*` retiradas del proceso de verificación. |
| R7 | `apps/web/test/workspace.test.ts` | `R7: documents the commands for the root, web and bot E2E suites` |
| R8 | `apps/web/test/workspace.test.ts` | `R8: documents success, edge cases, isolation and SDD traceability` |

La ejecución efectiva de R3 y R4 se verificó además directamente mediante los comandos del monorepo. Ambos proyectos ejecutaron pruebas unitarias con Turborepo y el comando E2E descubrió únicamente el archivo E2E del bot.

## Verificación

Comandos ejecutados el 2026-12-22 tras el último cambio en las pruebas, con Node v24.20.0 y pnpm 12.16.1. Se retiraron las variables de entorno `DISCORD*` del shell de las pruebas, sin alterar el entorno persistente del usuario.

| Comando | Resultado |
| --- | --- |
| `pnpm --filter web test` | PASS, 8 pruebas y 2 archivos. |
| `pnpm test --force` (dos ejecuciones) | PASS, 9 pruebas por ejecución (8 web, 1 bot), 3 archivos y 2 tareas, 0 tareas desde caché. |
| `pnpm --filter bot test:e2e` (dos ejecuciones en la comprobación de repetibilidad) | PASS, 1 prueba y 1 archivo en cada ejecución. |
| `pnpm lint` | PASS, 0 errores y 0 avisos en ambas aplicaciones. |
| `pnpm --filter bot exec tsc --noEmit` | PASS, código de salida 0 sin diagnósticos. |
| `pnpm --filter web exec tsc -b` | PASS, código de salida 0 sin diagnósticos. |
| `pnpm test` | PASS, 9 pruebas (8 web, 1 bot), 3 archivos y 2 tareas. Turbo reprodujo los resultados de la ejecución forzada inmediatamente anterior. |
| `pnpm --filter bot test:e2e` | PASS, 1 prueba y 1 archivo. |
| `pnpm build` | PASS, 2 tareas de build, frontend compilado y backend disponible con resultado de caché válido. |
| `git diff --check` | PASS, sin errores de espacios. |

## Corrección de la revisión de caché

Tras `CHANGES_REQUESTED` se añadió la configuración específica de `web#test` en `turbo.json`. Conserva `$TURBO_DEFAULT$`, `dependsOn: ["^build"]` y la caché activa. `pnpm exec turbo run test --dry=json` acredita que el conjunto de entradas incorpora los archivos de la web y los seis archivos externos siguientes:

- `package.json`
- `turbo.json`
- `apps/bot/package.json`
- `apps/bot/vitest.config.ts`
- `apps/bot/vitest.config.e2e.ts`
- `docs/verification.md`

Se añadió temporalmente un comentario a `docs/verification.md` y se restauró el contenido binario original en un bloque `finally`. El dry-run antes, durante y después de la modificación produjo los siguientes hashes:

| Tarea | Inicial | Modificado | Restaurado |
| --- | --- | --- | --- |
| `web#test` | `33409b5496e61a9b` | `5526438f5a6603a8` | `33409b5496e61a9b` |
| `bot#test` | `27e00cb678ab8d51` | `27e00cb678ab8d51` | `27e00cb678ab8d51` |

La invalidación se limita a la tarea que lee el documento. Se verificó de nuevo toda la ejecución obligatoria con las variables `DISCORD*` retiradas, tras restaurar el archivo y aplicar la corrección.

| Comando | Resultado tras la corrección |
| --- | --- |
| `pnpm lint` | PASS, 0 errores y 0 avisos, 2 tareas desde caché. |
| `pnpm --filter bot exec tsc --noEmit` | PASS, código de salida 0 sin diagnósticos. |
| `pnpm --filter web exec tsc -b` | PASS, código de salida 0 sin diagnósticos. |
| `pnpm test` | PASS, 9 pruebas, 3 archivos. `web#test` se ejecutó con el nuevo hash, `bot#test` reutilizó su caché. |
| `pnpm --filter bot test:e2e` | PASS, 1 prueba y 1 archivo. |
| `pnpm build` | PASS, 2 tareas desde caché. |
| `pnpm test --force` | PASS, 9 pruebas, 3 archivos, 2 tareas y 0 tareas desde caché. |
| `pnpm --filter bot test:e2e` | PASS, 1 prueba y 1 archivo, repetición. |
| `git diff --check` | PASS. |

## Resultado

Verificación completa en verde, cobertura de R1–R8 acreditada e invalidación de caché comprobada. Pendiente el nuevo veredicto de `reviewer` y la aceptación del usuario para cerrar la feature.
