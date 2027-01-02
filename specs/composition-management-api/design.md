# Diseño — API de composiciones, parties y roles de combate

## Arquitectura

`apps/bot/src/composition/` alojará un módulo NestJS con un controlador HTTP, un servicio de aplicación y un repositorio Prisma. El controlador delegará en el servicio, que valida los contratos compartidos y aplica las reglas de gestión. El repositorio tendrá una implementación Prisma y un contrato inyectable para aislar las pruebas de HTTP y dejar disponible el servicio para futuras entradas de Discord. Los contratos de la API pertenecen a `packages/contracts`. Los modelos existentes `Composition`, `CompositionParty`, `CompositionRole` y `CompositionSlot` mantienen el árbol de plazas. Se añade una marca de eliminación a Composition y una protección SQL para las referencias nuevas de CTA. El servicio de permisos existente incorpora el permiso individual de creación.

```mermaid
flowchart TD
    HTTP[CompositionController] --> Guards[Guards de AuthModule]
    HTTP --> Service[CompositionService]
    Service --> Repo[CompositionRepository]
    Repo --> Prisma[PrismaService]
    Prisma --> PG[(PostgreSQL)]
    Service --> Zod[Contratos compartidos]
```

### Rutas y permisos

Todas las rutas se agrupan bajo `/api/guild/compositions`. El controlador reutilizará las cookies de sesión de `AuthModule` y sus guards existentes. `GuildMemberGuard` protege las lecturas. Las escrituras ejecutan `WebOriginGuard` y `GuildMemberGuard`, en ese orden. POST ejecuta después el nuevo `CompositionCreateGuard`; PATCH y DELETE ejecutan `GuildAdminGuard`, siguiendo el controlador de permisos existente. La validación de sesión comprueba la pertenencia y los roles actuales mediante Discord, incluso si cambian después del inicio de sesión. El permiso de administración sigue vinculado al rol configurado. El permiso de creación se puede conceder individualmente a miembros del gremio.

| Método | Ruta relativa | Entrada | Resultado de éxito | Permiso |
| --- | --- | --- | --- | --- |
| POST | / | `CreateComposition` | 201, `CompositionDetails` | Administrador o miembro con `composition.create` |
| GET | / | — | 200, `CompositionDetails[]` | Miembro |
| GET | /:id | UUID | 200, `CompositionDetails` | Miembro |
| PATCH | /:id | UUID, `RenameComposition` | 200, `CompositionDetails` | Administrador |
| DELETE | /:id | UUID | 204, sin cuerpo | Administrador |

El listado devuelve un array vacío cuando no hay composiciones disponibles y emplea la misma representación que la consulta individual. Las lecturas de gestión excluyen las composiciones eliminadas lógicamente. Todas las rutas aplicarán el middleware existente `authHeaders` (`Cache-Control: no-store, private`, `CDN-Cache-Control: no-store`, `Vercel-CDN-Cache-Control: no-store` y `Referrer-Policy: no-referrer`). Se conservará la semántica HTTP establecida en la feature OAuth, incluida la obligación de enviar `Origin` desde la web al escribir. Las comprobaciones de permiso preceden a la consulta o mutación de composición.

### Contratos compartidos

Nuevos exports de `@flaming-darkness/contracts`, en `composition.ts`.

```ts
export type CreateComposition = {
  name: string;
  parties: {
    name?: string;
    roles: {
      name: string;
      capacity: number;
    }[];
  }[];
};

export type RenameComposition = { name: string };

export type CompositionSlotDetails = {
  id: string;
  position: number;
};

export type CompositionRoleDetails = {
  id: string;
  name: string;
  position: number;
  capacity: number;
  slots: CompositionSlotDetails[];
};

export type CompositionPartyDetails = {
  id: string;
  name: string;
  position: number;
  roles: CompositionRoleDetails[];
};

export type CompositionDetails = {
  id: string;
  name: string;
  createdAt: string;
  parties: CompositionPartyDetails[];
};
```

