# Requisitos — Modelo de datos del gremio y migraciones del MVP

## Contexto

El gremio Flamming Darkness reutiliza composiciones de combate con varias parties. Los CTA (Call to Arms) se crean a partir de ellas y los miembros se inscriben en sus plazas. Esta feature prepara el modelo relacional y sus garantías de persistencia antes de implementar los servicios de composición, autenticación e interacciones de Discord.

## Requisitos funcionales y de integridad

### Composiciones, parties, roles y plazas

- **R1.** El sistema DEBERÁ persistir composiciones reutilizables con identificador estable y nombre no vacío.
- **R2.** El sistema DEBERÁ representar una o varias parties por composición mediante entidades con nombre personalizado y posición de presentación.
- **R3.** El sistema DEBERÁ representar los roles de combate de cada party mediante entidades con nombre y posición de presentación.
- **R4.** El sistema DEBERÁ representar la capacidad fija de cada rol mediante plazas individuales persistentes.
- **R5.** SI se intenta persistir una posición no positiva o duplicada entre parties de una composición, roles de una party o plazas de un rol, ENTONCES el sistema DEBERÁ rechazar la escritura.
- **R6.** SI se intenta vincular una party, un rol o una plaza a una composición distinta de la que contiene su entidad superior, ENTONCES el sistema DEBERÁ rechazar la escritura.

### Identidad y CTA

- **R7.** El sistema DEBERÁ identificar a los organizadores y jugadores por su identificador de usuario de Discord, conservado como texto único sin pérdida de precisión.
- **R8.** El sistema DEBERÁ persistir cada CTA con identificador independiente, nombre, fecha y hora, estado, organizador y composición de origen.
- **R9.** El sistema DEBERÁ representar la publicación Discord de un CTA mediante identificadores opcionales de canal y mensaje, con unicidad del mensaje cuando exista.
- **R10.** El sistema DEBERÁ recuperar la distribución de parties, roles y plazas de un CTA desde su composición de origen, con ocupación independiente de otros CTA que reutilicen esa composición.
- **R11.** SI una escritura intenta asociar un CTA, una inscripción o una entidad de composición con una referencia inexistente o incoherente, ENTONCES el sistema DEBERÁ rechazarla.
- **R12.** CUANDO se actualice el estado de un CTA a cancelado, el sistema DEBERÁ conservar sus inscripciones existentes.

### Inscripciones y concurrencia

- **R13.** SI un jugador intenta ocupar más de una plaza del mismo CTA, ENTONCES el sistema DEBERÁ rechazar la segunda inscripción.
- **R14.** SI una o varias escrituras concurrentes intentan ocupar la misma plaza de un CTA, ENTONCES el sistema DEBERÁ garantizar como máximo una inscripción persistida para esa plaza.
- **R15.** SI una transacción de cambio de plaza falla por una restricción de integridad, ENTONCES el sistema DEBERÁ conservar la inscripción previa.
- **R16.** CUANDO se elimine una inscripción, el sistema DEBERÁ dejar su plaza disponible sin eliminar la plaza definida en la composición.

### Migraciones y separación del catálogo de Albion

- **R17.** CUANDO se apliquen las migraciones versionadas a un esquema PostgreSQL vacío, el sistema DEBERÁ crear el catálogo y el modelo del gremio con sus restricciones de integridad.
- **R18.** CUANDO se aplique la migración del gremio sobre un esquema que ya contiene el catálogo importado, el sistema DEBERÁ conservar los datos existentes del catálogo.
- **R19.** CUANDO el importador actualice la revisión del catálogo de Albion, el sistema DEBERÁ conservar íntegros los datos propios del gremio.
- **R20.** El sistema DEBERÁ exponer los modelos del gremio mediante el cliente Prisma generado del paquete `@flaming-darkness/database`.

## Alcance

Se entregan el esquema Prisma, la migración PostgreSQL, las restricciones, la documentación del contrato de persistencia y pruebas automatizadas sobre PostgreSQL real. El diseño fija el contrato transaccional de las operaciones posteriores. Los roles del MVP son etiquetas funcionales del gremio, por lo que la estructura del CTA no requiere equipamiento, habilidades ni precios de Albion.

Los servicios NestJS, las reglas de permisos y pertenencia Discord, la creación y publicación de CTA, las acciones de inscripción, los formularios y las builds se desarrollarán en sus features respectivas. La API de gestión de composiciones aplicará la creación indivisible del árbol y la inmutabilidad de su distribución una vez creada.

## Cobertura del backlog

| Criterio de aceptación de guild-domain-schema | Requisitos |
| --- | --- |
| Composiciones reutilizables, parties ordenadas, roles y plazas fijas | R1–R6, R10 |
| Identidades Discord, estado y distribución del CTA | R7–R12, R20 |
| Integridad de referencias, unicidad y capacidad concurrente | R5–R6, R11, R13–R16 |
| Referencias a Albion y separación de datos propios | R19 y decisión de alcance descrita en design.md |
| Migraciones en base vacía y con catálogo previo importado | R17–R18 |
| Pruebas PostgreSQL de relaciones, restricciones y migraciones | R1–R20, según la matriz de pruebas en design.md |
