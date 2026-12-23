# Requisitos — Estructura modular del monorepo Turborepo

## Objetivo y alcance

Establecer la distribución de aplicaciones, paquetes compartidos y herramientas acordada para el repositorio. La infraestructura Prisma y PostgreSQL ya implementada pasa a ser propiedad de `packages/database`. Los demás paquetes y herramientas se incorporan como bases compilables o ejecutables, con sus responsabilidades definidas. Las integraciones reales con Albion, la subida a S3, los importadores funcionales, el renderizado de imágenes, los DTO de dominio y los workflows de CI/CD se desarrollarán mediante sus propias features.

La consulta de precios de mercado queda fuera del MVP. El área `market/` se reserva para una eventual integración futura que, si el gremio decide incorporarla, se definirá en una feature independiente.

La generación dinámica de imágenes se basa en Node.js, TypeScript y Sharp en `packages/image-renderer`. El procesamiento masivo de assets y su importación a S3 se reserva a la CLI Rust de `tools/asset-importer`. Esta feature instala y comprueba la dependencia de renderizado y establece la CLI; los renderizadores de dominio, el procesamiento masivo y la subida efectiva a S3 se desarrollarán mediante features posteriores.

## Requisitos funcionales y técnicos (EARS)

| ID | Requisito |
| --- | --- |
| R1 | El sistema DEBERÁ contener `apps/bot`, `apps/web`, `packages/albion-sdk/src/{game-info,market,game-data,render}`, `packages/database`, `packages/contracts`, `packages/image-renderer`, `tools/asset-importer`, `tools/game-data-importer` y `.github/workflows` como estructura versionada del monorepo, con `market` como módulo ESM vacío reservado. |
| R2 | El sistema DEBERÁ registrar las aplicaciones, los cuatro paquetes compartidos y las dos herramientas en el workspace de pnpm mediante manifiestos privados con nombres únicos. |
| R3 | CUANDO se ejecute `pnpm build` desde la raíz, el sistema DEBERÁ generar JavaScript ESM y declaraciones TypeScript de los cuatro paquetes compartidos mediante tareas de Turborepo. |
| R4 | CUANDO Turborepo resuelva las tareas de compilación, análisis, pruebas o desarrollo de `bot`, el sistema DEBERÁ ordenar previamente la compilación de su dependencia workspace `@flaming-darkness/database`. |
| R5 | El sistema DEBERÁ centralizar el esquema, las migraciones, la configuración, la generación del cliente de Prisma y la creación del adaptador PostgreSQL en `packages/database`. |
| R6 | El sistema DEBERÁ exponer el cliente de Prisma y su inicialización PostgreSQL a través del punto de entrada público ESM de `@flaming-darkness/database`. |
| R7 | CUANDO se cree el contexto NestJS de `bot` con una conexión PostgreSQL válida, el sistema DEBERÁ resolver un servicio de persistencia único capaz de consultar PostgreSQL a través del nuevo paquete. |
| R8 | CUANDO se invoquen los comandos `prisma:generate`, `prisma:validate`, `prisma:migrate:dev`, `prisma:migrate:deploy` o `prisma:migrate:status` filtrados por `bot`, el sistema DEBERÁ ejecutarlos sobre la configuración centralizada de `packages/database`. |
| R9 | CUANDO se instalen dependencias o se compilen los paquetes desde un checkout sin artefactos generados ni credenciales PostgreSQL, el sistema DEBERÁ generar y resolver el cliente Prisma sin establecer una conexión a PostgreSQL. |
| R10 | CUANDO se configure `DATABASE_URL` por el entorno o mediante `apps/bot/.env`, el sistema DEBERÁ utilizar esa configuración para la persistencia del backend y los comandos Prisma compatibles del bot, dando prioridad al entorno del proceso. |
| R11 | SI falta `DATABASE_URL` o PostgreSQL no está disponible al iniciar el backend, ENTONCES el sistema DEBERÁ mantener la validación y el tratamiento de errores de persistencia existentes. |
| R12 | CUANDO se ejecute `pnpm dev` en modo estricto de Turborepo, el sistema DEBERÁ proporcionar `DATABASE_URL` exclusivamente a la tarea de ejecución del backend. |
| R13 | CUANDO se ejecuten las migraciones sobre la base PostgreSQL de integración, el sistema DEBERÁ conservar la aplicación idempotente de una migración de prueba y sus datos. |
| R14 | El sistema DEBERÁ proporcionar un scaffold ejecutable de `tools/asset-importer` como binario CLI Rust con su manifiesto Cargo. |
| R15 | CUANDO se ejecuten las tareas generales de Turbo de las aplicaciones y los paquetes TypeScript, el sistema DEBERÁ mantenerlas independientes de la instalación de Cargo y Rust. |
| R16 | El sistema DEBERÁ proporcionar una base CLI TypeScript compilable para `tools/game-data-importer`. |
| R17 | El sistema DEBERÁ reservar `packages/contracts` como paquete ESM de DTO, tipos y esquemas validables mediante Zod. |
| R18 | El sistema DEBERÁ documentar las responsabilidades, límites de dependencia y comandos de los componentes del nuevo árbol en la documentación del repositorio. |
| R19 | CUANDO se ejecuten los comandos de verificación del monorepo, el sistema DEBERÁ conservar las suites unitarias y E2E existentes de las aplicaciones y verificar la nueva configuración del workspace. |
| R20 | El sistema DEBERÁ disponer de la biblioteca Sharp como dependencia de ejecución operativa del paquete Node.js ESM `@flaming-darkness/image-renderer` para la generación dinámica de imágenes. |