Los tipos de entrada se inferirán de `createCompositionSchema` y `renameCompositionSchema` de Zod. `compositionIdSchema` validará una cadena en formato UUID de 36 caracteres con los guiones en las posiciones convencionales y dígitos hexadecimales, aceptando mayúsculas y minúsculas. Se exportarán las constantes de límites de entrada para su futura integración web.

Cada objeto de entrada será estricto, incluidos los objetos de parties y roles. El servicio normalizará los nombres con `trim()`, preservando mayúsculas, caracteres Unicode y los espacios internos. La longitud normalizada admitida es de 1 a 100 unidades UTF-16, según `String.length` en JavaScript. Un nombre de party se puede omitir; el valor explícito vacío o nulo es inválido. Los nombres repetidos son válidos, puesto que la identidad y el orden se basan en ID y posición.

La composición tendrá como mínimo una party, cada party como mínimo un rol y cada rol como mínimo una plaza. `capacity` es un número entero positivo, sin coerción de cadenas, con máximo 2 147 483 647 por el tipo Int de la posición de cada plaza en PostgreSQL. Se elimina el límite global de 500 plazas: cada creador define el número de plazas por rol sin otro máximo de negocio. La longitud de listas tampoco excederá la representación Int de sus posiciones. Para acotar el uso de recursos, el repositorio generará los registros de plazas en lotes de hasta 1 000 filas, dentro de una única transacción con timeout finito. Este tamaño de lote mantiene el número de parámetros muy por debajo del límite del protocolo de PostgreSQL, sin restringir la capacidad de la plantilla. Si hay un timeout o un fallo de recursos, la transacción completa se revierte y devuelve 503. Se mantiene el límite de tamaño de petición del servidor HTTP existente.

Los campos de salida `id` provienen de los UUID persistidos. `createdAt` se serializa con `toISOString()` y `capacity` se deriva de `slots.length`. Los niveles del árbol incluyen sus posiciones, ordenadas por la columna correspondiente. La salida representa los identificadores de las plazas que consumirán los futuros servicios de CTA; la capacidad describe la plantilla, independientemente de la ocupación de un CTA concreto.

Ejemplo de creación:

```json
{
  "name": "Roaming",
  "parties": [
    {
      "roles": [
        { "name": "Tank", "capacity": 1 },
        { "name": "Healer", "capacity": 2 }
      ]
    },
    {
      "name": "Flanco",
      "roles": [
        { "name": "DPS", "capacity": 3 }
      ]
    }
  ]
}
```

Genera `Party 1` con las posiciones de rol 1 y 2, tres plazas en total, y `Flanco` con posición 2 y tres plazas.

### Permiso individual de creación

Se incorpora `composition.create` a la política del gremio existente. El rol Maestro de gremio conserva este permiso implícitamente y sigue siendo el único autorizado para editar nombres, eliminar composiciones y consultar o actualizar la política de permisos. Los demás miembros pueden obtener exclusivamente el permiso de creación por su ID Discord. Las concesiones permanecen asociadas al ID del usuario, aunque cambie su nombre o roles.

Se reutilizan `GET /api/guild/permissions` y `PUT /api/guild/permissions`, con sus guards, origen, revisión, auditoría y almacenamiento persistente. El catálogo publicado añade una definición de permiso de ámbito individual. Los contratos de rol existentes conservan permisos vacíos. La versión 1 de la política JSON admite el nuevo campo y se normalizará al leer:

```ts
export type UserGrant = {
  discordId: string;
  permissions: readonly 'composition.create'[];
};

export type PermissionDefinition = {
  id: string;
  label: string;
  scope: 'user';
};

export type PermissionPolicy = {
  schemaVersion: 1;
  roleGrants: readonly RoleGrant[];
  userGrants?: readonly UserGrant[];
};

export type UpdatePermissionSettings = {
  revision: number;
  roleGrants: RoleGrant[];
  userGrants?: UserGrant[];
};
```

