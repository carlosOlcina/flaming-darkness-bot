# Autenticación Discord OAuth2 y permisos del gremio — Diseño

## 1. Arquitectura y alcance

Se añade `AuthModule` a la aplicación NestJS que ya registra `DiscordModule` mediante configuración validada en `bootstrap.ts`. Prisma continúa centralizado en `packages/database`. El controlador HTTP recibe solicitudes, el servicio de autenticación coordina Discord y persistencia y el servicio de autorización se comparte con los futuros módulos HTTP e interacciones de Discord. La decisión administrativa se calcula en servidor sobre una identidad Discord verificada. El endpoint raíz y las interacciones existentes conservan sus contratos.

Las capacidades concretas de los demás roles aún no se han acordado. La política inicial permite a cualquiera que pertenezca al servidor iniciar sesión; el ID del rol Maestro de gremio otorga acceso administrativo global. El servicio ofrece desde ahora un contrato de lectura y escritura de configuración para el dashboard, con un catálogo de permisos delegables inicialmente vacío. Añadir permisos granulares requerirá definir identificadores y sus operaciones conjuntamente en las features posteriores; no se introducen supuestos sobre los roles inferiores.

## 2. Configuración de arranque y despliegue

| Variable de backend | Contrato |
| --- | --- |
| `DISCORD_GUILD_ID` | Snowflake del único servidor admitido, ya obligatorio. |
| `DISCORD_ADMIN_ROLE_ID` | Obligatorio siempre; snowflake positivo canónico dentro de los límites Discord, distinto del ID del gremio (rol @everyone). Identifica al Maestro de gremio de manera estable aunque cambie su nombre. |
| `DISCORD_MODE` | Conserva los modos `real` y `mock` existentes. |
| `DISCORD_BOT_TOKEN` | Obligatorio en modo real, usado por la integración Discord existente y la verificación actual de miembros. |
| `DISCORD_CLIENT_ID` | Snowflake público de la aplicación Discord, obligatorio en modo real y mantenido como configuración del backend. |
| `DISCORD_CLIENT_SECRET` | Secreto no vacío, sin espacios, obligatorio en modo real. |
| `WEB_ORIGIN` | Origen público fijo, obligatorio en ambos modos. URL sin credenciales, ruta, parámetros o fragmento; HTTPS obligatorio salvo HTTP en loopback con NODE_ENV development/test. |

Se amplía el lector de configuración existente o se compone con un lector de autenticación en `bootstrap.ts` antes de instanciar Nest. Las URLs de redirección se derivan de `WEB_ORIGIN`; `redirect_uri` es exactamente `{WEB_ORIGIN}/api/auth/discord/callback`. Ningún header reenviado ni parámetro de la petición modifica estos destinos. La aplicación real usa exclusivamente Discord API v10/URL oficial de autorización.

El navegador accede a todos los endpoints `/api/*` bajo el origen de la web. En desarrollo, Vite reenviará transparentemente la ruta al backend local; en producción, Vercel debe reenviar `/api/:path*` a `https://<backend>/api/:path*` antes de la regla SPA. Se documenta el ejemplo concreto de `vercel.json` y el uso de una URL HTTPS fija de producción registrada en Discord Developer Portal. La configuración efectiva del frontend se realizará en `web-foundation-authentication` por faltar aún el dominio de despliegue. Esta feature documenta y prueba los contratos HTTP detrás del proxy local simulado, incluyendo respuesta de callback y cookies. La web no necesita secretos ni CORS permisivo. Se excluye tráfico autenticado de cualquier caché de CDN mediante `Cache-Control: no-store, private`, `CDN-Cache-Control: no-store` y `Vercel-CDN-Cache-Control: no-store`.

`turbo.json` debe pasar las nuevas variables únicamente a `bot#dev`. Se actualizan el ejemplo de entorno, README raíz/backend, pruebas de configuración, fixtures de arranque existentes y scripts smoke Docker para utilizar valores sintéticos donde corresponda. Los secretos reales permanecen fuera del contexto Docker, artefactos, logs y Git.

## 3. Flujo OAuth y sesión

