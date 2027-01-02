# Diseño — Integración base del bot con Discord y el gremio

## Arquitectura

La aplicación sigue siendo un proceso NestJS con su entrada HTTP y persistencia actuales. Se incorpora un módulo de Discord seleccionable al construir la aplicación, después de que `dotenv/config` haya cargado las variables del backend. La selección se realiza en tiempo de arranque y permite importar Necord exclusivamente en modo real. Las dos entradas comparten una comprobación de servidor y un servicio de diagnóstico sin E/S.

```mermaid
graph TD
    Main[bootstrap] --> Config[Configuración Discord validada]
    Main --> App[AppModule]
    App --> Http[HTTP existente]
    App --> Prisma[PrismaModule]
    App --> Discord[DiscordModule]
    Discord -->|real| Necord[Necord + discord.js]
    Discord -->|mock| Mock[Controlador de simulación]
    Necord --> Handler[Slash command ping]
    Handler --> Dispatcher[DiscordInteractionService]
    Mock --> Dispatcher
    Dispatcher -->|servidor autorizado| Ping[DiscordDiagnosticsService]
    Dispatcher -->|servidor ajeno o DM| Denied[Respuesta privada de denegación]
```

El comando de diagnóstico es un recorrido mínimo real de entrada, autorización, servicio y respuesta. Las interacciones de CTA, OAuth, permisos de roles, lógica de composición y datos persistentes de miembros se incorporarán en sus features planificadas. No se crean dependencias adicionales ni tablas.

## Configuración y selección de entorno

| Variable | Contrato |
| --- | --- |
| `DISCORD_MODE` | `real` o `mock`, con `real` como valor predeterminado si está ausente. Otros valores, incluido el vacío, generan error. |
| `DISCORD_GUILD_ID` | Obligatoria en ambos modos. Identificador decimal canónico positivo, hasta el máximo unsigned de 64 bits, sin espacios, signos ni ceros iniciales. Se conserva como cadena para evitar pérdidas de precisión. |
| `DISCORD_BOT_TOKEN` | Obligatorio en modo real. Cadena no vacía, sin espacios ni saltos de línea. La autenticación efectiva la verifica Discord durante el login. En modo mock se ignora y no se conserva en la configuración resuelta. |
| `NODE_ENV` | `mock` se admite únicamente con valor explícito `development` o `test`. En cualquier otro entorno únicamente se admite `real`. Docker conserva `production` como valor predeterminado. |

Contrato de configuración en `discord.config.ts` (R4–R8, R14, R17):

```typescript
export type DiscordConfig =
  | { readonly mode: 'real'; readonly guildId: string; readonly token: string }
  | { readonly mode: 'mock'; readonly guildId: string };

export function readDiscordConfig(env: NodeJS.ProcessEnv): DiscordConfig;
export const DISCORD_CONFIG: unique symbol;
export class DiscordConfigurationError extends Error {}
```

El error de configuración identifica la variable y la restricción incumplida, sin imprimir los valores recibidos. Los proveedores de Discord reciben la configuración resuelta a través de inyección NestJS. El valor real del token solo se entrega al cliente de Discord. La lectura no ocurre al importar módulos, lo que permite aislar configuraciones entre instancias de prueba.

Se actualiza `turbo.json` en la tarea `bot#dev` para incorporar `DISCORD_MODE`, `DISCORD_GUILD_ID` y `DISCORD_BOT_TOKEN` a los valores de entorno transferidos exclusivamente al bot, junto a `DATABASE_URL` y, si no está disponible por el comportamiento estándar de Turbo, `NODE_ENV`. Las variables privadas no aparecen en la tarea web ni en las claves de caché globales. La prueba existente `prisma-workspace.spec.ts` se ajusta al contrato ampliado conservando sus verificaciones previas.

### Arranque y cierre (R1–R3, R16, R17)

- `AppModule.register(config: DiscordConfig): DynamicModule` compone los controladores y proveedores actuales con `DiscordModule.register(config)`. Se mantienen la importación de `PrismaModule` y el comportamiento HTTP existente. Los puntos de creación de `AppModule` se adaptan a esta factoría.
- En `main.ts` se resuelve la configuración de Discord antes de crear NestJS, se conservan `enableShutdownHooks()` y el puerto existente. El inicio de HTTP se realiza tras la inicialización de NestJS y el login inicial de Necord. La ruta de arranque captura un fallo de inicialización, cierra la aplicación si se creó y termina con un código no exitoso. Se produce un diagnóstico comprensible y sanitizado, incluyendo la variable cuando es un error de configuración. No se escribe directamente el objeto de configuración ni el error original de login.
- Necord gestiona el login y cierre de `Client` de discord.js mediante sus hooks `onApplicationBootstrap` y `onApplicationShutdown`. El módulo mock carece de proveedor `Client` y de importación de `NecordModule`.
- `GET /` continúa representando la disponibilidad HTTP existente. El registro de comandos se activa tras el evento de cliente listo de Necord. Los errores de registro se tratan mediante los mecanismos de la integración con un diagnóstico sin credenciales.