La lectura del documento histórico sin `userGrants` normaliza la lista a vacía. El documento por defecto incluye `"userGrants": []`. En nuevas escrituras se persiste el campo explícito y la respuesta `PermissionSettings.policy` siempre incluye una lista. La petición PUT mantiene `userGrants` opcional para clientes anteriores: si se omite, conserva la lista persistida en la revisión indicada; si se proporciona, reemplaza íntegramente esa lista. El esquema permite un único permiso por entrada y un usuario por ID, con snowflakes validados mediante el contrato existente y objetos estrictos. Para revocar se omite el usuario de una lista completa o se envía la lista vacía. El contrato de salida de política normalizada puede separar un tipo de entrada heredado para garantizar `userGrants` definido en toda respuesta API.

Ejemplo de actualización con concesión individual:

```json
{
  "revision": 0,
  "roleGrants": [],
  "userGrants": [
    { "discordId": "700000000000000002", "permissions": ["composition.create"] }
  ]
}
```

Se valida con `DiscordAuthGateway.getMember(discordId)` la pertenencia al gremio de cada nueva concesión antes de guardar. La concesión no requiere que el destinatario haya iniciado sesión antes. Las concesiones ya persistidas de miembros que hayan salido pueden conservarse o revocarse sin una nueva búsqueda en Discord; quedan sin efecto mientras no pertenezcan al gremio. Una concesión redundante a un administrador es válida, pero su retirada no cambia su permiso implícito. Se rechazan con `INVALID_PERMISSION_POLICY` roles con permisos granulares, permisos desconocidos, entradas vacías, duplicadas y nuevos destinatarios externos. Si Discord no está disponible al comprobar un destinatario nuevo, se usa el error existente `DISCORD_UNAVAILABLE`. El CAS existente sobre `revision` protege la combinación de edición de roles y usuarios. Para conservar grants al recibir una petición antigua, se lee la política junto a su revisión y se exige la misma revisión al guardar; un conflicto conserva el HTTP 409 existente. El repositorio Prisma serializa también `userGrants` en la columna JSON de GuildPermissionConfiguration y reutiliza su auditoría.

`GuildPermissionService.effectivePermissions(member: AuthenticatedMember): Promise<readonly string[]>` devuelve `['composition.create']` para el administrador y para el usuario con una concesión vigente en la política persistida. En otro caso devuelve un array vacío. Cuando no puede leer o validar la política necesaria, falla con `AUTH_UNAVAILABLE`. La decisión se toma a partir del miembro previamente verificado y de una lectura actual de la política, sin depender de datos de permiso almacenados en las cookies ni de pedir otra sesión. `CompositionCreateGuard` invoca este método y produce `COMPOSITION_CREATE_PERMISSION_REQUIRED` cuando falta el permiso; se registra en AuthModule junto a GuildPermissionService. Una solicitud que ha superado la autorización antes de confirmarse una revocación conserva su decisión para esa solicitud; las posteriores aplican inmediatamente la política actualizada.

`GET /api/auth/me` añade una propiedad `permissions: string[]` con los permisos efectivos del miembro y conserva todos sus campos anteriores. El nuevo tipo de respuesta puede extender `AuthenticatedMember` para distinguir el contrato de identidad verificada del contrato HTTP de sesión. El controlador consulta el mismo método de `GuildPermissionService` que usa el guard. El catálogo de permisos de administrador devuelve la definición `{ id: 'composition.create', label: 'Crear composiciones', scope: 'user' }` y las concesiones individuales persistidas.

La autorización para crear CTA sigue siendo la pertenencia al gremio. El futuro servicio de creación de CTA consultará únicamente composiciones disponibles y usará las plazas persistidas por rol; el permiso individual incorporado en esta feature regula solamente la creación de plantillas.

### Servicio y repositorio

El servicio de aplicación tendrá las firmas públicas:

```ts
class CompositionService {
  create(body: unknown): Promise<CompositionDetails>;
  list(): Promise<CompositionDetails[]>;
  get(id: string): Promise<CompositionDetails>;
  rename(id: string, body: unknown): Promise<CompositionDetails>;
  remove(id: string): Promise<void>;
}
```

