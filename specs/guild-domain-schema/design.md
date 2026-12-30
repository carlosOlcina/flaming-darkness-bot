# Diseño — Modelo de datos del gremio y migraciones del MVP

## Decisiones de arquitectura

La propiedad del esquema sigue en `packages/database`. El paquete utiliza Prisma 7.10.1 y PostgreSQL. `apps/bot` consumirá el cliente generado a través de su servicio Prisma existente. Las herramientas de importación continúan operando sobre los nueve modelos del catálogo actual.

La aplicación está destinada al servidor de Discord del gremio. Las identidades de usuario y de mensajes se conservan como cadenas decimales (snowflakes); son globales en Discord. La comprobación de pertenencia al servidor y de permisos corresponderá a la integración y autenticación futuras. Una identidad persistida no concede privilegios.

La composición es la plantilla inmutable de distribución del MVP. Una party contiene roles contextuales, cada rol tiene plazas individuales y su capacidad es el número de plazas. Un CTA mantiene una referencia a la composición y adquiere un conjunto independiente de ocupaciones mediante las inscripciones. La creación futura de una composición registrará su árbol completo en una transacción. Los nombres por defecto de las parties (Party 1, Party 2, etc.) se resolverán en esa creación y se guardarán como nombres explícitos, junto con los personalizados. La feature de gestión determinará los campos editables. La distribución de parties, roles y plazas será fija una vez creada; las operaciones de gestión posteriores preservarán esa distribución.

### Relaciones

```mermaid
erDiagram
  DiscordUser ||--o{ Cta : organizes
  DiscordUser ||--o{ CtaSignup : occupies
  Composition ||--|{ CompositionParty : contains
  CompositionParty ||--|{ CompositionRole : defines
  CompositionRole ||--|{ CompositionSlot : defines
  Composition ||--o{ Cta : reused_by
  Cta ||--o{ CtaSignup : receives
  CompositionSlot ||--o{ CtaSignup : allocated_in_cta
```

El diagrama representa las cardinalidades del dominio. La creación transaccional de una composición completa y la validación del mínimo de parties, roles y plazas se concretarán en `composition-management-api`. Las claves foráneas comprueban que todo hijo pertenece a su padre. En el modelo del MVP la capacidad no se modifica después de crear la composición. La base permite el ensamblaje del árbol dentro de una transacción, por lo que no se introduce un trigger de finalización de la composición en esta feature.

## Contrato de persistencia

Se usan nombres de modelos y campos en inglés, identificadores internos `String @db.Uuid` con `@id @default(uuid())` y fechas `DateTime @db.Timestamptz(3)` para instantes absolutos. El identificador Discord es texto, no un número de JavaScript. Los índices y claves únicas se declaran en Prisma; los CHECK que Prisma no representa se añaden explícitamente al SQL de migración.

| Modelo | Campos escalares | Relaciones y claves |
| --- | --- | --- |
| `DiscordUser` | `discordId String @db.VarChar(20)` | PK `discordId`; relación con CTA organizados e inscripciones. |
| `Composition` | `id`, `name String`, `createdAt DateTime @default(now())` | PK `id`; parties y CTA. |
| `CompositionParty` | `id`, `compositionId`, `name String`, `position Int` | PK `id`; FK a `Composition.id`; UNIQUE `(id, compositionId)`; UNIQUE `(compositionId, position)`. |
| `CompositionRole` | `id`, `compositionId`, `partyId`, `name String`, `position Int` | PK `id`; FK `(partyId, compositionId)` a `CompositionParty(id, compositionId)`; UNIQUE `(id, compositionId)`; UNIQUE `(partyId, position)`. |
| `CompositionSlot` | `id`, `compositionId`, `roleId`, `position Int` | PK `id`; FK `(roleId, compositionId)` a `CompositionRole(id, compositionId)`; UNIQUE `(id, compositionId)`; UNIQUE `(roleId, position)`. |
| `Cta` | `id`, `compositionId`, `organizerDiscordId String @db.VarChar(20)`, `name String`, `scheduledAt DateTime`, `status CtaStatus @default(PENDING_PUBLICATION)`, `discordChannelId String? @db.VarChar(20)`, `discordMessageId String? @unique @db.VarChar(20)`, `createdAt DateTime @default(now())` | PK `id`; FK a composición y organizador; UNIQUE `(id, compositionId)`; índices por composición, organizador y `(status, scheduledAt)`. |
| `CtaSignup` | `ctaId`, `compositionId`, `slotId`, `playerDiscordId String @db.VarChar(20)`, `joinedAt DateTime @default(now())` | PK `(ctaId, playerDiscordId)`; UNIQUE `(ctaId, slotId)`; FK `(ctaId, compositionId)` a `Cta(id, compositionId)`; FK `(slotId, compositionId)` a `CompositionSlot(id, compositionId)`; FK a `DiscordUser.discordId`; índice por jugador y por `(slotId, compositionId)`. |

