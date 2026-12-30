# Diseño — Imagen Docker del backend y bot de Discord

## Estado y decisiones

El monorepo declara Node.js >=22.13.0 y `pnpm@12.16.1` en su `package.json` raíz. El grafo de producción actual del backend comprende `apps/bot` y `packages/database`. El comando `pnpm --filter bot build` prepara el paquete database y compila NestJS. El paquete database genera Prisma 7.10.1 a partir de `packages/database/prisma/schema.prisma`, compila TypeScript mediante su script existente y exporta `dist/index.js`. El backend produce `apps/bot/dist/main.js`. Los módulos utilizan ESM y el adaptador PostgreSQL `@prisma/adapter-pg`.

`apps/bot/src/main.ts` arranca NestJS, activa sus hooks de cierre y escucha en `PORT` o 3000. `PrismaService` valida `DATABASE_URL`, se conecta y ejecuta `SELECT 1 AS value` antes de completar el arranque. `GET /` responde HTTP 200 con `Hello World!`. Estos contratos se reutilizan para verificar la imagen. La inicialización actual de Prisma comprueba la conexión al servidor. En el contenedor, un punto de entrada invocará primero el despliegue de las migraciones versionadas de Prisma, esperará su código de salida exitoso y solo entonces iniciará NestJS.

## Dockerfile y contexto

Se creará `apps/bot/Dockerfile` con contexto de construcción en la raíz y varias etapas basadas en la misma imagen oficial Node.js 24 LTS de Debian Bookworm slim. Durante la implementación se seleccionará una etiqueta de parche completa compatible y se fijará su digest OCI, comprobando la disponibilidad de la referencia y registrándola en la documentación. La versión de Node.js de la imagen satisfará el contrato de `engines`; la versión de pnpm será exactamente la del campo `packageManager` raíz. Toda instalación utilizará `--frozen-lockfile` y conservará las opciones aplicables de `pnpm-workspace.yaml` y `.npmrc`.

| Etapa | Contenido y función |
| --- | --- |
| `build` | Instala dependencias de compilación del bot y database, genera Prisma y ejecuta `pnpm --filter bot build`. El build ocurre dentro de Linux con un entorno sin secretos. |
| `production-dependencies` | Crea una instalación nueva de las dependencias de producción de bot y database, incluida Prisma CLI, usando los manifiestos y lockfile congelado. Se evita el postinstall de database que recompilaría con dependencias de desarrollo ausentes, conservando el motor de migraciones compatible con Linux. |
| `runtime` | Última etapa. Recibe el árbol de dependencias de producción, manifiestos necesarios para ESM, `apps/bot/dist`, `packages/database/dist`, `packages/database/prisma.config.ts`, el directorio `packages/database/prisma` completo y el script de arranque. Ejecuta las migraciones antes de iniciar `node dist/main.js` desde el directorio del bot. |

El paquete `@flaming-darkness/database` trasladará la dependencia existente `prisma` de `devDependencies` a `dependencies`, manteniendo su versión exacta 7.10.1 y actualizando coherentemente `pnpm-lock.yaml` sin cambios de versiones independientes. La CLI pasa a integrar el grafo de ejecución porque el despliegue de migraciones forma parte del arranque.

La instalación selectiva puede realizarse con `pnpm --filter bot... install` y las variantes `--prod` y omisión del postinstall de compilación en la etapa de producción. Se verificará la inclusión del motor de migraciones Linux de Prisma: si la instalación omite scripts, se ejecutarán los lifecycle scripts aprobados necesarios de las dependencias de Prisma o se conservarán desde la etapa Linux de compilación sus artefactos de motor correspondientes, sin invocar el postinstall de compilación del workspace durante la instalación productiva. Se conservarán las bibliotecas de sistema requeridas por el motor, incluidas las de OpenSSL y los certificados de CA que precise el entorno.