El contrato de repositorio inyectable expondrá las mismas cinco operaciones con entradas ya validadas y tipos concretos. El borrado recibe además un proveedor de instante `now: () => Date` (por defecto el servicio pasa `() => new Date()`); el repositorio lo ejecuta tras obtener el bloqueo de la fila para determinar el instante de corte en UTC con precisión de milisegundos. La misma marca se usa en la consulta y para persistir `deletedAt`. `create` recibirá el `CreateComposition` normalizado, `rename` el ID y el nombre normalizado y las consultas usarán el UUID validado. Los métodos devolverán el resultado de dominio `CompositionDetails` o sus colecciones y usarán errores de composición tipados para las condiciones esperadas. El servicio no recibe IDs ni campos de autorización desde el cuerpo. Los controladores serán adaptadores delgados, con `@Inject` explícito, validación en el servicio y guards en el punto de entrada HTTP.

#### Persistencia y transacciones

- **Creación.** Ejecutar una transacción interactiva de Prisma. Crear la cabecera con los valores por defecto del esquema. Crear las parties, roles y plazas con posiciones iniciadas en 1 en cada lista. Todas las FK compuestas reciben el `compositionId` generado; los hijos reciben también el ID generado de su padre. Crear plazas con `createMany` por lotes de hasta 1 000 registros por rol, sin construir el array completo por anticipado. Consultar el árbol completo usando la misma transacción y devolverlo una vez confirmada. La reversión abarcará todos los niveles si una escritura o lectura necesaria falla.
- **Lectura.** Usar una selección Prisma común con las parties, roles y plazas ordenados por `position: 'asc'`, reutilizada por creación, listado, consulta y cambio de nombre. El listado se ordena por `createdAt: 'desc'`, `id: 'asc'`. Listado y detalle filtran `deletedAt: null`. El mapeo construye el contrato HTTP explícitamente, conserva los datos persistidos de plantillas antiguas y deriva la capacidad.
- **Modificación.** `PATCH` modifica exclusivamente `Composition.name`. El cambio se realiza con una actualización atómica por UUID y `deletedAt: null`, incluida la selección del árbol en la misma operación. Una eliminación concurrente confirmada primero provoca 404; si se confirma primero el cambio de nombre, el histórico conserva ese nombre final. Los nombres de parties, roles, posiciones, capacidad y UUID son fijos desde su creación. El nombre general también es modificable cuando hay CTA que usan la plantilla. Cada CTA conserva su propio nombre, fechas, estado, referencia y sus inscripciones idénticos. Dos cambios concurrentes de nombre usan la semántica de la última escritura confirmada.
- **Eliminación.** En una transacción de aislamiento READ COMMITTED, adquirir `SELECT "id", "deletedAt" FROM "Composition" WHERE "id" = ${id}::uuid FOR UPDATE`. Devolver 404 si no existe o ya tiene `deletedAt`. Determinar una única vez el instante de borrado tras adquirir el bloqueo. Buscar cualquier CTA de la composición con `scheduledAt >= deletedAt`. Si existe, devolver 409 y abortar. Si no existe, actualizar `Composition.deletedAt` al instante calculado y confirmar. La API devuelve 204 y conserva todas las filas del árbol y CTA. No se ofrece restauración. Un segundo borrado devuelve 404.
- **Criterio temporal.** Con el esquema actual solo se conoce la fecha programada de inicio; no existe duración o fecha de finalización. El corte en UTC considera presente a un CTA cuya fecha programada coincide con el instante efectivo de la operación; cualquier fecha posterior se considera futura. Una fecha estrictamente anterior se considera pasada, incluso si su estado persistido es OPEN o PENDING_PUBLICATION. Un CTA futuro o presente bloquea el borrado en cualquier estado, incluido CANCELLED.
- **Compatibilidad.** Una composición no eliminada puede reutilizarse para nuevos CTA. Las composiciones eliminadas dejan de aparecer en las consultas de gestión y selección, pero sus relaciones de historial siguen disponibles internamente al recuperar un CTA. Las plazas se mantienen identificadas por los UUID originales y las inscripciones preservan sus FK.

### Migración y concurrencia

Crear la migración Prisma `20270101000000_composition_management_api` después de `20261231000000_discord_oauth_access_control`. Añadir a `Composition` el campo `deletedAt DateTime? @db.Timestamptz(3)` con valor por defecto implícito NULL. Las filas previas quedan disponibles sin cambios en nombres, identificadores, fechas ni relaciones. Mantener todas las FK Restrict del árbol, CTA e inscripciones. Usar el índice existente de Cta por compositionId para filtrar los eventos asociados.

