# Requisitos — API de composiciones, parties y roles de combate

## Alcance

Esta feature proporciona la API HTTP para las plantillas reutilizables de CTA del gremio, sobre los modelos de `guild-domain-schema` y la autorización de `discord-oauth-access-control`. Los roles de combate son etiquetas de la composición. La capacidad de cada rol corresponde a plazas individuales. Se incluye la creación por administradores y miembros con permiso individual, el cambio de nombre por administradores y el borrado lógico de plantillas sin CTA presentes o futuros. Las composiciones eliminadas conservan sus CTA pasados e inscripciones. Cualquier miembro del gremio podrá crear CTA utilizando una composición disponible en la feature de creación de CTA. La gestión visual, creación de CTA, ocupación de plazas y builds pertenecen a features posteriores.

## Requisitos EARS

### Autorización

- **R1.** SI una petición de lectura o una escritura con origen web válido carece de una sesión de aplicación válida, ENTONCES el sistema DEBERÁ responder HTTP 401.
- **R2.** SI una petición supera la comprobación de origen aplicable y la sesión pertenece a un usuario externo al servidor del gremio configurado, ENTONCES el sistema DEBERÁ denegar la petición con HTTP 403.
- **R3.** SI un miembro autenticado sin el rol Maestro de gremio solicita la modificación o eliminación de una composición con origen web válido, ENTONCES el sistema DEBERÁ denegar la operación con HTTP 403.
- **R4.** SI una petición de creación, modificación o eliminación carece del origen web exacto configurado, ENTONCES el sistema DEBERÁ denegar la petición con HTTP 403.
- **R5.** El sistema DEBERÁ aplicar las cabeceras de protección de caché y referencia de la autenticación a las respuestas de las rutas de composiciones.

### Creación y validación

- **R6.** CUANDO un administrador o un miembro con permiso individual de creación solicita crear una composición válida, el sistema DEBERÁ devolver HTTP 201 con la composición completa persistida.
- **R7.** El sistema DEBERÁ asignar posiciones consecutivas empezando en 1 a las parties, roles y plazas según su orden de creación dentro de cada padre.
- **R8.** CUANDO el creador autorizado omite el nombre de una party en la creación, el sistema DEBERÁ guardar el nombre `Party N`, con N igual a su posición.
- **R9.** CUANDO el creador autorizado proporciona un nombre válido para una party, el sistema DEBERÁ guardar ese nombre personalizado.
- **R10.** El sistema DEBERÁ persistir una plaza individual por cada unidad de capacidad solicitada para un rol.
- **R11.** SI una solicitud de creación no contiene al menos una party con al menos un rol por party, ENTONCES el sistema DEBERÁ rechazarla con HTTP 400.
- **R12.** SI la capacidad de algún rol no es un entero positivo, ENTONCES el sistema DEBERÁ rechazar la solicitud de creación con HTTP 400.
- **R13.** SI el nombre de la composición, de una party proporcionada o de un rol no es una cadena de entre 1 y 100 caracteres después de eliminar espacios en los extremos, ENTONCES el sistema DEBERÁ rechazar la solicitud de escritura con HTTP 400.
- **R14.** SI la capacidad de un rol supera el máximo entero positivo de PostgreSQL Int (2 147 483 647), ENTONCES el sistema DEBERÁ rechazar la solicitud de creación con HTTP 400.
- **R15.** SI una solicitud de escritura con datos contiene campos desconocidos o tipos distintos de los admitidos por el contrato, ENTONCES el sistema DEBERÁ rechazarla con HTTP 400.
- **R16.** CUANDO una creación válida contiene nombres repetidos en composiciones, parties o roles, el sistema DEBERÁ aceptar esos nombres.
- **R17.** SI una operación de persistencia del árbol de una composición nueva falla antes de confirmar la escritura, ENTONCES el sistema DEBERÁ revertir la creación completa.

### Consulta y gestión

- **R18.** CUANDO un miembro autenticado del gremio solicita el listado de composiciones, el sistema DEBERÁ devolver HTTP 200 con las composiciones disponibles ordenadas por fecha de creación descendente y, en igualdad de fecha, ID ascendente.
- **R19.** CUANDO un miembro autenticado del gremio consulta una composición disponible por su ID, el sistema DEBERÁ devolver HTTP 200 con su árbol completo ordenado por posición en cada nivel.
- **R20.** CUANDO un administrador solicita cambiar el nombre de una composición disponible mediante un nombre válido, el sistema DEBERÁ devolver HTTP 200 con la composición actualizada.
- **R21.** MIENTRAS exista una composición, el sistema NO DEBERÁ permitir modificaciones de su jerarquía de parties, roles y plazas mediante la API de gestión.
- **R22.** CUANDO un administrador solicita eliminar una composición disponible sin CTA cuya fecha programada sea igual o posterior al instante efectivo de borrado, el sistema DEBERÁ registrar su borrado lógico atómicamente con respuesta HTTP 204.
- **R23.** SI una composición está referenciada por al menos un CTA cuya fecha programada sea igual o posterior al instante efectivo de borrado, independientemente de su estado, ENTONCES el sistema DEBERÁ rechazar su eliminación con HTTP 409.
- **R24.** CUANDO un administrador cambia el nombre de una composición referenciada por CTA, el sistema DEBERÁ conservar íntegros los CTA y sus inscripciones.
- **R25.** SI el borrado de una composición coincide con la creación de un CTA referenciado a ella, ENTONCES el sistema DEBERÁ preservar la integridad referencial en PostgreSQL.
- **R26.** SI se solicita consultar, modificar o eliminar una composición con un ID de formato UUID inválido, ENTONCES el sistema DEBERÁ responder HTTP 400.
- **R27.** SI se solicita consultar, modificar o eliminar una composición identificada por un UUID válido inexistente o correspondiente a una composición eliminada, ENTONCES el sistema DEBERÁ responder HTTP 404.
- **R28.** SI la persistencia de composiciones falla inesperadamente, ENTONCES el sistema DEBERÁ responder HTTP 503 mediante un error de dominio sin detalles internos de PostgreSQL.