El árbol de módulos del workspace y el almacén virtual de pnpm conservarán sus rutas relativas en la etapa final. Se comprobará la resolución de `@flaming-darkness/database`, de su cliente Prisma generado y de la CLI con su motor mediante una migración real. Se instalará pnpm con versión fija durante la preparación. El runtime invocará Node directamente, incluso para Prisma CLI y el servidor. TypeScript, Nest CLI y Vitest se mantendrán como herramientas de desarrollo, salvo dependencias transitivas necesarias del grafo productivo de Prisma. La imagen ejecutable será suficiente para migrar y arrancar, con un único artefacto desplegable por revisión.

Se añadirán las exclusiones a `.dockerignore` raíz. Cubrirán cualquier nivel de `.env` y `.env.*` (incluidos ejemplos), `node_modules`, `dist`, `dist-ssr`, `*.tsbuildinfo`, `.turbo`, `.cache`, `coverage`, logs, el cliente Prisma generado en el host, archivos de credenciales locales como `*.local`, perfiles `.aws`, archivos de claves privadas y el directorio `.git`. También se excluyen el manifiesto operativo `catalog-assets.json` y el output Cargo. Las instrucciones COPY utilizarán rutas explícitas del workspace, limitadas a manifiestos y archivos necesarios de bot y database. Las etapas tendrán acceso al registro de dependencias durante instalación y a los recursos necesarios para generar Prisma. Los secretos de ejecución jamás se declaran como ARG, ENV de build ni se copian al contexto o a las capas del proyecto.

## Contrato de ejecución

Se utilizará `ENTRYPOINT ["/usr/local/bin/backend-entrypoint"]` y `CMD ["node", "dist/main.js"]`. El script POSIX `apps/bot/scripts/docker-entrypoint.sh` se ejecutará con el usuario `node` de la imagen de base. La imagen tendrá el workspace en `/workspace`, el directorio de trabajo en `/workspace/apps/bot` y permisos para que el usuario sin privilegios lea los archivos y ejecute la CLI de Prisma.

El punto de entrada realizará en orden los siguientes pasos.

1. Validar `DATABASE_URL` con `requireDatabaseUrl` desde el paquete compilado, comunicando únicamente el error de configuración saneado si procede.
2. Desde `/workspace/packages/database`, ejecutar en primer plano `node node_modules/prisma/build/index.js migrate deploy --config prisma.config.ts`. Es el mismo CLI versionado que utiliza el script `prisma:migrate:deploy` existente. La configuración conserva su esquema y directorio de migraciones.
3. Comprobar el resultado y finalizar con estado distinto de cero ante un fallo. El script utilizará salida inmediata ante errores de comandos y esperará el resultado del proceso de migración antes de continuar.
4. Desde el directorio de trabajo del bot ejecutar `exec "$@"` con el comando predeterminado `node dist/main.js`. Así Node sustituye al proceso inicial y queda como PID 1 para recibir SIGTERM y cerrar la aplicación con los hooks de NestJS.

El modo servidor realiza esta secuencia en cada arranque, incluidos los reinicios contra una base ya migrada. La CLI y la API utilizan la misma configuración privada de conexión.

| Variable | Contrato |
| --- | --- |
| `NODE_ENV` | Valor predeterminado `production` dentro de la imagen. |
| `DATABASE_URL` | Obligatoria en runtime y migración. URL `postgresql://` o `postgres://` con usuario, contraseña, host accesible desde el contenedor y nombre de base. La cuenta necesita los permisos efectivos del esquema para ejecutar las migraciones versionadas, además de los usados por la aplicación. Se conserva el mecanismo actual de validación. |
| `PORT` | Opcional. Puerto TCP interno de la API. Valor por defecto 3000. Se declara `EXPOSE 3000` como metadato del puerto predeterminado. |
| `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET` | Variables privadas previstas por el ejemplo existente, suministrables en ejecución cuando corresponda a la futura integración. No son necesarias para el arranque actual ni para las pruebas. |

La URL de PostgreSQL puede apuntar a un servicio de red de Docker o a un host externo. Una URL de producción se inyectará según el mecanismo de secretos de la plataforma, con credenciales y opciones TLS correspondientes al proveedor. Los ejemplos locales utilizan exclusivamente valores ficticios. El loopback dentro del contenedor corresponde al propio contenedor, por lo que la prueba conectará por nombre de red con PostgreSQL separado.