1. `GET /api/auth/discord/login` genera tres valores de 32 bytes mediante el generador criptográfico de Node, codificados base64url: state, nonce del navegador y verifier PKCE. Se persiste la huella SHA-256 de state y nonce junto al verifier temporal y caducidad de diez minutos. Una cookie HTTP-only de ese navegador contiene únicamente el nonce. Se eliminan transacciones vencidas de forma acotada al crear nuevas.
2. En modo real, se responde 302 a `https://discord.com/oauth2/authorize` con `response_type=code`, `client_id`, `redirect_uri`, `scope=identify`, `state`, `code_challenge_method=S256` y `code_challenge` (SHA-256 del verifier en base64url).
3. El callback verifica formato único de los parámetros, emisor oficial `iss=https://discord.com` en la respuesta real, state, nonce de la cookie y caducidad. La transacción se consume mediante eliminación condicional atómica antes de contactar Discord. Un retorno de error válido consume igualmente la transacción. Borrar la cookie de nonce tras consumirla. Dos callbacks concurrentes usan como máximo un código.
4. El backend intercambia el code y verifier mediante POST form-urlencoded al token endpoint de Discord con autenticación Basic de la aplicación; consulta `GET /users/@me` con el Bearer de Discord, valida el snowflake y obtiene los datos mínimos de perfil. El acceso a Discord y su refresh token quedan limitados a la operación de intercambio, sin conservarlos en DB ni browser. No se piden otros ámbitos OAuth.
5. Con el usuario obtenido, se consulta `GET /guilds/{DISCORD_GUILD_ID}/members/{discordId}` con la identidad del bot y datos frescos del servidor. Se valida la forma de la respuesta, incluido ID y lista de IDs de roles. Un error Discord específico de miembro desconocido significa ausencia de pertenencia; falta de acceso del bot, fallo de red, 429, 5xx o respuesta incoherente significa proveedor no disponible y no se autoriza al usuario.
6. Solo tras confirmar pertenencia se crea/reutiliza el registro `DiscordUser` y se crea la sesión y su refresh token de generación inicial dentro de una transacción. Se entregan las cookies y se redirige mediante 302 al origen web fijo con ruta `/`. Si la solicitud llevaba una sesión previa válida, se revoca al sustituirla con éxito. Un fallo de persistencia no emite tokens.
7. La API protege `GET /api/auth/me` y todas las operaciones privadas mediante `GuildMemberGuard`. Este obtiene el access token de la cookie, su huella, la sesión persistente vigente y datos frescos de miembro Discord. El ID de rol actual decide `isAdmin`. El guard administrativo depende de la identidad verificada por el guard anterior. No hay claims de autoridad almacenados en el token. Un usuario que pierde el rol sigue siendo miembro, pero pierde acceso administrativo desde la siguiente petición; si sale del gremio se revoca la sesión.
8. `POST /api/auth/refresh` realiza comprobación de origen, identifica la sesión mediante el hash del refresh token, exige vigencia y consulta nuevamente la pertenencia. Dentro de PostgreSQL bloquea la fila de sesión, revalida el estado del token, marca la generación previa como consumida y emite una nueva generación junto con un nuevo access token. El éxito sustituye ambas cookies; el access token anterior deja de ser aceptado. La reutilización de una generación ya utilizada revoca toda la sesión en una transacción confirmada antes de devolver 401, incluida una carrera de dos renovaciones con el mismo token. El futuro cliente serializará las renovaciones también entre pestañas y jamás reintentará automáticamente una renovación de resultado indeterminado.
9. `POST /api/auth/logout` exige origen web válido, revoca de forma idempotente la sesión identificable por cualquiera de los tokens presentados, incluso si su access ha vencido, y limpia las cookies. Las revocaciones se serializan sobre la misma fila de sesión que las renovaciones para impedir resurrecciones. Un error de DB evita responder éxito y permite reintentar el cierre.

### Tokens y cookies

Los tokens de aplicación son opacos de 256 bits aleatorios, independientes entre sí y de los tokens OAuth del proveedor. Se almacenan solamente sus hashes SHA-256 de 64 caracteres hexadecimales con índices únicos. El límite de sesión es fijo de 30 días desde login inicial; cada refresh rota el secreto con expiración residual de la sesión. Cada access token tiene vencimiento a las dos horas de emisión o al límite de sesión si queda menos tiempo. La validación trata una expiración igual al reloj actual como vencida.

| Cookie | Ámbito Path | Caducidad máxima |
| --- | --- | --- |
| `fd_oauth` | `/api/auth/discord` | 10 minutos |
| `fd_access` | `/api` | 2 horas |
| `fd_refresh` | `/api/auth` | 30 días desde el inicio |

