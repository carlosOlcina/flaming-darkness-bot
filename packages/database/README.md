# database

Paquete ESM de persistencia PostgreSQL con Prisma. El esquema y las migraciones pertenecen a este paquete. Exporta PrismaClient, Prisma, requireDatabaseUrl y createPrismaAdapter. NestJS conserva la gestión de su conexión.

La configuración CLI toma DATABASE_URL del entorno del proceso o de apps/bot/.env, con prioridad para el entorno. La instalación y la generación del cliente no necesitan PostgreSQL.

- `pnpm --filter @flaming-darkness/database build`
- `pnpm --filter @flaming-darkness/database prisma:validate`
- `pnpm --filter @flaming-darkness/database prisma:migrate:dev --name migration_name`
- `pnpm --filter @flaming-darkness/database prisma:migrate:deploy`
- `pnpm --filter @flaming-darkness/database prisma:migrate:status`

El bot conserva sus comandos equivalentes. La verificación con una base local descartable se documenta en apps/bot/README.md.

## Catálogo de Albion

La migración `20261223000000_albion_catalog` crea nueve modelos:

| Modelo | Función |
|---|---|
| `AlbionCatalogRelease` | Procedencia de cada archivo de una revisión: origen, revisión, ruta y SHA-256. |
| `AlbionCategory` | Categorías con código de ruta completa, padre opcional y orden. |
| `EquipmentSlot` | Ranuras con código de Albion. |
| `AlbionItem` | Objeto o variante, identificado por `uniqueName`, categoría y ranura opcionales, tier, encantamiento y disponibilidad. |
| `AlbionCategoryTranslation`, `AlbionItemTranslation`, `AlbionSkillTranslation` | Nombres localizados, con una fila única por entidad y código de idioma. |
| `AlbionSkill` | Habilidad identificada por su `uniqueName`, disponibilidad y revisión observada. |
| `AlbionItemSkill` | Relación entre objeto y habilidad con grupo de selección y orden opcional. |

Se usan los identificadores completos de Albion, incluyendo variantes de encantamiento. La categoría se identifica mediante la ruta porque hay códigos repetidos bajo distintos padres. Los índices admiten consultas por categoría, ranura, tier, encantamiento e idioma y nombre. Los vínculos con categorías, ranuras y revisiones son restrictivos. La migración SQL también valida la huella SHA-256, evita categorías que son su propio padre y rechaza valores negativos de nivel o encantamiento (tier cero también se rechaza).

El [diseño del catálogo](../../specs/albion-game-data-schema/design.md) documenta la revisión de origen `d277a5cf8a76535f1dccadbf35b36350ae2665aa` y las huellas SHA-256 de los cuatro archivos examinados, además del mapeo de campos. La procedencia se registra por archivo. `lastSeenReleaseId` señala para los objetos el archivo de identificación formateado y para las habilidades la definición de habilidades. Las demás entradas de procedencia comparten la misma fuente y revisión. En una actualización, se mantienen los IDs existentes y los elementos ausentes conservan su última revisión observada y se marcan con `isAvailable = false`. La lógica de carga se ejecuta con el [importador independiente](../../tools/game-data-importer/README.md).

Para aplicar la migración versionada desde una base vacía, configura `DATABASE_URL` con un PostgreSQL de desarrollo y ejecuta:

```bash
pnpm --filter @flaming-darkness/database prisma:migrate:deploy
pnpm --filter @flaming-darkness/database prisma:migrate:status
pnpm --filter @flaming-darkness/database prisma:generate
```

La suite de integración del bot aplica las migraciones a un esquema PostgreSQL inicialmente vacío, comprueba los datos y las restricciones y elimina su esquema de prueba al terminar. Consulta la sección de integración del [README del bot](../../apps/bot/README.md).

La suite PostgreSQL del importador usa la misma validación de TEST_DATABASE_URL, migraciones y esquemas descartables. Consulta su README para ejecutar la carga inicial, actualizar y probar la persistencia.

El importador limita las habilidades vigentes a las vinculadas explícitamente a objetos equipables con ranura de origen. Al perder el último vínculo válido, una habilidad previamente importada conserva su identidad y procedencia y queda indisponible. Se importan objetos del catálogo formateado con ranura efectiva y traducciones EN-US/ES-ES de las entidades seleccionadas. La pérdida de ranura retira un objeto conservando su identidad.

## Dominio del gremio

La migración aditiva `20261230000000_guild_domain` crea siete modelos propios del gremio y el enum exportado `CtaStatus`.

| Modelo | Función |
|---|---|
| `DiscordUser` | Identidad global de Discord conservada como texto decimal. |
| `Composition` | Plantilla reutilizable, con parties ordenadas. |
| `CompositionParty` | Party con nombre personalizado y posición. |
| `CompositionRole` | Etiqueta de combate contextual de una party. |
| `CompositionSlot` | Plaza individual de un rol; el número de plazas determina su capacidad. |
| `Cta` | Evento con composición, organizador, fecha absoluta, estado y publicación Discord opcional. |
| `CtaSignup` | Ocupación por jugador y plaza en un CTA. |

Las composiciones del MVP se crearán con todo su árbol en una transacción y su distribución quedará fija. Los CTA que reutilizan una composición mantienen ocupaciones independientes. Las claves compuestas impiden cruzar composiciones, la clave primaria de inscripción `(ctaId, playerDiscordId)` impide duplicar un jugador y la clave única `(ctaId, slotId)` impide ocupar dos veces una plaza. Las relaciones son restrictivas para preservar referencias. El SQL rechaza nombres blancos, posiciones no positivas, snowflakes mal formados y mensajes sin canal. Los roles del gremio son etiquetas propias; las referencias al equipamiento y habilidades del catálogo se concretarán con las builds.

Los servicios futuros adquirirán un bloqueo `SELECT FOR UPDATE` parametrizado sobre la fila del CTA en una transacción antes de inscribir, cambiar plaza o cancelar el evento. Comprobarán el estado `OPEN` para inscripciones y cambios. Un cambio modificará `slotId` de la inscripción existente, de manera que un conflicto revierte la transacción y conserva la plaza previa. Cancelar un CTA cambia su estado a `CANCELLED` y conserva sus inscritos. La cancelación de una inscripción elimina únicamente su fila. La aplicación resolverá los permisos y traducirá los conflictos de persistencia.

Para desplegar el modelo del gremio se utilizan los comandos `prisma:migrate:deploy`, `prisma:migrate:status` y `prisma:generate` descritos arriba. El despliegue conserva la migración histórica y los datos del catálogo. La verificación utiliza la instancia PostgreSQL descartable del [README raíz](../../README.md) y ejecuta secuencialmente `pnpm --filter bot test:integration` y `pnpm --filter @flaming-darkness/game-data-importer test:integration` con `TEST_DATABASE_URL` explícita. Las pruebas comprueban las restricciones, la contención entre conexiones y la conservación del catálogo y los datos del gremio en las actualizaciones.