Los campos internos de referencia a `id` usan el mismo tipo UUID. Las claves compuestas únicas que incluyen una PK son intencionales: permiten que PostgreSQL valide la pertenencia de las entidades a la misma composición. Los índices únicos por padre y posición dan orden a sus hijos. Cualquier otro índice que requiera una FK y no quede cubierto por un prefijo de clave existente se declarará explícitamente.

El enum `CtaStatus` contiene `PENDING_PUBLICATION`, para un CTA creado pendiente de publicación, `OPEN`, para uno disponible, y `CANCELLED`, para uno cancelado. La fecha y hora de programación se conserva en UTC como instante. El flujo que realiza la publicación, reintentos y transiciones se implementará más adelante. Un canal puede estar registrado mientras todavía no se dispone de un mensaje. Un mensaje existente requiere canal y es único aun cuando se cancele el CTA. La lógica futura de publicación establecerá los datos de mensaje y el estado abierto en una transacción después de obtener la respuesta de Discord.

La migración incluye estas restricciones CHECK con nombres estables:

- Los nombres de composición, party, rol y CTA contienen al menos un carácter no blanco.
- Las posiciones de party, rol y plaza son estrictamente positivas. Su unicidad se restringe a su padre, sin imponer que los nombres sean únicos.
- Los identificadores de Discord escritos en `DiscordUser.discordId`, `Cta.discordChannelId` y `Cta.discordMessageId` siguen la representación decimal positiva de hasta 20 caracteres sin ceros iniciales. Los dos últimos admiten NULL. Los usuarios referenciados se validan a través de su FK.
- `Cta.discordMessageId` implica la presencia de `discordChannelId`.

Las referencias de los modelos propios del gremio aplicarán `onDelete: Restrict` y `onUpdate: Restrict` para preservar la identidad referenciada. La cancelación de un CTA se representa mediante su estado. Eliminar una inscripción concreta permite liberar una plaza. La eliminación de padres con referencias se rechaza; la eventual política de archivado o retirada de composiciones se acordará en su feature de gestión.

### Cliente Prisma y consultas previstas

El paquete sigue exponiendo `PrismaClient` y `Prisma` mediante `packages/database/src/index.ts`. Esos exports incorporarán los delegates `discordUser`, `composition`, `compositionParty`, `compositionRole`, `compositionSlot`, `cta` y `ctaSignup` tras generar el cliente. Se exportará también `CtaStatus` desde el cliente generado para que los consumidores conozcan los estados. Se conservarán los exports actuales y se comprobará el uso de los nuevos delegates con el cliente real. El cliente generado y sus artefactos de compilación siguen el mecanismo existente.

La consulta de un CTA utilizará su composición, parties ordenadas por `position`, sus roles ordenados y las plazas de cada rol. La ocupación se consulta exclusivamente con `CtaSignup.ctaId` del CTA. La clave `(ctaId, slotId)` convierte esa combinación en un máximo de una persona por plaza; la PK `(ctaId, playerDiscordId)` impide que un jugador se inscriba dos veces. El mismo jugador y la misma plaza de una plantilla son reutilizables en otros CTA.

### Contrato transaccional de inscripción y cancelación

Los servicios futuros compartirán estas garantías con independencia de que la entrada sea HTTP o Discord:

1. Abrir una transacción, bloquear la fila del CTA por su ID usando SELECT FOR UPDATE parametrizado y comprobar `status = OPEN` para nuevas inscripciones o cambios. La operación futura de cancelar el CTA adquirirá el mismo bloqueo antes de modificar su estado, de forma que la carrera con una inscripción se serialice.
2. Obtener o registrar la identidad Discord desde datos autorizados por la integración. Elegir la plaza de la composición de origen. Crear la inscripción o actualizar únicamente el `slotId` de la inscripción existente del jugador, conservando su identity y la identidad del CTA. Deliberadamente no se borra la inscripción antes de reservar otra plaza.
3. Confirmar la transacción si la escritura satisface las FK y las dos claves únicas. Los conflictos concurrentes quedan sujetos a PostgreSQL y un eventual reintento vuelve a comprobar el estado y la disponibilidad. Una violación de clave aborta la escritura; ante un error la transacción se revierte, dejando la inscripción previa.
4. Cancelar la inscripción futura del propio jugador eliminará la fila con la PK correspondiente. La cancelación del CTA modifica su estado y conserva el conjunto de inscritos para trazabilidad.

