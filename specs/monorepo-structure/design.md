# Diseño — Estructura modular del monorepo Turborepo

## Estructura resultante

```text
flaming-darkness-bot/
├── apps/
│   ├── bot/                           # NestJS, Necord, discord.js y API HTTP
│   └── web/                           # React y Vite
├── packages/
│   ├── albion-sdk/
│   │   └── src/
│   │       ├── game-info/
│   │       ├── market/               # Área reservada fuera del MVP
│   │       ├── game-data/
│   │       └── render/
│   ├── database/                     # Prisma, PostgreSQL, migraciones
│   ├── contracts/                    # DTO, esquemas Zod y tipos compartidos
│   └── image-renderer/               # Node.js + Sharp, composición de imágenes
├── tools/
│   ├── asset-importer/               # CLI Rust para futuro procesamiento masivo y S3
│   └── game-data-importer/           # CLI TS para futura importación estática
├── .github/
│   └── workflows/
├── turbo.json
├── pnpm-workspace.yaml
└── package.json
```

Las carpetas reservadas tendrán archivos versionables. Los paquetes TS tendrán una entrada `src/index.ts`, `package.json`, `tsconfig.json` y guía `README.md`. `albion-sdk` tendrá asimismo los cuatro módulos en carpetas separadas, con una entrada `index.ts` en cada módulo. El SDK alojará las interacciones con los servicios de Albion (información de juego, datos estáticos y recursos de render de Albion). `market` tendrá únicamente la entrada ESM vacía `export {};`, sin lógica de precios, consultas ni dependencias de APIs de mercado. El bot carecerá de integración de precios de mercado en el MVP. Su posible incorporación se definirá en una feature independiente si el gremio la solicita. `image-renderer` alojará la generación de imágenes propias. Ambos mantendrán límites independientes. `contracts` será el punto de encuentro de los datos compartidos por aplicaciones y se podrá importar desde navegador. `database` estará destinado a procesos de servidor y carecerá de dependencias de NestJS y React.

## Paquetes y grafo de dependencias

| Ruta | Nombre del paquete | Responsabilidad actual |
| --- | --- | --- |
| `apps/bot` | `bot` | Mantiene los scripts, API y capa NestJS existentes. Consume `@flaming-darkness/database` mediante `workspace:*`. |
| `apps/web` | `web` | Mantiene React/Vite y sus pruebas. |
| `packages/albion-sdk` | `@flaming-darkness/albion-sdk` | Entradas ESM del SDK. `market` queda reservado fuera del MVP. |
| `packages/database` | `@flaming-darkness/database` | Cliente, adaptador y ciclo de migraciones Prisma/PostgreSQL. |
| `packages/contracts` | `@flaming-darkness/contracts` | Entrada de contratos y dependencia Zod. Las APIs y esquemas concretos se incorporarán en las features que los definan. |
| `packages/image-renderer` | `@flaming-darkness/image-renderer` | Entrada ESM de servidor con Sharp como dependencia de ejecución para la generación dinámica de imágenes. |
| `tools/asset-importer` | `@flaming-darkness/asset-importer` | Manifiesto workspace y comandos Cargo opcionales para un binario Rust de base destinado al procesamiento masivo de recursos e importación a S3. |
| `tools/game-data-importer` | `@flaming-darkness/game-data-importer` | CLI de base TypeScript independiente de la ejecución de las aplicaciones. |

Los cuatro paquetes compartidos exponen `.` con `types` hacia `dist/index.d.ts` e `import` hacia `dist/index.js`, con `type: module` y `private: true`. `albion-sdk` expone adicionalmente `./game-info`, `./market`, `./game-data`, `./render` con los respectivos archivos `dist/<módulo>/index.js` y `dist/<módulo>/index.d.ts`. Las entradas reservadas son módulos ESM vacíos hasta que se definan contratos funcionales. Se evita publicar APIs ficticias, objetos de prueba como interfaces públicas o dependencias entre paquetes todavía sin consumidores. Cada paquete TS compila con TypeScript estricto, `module` y `moduleResolution` `NodeNext`, imports relativos `.js`, `rootDir: src`, `outDir: dist`, declaraciones y exclusión de tests del output. Reutiliza las versiones y convenciones del monorepo. Los paquetes TS incluyen scripts reales de build, lint con oxlint y typecheck; las suites nuevas con lógica ejecutable usan Vitest.