Todas las cookies son `HttpOnly; SameSite=Lax`, sin Domain, con Secure en HTTPS y en producción. La excepción de Secure se limita a HTTP loopback en test o desarrollo. Las cookies se eliminan con exactamente los mismos atributos/path. El navegador no lee sus valores desde JavaScript y no emplea almacenamiento local ni Authorization Bearer del frontend. Las peticiones que mutan estado (`POST`, `PUT`, `PATCH`, `DELETE`) relacionadas con sesión/autorización usarán un guard común que exige un único header `Origin` igual a `WEB_ORIGIN`; se rechazan otros orígenes, `null` o ausentes. El callback GET está protegido por state ligado al navegador. No se habilita CORS para solicitudes arbitrarias.

El login y callback son navegaciones completas, no peticiones fetch a Discord. Los retornos fallidos redirigen únicamente a `{WEB_ORIGIN}/?authError=<código-enumerado>`. El navegador puede solicitar `GET /api/auth/me`; si recibe 401, intenta una renovación coordinada y vuelve a consultar. Cuando el refresh falla definitivamente, pide iniciar sesión nuevamente. Se usa `Referrer-Policy: no-referrer` para callbacks y se evita registrar las query strings o cabeceras que contengan credenciales.

## 4. Persistencia y transacciones

Nueva migración aditiva en `packages/database/prisma/migrations/<timestamp>_discord_oauth_access_control/migration.sql`. Nuevo esquema en `packages/database/prisma/schema.prisma` respetando tipos PostgreSQL y convención UUID. Las relaciones de `DiscordUser` con CTA e inscripciones se conservan.

| Modelo | Datos y restricciones |
| --- | --- |
| `OAuthTransaction` | `stateHash` PK char(64), `browserNonceHash` char(64), `codeVerifier` varchar(128), `expiresAt` timestamptz indexado. El verifier solo vive hasta consumo/caducidad y nunca es un token de aplicación. |
| `AuthSession` | `id` UUID PK, `discordId` FK a `DiscordUser` (restrict), `accessHash` char(64) único, `accessExpiresAt`, `createdAt`, `expiresAt`, `revokedAt?` timestamptz. Índices para relación de usuario y caducidad. |
| `AuthRefreshToken` | `tokenHash` char(64) PK, `sessionId` FK a `AuthSession` (cascade), `issuedAt`, `consumedAt?` timestamptz, índice por sesión. La migración incluye índice único parcial para, como máximo, una generación sin consumir por sesión. |
| `GuildPermissionConfiguration` | `guildId` PK varchar(20), `revision` entero positivo, `policy` jsonb, `updatedAt` timestamptz, `updatedByDiscordId` FK `DiscordUser` (restrict). Una política por servidor, solo se consulta el ID configurado. |

Se aplica `SELECT ... FOR UPDATE` parametrizado mediante Prisma dentro de transacciones y se vuelve a leer el estado antes de modificarlo. El historial de hashes de refresh consumidos se mantiene como mínimo hasta la expiración de la sesión para detectar reutilización. La eliminación de sesiones expiradas junto con sus generaciones y OAuthTransaction vencidas puede realizarse acotadamente al crear una sesión y comenzar OAuth, sin servicio programado nuevo. No se elimina `DiscordUser` al cerrar sesión.

La sesión no depende de la memoria de una instancia. Se prueban transacciones, expiración, bloqueo y persistencia tras reinicio sobre PostgreSQL real descartable. A su vez, E2E ordinarias sustituyen el repositorio y Discord para preservar la ejecución sin infraestructura externa.

## 5. Autorización y configuración para el dashboard

`GuildAuthorizationService` recibe un miembro con guildId y roleIds verificados por el adaptador Discord; comprueba el gremio configurado y calcula `isAdmin` por coincidencia exacta del ID de rol obligatorio. Es reutilizable por futuros handlers de Discord y guards Nest de la API. El permiso nativo Administrator de Discord, nombre del rol, propietario del servidor, orden del rol o datos de autorización de la web no determinan el privilegio global en la aplicación. La pertenencia es suficiente para autenticarse y para las operaciones futuras explícitamente de miembros; todas las operaciones de administración exigen el Maestro de gremio durante esta feature.

`apps/bot/src/auth/default-guild-permissions.json` (incluido en artefactos compilados) contiene:

```json
{
  "schemaVersion": 1,
  "roleGrants": []
}
```