## Adaptador real y restricción por servidor

Con las versiones instaladas (Necord 7.1 y discord.js 14), `NecordModule.forRoot` recibe el token, los intents mínimos `[GatewayIntentBits.Guilds]` y `development: [config.guildId]`. Esta última opción de Necord delimita el registro de los comandos al servidor indicado y se utiliza también en producción. No se activan intents privilegiados ni el registro de comandos globales.

El único handler de esta feature será un proveedor NestJS `DiscordInteractions` con `@SlashCommand({ name: 'ping', description: 'Check the bot connection' })` y `@Context() [interaction]: SlashCommandContext`. El handler obtiene el identificador de servidor de la interacción de Discord, invoca el dispatcher y responde con `interaction.reply` usando `MessageFlags.Ephemeral`. La respuesta negativa no contiene identificadores del servidor autorizado ni información interna.

El alcance por servidor se verifica además en cada ejecución, aunque el comando solo se registre en el servidor autorizado, porque un filtro de registro por sí solo no valida una interacción recibida. En esta feature el punto de entrada despachado es el comando `ping`. La frontera de autorización se conserva para los handlers que incorporen las features posteriores. Un identificador nulo, ausente, inválido o distinto del configurado se trata como no autorizado.

### Contrato del flujo compartido (R10–R12)

```typescript
export type DiscordInteractionResult =
  | { readonly status: 'ok'; readonly content: string; readonly ephemeral: true }
  | { readonly status: 'forbidden'; readonly content: string; readonly ephemeral: true };

export class DiscordInteractionService {
  handlePing(guildId: string | null | undefined): DiscordInteractionResult;
}

export class DiscordDiagnosticsService {
  ping(): string;
}
```

`DiscordInteractionService` usa la configuración inyectada y aplica la igualdad exacta del identificador como condición previa a cualquier llamada a `DiscordDiagnosticsService.ping()`. En el caso autorizado convierte la respuesta del servicio, `Pong!`, en resultado privado. En cualquier caso denegado devuelve `forbidden` y el texto `Este bot solo está disponible en el servidor autorizado.`. Ambos adaptadores transforman este resultado al protocolo correspondiente sin duplicar la regla de acceso.

## Adaptador simulado para desarrollo (R12–R15, R20)

El modo `mock` instala un controlador HTTP exclusivamente local al módulo simulado, sin construir el cliente de discord.js. Esto hace posible comprobar el flujo a través del proceso de desarrollo y automatizarlo en E2E sin credenciales ni red de Discord. Su endpoint de diagnóstico está disponible solo en modo mock. El ejemplo de consumo usa localhost y las pruebas levantan un servidor aislado.

- Método y ruta: `POST /discord/mock/interactions`.
- Cuerpo JSON: `{ "command": "ping", "guildId": "123456789012345678" }`. El servidor simulado de ejemplo usa este identificador sintético. Se acepta `guildId: null` para representar un mensaje directo. Ambos campos son obligatorios; el cuerpo debe ser un objeto JSON no array, `command` debe ser `ping` y `guildId` debe ser una cadena con formato válido o nulo. La validación de formato reutiliza la misma función que la configuración del identificador.
- HTTP 200: `{ "status": "ok", "content": "Pong!", "ephemeral": true }`.
- HTTP 403 para servidor ajeno o DM: `{ "status": "forbidden", "content": "Este bot solo está disponible en el servidor autorizado.", "ephemeral": true }`.
- HTTP 400: error NestJS `BadRequestException` si falla la validación del cuerpo, sin invocar el dispatcher.
- HTTP 404 en el modo real porque el controlador no forma parte del módulo activo.

El modo mock es un diagnóstico de la integración y no crea sesiones OAuth ni identidades del gremio. En el arranque real, Necord descubre el handler, obtiene los metadatos de registro y conecta el cliente normal. Los tests del modo real sustituyen exclusivamente los puntos de contacto de red del cliente por dobles controlados, conservando el descubrimiento y el módulo real de Necord.

## Compatibilidad del empaquetado y documentación