La relación interna inicial es `bot → @flaming-darkness/database`. El resto de dependencias internas se declararán a medida que se consuman sus APIs reales. Las aplicaciones y `contracts` conservan límites independientes del motor PostgreSQL. Las herramientas de importación se ejecutarán de forma explícita, sin entrar en el proceso `dev` del backend y frontend.

## Generación de imágenes

`packages/image-renderer` se ejecuta en Node.js y se compila con TypeScript ESM. Su manifiesto declara `sharp` en `dependencies`; la dependencia nativa queda resuelta por pnpm y el lockfile. Las dependencias opcionales por plataforma de Sharp permanecen habilitadas. La política `allowBuilds` incorpora la autorización específica a `sharp` y conserva las autorizaciones y denegaciones existentes. La prueba `test/sharp.test.ts` importa la biblioteca real desde el paquete del renderer, crea dos imágenes en memoria, las compone y verifica el PNG resultante (formato, dimensiones y píxel compuesto). Se registra como tarea `test` del paquete y se ejecuta junto con las suites de Turbo, sin acceso a red ni archivos externos. La entrada pública del paquete queda reservada hasta la definición de los contratos de generación dinámica en las features correspondientes; los fallos de instalación o carga de Sharp producen un resultado de verificación fallido.

El renderer se destina a la composición dinámica de imágenes de builds y tarjetas CTA que consumirá el backend. El procesamiento masivo de recursos de Albion, incluyendo futuras conversiones, redimensionado y subida a S3, pertenece a la CLI Rust independiente `tools/asset-importer`. Esta separación permite aprovechar Sharp y su implementación nativa de procesamiento de imágenes sin incorporar otra toolchain al runtime del bot.

## Traslado de Prisma

### Propiedad de la infraestructura

Trasladar `apps/bot/prisma.config.ts`, `apps/bot/prisma/schema.prisma` y `apps/bot/prisma/migrations/` a sus rutas equivalentes en `packages/database`. El esquema conserva PostgreSQL y el generador ESM de Prisma 7, con output en `packages/database/src/generated/prisma/`. Las migraciones continúan versionadas en una ubicación única dentro del paquete. Se mantienen sus modelos actuales y los nombres de migración.

Mover las dependencias de generación y ejecución (`prisma`, `@prisma/client`, `@prisma/adapter-pg`, `pg`, `@types/pg` según su uso) al paquete database. La dependencia `pg` y sus tipos también podrán permanecer declarados como dependencias de prueba del bot, dado que la suite de integración consulta PostgreSQL de forma independiente para comprobar migraciones. NestJS y la carga del entorno durante el arranque permanecen en la aplicación. La generación se realiza únicamente mediante el Prisma CLI de database. Ajustar `.gitignore` y las exclusiones de lint para la nueva ruta generada. El cliente y los archivos `dist` son artefactos reproducibles.

### Contratos públicos y capa NestJS

La entrada `packages/database/src/index.ts` reexporta `PrismaClient` y `Prisma` del cliente generado y las siguientes funciones, con implementación en archivos separados de acuerdo con su responsabilidad.

```ts
export function requireDatabaseUrl(value: string | undefined): string;
export function createPrismaAdapter(value: string | undefined): PrismaPg;
```

`requireDatabaseUrl` se traslada desde `apps/bot/src/prisma/database-url.ts` manteniendo sus validaciones y mensajes. `createPrismaAdapter` valida la URL antes de instanciar `PrismaPg`, conservando `connectionTimeoutMillis: 5000`. El paquete no lee implícitamente el entorno para la inicialización de su adaptador. El consumidor decide la URL y los tiempos de ciclo de vida de conexión.