La migración incorpora una función de trigger PostgreSQL que, antes de insertar un CTA o cambiar su `compositionId` o su `scheduledAt` a otro valor:

1. Obtiene el bloqueo de fila `FOR UPDATE` de la composición referenciada por NEW.compositionId.
2. Si la fila existe y tiene deletedAt no nulo, lanza SQLSTATE 23514 con el nombre de restricción estable `Cta_composition_available`.
3. Si no existe, deja a la FK existente rechazar la referencia. Si existe y está disponible, permite la escritura.
4. Si el UPDATE conserva composición y fecha, permite las demás modificaciones de CTA; cancelar un evento histórico o escribir sus datos de publicación no depende de la disponibilidad actual de la plantilla.

El trigger se limita a `BEFORE INSERT OR UPDATE OF "compositionId", "scheduledAt" ON "Cta"`; la función de trigger distingue INSERT de UPDATE antes de usar OLD y omite la comprobación si los dos campos de UPDATE son iguales según `IS NOT DISTINCT FROM`. Con esta protección, el futuro servicio de CTA puede consultar la plantilla antes de persistir, y una eliminación concurrente queda resuelta por PostgreSQL. Las operaciones que cambien las fechas obtienen el mismo bloqueo automáticamente. Ambas rutas de escritura serializan por la fila de composición. Si un CTA futuro se confirma primero, el borrado recibe 409. Si el borrado se confirma primero, el intento de crear el CTA o actualizar su fecha a través de la plantilla eliminada recibe el error de restricción. Si un CTA pasado se confirma primero, el borrado conserva su historial completo. No se bloquea el cambio de estado de CTA ni la consulta de su árbol histórico.

El futuro servicio de CTA traducirá `Cta_composition_available` en un conflicto de plantilla retirada; esa interacción pertenece a su propia feature. La presente feature prueba directamente la condición de base de datos. El servicio futuro de edición tampoco deberá cambiar ni posponer un CTA a través de una composición retirada. Los tests del borrado fijarán el instante mediante el proveedor del repositorio para comprobar igualdad exacta, un milisegundo antes y uno después sin carreras dependientes del reloj.

Por tratarse de una migración, se ejecutan las dos suites de integración (bot primero, importador después) con la misma instancia local de PostgreSQL descartable. Se actualizan las expectativas de historial de migraciones en las pruebas existentes de dominio y catálogo y cualquier fixture que aplique manualmente el esquema para comprobar las migraciones. Se preserva la suite de migración OAuth que comprueba su transición histórica.

### Errores HTTP

Se reutilizan los errores de autenticación ya publicados y se introduce `CompositionError` siguiendo la forma `{ statusCode, code }` de `AuthError`. No se exponen trazas, datos internos, SQL ni detalles de Prisma.

| Código HTTP | Código de error | Condición |
| --- | --- | --- |
| 400 | `INVALID_COMPOSITION` | Cuerpo inválido o campo desconocido |
| 400 | `INVALID_COMPOSITION_ID` | ID fuera del formato UUID |
| 401 | `UNAUTHENTICATED` | Sesión ausente, inválida, revocada o caducada |
| 403 | `GUILD_MEMBERSHIP_REQUIRED` | Usuario ajeno al gremio |
| 403 | `ADMIN_ROLE_REQUIRED` | Usuario sin rol de administrador en una operación reservada |
| 403 | `COMPOSITION_CREATE_PERMISSION_REQUIRED` | Miembro sin rol de administrador ni concesión individual de creación |
| 403 | `INVALID_ORIGIN` | Origen ausente, duplicado o incorrecto en una escritura |
| 404 | `COMPOSITION_NOT_FOUND` | UUID inexistente o composición eliminada (incluido `P2025` de actualización) |
| 409 | `COMPOSITION_IN_USE` | Al menos un CTA con fecha igual o posterior al instante de eliminación |
| 503 | `COMPOSITION_UNAVAILABLE` | Fallo inesperado de persistencia |
| 503 | `DISCORD_UNAVAILABLE` / `AUTH_UNAVAILABLE` | Fallos de las comprobaciones existentes de autenticación |

