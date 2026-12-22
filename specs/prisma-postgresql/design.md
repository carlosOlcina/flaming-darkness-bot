# Diseño — Infraestructura de persistencia con Prisma y PostgreSQL

## Decisiones técnicas

- Instalar Prisma ORM **7 estable**, fijando la misma versión concreta de `prisma` (desarrollo), `@prisma/client` y `@prisma/adapter-pg` (ejecución). Resolver la revisión estable disponible de la rama 7 y registrarla en `pnpm-lock.yaml`. Añadir `pg`, `@types/pg` cuando el tipado lo requiera y `dotenv` para cargar el entorno local. Estas dependencias corresponden únicamente a `apps/bot`.
- Prisma 7 admite el stack actual (Node 24.20, TypeScript 6 y ESM). Utilizar el generador `prisma-client` con código generado TypeScript bajo `src/generated/prisma/`, formato ESM y extensión de importación `.js`. Así se respeta el `module: nodenext` existente y se incluye el cliente en la compilación con `rootDir: ./src`. Prisma 7 permite generar un cliente aun sin modelos.
- Usar el adaptador PostgreSQL `PrismaPg` con conexión directa estándar y una instancia de Prisma Client por aplicación. El proveedor de PostgreSQL gestionado se elegirá cuando corresponda al despliegue.
- Mantener el esquema de producción sin declaraciones `model` en esta fase. Preparar el directorio de migraciones, que comenzará vacío. Las futuras features modificarán el esquema y versionarán sus propias migraciones.

Referencias técnicas oficiales:

- [Estado de las versiones y elección de Prisma 7](https://www.prisma.io/docs/orm/release-status)
- [Requisitos del sistema de Prisma 7](https://www.prisma.io/docs/orm/v7/reference/system-requirements)
- [Generadores de Prisma 7](https://www.prisma.io/docs/orm/v7/prisma-schema/overview/generators)
- [CLI de generación sin modelos](https://www.prisma.io/docs/cli/v7/generate)
- [Configuración de Prisma 7](https://www.prisma.io/docs/orm/v7/reference/prisma-config-reference)
- [Integración con NestJS](https://www.prisma.io/docs/guides/v7/frameworks/nestjs)

## Archivos afectados

| Ruta | Acción |
| --- | --- |
| `apps/bot/package.json`, `pnpm-lock.yaml` | Dependencias, generación y comandos de migración e integración. |
| `apps/bot/prisma/schema.prisma` | Crear el datasource PostgreSQL y el generador ESM. |
| `apps/bot/prisma/migrations/.gitkeep` | Mantener el directorio hasta que exista la primera migración de dominio. |
| `apps/bot/prisma.config.ts` | Configurar CLI, entorno, esquema y ruta de migraciones. |
| `apps/bot/src/prisma/prisma.module.ts` | Módulo de persistencia que proporciona y exporta el servicio. |
| `apps/bot/src/prisma/prisma.service.ts` | Proveedor inyectable y ciclo de conexión. |
| `apps/bot/src/prisma/database-url.ts` | Validar la configuración de PostgreSQL. |
| `apps/bot/src/app.module.ts`, `apps/bot/src/main.ts` | Registrar el módulo, cargar el entorno local y habilitar hooks de cierre. |
| `.gitignore`, `apps/bot/.oxlintrc.json` | Ignorar la salida generada y excluirla del lint de código propio manteniendo el typecheck. |
| `apps/bot/.env.example` | Documentar `DATABASE_URL` y `TEST_DATABASE_URL` sin valores reales. |
| `apps/bot/src/prisma/database-url.spec.ts`, `apps/bot/src/prisma/prisma.service.spec.ts` | Pruebas unitarias de configuración y ciclo de vida. |
| `apps/bot/test/prisma-workspace.spec.ts` | Pruebas automatizadas de configuración, generación y comandos. |
| `apps/bot/test/app.e2e-spec.ts` | Sustituir el proveedor por un doble en la suite HTTP ordinaria. |
| `apps/bot/test/prisma.integration.ts`, `apps/bot/test/prisma-test-database.ts`, `apps/bot/test/prisma-test-database.spec.ts` | Suite real independiente, validación de su destino y pruebas unitarias del aislamiento. |
| `apps/bot/vitest.config.integration.ts` | Seleccionar exclusivamente las pruebas de integración real. |
| `apps/bot/README.md`, `docs/verification.md` | Procedimientos de configuración, generación, migraciones y ejecución independiente de pruebas reales. |

La carpeta ignorada `apps/bot/src/generated/prisma/` se recrea mediante la CLI. Los artefactos generados y compilados son derivados. La configuración de compilación podrá necesitar cambios limitados si el cliente seleccionado emite recursos que Nest deba copiar a `dist`; la integración probará el resultado compilado.

## Contratos de persistencia

`PrismaModule` será un módulo NestJS convencional (alcance singleton, proveedor exportado, registro en `AppModule`). Los futuros módulos que utilicen persistencia importarán `PrismaModule` e inyectarán `PrismaService`.

Firmas públicas propuestas:

```ts
export function requireDatabaseUrl(value: string | undefined): string;

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor();
  onModuleInit(): Promise<void>;
  onModuleDestroy(): Promise<void>;
}

@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}
```

El constructor obtiene `DATABASE_URL` del entorno y pasa la URL validada a `new PrismaPg({ connectionString, connectionTimeoutMillis: 5000 })`. La instancia de adaptador se entrega al constructor del cliente generado. La validación exige una URL con protocolo `postgresql:` o `postgres:`, host y nombre de base de datos. Se conservan las opciones legítimas de conexión, por ejemplo `sslmode`, para proveedores gestionados, utilizando el esquema PostgreSQL predeterminado `public` en esta fase.

`onModuleInit` establece la conexión mediante `$connect()` y comprueba su disponibilidad con la consulta parametrizada `SELECT 1 AS value` mediante `$queryRaw`. La consulta garantiza una interacción real con PostgreSQL aunque el pool cree conexiones de manera diferida. El fallo de configuración o de conexión impide que la aplicación escuche solicitudes HTTP. Si falla la inicialización después de construir el cliente, se libera el recurso antes de propagar el error.

`onModuleDestroy` invoca `$disconnect()`. Habilitar `app.enableShutdownHooks()` en el punto de entrada para que Nest gestione los cierres por señales del proceso. Los consumidores utilizan los contratos tipados del cliente Prisma, sin una API adicional de acceso a datos hasta que exista un caso de uso del dominio.

### Errores

- Configuración ausente o inválida: error explícito de inicialización con mensaje que identifica `DATABASE_URL` como ausente o inválida.
- Conexión fallida: error de inicialización con mensaje fijo que identifica la indisponibilidad de PostgreSQL. Los mensajes de configuración y conexión omiten la URL, credenciales y detalles sensibles del driver. Usar un timeout de conexión finito para evitar arranques indefinidos.
- Cierre fallido: propagar el error de cierre sin silenciarlo y sin exponer credenciales.
- Error de comando Prisma: conservar código de salida distinto de cero, corregir la configuración o disponibilidad de la base antes de reintentar. No realizar migraciones automáticas al arrancar.

## Configuración y generación

```prisma
generator client {
  provider            = "prisma-client"
  output              = "../src/generated/prisma"
  moduleFormat        = "esm"
  importFileExtension = "js"
}

datasource db {
  provider = "postgresql"
}
```

El archivo `prisma.config.ts` carga `dotenv/config` y usa `process.env.DATABASE_URL` como `datasource.url`. Usar el valor opcional del entorno permite generar y validar el esquema sin conexión ni credenciales. Los comandos que conectan a la base exigirán la URL. El punto de entrada NestJS carga `dotenv/config` antes de inicializar la aplicación. Las variables heredadas del entorno prevalecerán sobre `apps/bot/.env`.

Comandos desde la raíz:

| Comando | Comportamiento |
| --- | --- |
| `pnpm --filter bot prisma:generate` | Ejecutar `prisma generate` sin depender de PostgreSQL. |
| `pnpm --filter bot prisma:validate` | Validar el esquema. |
| `pnpm --filter bot prisma:migrate:dev --name <nombre>` | Ejecutar `prisma migrate dev` con el entorno de desarrollo y producir migraciones. |
| `pnpm --filter bot prisma:migrate:deploy` | Ejecutar `prisma migrate deploy` contra la URL suministrada para el despliegue. |
| `pnpm --filter bot prisma:migrate:status` | Consultar el estado de las migraciones. |
| `pnpm --filter bot test:integration` | Compilar el backend y ejecutar la suite real independiente. |

Integrar la generación de cliente en la preparación del workspace tras instalar dependencias y en los scripts del bot que compilan, inician el código fuente o ejecutan lint y Vitest, de modo que funcionen también al invocarse directamente con `pnpm --filter bot`. Para `tsc --noEmit` invocado directamente tras cambios al esquema, regenerar previamente mediante el comando documentado. La generación explícita evita depender de hooks implícitos de Prisma o de mecanismos de pre-scripts de pnpm. Turbo deberá seguir invalidando las tareas cuando cambie el esquema o la configuración, y los comandos ordinarios deberán funcionar en una instalación limpia sin `.env`.

## Ciclo de migraciones y entorno

1. Desarrollo con PostgreSQL local o dedicado: establecer `DATABASE_URL` de desarrollo, modificar el esquema, ejecutar `prisma:migrate:dev --name <nombre>`, regenerar el cliente y revisar el SQL antes de versionar el esquema y los archivos de migraciones bajo `prisma/migrations/`.
2. PostgreSQL gestionado: usar una conexión directa con permisos de migración y opciones SSL del proveedor. Ejecutar `prisma:migrate:deploy` en la fase de despliegue antes de iniciar la aplicación, proporcionando la URL mediante variables desplegadas y con la CLI disponible. Ejecutar `prisma:migrate:status` para verificar el historial cuando existan migraciones. Los entornos gestionados no necesitan una shadow database para aplicar migraciones.
3. En desarrollo, `migrate dev` utiliza una shadow database y requiere permisos para crear bases temporales o configurar una base sombra separada mediante Prisma Config si el entorno los restringe. Para esta fase se documentará un PostgreSQL local con permisos de desarrollo.

El esquema actual, al carecer de modelos, produce un cliente sin modelos y puede carecer de migraciones pendientes hasta la primera feature de dominio. La prueba independiente verificará el ciclo con una fixture temporal sin introducir una tabla de prueba en el esquema de la aplicación.

La plantilla `apps/bot/.env.example` añade `DATABASE_URL=` y `TEST_DATABASE_URL=`, con comentarios y ejemplos de estructura usando marcadores ficticios. El README muestra cómo copiar la plantilla, asignar una conexión local y proporcionar las variables mediante el entorno del despliegue. `.gitignore` mantiene excluidos los archivos locales con secretos.

Referencias:

- [Migraciones de desarrollo](https://www.prisma.io/docs/cli/v7/migrate/dev)
- [Migraciones de despliegue](https://www.prisma.io/docs/cli/v7/migrate/deploy)
- [Shadow database](https://www.prisma.io/docs/orm/v7/prisma-migrate/understanding-prisma-migrate/shadow-database)
- [Generación de SQL con migrate diff](https://www.prisma.io/docs/cli/v7/migrate/diff)

## Estrategia de pruebas

**Pruebas ordinarias.** `pnpm test` y `pnpm --filter bot test:e2e` funcionan sin URL, servidor PostgreSQL, Docker ni credenciales de Discord. Los tests del servicio observan sus llamadas al cliente mediante dobles o spies de Vitest; el E2E HTTP usa `overrideProvider(PrismaService).useValue(...)` antes de compilar el módulo NestJS. Esta sustitución se realiza dentro del test, sin un modo simulado disponible en la aplicación. Las pruebas ordinarias nunca adoptan `DATABASE_URL` para acceder a la red.

**Integración real independiente.** `pnpm --filter bot test:integration` usa un PostgreSQL local descartable (por ejemplo, PostgreSQL 16 iniciado mediante Docker) y solo acepta una `TEST_DATABASE_URL` explícita de la forma `postgresql://<usuario>:<contraseña>@127.0.0.1:<puerto>/flaming_darkness_test` o usando `localhost`. Validar protocolo, host de loopback, nombre exacto de la base dedicada y ausencia de parámetros de consulta o fragmentos, evitando opciones que redirijan la conexión. La suite añadirá el parámetro `schema` bajo su control para la fixture. Rechazar fuentes alternativas, incluida una `DATABASE_URL` que pudiera estar configurada. La prueba no cargará `.env` automáticamente. Los comandos secundarios reciben explícitamente la URL de test como `DATABASE_URL`, sustituyendo cualquier valor heredado. Si falta la URL de test o el servidor está caído, la suite real fallará visiblemente.

El README deberá incluir un comando documentado de arranque y parada de un PostgreSQL local dedicado, con puerto separado y credenciales ficticias exclusivas de la prueba, así como ejemplos PowerShell y shell para asignar `TEST_DATABASE_URL`. De este modo el servidor real de integración es independiente de los tests ordinarios y del futuro Dockerfile del backend.

La suite comprobará:

1. Importación del servicio desde `dist` y resolución por Nest (importación dinámica del `AppModule` compilado) con la URL validada; inicio correcto y consulta `SELECT 1 AS value` con resultado exacto. Cierre del contexto en `finally`.
2. Ejecución de `prisma:migrate:deploy` contra una base de test disponible con el esquema actual sin migraciones de dominio; comprobar salida exitosa.
3. En un directorio temporal de operación, crear una fixture mínima de Prisma con un modelo técnico `MigrationProbe` de identificador entero y configuración de migraciones separada. Usar `prisma migrate diff --from-empty --to-schema <fixture> --script --output <migration.sql>` para generar SQL sin necesidad de una terminal interactiva. Ejecutar los comandos de despliegue y estado contra un esquema PostgreSQL aleatorio exclusivo de esa ejecución en la base de test, pasando la configuración temporal mediante `--config`. Comprobar la tabla de la fixture y el historial mediante consultas a PostgreSQL, insertar y recuperar un registro de la tabla, repetir el despliegue y comprobar que la migración figure aplicada una única vez y se conserve el registro. Limpiar el directorio y solo el esquema de prueba creado por esa ejecución en un bloque `finally`. No usar `migrate reset`. La fixture nunca entra en `prisma/schema.prisma` ni en sus migraciones de dominio.

La generación de SQL y su despliegue se prueban automáticamente. La CLI de desarrollo es interactiva cuando hay cambios, por lo que su cableado se prueba mediante ejecución de su ayuda real y se verifica adicionalmente en terminal con una base de desarrollo descartable: un `migrate dev` sin cambios debe informar que el esquema está sincronizado. Documentar explícitamente la evidencia de ambas comprobaciones.

## Trazabilidad de verificación

| Requisito | Archivo y prueba prevista (nombres indicativos) | Resultado comprobable |
| --- | --- | --- |
| R1 | `test/prisma-workspace.spec.ts` — `generates the client without database credentials` | El comando de generación desde el esquema vacío funciona con `DATABASE_URL` vacía y el cliente tiene entrypoint ESM. Ejecutar en salida controlada para evitar carreras con otros workers. |
| R2 | `test/prisma.integration.ts` — `resolves one compiled Prisma service through Nest` | La aplicación compilada importa el proveedor y dos resoluciones del módulo retornan la misma instancia. |
| R3 | `src/prisma/prisma.service.spec.ts` — `passes DATABASE_URL to the PostgreSQL adapter` | El adaptador recibe el valor configurado, incluidas las opciones legítimas. |
| R4 | `src/prisma/database-url.spec.ts` — `rejects missing and malformed database URLs without exposing credentials` | Quedan rechazados valores ausentes, vacíos, inválidos, protocolo ajeno y base ausente; se valida un caso PostgreSQL correcto. |
| R5 | `test/prisma.integration.ts` — `queries PostgreSQL through the compiled client` | La consulta real devuelve exactamente `[{ value: 1 }]` (ajustar el tipo SQL entero si es necesario). |
| R6 | `src/prisma/prisma.service.spec.ts` — `rejects startup and disconnects when PostgreSQL is unavailable` | Se propaga un error seguro y se ejecuta la limpieza si fracasa la conexión o la consulta. |
| R7 | `src/prisma/prisma.service.spec.ts` — `disconnects Prisma when Nest closes its module` | Se verifica el efecto de cerrar un contexto Nest con el proveedor. |
| R8 | `test/prisma-workspace.spec.ts` — `configures PostgreSQL and a versionable migrations directory with no business models` | El esquema valida, la configuración identifica el datasource y la ruta prevista y no contiene modelos de dominio. |
| R9 | `test/prisma-workspace.spec.ts` — `exposes the Prisma migrate dev command` | El script pnpm invoca `migrate dev` de la CLI instalada y su ayuda permite nombrar migraciones. |
| R10 | `test/prisma.integration.ts` — `applies a temporary migration only once and preserves its data` | La CLI aplica el SQL generado, el historial lo registra una sola vez, el estado queda sincronizado y los datos permanecen al reaplicar. |
| R11 | `test/app.e2e-spec.ts` — `GET / works with isolated persistence` | HTTP 200 y cuerpo esperado con el proveedor sustituido y el entorno de PostgreSQL ausente o inválido. |
| R12 | `test/prisma-test-database.spec.ts` — `rejects unsafe integration targets before connecting` | Rechaza ausencia, URL genérica real, host externo, base ajena y parámetros que desvíen la conexión, incluso aunque exista `DATABASE_URL`; acepta URL local de test válida. |
| R13 | `test/prisma-workspace.spec.ts` — `provides private database environment placeholders` | La plantilla define ambas variables sin valores reales y la configuración de Git excluye los archivos locales con secretos. |

La suite real se ejecuta de forma expresa y exige su infraestructura. Su verificación será adicional a los comandos generales del monorepo, y la ejecución debe documentarse en el informe de implementación antes de considerar terminada la feature.

## Alternativas descartadas

- Prisma 8: la documentación vigente lo identifica como candidato a lanzamiento, con una CLI diferente y contratos todavía sujetos a cambios. Prisma 7 permite conservar un stack compatible y adoptar Prisma Migrate y el generador ESM estable.
- Prisma 6 con `prisma-client-js`: la generación implícita dentro de `node_modules` y el uso de motores binarios dificultan la preparación y compilación explícita de esta aplicación ESM.
- Una tabla de ejemplo persistente o adoptar SQLite para pruebas: introduciría un artefacto ajeno al MVP o diferencias en el motor SQL. Las pruebas con PostgreSQL y una fixture temporal validan la infraestructura real y mantienen el esquema de negocio disponible para sus propias features.