La ruta GET de configuración combina la política persistida o JSON por defecto cuando no existe fila, con el rol administrador del entorno y el catálogo de permisos delegado. El JSON por defecto no depende de IDs concretos ni contiene credenciales. La versión de esquema se valida al cargarla y los permisos configurados se validan frente a un registro cerrado de capacidades en código. El catálogo inicialmente es `[]`; no se concede autoridad por definir un identificador desconocido en una petición, DB o archivo. El administrador es siempre una regla del entorno separada de la configuración editable. El rol @everyone tampoco es editable; la pertenencia del gremio se conserva para todos.

Una entrada editable tiene forma `{roleId: DiscordSnowflake, permissions: string[]}`. El ID debe corresponder a un rol actual del gremio distinto del administrador y @everyone; no se permiten duplicados. Durante esta feature solo son válidas listas de permisos vacías. Se permite agregar o retirar entradas vacías como configuración persistente de los roles que el dashboard mostrará, sin habilitarles capacidades. Las operaciones futuras incorporarán capacidades explícitas al registro cerrado y sus guards mediante sus specs correspondientes. Los roles eliminados de Discord se excluyen de la política efectiva y aparecen como entradas obsoletas de la configuración almacenada hasta que el administrador las retire; jamás otorgan permisos a otro rol, y el guard administrador se mantiene por el ID de entorno.

El GET obtiene los roles actuales vía `GET /guilds/{guildId}/roles` con el bot; la actualización verifica nuevamente esos roles. La renovación de política exige revisión actual. Con valor 0 y sin fila, se crea una fila con revisión 1; con una fila existente se actualiza mediante `WHERE guildId AND revision` atómicamente. Una carrera de dos creaciones se traduce a 409 sin sobrescribir. Revisiones posteriores incrementan en uno y registran el DiscordUser del editor. Una actualización errónea nunca modifica la política. Al reiniciar no sobrescribe la política guardada con el archivo JSON.

## 6. Contratos HTTP y tipos

Los contratos compartidos se definen en `packages/contracts/src/auth.ts` y se exportan desde `src/index.ts`. Validadores de entrada estrictos (Zod si se incorpora como dependencia de este paquete según el límite ya definido), sin tipos inseguros. `apps/bot` será consumidor de workspace real del paquete; las futuras features web reutilizarán los contratos.

- `AuthenticatedMember = { discordId: string; username: string; displayName: string; avatarHash: string | null; guildId: string; roleIds: readonly string[]; isAdmin: boolean }`.
- `GuildRole = { id: string; name: string }`.
- `PermissionDefinition = { id: string; label: string }`.
- `RoleGrant = { roleId: string; permissions: readonly string[] }`.
- `PermissionPolicy = { schemaVersion: 1; roleGrants: readonly RoleGrant[] }`.
- `PermissionSettings = { revision: number; adminRoleId: string; roles: readonly GuildRole[]; availablePermissions: readonly PermissionDefinition[]; policy: PermissionPolicy; updatedAt: string | null; outdatedRoleIds: readonly string[] }`.
- `UpdatePermissionSettings = { revision: number; roleGrants: readonly RoleGrant[] }`.

| Método y ruta | Autorización | Respuesta de éxito |
| --- | --- | --- |
| GET `/api/auth/discord/login` | Pública | 302 al proveedor, cookie temporal |
| GET `/api/auth/discord/callback` | Estado y nonce vinculados | 302 al frontend, cookies de los tokens |
| GET `/api/auth/me` | Miembro | 200 `AuthenticatedMember` |
| POST `/api/auth/refresh` | Refresh vigente, mismo origen y miembro | 204, cookies rotadas |
| POST `/api/auth/logout` | Mismo origen, idempotente | 204, cookies eliminadas |
| GET `/api/guild/permissions` | Maestro de gremio | 200 `PermissionSettings` |
| PUT `/api/guild/permissions` | Maestro de gremio, mismo origen | 200 `PermissionSettings` actualizado |

`GuildMemberGuard` coloca el `AuthenticatedMember` en contexto de la petición; `GuildAdminGuard` usa esta identidad y exige `isAdmin`. `GuildAuthorizationService.evaluate(guildId, roleIds)` centraliza la regla para utilizaciones posteriores. `DiscordAuthGateway.exchangeCode(code, verifier): Promise<DiscordIdentity>`, `getMember(discordId): Promise<VerifiedGuildMember | null>` y `getGuildRoles(): Promise<readonly GuildRole[]>` son fronteras sustituibles; el contrato de `getMember` distingue solo un 404 de miembro desconocido como null. `AuthSessionService` encapsula crear, validar, renovar y cerrar; `GuildPermissionService` encapsula lectura/validación/actualización. Los controladores no implementan las reglas de dominio.

