# Diseño — Infraestructura de testing con Vitest

## Situación de partida

El backend utiliza Vitest 4 para las pruebas unitarias, configuradas en `apps/bot/vitest.config.ts`, y una configuración independiente para E2E en `apps/bot/vitest.config.e2e.ts`. Las pruebas de ambas suites verifican el comportamiento actual de la API NestJS. El frontend utiliza React 19, Vite 8 y TypeScript en ESM. La raíz ejecuta `turbo run test` mediante `pnpm test`, pero actualmente solo `apps/bot` declara el script `test`.

## Decisiones técnicas

### Configuración del frontend (R1, R2)

- Añadir a las dependencias de desarrollo de `apps/web` Vitest de la misma línea mayor que el backend (4.x), `jsdom`, `@testing-library/react` y su dependencia par `@testing-library/dom`, con versiones compatibles con el Node, React y Vite declarados en el monorepo. Registrar la resolución de dependencias en `pnpm-lock.yaml`.
- Reutilizar `apps/web/vite.config.ts` para definir tanto Vite como Vitest, importando `defineConfig` de `vitest/config` y conservando el plugin de React. Las pruebas de componentes heredarán la transformación TSX y el tratamiento de CSS e imágenes que ya utiliza la aplicación.
- Definir explícitamente el entorno `jsdom` y los patrones `src/**/*.test.ts`, `src/**/*.test.tsx` y `test/**/*.test.ts`. Las pruebas de infraestructura TypeScript en Node utilizarán la anotación `@vitest-environment node` en el archivo correspondiente.
- Importar las funciones de Vitest de forma explícita en los archivos de pruebas, incluyendo el enlace `afterEach` con `cleanup` de Testing Library para desmontar las instancias React entre casos. No se requieren declaraciones globales de Vitest.
- Incorporar el patrón `test/**/*.test.ts` a `apps/web/tsconfig.node.json` para que el typecheck de la web incluya también las pruebas de infraestructura. Las pruebas de componentes, ubicadas en `src`, se verifican con `tsconfig.app.json`.

### Pruebas representativas y contratos de ejecución (R1–R8)

Crear `apps/web/src/App.test.tsx` para probar el componente existente utilizando Testing Library. La prueba inicial comprobará el botón accesible `Count is 0`; la prueba de interacción pulsará el botón y comprobará el valor actualizado, incluyendo pulsaciones consecutivas y un montaje fresco que reinicie el contador. Esto demuestra renderizado TSX, consultas DOM, eventos y aislamiento de estado.

Crear `apps/web/test/workspace.test.ts` como prueba de infraestructura en TypeScript ejecutada en Node. Leer la configuración de herramientas y la documentación mediante APIs de lectura de archivos de Node y rutas ancladas en `import.meta.url`, independientes del directorio de trabajo. Verificar los contratos públicos de ejecución descritos en el apartado siguiente y la presencia de las pautas de verificación de testing. Esta prueba utiliza los metadatos de herramientas del monorepo y evita acoplarse al código de producción del backend. La selección efectiva de suites se confirma adicionalmente ejecutando los comandos desde la raíz.

### Contratos de ejecución (R3–R6)

| Comando | Resultado esperado |
| --- | --- |
| `pnpm --filter web test` | Ejecuta `vitest run` en `apps/web` con las pruebas React y TypeScript; termina con código `0` cuando pasan. |
| `pnpm test` | Turborepo ejecuta los scripts `test` de `bot` y `web`; termina con código `0` cuando pasan las dos suites unitarias. |
| `pnpm --filter bot test:e2e` | Vitest aplica `vitest.config.e2e.ts`, ejecuta los archivos `*.e2e-spec.ts` del backend y termina con código `0` cuando pasan. |

El script que se añadirá a `apps/web/package.json` es `test: vitest run`. El comando raíz ya utiliza `turbo run test` y `turbo.json` ya define dicha tarea. Los scripts y configuraciones de pruebas del bot son compatibles con este contrato. El estado actual de estos archivos permite mantenerlos.

Ante una aserción fallida, un error de configuración o un test que no pueda cargarse, Vitest propagará un código de salida distinto de cero a pnpm y, en las ejecuciones del monorepo, a Turborepo. No se activará `passWithNoTests`. Los tests unitarios y E2E del bot conservan los patrones de descubrimiento diferenciados.

### Aislamiento y repetibilidad (R5, R6)

La prueba unitaria actual de `AppController` seguirá verificando que `getHello()` devuelve `Hello World!`. La prueba E2E seguirá creando la aplicación NestJS y verificando que `GET /` responde con estado 200 y cuerpo `Hello World!`, con cierre de la instancia al finalizar.