### Permiso individual de creación

- **R29.** SI un miembro autenticado sin el rol Maestro de gremio ni el permiso individual `composition.create` solicita crear una composición con origen web válido, ENTONCES el sistema DEBERÁ responder HTTP 403.
- **R30.** CUANDO un administrador guarda una política de permisos válida con revisión vigente que asigna `composition.create` a un usuario individual del gremio, el sistema DEBERÁ persistir esa concesión.
- **R31.** CUANDO un administrador guarda una política de permisos válida con revisión vigente que omite una concesión individual de la nueva lista completa, el sistema DEBERÁ revocar esa concesión.
- **R32.** SI un miembro sin rol Maestro de gremio consulta o modifica la política de permisos, ENTONCES el sistema DEBERÁ responder HTTP 403.
- **R33.** SI una política contiene IDs de usuario inválidos o duplicados, nuevas concesiones a usuarios externos al gremio o permisos distintos de los admitidos, ENTONCES el sistema DEBERÁ rechazar toda la actualización con HTTP 400.
- **R34.** SI una actualización de permisos individuales presenta una revisión obsoleta, ENTONCES el sistema DEBERÁ rechazar toda la actualización con HTTP 409.
- **R35.** CUANDO se lee una política histórica sin el campo `userGrants`, el sistema DEBERÁ interpretarla como una política sin concesiones individuales.
- **R36.** CUANDO se actualiza una política mediante una petición compatible que omite `userGrants`, el sistema DEBERÁ conservar las concesiones individuales actuales.
- **R37.** CUANDO un miembro autenticado consulta su sesión en `GET /api/auth/me`, el sistema DEBERÁ devolver sus permisos efectivos de aplicación.
- **R38.** CUANDO una solicitud de creación se autoriza después de confirmarse una concesión o revocación individual, el sistema DEBERÁ aplicar la política persistida vigente sin exigir una nueva sesión.
- **R39.** El sistema DEBERÁ rechazar la concesión del permiso `composition.create` mediante un rol Discord granular.

### Historial y disponibilidad de composiciones

- **R40.** CUANDO se elimina lógicamente una composición con CTA cuya fecha programada es anterior al instante efectivo de borrado, el sistema DEBERÁ preservar su árbol, sus CTA e inscripciones asociados.
- **R41.** MIENTRAS una composición esté eliminada, el sistema NO DEBERÁ mostrarla al listar composiciones disponibles.
- **R42.** SI se intenta crear un CTA que referencia una composición eliminada, ENTONCES el sistema DEBERÁ rechazar la nueva referencia mediante PostgreSQL.
- **R43.** SI se intenta cambiar la composición o la fecha programada de un CTA de forma que se reutilice una composición eliminada, ENTONCES el sistema DEBERÁ rechazar esa actualización mediante PostgreSQL.
- **R44.** CUANDO se aplica la migración de borrado lógico a datos existentes, el sistema DEBERÁ mantener todas las composiciones previas disponibles con sus relaciones intactas.
- **R45.** CUANDO un administrador consulta la política de permisos, el sistema DEBERÁ devolver las concesiones individuales y el permiso configurable `composition.create` con su ámbito de usuario.
- **R46.** SI la política de permisos no está disponible al comprobar el permiso individual de creación, ENTONCES el sistema DEBERÁ responder HTTP 503.

## Correspondencia con el backlog

| Criterio de aceptación | Requisitos |
| --- | --- |
| Crear, listar, consultar y gestionar los campos modificables | R6, R18–R20, R22, R26–R28, R29–R39, R45–R46 |
| Parties ordenadas y nombres por defecto o personalizados | R7–R9 |
| Roles y plazas fijos desde la creación | R10, R21 |
| Persistencia completa sobre el esquema del gremio | R6–R10, R17–R19, R22, R40–R44 |
| Creación por administradores y miembros con permiso; edición y eliminación por administradores; consulta por miembros | R1–R5, R18–R20, R29–R39, R45–R46 |
| Validación y tratamiento de composiciones utilizadas | R11–R16, R21–R28, R40–R44 |