El Dockerfile incluirá un `HEALTHCHECK` en la etapa runtime. Invocará Node para solicitar `http://127.0.0.1:${PORT:-3000}/` (resolviendo el puerto en JavaScript desde `process.env.PORT`), devolverá 0 ante HTTP 2xx y 1 ante timeout, conexión rechazada o respuesta no exitosa. Se especificarán tiempos y reintentos acotados, por ejemplo timeout de petición 3 s, timeout de Docker 5 s, intervalo 10 s, inicio 10 s y tres reintentos. La disponibilidad HTTP se produce después de la migración y el arranque de NestJS. El HEALTHCHECK no dará éxito mientras se esté migrando. Los tiempos de gracia del despliegue deberán admitir la duración esperada de las migraciones. La conexión inicial a PostgreSQL también se verifica al iniciar NestJS y mediante las consultas explícitas de la suite. Se conserva el contrato del endpoint HTTP actual.

La validación de configuración y los errores de conexión reutilizan los mensajes saneados de `requireDatabaseUrl` y `PrismaService`. Un fallo de compilación, instalación o migración devuelve un estado no exitoso y detiene el paso. Ante el fallo de migración, el proceso de NestJS todavía no se habrá iniciado. Los logs de arranque identificarán el fallo sin imprimir la URL privada ni sus credenciales. Se conservan las API públicas, los módulos NestJS y el esquema Prisma.

## Operación y migraciones

La misma imagen ejecutable contiene la CLI y las migraciones necesarias. Comandos de referencia desde la raíz:

```bash
docker build --target runtime -f apps/bot/Dockerfile -t flaming-darkness-bot:local .
docker run --rm --env DATABASE_URL -p 127.0.0.1:3000:3000 flaming-darkness-bot:local
```

Antes de ejecutar, se define `DATABASE_URL` en el entorno del proceso que invoca Docker. Se empleará `--network <nombre>` cuando el destino sea otro contenedor de la misma red. El comando de ejecución aplica automáticamente las migraciones de la misma revisión y arranca el servidor cuando Prisma confirma el éxito. Se conservarán las migraciones originales del catálogo y del gremio sin reescritura.

Para operaciones de despliegue anticipado o diagnóstico se podrá invocar únicamente la CLI desde la misma imagen, con la orden explícita:

```bash
docker run --rm --env DATABASE_URL --workdir /workspace/packages/database --entrypoint node flaming-darkness-bot:local node_modules/prisma/build/index.js migrate deploy --config prisma.config.ts
```

De forma equivalente se podrá consultar `migrate status` con el mismo prefijo de comando. Se conservarán los comandos de un checkout de esa revisión, `pnpm --filter @flaming-darkness/database prisma:migrate:deploy` y `prisma:migrate:status`. Incluso tras un despliegue anticipado, el punto de entrada normal del servidor ejecutará de nuevo `migrate deploy`.

### Permisos, concurrencia y reintentos

La base externa y sus credenciales se provisionan independientemente del contenedor. La conexión indicada para migrar debe permitir sesiones directas con PostgreSQL y el mecanismo de bloqueo consultivo del motor Prisma. Si el proveedor ofrece poolers que no admiten esta característica, se configurará una URL directa que sea válida también para la API. El rol de `DATABASE_URL` debe tener CONNECT y los permisos efectivos de USAGE, CREATE y modificación de objetos requeridos en el esquema de destino, incluida la tabla de historial de migraciones. Los objetos que una futura migración modifique deberán ser propiedad del rol de migración o de un rol cuyos permisos pueda asumir. Un esquema previamente provisionado deberá tener estos permisos otorgados. No se exige que el rol PostgreSQL sea superusuario.