## Trazabilidad prevista

Los tests descritos se escribirán o adaptarán durante la implementación, conservando las aserciones de las features previas. Los nombres de las pruebas identifican la conducta que verifican y su ubicación propuesta se concreta en el diseño.

| Requisito | Prueba automatizada prevista |
| --- | --- |
| R1 | `monorepo-structure.test.ts` — comprueba el árbol y archivos versionables de los directorios previstos, incluida la entrada ESM vacía de `market`. |
| R2 | `monorepo-structure.test.ts` — inspecciona el workspace obtenido mediante pnpm y sus manifiestos privados, únicos y con protocolo workspace para las dependencias internas. |
| R3 | `monorepo-structure.test.ts` — comprueba que el plan real de Turbo incluye los cuatro builds y que los manifiestos y su configuración TypeScript declaran entradas y salidas ESM con tipos. |
| R4 | `monorepo-structure.test.ts` — comprueba el orden de las dependencias de `bot#build`, `bot#lint`, `bot#test` y `bot#dev` en los planes reales de Turbo. |
| R5 | `prisma-workspace.spec.ts` — valida la ubicación única de esquema, configuración, migraciones y dependencias de persistencia y el resultado de `prisma validate`. |
| R6 | `prisma-workspace.spec.ts` — importa desde el punto de entrada público del paquete compilado y comprueba los símbolos publicados. |
| R7 | `prisma.integration.ts` — resuelve el servicio NestJS compilado, comprueba identidad y consulta PostgreSQL con valor concreto. |
| R8 | `prisma-workspace.spec.ts` — comprueba los cinco comandos compatibles de `bot`, su delegación a `database` y ejecuta validación, generación y ayuda del comando de migración. `prisma.integration.ts` — ejecuta despliegue y consulta de estado reales. |
| R9 | `prisma-workspace.spec.ts` — genera el cliente en una ruta temporal sin credenciales y comprueba salida ESM; prueba la preparación directa de database frente a la ejecución ordenada por Turbo. La verificación de instalación limpia y build complementa la prueba. |
| R10 | `prisma-workspace.spec.ts` — verifica configuración desde un archivo `.env` de prueba aislado y precedencia de la variable exportada. `prisma.integration.ts` — conecta con URL suministrada al entorno de NestJS y Prisma. |
| R11 | `database-url.spec.ts` y `prisma.service.spec.ts` — mantienen los casos de ausencia, formato inválido, error de conexión, limpieza y cierre con sus mensajes actuales. |
| R12 | `prisma-workspace.spec.ts` — comprueba el plan `dev --dry=json` de Turbo y el ámbito exclusivo de `DATABASE_URL`. |
| R13 | `prisma.integration.ts` — comprueba primera aplicación, segundo despliegue sin pendientes, estado, contenido persistido e historial de la migración temporal. |
| R14 | `monorepo-structure.test.ts` — comprueba el `Cargo.toml`, entrada `src/main.rs` y comandos Cargo explícitos; el test Rust del análisis de ayuda verifica comportamiento sin S3 cuando está disponible la toolchain. |
| R15 | `monorepo-structure.test.ts` — comprueba que los planes reales de las tareas generales no ejecutan Cargo. |
| R16 | `monorepo-structure.test.ts` — comprueba el manifiesto y entrada CLI de importación estática, así como su tarea de compilación Turbo; el test de ese paquete verifica la respuesta de ayuda. |
| R17 | `monorepo-structure.test.ts` — verifica el manifiesto ESM y la dependencia Zod de `contracts`. |
| R18 | `monorepo-structure.test.ts` — comprueba que la guía de arquitectura, las instrucciones de cada paquete y `docs/verification.md` reflejan rutas, responsabilidades y comandos acordados, incluida la reserva del mercado fuera del MVP. |
| R19 | `workspace.test.ts` — mantiene la verificación de la delegación a Turbo y del descubrimiento unitario/E2E separado; `monorepo-structure.test.ts` verifica los planes de test y lint del conjunto actualizado. |
| R20 | `monorepo-structure.test.ts` — verifica la dependencia de ejecución Sharp del manifiesto del renderer. `packages/image-renderer/test/sharp.test.ts` — importa Sharp desde Node.js, compone dos imágenes pequeñas en memoria, genera PNG y comprueba formato, dimensiones y el píxel compuesto usando el módulo nativo real. |