`apps/bot/src/prisma/prisma.service.ts` importa el cliente y la fábrica desde `@flaming-darkness/database` y conserva `PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy`. El constructor pasa `process.env.DATABASE_URL` a `createPrismaAdapter`. `PrismaModule`, su registro en `AppModule`, la comprobación `SELECT 1 AS value`, el singleton de Nest y las operaciones de conexión y cierre preservan su interfaz. Las excepciones siguen siendo `Error` con los mensajes actuales de URL requerida/inválida, conexión y limpieza; no se exponen credenciales ni errores sensibles del driver. El dominio y la API HTTP conservan su comportamiento.

### Configuración y compatibilidad de CLI

`packages/database/prisma.config.ts` utiliza rutas relativas al propio archivo para esquema y migraciones. El entorno del proceso tiene máxima prioridad. Para conservar el flujo documentado de `apps/bot/.env`, el CLI centralizado carga ese archivo mediante una ruta absoluta resuelta desde la configuración del repositorio, sin sobrescribir valores del proceso. Se aísla esta convención de la infraestructura de conexiones en tiempo de ejecución. La prueba de precedencia utiliza un archivo temporal y entorno aislado para evitar modificar archivos locales reales. El CLI acepta `DATABASE_URL` ausente en generación/validación mediante `process.env.DATABASE_URL`, sin validación inicial que obligue a conectarse. El arranque del bot mantiene `dotenv/config` y su CWD actual.

El paquete database dispone de los comandos `prisma:generate`, `prisma:validate`, `prisma:migrate:dev`, `prisma:migrate:deploy` y `prisma:migrate:status`. Los mismos nombres en `apps/bot/package.json` son wrappers hacia `pnpm --filter @flaming-darkness/database <comando>`, con reenvío de los argumentos, por ejemplo `--name`. Se conservan las pruebas y requisitos de seguridad de `TEST_DATABASE_URL` para integración. `apps/bot/test/prisma-cli.ts` resuelve el ejecutable desde el directorio de database mediante `createRequire` y usa su CWD, preservando la posibilidad de usar fixtures temporales y una URL explícita. Los archivos de test de integración conservan las pruebas sobre un esquema temporal exclusivo.

### Instalación, compilación y caché

- `pnpm-workspace.yaml` incluye `apps/*`, `packages/*` y `tools/*`; conserva la política de scripts de dependencias existentes y registra cualquier cambio justificado en el lockfile.
- Database tiene una secuencia `prisma:generate` → `tsc` en `build`, invocada también por `postinstall`, que permite resolver sus exports compilados en los checks directos de TypeScript tras instalar dependencias. Las operaciones de generación de cliente y compilación no requieren acceso a PostgreSQL. Una única ubicación genera el cliente.
- Los comandos directos existentes de build, dev/start, lint y test/E2E del bot preparan la dependencia database con un script interno `database:prepare`. Un pequeño runner Node ESM de ese script invoca `pnpm --filter @flaming-darkness/database build` en la ejecución directa y verifica que la tarea Turbo, identificada por la variable interna `TURBO_HASH` que Turbo proporciona durante sus tareas, dispone de los outputs del build ordenado por el grafo. En el contexto Turbo no vuelve a generar ni compilar database. La implementación comprobará que la versión de Turbo instalada proporciona dicho indicador y cubrirá ambos caminos de preparación. El comando `prisma:generate` compatible regenera también los artefactos compilados de database para permitir el flujo directo de TypeScript tras modificar el esquema. `start:prod` consume los outputs compilados por build.
- `turbo.json` conserva `build.dependsOn: ["^build"]` y `test.dependsOn: ["^build"]`. Configura `database#lint.dependsOn: ["build"]`, `bot#lint.dependsOn: ["^lint", "^build"]` y `bot#dev.dependsOn: ["^build"]`. El `dev` general/persistente conserva `cache: false`; `bot#dev` conserva la entrega exclusiva de `DATABASE_URL`. Los cambios de esquema/configuración son inputs del build de database. `database#build.outputs` incluye `dist/**` y `src/generated/prisma/**`; los primeros contienen el cliente ESM compilado con sus tipos para los consumidores y los segundos permiten restaurar los archivos fuente generados para lint y typecheck del propio paquete. No se asigna `DATABASE_URL` como variable global ni se incluyen secretos en outputs de caché.
- Con este orden, solo `database#build` escribe el cliente en una ejecución Turbo. Lint y test de database leen sus fuentes sin generar ni compilar de nuevo; las pruebas unitarias de la fábrica y validación de URL no dependen de generar durante sus ejecuciones. Las tareas del bot esperan el build ordenado y la preparación directa solo escribe si se invoca fuera de Turbo. Una prueba verifica en los planes reales las aristas de build, lint, test y dev, y se verifica la ejecución tras eliminar y restaurar los outputs de caché.
- Mantener los scripts raíz `build`, `lint`, `dev` y `test`. Incorporar typechecks de nuevos paquetes mediante sus scripts o su compilación estricta, reflejándolo en `docs/verification.md`. Los tests de estructura leen archivos de otros packages; `web#test` añade inputs explícitos para el workspace, los manifiestos y configuración, el árbol versionado inspeccionado y los documentos que validan, evitando caché obsoleta. Acotar inputs a archivos fuente/configuración/documentación, sin artefactos ni `.env` reales.