Se mantiene el bloqueo consultivo de Prisma habilitado durante `migrate deploy`. Cuando coincidan arranques de la misma revisión, Prisma coordinará el acceso y registrará cada migración exitosa una sola vez. Una instancia solo arrancará NestJS si su propia ejecución de Prisma termina bien. Si el bloqueo no está disponible en el tiempo admitido por Prisma o aparece otro fallo, el contenedor afectado finalizará con código de error y se podrá reintentar tras el intervalo definido por el supervisor o tras la corrección del problema. No se añadirá un bucle de reintento interno que oculte un fallo de despliegue.

Una nueva ejecución de `migrate deploy` contra la misma revisión conservará los datos y las entradas de migraciones completadas y aplicará únicamente las pendientes. Si una ejecución deja una migración fallida, el operador revisará `migrate status`, los logs y el estado de PostgreSQL, corregirá el problema y resolverá expresamente el estado siguiendo los procedimientos de Prisma antes de reintentar. No se hará reset, se modificarán registros de historial automáticamente ni se asumirá que una migración parcialmente fallida se revierte por sí sola. En despliegues con distintas revisiones se coordinará la versión de las migraciones y la compatibilidad del esquema con las réplicas todavía activas.

Los importadores continuarán como procesos operativos independientes. Una vez completadas las migraciones automáticas o anticipadas, la carga o actualización del catálogo se ejecuta con el comando documentado de `tools/game-data-importer`, usando la revisión elegida y la URL de PostgreSQL correspondiente. Si se necesitan iconos, se exporta el manifiesto y se ejecuta la CLI independiente de `tools/asset-importer` con su destino S3 configurado. El arranque se verifica desde una base inicialmente vacía: el esquema se despliega y el catálogo queda vacío hasta una importación dirigida. Los importadores nunca son invocados por el punto de entrada.

## Archivos afectados

| Archivo | Cambio |
| --- | --- |
| `apps/bot/Dockerfile` | Crear las etapas, configurar el punto de entrada, el proceso principal sin root y HEALTHCHECK. |
| `apps/bot/scripts/docker-entrypoint.sh` | Crear la secuencia previa de validación, migración y exec del servidor. |
| `packages/database/package.json`, `pnpm-lock.yaml` | Trasladar Prisma CLI 7.10.1 al grafo de dependencias de producción y actualizar el lockfile. |
| `.dockerignore` | Crear las exclusiones de entorno, secretos y artefactos en el contexto. |
| `package.json` raíz | Incorporar los scripts explícitos `bot:docker:check` y `bot:docker:smoke`. |
| `tools/dev/backend-docker-config.test.mjs` | Crear comprobaciones de contrato sin daemon mediante `node:test`. |
| `tools/dev/backend-docker-smoke.test.mjs` | Crear pruebas reales de la imagen, la migración durante el arranque, HTTP y PostgreSQL externo descartable mediante `node:test`. |
| `README.md`, `apps/bot/README.md` | Documentar construcción, configuración, migraciones, importadores y arranque, ejemplos para shell y PowerShell y pruebas. |
| `docs/verification.md` | Registrar los nuevos comandos explícitos y sus precondiciones. |
| `apps/bot/.env.example` | Documentar `PORT` con valor por defecto, conservando las variables existentes. |

La única modificación prevista en las dependencias directas es reclasificar Prisma CLI a producción. El esquema y las migraciones versionadas se conservan. La configuración de Compose para desarrollo conserva su contrato de ejecución de aplicaciones en el host.

## Verificación con Docker

La suite `bot:docker:check` comprobará el contrato estático, las exclusiones de secretos, la configuración, los scripts y la correspondencia de los comandos documentados. La suite `bot:docker:smoke` usará Docker real y una red privada con nombres únicos por ejecución. Construirá la imagen runtime desde la raíz, iniciará un PostgreSQL 17 descartable en una red que comparta con los contenedores del proyecto y esperará su disponibilidad autenticada mediante TCP. Usará exclusivamente credenciales sintéticas de una base de pruebas creada para esta ejecución. Publicará el HTTP del bot en loopback con un puerto libre; PostgreSQL no necesita publicar puertos en el host.