### Errores

- Auth callback con error de usuario `authError=DISCORD_DENIED`, estado inválido `INVALID_OAUTH_STATE`, error de intercambio `OAUTH_EXCHANGE_FAILED`, usuario externo `GUILD_MEMBERSHIP_REQUIRED`, Discord temporalmente no disponible `DISCORD_UNAVAILABLE` o persistencia no disponible `AUTH_UNAVAILABLE`. Sin sesión nueva. Código enum fijo en URL; no se refleja contenido del proveedor.
- API JSON HTTP 401 `UNAUTHENTICATED` ante access/refresh inválidos o agotados; 403 `GUILD_MEMBERSHIP_REQUIRED` si la pertenencia se perdió, `ADMIN_ROLE_REQUIRED` si falta el rol y `INVALID_ORIGIN` para CSRF. Una membresía perdida revoca; un fallo temporal no concede ni revoca por error.
- 400 `INVALID_PERMISSION_POLICY` para formato/rol/capacidad rechazados; 409 `PERMISSION_REVISION_CONFLICT` si la revisión no coincide. 503 `DISCORD_UNAVAILABLE` o `AUTH_UNAVAILABLE` para fallos externos/DB. Cuerpo JSON estable `{statusCode, code}` sin stack traces. Logout con sesión inexistente es idempotente 204.

### Simulación

Mantener `DISCORD_MODE=mock` exclusivamente en `NODE_ENV=development|test`. El adaptador simulado mapea perfiles fijos `admin`, `member`, `outsider`, `denied`, `unavailable`, `invalid-response` a IDs y respuestas sintéticos. Solo en modo mock, el flujo de login acepta `?profile=<enum>` para simular una redirección de autorización por el callback real, state/nonce/PKCE y emisión de sesiones intactas. El mock resuelve el código sintético de un identificador de transacción al perfil y comprueba su uso único mediante la transacción OAuth compartida. Los IDs de rol se derivan de los valores sintéticos configurados. En real se ignora/rechaza cualquier parámetro de selección de perfil y no se registra ningún endpoint de mock OAuth; no permite aportar userId o roles arbitrarios. Los tests reales de adaptador sustituyen respuestas HTTPS y prueban formato de peticiones y validación.

## 7. Archivos afectados

| Archivo/directorio | Cambio previsto |
| --- | --- |
| `apps/bot/src/auth/` | Nuevo módulo Nest, controladores auth y permisos, servicios, guards, repositorio Prisma, adaptadores real/mock, utilidades de cookies/transacción y JSON de política por defecto. |
| `apps/bot/src/discord/discord.config.ts`, `apps/bot/src/bootstrap.ts`, `apps/bot/src/app.module.ts` | Configuración obligatoria, registro y validación del nuevo módulo, integración con servicios existentes y manejo seguro de logs. |
| `apps/bot/nest-cli.json` y build | Empaquetar archivo JSON default si no lo incorpora ya TypeScript. |
| `packages/database/prisma/schema.prisma`, `packages/database/prisma/migrations/<timestamp>_discord_oauth_access_control/` | Modelo y migración aditiva de transacciones, sesiones, tokens y política. |
| `packages/contracts/src/auth.ts`, `packages/contracts/src/index.ts`, manifiestos pertinentes y lockfile | Tipos y validación consumidos por el backend. |
| `apps/bot/src/auth/*.spec.ts`, `apps/bot/test/auth.e2e-spec.ts`, `apps/bot/test/auth.integration.ts` | Cobertura unitaria, E2E y PostgreSQL. |
| `apps/bot/test/discord-configuration.spec.ts`, `apps/bot/test/discord.e2e-spec.ts`, `apps/bot/test/app.e2e-spec.ts`, `apps/bot/test/prisma-workspace.spec.ts` y fixtures afectados | Adaptación de configuración de arranque y preservación de contratos previos. |
| `apps/bot/.env.example`, `turbo.json`, `README.md`, `apps/bot/README.md`, `docs/verification.md`, `tools/dev/backend-docker-config.test.mjs`, `tools/dev/backend-docker-smoke.test.mjs` | Configuración, despliegue, simulación y verificación de imagen con nuevas variables. |

La interfaz del dashboard utilizará `/api/auth/me` para determinar acceso al panel y `/api/guild/permissions` para mostrar el Maestro de gremio como fijo y guardar la política editable con control de revisión. La elección de capacidades concretas, el diseño visual y los componentes pertenecen a features web/dominio posteriores.