Los errores esperados se propagan con su código. Los errores imprevistos del repositorio se traducen a `COMPOSITION_UNAVAILABLE`. Los fallos de validación se resuelven antes de iniciar una operación en el repositorio.

### Alternativa descartada

Se descarta el borrado físico de plantillas con CTA pasados porque las FK Restrict vinculan Cta y CtaSignup a la composición y sus plazas originales. Sustituirlas por snapshots duplicaría el árbol y alteraría identificadores o relaciones de historial. El borrado lógico conserva esos vínculos y proporciona un estado de disponibilidad independiente. También se descarta actualizar el árbol después de la creación porque las plazas sirven como referencias persistentes para las inscripciones.

## Archivos previstos

| Archivo | Cambio |
| --- | --- |
| `packages/contracts/src/composition.ts` | Nuevo contrato y esquemas Zod. |
| `packages/contracts/src/index.ts` | Exportar el contrato. |
| `packages/contracts/src/auth.ts` | Ampliar la política con concesiones individuales y contrato de sesión HTTP. |
| `packages/database/prisma/schema.prisma` y nueva migración | Añadir deletedAt y protección de referencias CTA. |
| `apps/bot/src/auth/default-guild-permissions.json` | Añadir la lista inicial de usuarios vacía. |
| `apps/bot/src/auth/guild-permission.service.ts` | Validar, persistir y resolver concesiones individuales. |
| `apps/bot/src/auth/auth.repository.ts` | Serializar concesiones en JSON con revisión existente. |
| `apps/bot/src/auth/auth.guards.ts`, `auth.module.ts` y `auth-error.ts` | Nuevo guard de creación, registro/export y código de denegación. |
| `apps/bot/src/auth/auth.controller.ts` | Exponer permisos efectivos en GET /api/auth/me. |
| `apps/bot/src/composition/composition.module.ts` | Nuevo módulo con proveedores, controlador, middleware `authHeaders` y export del servicio. |
| `apps/bot/src/composition/composition.controller.ts` | Adaptador de las cinco rutas y guards. |
| `apps/bot/src/composition/composition.service.ts` | Validación de ID y entrada, reglas de aplicación y traducción de errores. |
| `apps/bot/src/composition/composition.repository.ts` | Contrato inyectable e implementación Prisma, selección, mapeo y operaciones transaccionales. |
| `apps/bot/src/composition/composition-error.ts` | Errores de dominio y estado HTTP. |
| `apps/bot/src/app.module.ts` | Registro de CompositionModule con el AuthModule dinámico ya configurado. |
| `apps/bot/src/composition/composition.service.spec.ts` | Pruebas unitarias de contratos, validación, delegación y errores. |
| `apps/bot/test/composition.e2e-spec.ts` | Pruebas de rutas HTTP, middleware, autorización y contratos. |
| `apps/bot/src/auth/guild-permission.service.spec.ts`, `apps/bot/test/auth.e2e-spec.ts`, `apps/bot/test/auth-repository-double.ts` y `auth.integration.ts` | Pruebas del permiso individual, compatibilidad, resolución, persistencia y revisión. |
| `apps/bot/test/guild-domain.integration.ts`, `tools/game-data-importer/test/catalog.integration.ts`, `tools/dev/backend-docker-smoke.test.mjs` | Actualizar expectativas de historial de migración y preservar cobertura previa en integración y Docker. |
| `apps/bot/test/composition.integration.ts` | Pruebas PostgreSQL reales de repositorio y servicio. |
| `apps/bot/vitest.config.integration.ts` | Añadir suite PostgreSQL. |
| `apps/bot/README.md` | Contratos HTTP, permisos, ejemplos, validación y ciclo de vida de plantillas. |
| `docs/verification.md` | Identificar la suite nueva y su verificación de persistencia. |