Esta feature prueba las escrituras y las transacciones sobre el esquema real. La lógica de permisos, consultas de disponibilidad, selección automática de plazas, mensajes y respuestas HTTP/Discord será responsabilidad de las features de aplicación.

### Datos de Albion

La composición del MVP expresa roles funcionales como etiquetas definidas por el gremio. Las plazas no seleccionan equipamiento ni habilidades, por lo que no se crea una relación artificial con `EquipmentSlot`, `AlbionCategory`, `AlbionItem` o `AlbionSkill`. Las ranuras de equipamiento del catálogo describen el equipamiento de un personaje de Albion y las plazas de combate son ocupaciones de jugadores en una party.

Cuando se especifiquen las builds, se relacionarán mediante claves estables `AlbionItem.uniqueName` y `AlbionSkill.uniqueName`, con eliminación y actualización restrictivas como prevé el catálogo existente. Los nombres de roles y la estructura de combate pertenecen al gremio. La migración de esta feature no modifica modelos, restricciones ni datos del catálogo. El importador permanece independiente y sus actualizaciones prueban la conservación de las entidades del gremio.

## Migración, archivos y errores

### Archivos previstos

- Modificar `packages/database/prisma/schema.prisma` y crear una nueva migración aditiva `packages/database/prisma/migrations/<timestamp>_guild_domain/migration.sql`, con el timestamp posterior a `20261223000000_albion_catalog`. Mantener la migración histórica byte por byte.
- Modificar `packages/database/src/index.ts` para exportar el enum y `packages/database/README.md` para documentar las relaciones, las restricciones SQL y el contrato transaccional para las features posteriores.
- Crear `apps/bot/test/guild-domain.integration.ts` para las pruebas PostgreSQL del gremio y añadirlo al include de `apps/bot/vitest.config.integration.ts`, junto con la suite vigente.
- Modificar `apps/bot/test/prisma-workspace.spec.ts` y `apps/bot/test/prisma.integration.ts` en sus comprobaciones que enumeran el esquema previo completo: preservar los nueve modelos y columnas del catálogo y comprobar explícitamente los nuevos modelos en la nueva suite.
- Extender `tools/game-data-importer/test/catalog.integration.ts` para pruebas de conservación del catálogo importado antes de la migración y de los datos propios del gremio durante una actualización real por el importador, reutilizando `catalogA` y `catalogB` y los helpers de PostgreSQL existentes. Se añaden pruebas, no se modifica el importador productivo.
- Modificar `specs/guild-domain-schema/tasks.md` al completar las tareas y mantener los informes de progreso SDD.

La nueva migración contendrá creación de enum, tablas, índices, claves y restricciones CHECK, dentro de una transacción PostgreSQL explícita para revertir el DDL completo si falla. La prueba de actualización partirá de una copia temporal de la configuración de migración y el directorio con la migración original solamente, aplicará esa migración a un esquema aislado, importará `catalogA` usando `persistCatalog`, capturará las filas de las nueve tablas y ejecutará `prisma migrate deploy` contra el directorio completo del repositorio. La prueba comprobará las filas y el historial de ambas migraciones, y una repetición sin cambios. No se editará la migración original.

Se aplican los errores normales de PostgreSQL (23503 para FK inválida o borrado referenciado, 23505 para unicidad, 23514 para CHECK y 22P02 para valores inválidos del enum) o sus equivalentes de Prisma (por ejemplo P2002 para clave única). Los tests SQL deben verificar los códigos y el estado persistido, sin depender de mensajes localizados. Un fallo de transacción impide confirmar sus cambios. Los servicios posteriores traducirán las causas en errores de dominio y respuestas útiles ante los conflictos. Durante esta feature no se introduce una capa de errores de negocio.

### Pruebas y trazabilidad