La imagen existente conserva su proceso de migración, su healthcheck, su entorno predeterminado `production` y la exigencia de PostgreSQL. Como la configuración Discord real pasa a ser obligatoria para dicho entorno, el smoke test del backend Docker se ejecuta explícitamente con `NODE_ENV=test`, `DISCORD_MODE=mock` y un ID sintético para sus casos de arranque positivo. Se conservan las comprobaciones de migración, salud, puerto, reinicio, permisos y concurrencia. Se añade una comprobación de arranque rechazado al solicitar mock en producción y se amplían las comprobaciones de ausencia del token del bot en la imagen y en su contexto. Las migraciones manuales de Prisma siguen siendo comandos independientes.

Los ejemplos de ejecución del backend se actualizan con configuración real y simulada, en PowerShell y shell. La plantilla `apps/bot/.env.example` incluye `NODE_ENV=development`, `DISCORD_MODE=mock`, el ID sintético local y `DISCORD_BOT_TOKEN=`. En modo real se indica sustituir el ID por el servidor de Flamming Darkness, obtener el token en la aplicación Discord, invitar al bot únicamente a ese servidor con los permisos mínimos de comandos de aplicación y proporcionar las variables en el gestor privado del entorno. Las credenciales OAuth actuales continúan reservadas a la siguiente feature. El arranque de pruebas y compilación no necesita credenciales.

## Archivos previstos

| Operación | Ruta | Responsabilidad |
| --- | --- | --- |
| Crear | `apps/bot/src/discord/discord.config.ts` | Tipos y validación de configuración, token de DI y validación del ID Discord. |
| Crear | `apps/bot/src/discord/discord.module.ts` | Selección NestJS entre las dos integraciones y proveedores comunes. |
| Crear | `apps/bot/src/discord/discord-interaction.service.ts` | Comprobación centralizada previa al servicio de diagnóstico. |
| Crear | `apps/bot/src/discord/discord-diagnostics.service.ts` | Respuesta de aplicación `Pong!`. |
| Crear | `apps/bot/src/discord/discord.interactions.ts` | Handler Necord real `/ping`. |
| Crear | `apps/bot/src/discord/discord-mock.controller.ts` | Endpoint mock y validación de su contrato. |
| Modificar | `apps/bot/src/app.module.ts`, `apps/bot/src/main.ts` | Composición dinámica, arranque y tratamiento de errores. |
| Crear | `apps/bot/src/discord/discord.config.spec.ts`, `discord-interaction.service.spec.ts` en el mismo directorio | Pruebas unitarias de configuración, servicio y autorización. |
| Crear | `apps/bot/test/discord.e2e-spec.ts` | NestJS real con dobles de red y NestJS en modo mock. |
| Crear | `apps/bot/test/discord-configuration.spec.ts` | Plantilla, documentación y protección de secretos. |
| Modificar | `apps/bot/test/app.e2e-spec.ts`, `apps/bot/test/prisma-workspace.spec.ts` | Compatibilidad del módulo raíz y transferencia del entorno Turbo. |
| Modificar | `turbo.json`, `apps/bot/.env.example`, `apps/bot/README.md`, `README.md`, `docs/verification.md` | Entorno, ejecución real y simulada, verificación. |
| Modificar | `tools/dev/backend-docker-config.test.mjs`, `tools/dev/backend-docker-smoke.test.mjs` | Regresiones del empaquetado tras habilitar Discord. |

## Alternativas descartadas

- Un segundo proceso independiente para Discord: duplicaría el ciclo de vida y complicaría la reutilización de servicios de aplicación y su despliegue.
- Usar únicamente el alcance de registro de comandos como autorización: Discord puede entregar una interacción de aplicación cuya procedencia requiere comprobación antes de invocar lógica de negocio.
- Iniciar siempre Necord y sustituir un token real por uno ficticio al simular: el hook de login de Necord intentaría conectarse a Discord. La selección condicional del módulo elimina esa dependencia del modo mock.

## Verificación prevista

Se ejecutan las verificaciones ordinarias del repositorio y las dos comprobaciones específicas de Docker por la adaptación del arranque del contenedor. Los tests E2E reales utilizan un cliente sin conexiones externas: simulan login, destrucción, aplicación lista, registro de comandos e interacciones mediante los puntos de contacto del cliente y comprueban los efectos observables. Se garantiza que la prueba de fallo de login no alcanza el listener HTTP. El endpoint de simulación se prueba mediante HTTP real de NestJS con persistencia aislada. No se requieren tokens reales ni una nueva migración.