## 8. Trazabilidad de verificación

| Requisitos | Pruebas que se incorporarán |
| --- | --- |
| R1–R2, R30, R34 | Config/arranque: IDs inválidos (incluido @everyone), ausencia de secreto real, origen inválido, mock fuera de desarrollo/test; bootstrap mock/real dobles, endpoint salud y ping. |
| R3–R5, R8 | Adaptador OAuth: URL, scope, challenge S256/verifier, Basic/code exchange y GET identidad. E2E: estado ausente, erróneo, expirado, duplicado, otro agente, callback con issuer incorrecto, denegación, payload inválido y fallo de proveedor; sin emisión de sesión. |
| R6–R7, R15–R16, R19–R21, R23 | E2E miembro/administrador/externo, sesión ausente o inválida, rol retirado con token válido, rol con nombre Maestro o permiso nativo Administrator pero ID distinto, salida de gremio, error transitorio y acceso recuperado. |
| R9–R14 | Unitarias con reloj controlado para límites de emisión y formato. E2E atributos de cookie y refresh; integración verifica hashes, unicidad y revocación por carrera/reutilización, access previo invalidado y expiración absoluta sin extensión. |
| R17–R18, R22 | E2E logout válido/repetido, revocación de tokens, cookies expiradas, renovación tras logout denegada, origen inválido o ausente sin alteración de DB; integración carrera logout/refresh. |
| R24–R28 | Unitarias de JSON default y validación cerrada. E2E GET/PUT según rol, políticas con campos no reconocidos, rol ajeno o administrador, capacidad desconocida y revisión inválida. PostgreSQL: revisión inicial, persistencia tras reinstanciación del servicio, concurrencia y ausencia de sobreescritura. |
| R29 | E2E mock de cada perfil fijo con spies que rechazan cualquier red real; adaptador real no permite selección mock. |
| R31–R32 | Tests de contrato de configuración, documentación y Docker, rutas del flujo con proxy simulado y cookies; sentinelas secretos no aparecen en JSON, redirects finales, consola ni cache headers. |
| R33 | Integración aplica migraciones completas sobre DB local descartable y sobre catálogo/gremio migrado previamente, verifica datos existentes y nuevas restricciones. |

Verificaciones obligatorias: `pnpm lint`, `pnpm --filter bot exec tsc --noEmit`, `pnpm --filter web exec tsc -b`, `pnpm test`, `pnpm --filter bot test:e2e`, `pnpm build`, `pnpm --filter bot test:integration` con TEST_DATABASE_URL dedicada y perfil Docker postgres-test documentado, `pnpm bot:docker:check` y `pnpm bot:docker:smoke` porque la configuración obligatoria de arranque cambia. Mantener pruebas ordinarias sin Docker, credenciales reales ni PostgreSQL. Las pruebas nuevas deben nombrar IDs de requisitos precisos.

## 9. Alternativas consideradas

- JWT de acceso autónomo y tokens locales en almacenamiento JavaScript. Se escoge token opaco persistido con cookies HTTP-only porque la membresía, el rol y la revocación deben comprobarse en cada petición; no hace falta una firma JWT ni trasladar tokens a JavaScript.
- OAuth de Discord persistido y refrescado por el servidor para consultar roles. Se emplea el token OAuth únicamente para identidad y el bot ya integrado para comprobar pertenencia puntual de forma renovada, reduciendo los secretos de usuario persistentes y los scopes solicitados.
- API en origen navegador distinto con cookies cross-site. Se elige proxy de mismo origen en Vercel y Vite para evitar dependencia de cookies de terceros y permitir cookies host-only y verificación de Origin.
- JSON editable en el sistema de archivos del contenedor. Se utiliza JSON versionado para la política inicial y almacenamiento PostgreSQL para los cambios del dashboard y el control de concurrencia; el archivo base se mantiene como fuente versionada de valores iniciales.

## 10. Referencias técnicas

- [Discord OAuth2](https://docs.discord.com/developers/topics/oauth2) (Authorization Code, state, PKCE y alcance identify).
- [Discord Guild Resource](https://docs.discord.com/developers/resources/guild#get-guild-member) (consulta de miembro y roles).
- [RFC 9700, OAuth 2.0 Security Best Current Practice](https://www.rfc-editor.org/rfc/rfc9700.html) (seguridad del flujo de autorización y rotación de refresh).
- [Rewrites on Vercel](https://vercel.com/docs/routing/rewrites) (proxy de mismo origen y caché).