`CompositionModule.register(authModule: DynamicModule)` importará `PrismaModule` y esa instancia registrada de AuthModule, que ya exporta los guards. `AppModule.register` importará `DiscordModule.register(config)` y `CompositionModule.register(AuthModule.register(auth))`. Los controladores y proveedores de OAuth permanecen disponibles mediante el módulo importado. Se evitará registrar una segunda instancia de AuthModule. El middleware de nuevas rutas se declara en CompositionModule para aplicar las mismas cabeceras de no caché en éxitos y errores. Los tests ordinarios deberán seguir utilizando módulos aislados y el `AppModule.register` real debe continuar arrancando.

La única migración nueva pertenece al dominio del gremio. La política de permisos permanece en la columna JSON existente. No se prevén cambios en los modelos del catálogo, dependencias externas nuevas ni modificaciones del frontend.

## Verificación y trazabilidad

Las nuevas pruebas tendrán referencias explícitas a los requisitos de esta feature en sus nombres. Las pruebas ordinarias usan dobles del repositorio de composiciones y de autenticación existentes, con Discord en modo mock. Las pruebas PostgreSQL utilizan un esquema independiente de nombre aleatorio, migraciones reales, `TEST_DATABASE_URL` validada por el helper existente y limpieza del esquema al finalizar. Para provocar un fallo parcial reproducible se puede instalar temporalmente un trigger de prueba que rechace la inserción de una plaza o la actualización de deletedAt de una composición concreta; su instalación y limpieza se limitan al esquema de esa prueba.