Las nuevas pruebas del bot usarán `requireTestDatabaseUrl`, el helper `runPrisma`, esquemas únicos descartables y clientes reales, como la suite de catálogo existente. Las pruebas concurrentes deben usar al menos dos conexiones independientes, comenzar las transacciones y coordinar las escrituras con una barrera o bloqueo explícito, sin depender de retardos aleatorios. Deben recoger el resultado de todas las escrituras, comprobar cuál fue rechazada por unicidad y comprobar las filas finales. Los clientes y esquemas se liberarán incluso ante fallos.

| Requisito | Prueba automatizada prevista y comprobación |
| --- | --- |
| R1–R4 | Bot: crear una composición con dos parties, distintos roles y plazas, recuperar orden, nombres, cantidad y relaciones exactas; rechazar nombres blancos. |
| R5 | Bot: probar posición cero, negativa y posiciones duplicadas para las tres entidades; permitir la misma posición bajo padres distintos. |
| R6, R11 | Bot: rechazar referencias inexistentes y cruces de composición en roles, plazas e inscripciones; rechazar eliminación o alteración de claves con referencias. |
| R7 | Bot: guardar un ID Discord de 20 dígitos como cadena exacta, asociar creador e inscrito, rechazar ID duplicado e identificadores mal formados. |
| R8 | Bot: recuperar los campos y el instante exacto de un CTA; comprobar los estados del enum y rechazar un valor no admitido. |
| R9 | Bot: persistir CTA sin publicación, con canal pendiente y con mensaje; rechazar la misma identidad de mensaje, mensaje sin canal y snowflakes mal formados. |
| R10 | Bot: crear dos CTA desde una composición, recuperar su árbol ordenado y registrar ocupación independiente de la misma plaza y del mismo jugador en ambos CTA. |
| R12, R16 | Bot: cancelar el CTA conservando las inscripciones y liberar una plaza mediante eliminación de su inscripción, verificando el árbol y la ocupación final. |
| R13, R14 | Bot: rechazar segunda inscripción del mismo jugador en otra plaza; usar dos conexiones concurrentes para competir por la misma plaza con distintos jugadores y comprobar que una única inscripción persiste; repetir con el mismo jugador y plazas distintas. |
| R15 | Bot: intentar mover la inscripción a una plaza ocupada en una transacción, verificar rollback y persistencia exacta de la inscripción original; comprobar también un movimiento válido. |
| R17 | Bot: aplicar todas las migraciones a un esquema vacío, validar cliente y restricciones, repetir deploy y verificar historial sin duplicaciones. |
| R18 | Importador: aplicar únicamente la migración histórica, importar catálogo A real con fixture, capturar sus nueve tablas, desplegar la migración nueva y comprobar filas e historial completos. |
| R19 | Importador: registrar composición, CTA e inscripción en un esquema con ambas migraciones, importar revisión A y actualizar a B; comprobar cambios esperados del catálogo y todas las filas intactas de los siete modelos del gremio. |
| R20 | Bot: usar el cliente generado desde `@flaming-darkness/database` para crear y leer relaciones y verificar el enum exportado. |

Se mantendrán las pruebas existentes del catálogo, incluidas las expectativas exactas de columnas de sus nueve modelos. Para la ejecución final, seguir `docs/verification.md`: lint, tipos de bot y web, unitarias, E2E y build; iniciar únicamente `postgres-test` local para ejecutar después las dos integraciones PostgreSQL secuencialmente (bot primero, importador después), con `TEST_DATABASE_URL` explícita de la instancia descartable `flaming_darkness_test`. No usar datos de producción.

## Alternativas evaluadas

Se consideró un contador entero de plazas por rol y comprobar la suma antes de inscribirse. Bajo concurrencia exigiría coordinación de cada escritor y un recuento sincronizado. Las plazas individuales permiten que una clave única por CTA y plaza imponga el límite en la base de datos, incluso si dos clientes compiten en paralelo.

Se consideró duplicar todo el árbol de parties y roles para cada CTA. La distribución de las composiciones es fija en el MVP, de modo que la referencia a la composición y las ocupaciones independientes preservan la estructura con menos filas y sin divergencia al copiarla. Si una futura feature requiere distribuciones editables o versiones de composición, deberá especificar su ciclo de vida antes de cambiar este contrato.

Se consideró usar nombres de rol relacionados con categorías del catálogo de Albion. El catálogo describe objetos, equipamiento y habilidades; los roles son convenciones propias del gremio y requieren identidad independiente. Las referencias concretas de equipamiento se definirán en la feature de builds.