## Herramientas

- `tools/asset-importer` contiene `package.json`, `Cargo.toml`, `Cargo.lock`, `src/main.rs` y `README.md`. Se crea un binario Rust mínimo sin dependencias externas, capaz de mostrar ayuda y la responsabilidad futura de importar imágenes a S3; cualquier otra operación informa de uso no admitido y termina sin efectos externos. Se prueban las rutas de ayuda y argumento inválido con tests Rust. Los scripts `cargo:build`, `cargo:test`, `cargo:run` del manifiesto llaman al Cargo local de la herramienta y se invocan por `pnpm --filter @flaming-darkness/asset-importer ...` de manera explícita. No se registran scripts `build`, `test`, `lint` ni `dev` que requieran Rust en las tareas generales del monorepo. Se excluye `tools/asset-importer/target/` de Git. La toolchain Rust se requiere únicamente al ejecutar sus comandos explícitos.
- `tools/game-data-importer` contiene manifiesto TS ESM, `tsconfig.json`, entrada `src/index.ts` y guía. Se compila a `dist` mediante su script `build`, expone un script `start` que ejecuta la entrada compilada y muestra ayuda sobre la importación futura de datos de juego estáticos. Los argumentos no implementados producen un mensaje y código de salida distinto de cero. Incluye pruebas unitarias para ayuda y argumento inválido. La CLI permanece independiente del runtime de las aplicaciones y de las credenciales de servicios externos.
- `.github/workflows/.gitkeep` registra la ubicación destinada a futuros workflows, preservando los archivos existentes de `.github`. La automatización de CI/CD forma parte de posteriores features.

## Archivos afectados