Las suites de esta feature utilizan el código local de los scaffolds, el DOM simulado y el servidor HTTP de pruebas de NestJS. Se verificarán con las variables de credenciales de Discord ausentes del proceso de pruebas, sin conexiones al servicio de Discord. Se repetirán las ejecuciones de las suites unitarias mediante `pnpm test --force` para evitar reutilizar resultados de caché de Turborepo, y la ejecución E2E mediante su comando dedicado. La integración con Discord se abordará en su propia feature.

### Documentación (R7, R8)

Actualizar `docs/verification.md` para reflejar los comandos `pnpm test`, `pnpm --filter web test` y `pnpm --filter bot test:e2e`. Explicar el propósito de cada suite, la cobertura de casos de éxito y error o borde para futuras unidades con lógica, el aislamiento de servicios externos y la trazabilidad obligatoria de requisitos SDD con pruebas concretas. Se preservará el listado de verificaciones de lint, tipos, tests y build. El objetivo actual es establecer las pruebas y las pautas de cobertura existentes, sin añadir un umbral porcentual nuevo.

## Archivos afectados

| Acción | Archivo | Finalidad |
| --- | --- | --- |
| Modificar | `apps/web/package.json` | Dependencias de desarrollo de testing y script `test`. |
| Modificar | `pnpm-lock.yaml` | Resolución reproducible de dependencias. |
| Modificar | `apps/web/vite.config.ts` | Configuración Vitest junto a Vite. |
| Modificar | `apps/web/tsconfig.node.json` | Typecheck de las pruebas TypeScript en Node. |
| Crear | `apps/web/src/App.test.tsx` | Prueba del componente React existente. |
| Crear | `apps/web/test/workspace.test.ts` | Pruebas TypeScript de los contratos de tooling y documentación. |
| Modificar | `docs/verification.md` | Comandos y criterios vigentes de verificación. |

La feature introduce el contrato de CLI y los archivos de configuración anteriores. No introduce APIs HTTP ni tipos o esquemas de dominio.

## Alternativas evaluadas

- Una configuración centralizada de proyectos Vitest en la raíz requeriría consolidar configuraciones de aplicaciones con entornos diferentes y modificar la orquestación existente. Se elige una configuración por aplicación, aprovechando Turborepo y el E2E independiente de NestJS.
- Una configuración Vitest separada para la web duplicaría o requeriría combinar la configuración de Vite y su plugin React. La configuración integrada permite compartir la transformación JSX y los recursos estáticos.

## Matriz de trazabilidad y verificación

| Requisito | Prueba prevista | Evidencia esperada |
| --- | --- | --- |
| R1 | `apps/web/src/App.test.tsx` — renderizado e interacción con el contador | Botón accesible inicial, incremento tras interacción, reinicio al montar. |
| R2 | `apps/web/test/workspace.test.ts` — lectura de metadatos mediante Node | Aserciones concretas sobre scripts y configuración; `document` no está definido en este entorno. |
| R3 | `apps/web/test/workspace.test.ts` — contrato del comando raíz | El script raíz invoca `turbo run test`, la tarea `test` existe y los dos paquetes declaran un script unitario `vitest run`. Confirmar la ejecución de ambas suites con `pnpm test --force`. |
| R4 | `apps/web/test/workspace.test.ts` — contrato de E2E independiente | `test:e2e` utiliza la configuración E2E del bot; verificar sus patrones de inclusión diferenciados. Confirmar con `pnpm --filter bot test:e2e`. |
| R5 | `apps/bot/src/app.controller.spec.ts` y `apps/bot/test/app.e2e-spec.ts` | `Hello World!` en la prueba unitaria y respuesta HTTP 200 con ese cuerpo en E2E. |
| R6 | Las pruebas de `App.test.tsx`, `app.controller.spec.ts` y `app.e2e-spec.ts` | Los resultados concretos se obtienen en ejecuciones repetidas con las credenciales de Discord ausentes. |
| R7 | `apps/web/test/workspace.test.ts` — contrato de documentación de comandos | La documentación contiene los comandos de las suites unitaria raíz, web y E2E del bot. |
| R8 | `apps/web/test/workspace.test.ts` — contrato de documentación de pruebas | La documentación contiene las pautas de cobertura de éxito y error o borde y el requisito de relacionar `R<n>` con pruebas automatizadas. |

Se identificarán las pruebas de infraestructura con sus IDs de requisito y se recogerán los nombres de las pruebas existentes en el informe de implementación. La ejecución de la matriz se complementará con todos los comandos de verificación obligatorios del repositorio.