La prueba verificará la exclusión de secretos simulados mediante el contexto de construcción o una copia temporal que contenga señuelos en rutas de entorno, nunca sobrescribiendo archivos del usuario. Inspeccionará las imágenes para comprobar el usuario, el comando, el entorno, el contenido ejecutable y la ausencia de componentes ajenos al backend. Se documentará una respuesta HTTP correcta con puerto por defecto y configurado; se inspeccionará el estado HEALTHCHECK y se comprobará su error ante un listener no disponible.

Sobre PostgreSQL inicialmente vacío, la suite comprobará primero la ausencia de las tablas de Prisma y del dominio. Arrancará el contenedor en su modo servidor normal y esperará la primera respuesta HTTP exitosa. Consultará inmediatamente `_prisma_migrations` para comprobar los dos nombres de migración versionados, sus fechas de finalización y la presencia de las tablas desplegadas. Desde el runtime, invocará Node en el directorio del bot con un programa ESM de prueba que importe `PrismaClient` y `createPrismaAdapter` de `@flaming-darkness/database`, abra la conexión al PostgreSQL de prueba, consulte `albionItem.count()` y `composition.count()`, verifique cero filas y cierre el cliente. Esto verifica el cliente generado, la resolución ESM y ambos dominios, además de que el arranque no importa datos. Para comprobar idempotencia, se insertará una composición sintética, se guardará el historial de migraciones y se reiniciará el backend. Al recibir HTTP 200 se validará que la composición y el historial se mantienen, y se ejecutará también el comando manual documentado contra esa base.

Se probará el orden de arranque con un bloqueo SQL mantenido por otra conexión de la suite sobre `_prisma_migrations` en una base ya migrada. Mientras la migración esté bloqueada, no habrá listener HTTP exitoso y NestJS permanecerá sin iniciar. Tras liberar el bloqueo, el despliegue proseguirá y responderá HTTP. Se usará un plazo acotado y se liberará el bloqueo en la limpieza. También se intentarán dos arranques concurrentes contra otra base inicialmente vacía de la red de pruebas, comprobando que al menos uno finaliza la migración y que el historial tiene un único registro exitoso por migración original. Las instancias con fallo de bloqueo deberán finalizar sin HTTP exitoso y podrán reiniciarse una vez completadas las migraciones.

Para verificar un fallo real de migración se usará una base vacía adicional con una identidad sintética que pueda conectarse pero carezca de los permisos de creación necesarios en el esquema de destino. La suite confirmará el fallo de la CLI, la salida no cero del contenedor y ausencia de la API. La limpieza afectará únicamente a las bases o esquemas de prueba exclusivos.

Los casos de URL ausente, inválida y conexión rechazada comprobarán salida fallida y que no existe un endpoint exitoso. Se aplicarán esperas y timeouts acotados en todos los casos y limpieza en `finally` exclusivamente de contenedores, red e imágenes temporales creados por la propia suite. La prueba no reutilizará bases de desarrollo o producción ni descargará los datos de Albion o iconos. Docker es obligatorio para la suite smoke y opcional para el resto de las verificaciones. Si no está disponible, se registra el bloqueo con el resultado observado. Se ejecutarán también las verificaciones ordinarias de `docs/verification.md` y, de forma secuencial con la URL descartable existente, las suites PostgreSQL del bot y del importador para comprobar que su contrato sigue operativo.

## Alternativas evaluadas

- **Imagen única con repositorio completo y herramientas de desarrollo.** El proceso de arranque podría utilizar pnpm, pero la imagen incluiría el frontend, herramientas independientes y compiladores sin necesidad en ejecución. Las etapas separadas mantienen el grafo ejecutable acotado y reproducible.
- **Separar la imagen de migraciones y el arranque manual del servidor.** Requeriría dos artefactos y un paso operativo previo para cada despliegue. Se elige una única imagen que aplica las migraciones de su revisión antes de aceptar peticiones HTTP, manteniendo el bloqueo de Prisma, la propagación de fallos y la ejecución manual opcional de su CLI.
- **Copiar `node_modules` y Prisma generados en el host.** Los outputs pueden estar ligados a Windows u otra plataforma. La generación y la instalación dentro de Linux permiten verificar la compatibilidad con el sistema de destino.