| Acción | Rutas |
| --- | --- |
| Crear | `packages/albion-sdk/{package.json,tsconfig.json,README.md,src/index.ts,src/{game-info,market,game-data,render}/index.ts}`, `packages/contracts/{package.json,tsconfig.json,README.md,src/index.ts}`, `packages/image-renderer/{package.json,tsconfig.json,README.md,src/index.ts}` y configuración de lint de cada paquete. |
| Crear / trasladar | `packages/database/{package.json,tsconfig.json,README.md,prisma.config.ts,prisma/schema.prisma,prisma/migrations/,src/index.ts,src/database-url.ts,src/prisma-adapter.ts}` y configuración de lint/tests; cliente generado excluido de Git. |
| Crear | `tools/asset-importer/{package.json,Cargo.toml,Cargo.lock,src/main.rs,README.md}`, `tools/game-data-importer/{package.json,tsconfig.json,src/index.ts,README.md}` con configuración de lint/tests y `.github/workflows/.gitkeep`. |
| Modificar | `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `turbo.json`, `.gitignore`. Mantener scripts raíz y ajustar `package.json` solo si la integración lo requiere. |
| Crear / modificar | `apps/bot/{scripts/prepare-database.mjs,package.json,.oxlintrc.json,README.md,src/prisma/prisma.service.ts,test/prisma-cli.ts,test/prisma-workspace.spec.ts,test/prisma.integration.ts}` y tests/mock afectados. Conservar los comandos del bot. |
| Eliminar tras traslado | `packages/.gitkeep`, `apps/bot/prisma.config.ts`, `apps/bot/prisma/`, `apps/bot/src/prisma/database-url.ts` y la ubicación anterior del generado. Mover `database-url.spec.ts` a database, conservando sus casos. |
| Crear / modificar pruebas | `apps/web/test/monorepo-structure.test.ts`, `apps/web/test/workspace.test.ts`, `packages/database/src/database-url.spec.ts`, `packages/database/src/prisma-adapter.spec.ts`, `apps/bot/src/prisma/prisma.service.spec.ts`, `packages/image-renderer/test/sharp.test.ts`, `tools/game-data-importer` test de CLI, tests en Rust. |
| Modificar documentación | `docs/architecture.md`, `docs/verification.md`, `docs/conventions.md` en los puntos que describan la estructura/persistencia anterior. |

## Estrategia de verificación

Las pruebas de estructura usarán planes reales `turbo run <tarea> --dry=json`, enumeración de pnpm y lectura de manifiestos/archivos desde URLs relativas al repositorio, sin ejecutar tareas persistentes en las suites. `prisma-workspace.spec.ts` se adapta al nuevo dueño de Prisma, comprueba los exports ESM compilados y las rutas de generación/configuración/migraciones, preservando el test del plan de entorno de Turbo. La prueba de la fábrica valida parámetros concretos y error anterior a la construcción del adaptador. Los tests Nest simulan el módulo público de database y preservan comprobaciones de conexión y de errores; la suite PostgreSQL obtiene el servicio real compilado y mantiene la migración idempotente. Las pruebas del frontend conservan sus aserciones de ejecución unitarias y separación E2E, actualizando la expectativa de los comandos del bot según los wrappers.

Además de todos los comandos de `docs/verification.md`, ejecutar una instalación reproducible con lockfile congelado en un checkout sin `dist` ni cliente generado, comprobar `pnpm build` y los typechecks directos, y verificar `pnpm dev` con PostgreSQL de pruebas y `DATABASE_URL` exportada, cerrando los procesos al terminar. La suite PostgreSQL real es obligatoria para esta feature. Verificar los comandos Cargo si la toolchain está disponible y registrar su resultado; el workspace TS permanece operable sin Rust. La comprobación de estructura/aislamiento de la herramienta Rust permanece obligatoria en la suite general.

## Alternativas evaluadas

- Mantener Prisma en `apps/bot` y crear únicamente un directorio documental `packages/database` dejaría duplicada o ambigua la propiedad del esquema y dificultaría que herramientas de servidor consuman datos de manera independiente. Se elige el traslado real y una entrada pública compilada.
- Exportar directamente las fuentes TypeScript de los paquetes simplificaría el desarrollo con Vite, pero obligaría a adaptar los puntos de entrada y el entorno de ejecución Node del backend compilado. Se eligen artefactos ESM y declaraciones generados por scripts package-locales y ordenados mediante Turbo.
- Añadir Rust a `turbo run build` introduciría una toolchain nueva como requisito general de frontend/backend. Se eligen comandos explícitos de Cargo, conservando la posibilidad de ejecutar la herramienta filtrando su manifiesto workspace.
- Implementar el renderer dinámico en Rust exigiría integrar un binario o un módulo nativo diseñado por el proyecto en el runtime de NestJS. Se elige Node.js con Sharp porque permite componer imágenes mediante una biblioteca nativa de procesamiento y mantiene un único runtime para el bot y el renderer. Rust se reserva para el volumen de trabajo de la CLI de assets.