| Requisitos | Archivo de prueba | Comprobación concreta |
| --- | --- | --- |
| R1–R4 | `composition.e2e-spec.ts` | Todas las rutas rechazan falta de sesión, sesión revocada y usuario externo; miembro consulta, miembro sin permiso no escribe, miembro autorizado crea, administrador escribe; origen ausente, duplicado o ajeno devuelve 403 sin llamadas de escritura. |
| R5 | `composition.e2e-spec.ts` | Cabeceras de no caché y referencia en respuesta correcta y denegada. |
| R6–R10 | `composition.e2e-spec.ts`, `composition.integration.ts` | POST 201 de dos parties, nombre por defecto y personalizado, posiciones, capacidad, IDs de todas las plazas y datos iguales al leer PostgreSQL. |
| R11–R15 | `composition.service.spec.ts`, `composition.e2e-spec.ts`, `composition.integration.ts` | Rechazo 400 de arrays vacíos, capacidad cero, negativa, fraccionaria o cadena, nombres vacíos tras trim o mayores de 100, tipos incorrectos, campos extra a todos los niveles y capacidad superior a PostgreSQL Int; aceptación de nombre de 100 unidades y de capacidad máxima en el esquema Zod sin materializar las plazas; repositorio sin efectos en casos inválidos. En PostgreSQL se crea una composición de más de 500 plazas, incluyendo un rol de más de 1 000 plazas para verificar los lotes. |
| R16 | `composition.integration.ts` | Crea dos composiciones con igual nombre, parties repetidas y roles repetidos, preservando IDs y posiciones. |
| R17 | `composition.integration.ts` | Fallo SQL en una escritura intermedia deja sin filas nuevas a los cuatro modelos del árbol. |
| R18–R19 | `composition.e2e-spec.ts`, `composition.integration.ts` | Listado vacío y poblado, orden de fecha y desempate por ID, consulta de detalle y jerarquía completa ordenada por posición. |
| R20–R21 | `composition.e2e-spec.ts`, `composition.integration.ts` | PATCH 200 con nombre normalizado conserva todos los IDs y datos del árbol; PATCH con cualquier campo de estructura se rechaza con 400 y persiste el estado previo. |
| R22 | `composition.e2e-spec.ts`, `composition.integration.ts` | DELETE 204 sin cuerpo, se establece deletedAt y las filas asociadas permanecen; otra plantilla conserva su disponibilidad; un segundo DELETE devuelve 404; fallo SQL al marcar deletedAt conserva la disponibilidad. |
| R23–R24 | `composition.integration.ts`, `composition.e2e-spec.ts` | Plantilla referenciada por CTA pendiente, abierto o cancelado con fecha igual o posterior al instante de corte rechaza DELETE con 409; una fecha milisegundo anterior permite borrado; PATCH de una plantilla disponible modifica solo su nombre y preserva CTA e inscripciones existentes. |
| R25 | `composition.integration.ts` | Carrera mediante conexiones separadas entre DELETE y creación de CTA futuro en ambas órdenes de bloqueo; repetir con un cambio de fecha de CTA pasado a futura. Las escrituras quedan serializadas, preservan el historial y rechazan la referencia o el borrado en conflicto. |
| R26–R27 | `composition.e2e-spec.ts`, `composition.service.spec.ts` | GET por ID, PATCH y DELETE comprueban 400 en UUID mal formado y 404 para UUID válido inexistente o composición eliminada. |
| R28 | `composition.service.spec.ts`, `composition.e2e-spec.ts` | Dobles con fallo inesperado verifican respuesta 503 con código de dominio y sin datos privados; errores conocidos conservan su código. |
| R29–R32 | `composition.e2e-spec.ts`, `auth.e2e-spec.ts`, `auth.integration.ts` | Miembro sin permiso recibe 403; administrador concede a un ID de miembro, que crea con su misma sesión pero no renombra ni elimina; revoca, la misma sesión recibe 403; miembro no administra política; se persisten y releen las concesiones desde PostgreSQL. |
| R33–R34 | `guild-permission.service.spec.ts`, `auth.e2e-spec.ts`, `auth.integration.ts` | Política con ID inválido, duplicado, usuario externo, entrada sin permiso o permisos desconocidos rechazada sin persistir; revisión obsoleta y escrituras concurrentes preservan la política ganadora. |
| R35–R36 | `auth.integration.ts`, `auth.e2e-spec.ts` | Cargar JSON histórico sin userGrants con revisión anterior; devuelve lista vacía. Guardar política con concesión y editar solo roles omitiendo userGrants; conserva la lista y aumenta revisión. |
| R37–R39 | `auth.e2e-spec.ts`, `composition.e2e-spec.ts`, `guild-permission.service.spec.ts` | GET me refleja permisos efectivos antes/después de conceder y revocar con la misma cookie; administrador conserva permiso; rol granular con composition.create rechazado. La pertenencia actual sigue siendo obligatoria aun con concesión. |
| R40–R41 | `composition.integration.ts`, `composition.e2e-spec.ts` | CTA pasados de todos los estados, con inscripción y árboles de plazas, permanecen idénticos tras borrar. Listado excluye la composición retirada y consulta individual devuelve 404. |
| R42–R43 | `composition.integration.ts` | Inserción SQL de un CTA o cambio de composición/fecha a una plantilla retirada falla por Cta_composition_available; cambiar el estado de un CTA histórico conserva sus relaciones. |
| R44 | `composition.integration.ts`, `guild-domain.integration.ts`, `catalog.integration.ts` | Migrar una base poblada con catálogo, árbol, CTA e inscripciones y política OAuth, comprobar deletedAt NULL, preservar filas originales, repetir migrate deploy y validar historial de migraciones. |
| R45–R46 | `auth.e2e-spec.ts`, `guild-permission.service.spec.ts`, `composition.e2e-spec.ts` | GET de administrador muestra userGrants y definición con scope user; fallo del repositorio de permisos al autorizar a un miembro devuelve 503 sin escritura. |

Ejecutar `pnpm lint`, `pnpm --filter bot exec tsc --noEmit`, `pnpm --filter web exec tsc -b`, `pnpm test`, `pnpm --filter bot test:e2e` y `pnpm build`. Por tratarse de una migración y de persistencia, iniciar PostgreSQL de pruebas y ejecutar secuencialmente `pnpm --filter bot test:integration` y `pnpm --filter @flaming-darkness/game-data-importer test:integration` con la URL explícita `postgresql://prisma_test:prisma_test@127.0.0.1:55432/flaming_darkness_test` siguiendo [docs/verification.md](../../docs/verification.md). Ejecutar asimismo `pnpm bot:docker:check` y `pnpm bot:docker:smoke` para comprobar los cambios en el contrato de permisos y la nueva migración en el empaquetado real, con los tests de humo existentes actualizados. Registrar resultados y limpiar únicamente la instancia descartable.
