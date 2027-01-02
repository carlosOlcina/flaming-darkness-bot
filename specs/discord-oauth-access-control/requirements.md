# Autenticación Discord OAuth2 y permisos del gremio — Requisitos

## Alcance

Autenticación HTTP de todos los miembros del servidor configurado, sesiones propias de la aplicación y autorización del rol Maestro de gremio. El backend proporciona una configuración persistente de permisos y contratos para el futuro dashboard. La interfaz React de gestión de permisos se abordará al construir el dashboard. Los permisos granulares de los otros roles quedan pendientes de la definición del gremio.

## Requisitos funcionales y de seguridad

- **R1.** El sistema DEBERÁ validar al arrancar un identificador de rol administrador obligatorio mediante `DISCORD_ADMIN_ROLE_ID` en ambos modos.
- **R2.** SI la configuración de autenticación real es inválida, ENTONCES el sistema NO DEBERÁ iniciar la API HTTP.
- **R3.** CUANDO se inicie la autenticación real, el sistema DEBERÁ redirigir a Discord mediante Authorization Code y PKCE S256 solicitando exclusivamente el alcance `identify`.
- **R4.** SI el retorno OAuth presenta un estado ausente, caducado, reutilizado, incorrecto o asociado a otro navegador, ENTONCES el sistema DEBERÁ rechazar el retorno antes de intercambiar el código.
- **R5.** CUANDO se reciba un código OAuth válido vinculado a su transacción, el sistema DEBERÁ obtener la identidad Discord mediante intercambio confidencial en el backend.
- **R6.** CUANDO la identidad verificada pertenezca al servidor configurado, el sistema DEBERÁ establecer una sesión de aplicación independientemente de los roles del miembro.
- **R7.** SI la identidad verificada no pertenece al servidor configurado, ENTONCES el sistema DEBERÁ rechazar el inicio de sesión.
- **R8.** SI Discord deniega la autorización, devuelve datos inválidos o no permite verificar la identidad o pertenencia, ENTONCES el sistema DEBERÁ devolver un error seguro y distinguible.
- **R9.** CUANDO se establezca o se renueve una sesión, el sistema DEBERÁ emitir un access token propio con una vigencia máxima de dos horas.
- **R10.** CUANDO se establezca una sesión, el sistema DEBERÁ emitir un refresh token propio con una vigencia máxima de un mes (30 días desde el inicio de la sesión).
- **R11.** El sistema DEBERÁ conservar únicamente huellas criptográficas de los tokens persistentes de aplicación.
- **R12.** El sistema DEBERÁ transportar los tokens de aplicación exclusivamente en cookies HTTP-only con las garantías de origen, trayectoria y cifrado definidas en el diseño.
- **R13.** CUANDO una renovación autorizada presente un refresh token vigente y no utilizado, el sistema DEBERÁ rotar ambos tokens en una operación atómica sin extender el límite absoluto de un mes.
- **R14.** SI se reutiliza un refresh token previamente consumido, ENTONCES el sistema DEBERÁ revocar la sesión asociada.
- **R15.** SI una petición protegida presenta un token inexistente, alterado, expirado o revocado, ENTONCES el sistema DEBERÁ responder HTTP 401.
- **R16.** CUANDO se consulte la identidad autenticada con una sesión vigente y una pertenencia verificada, el sistema DEBERÁ devolver los datos de identidad y autorización del miembro.
- **R17.** CUANDO se cierre la sesión mediante una petición de origen autorizado, el sistema DEBERÁ invalidar la sesión persistente asociada a los tokens presentados.
- **R18.** CUANDO se cierre la sesión mediante una petición de origen autorizado, el sistema DEBERÁ eliminar las cookies de sesión.
- **R19.** SI una petición HTTP autenticada pretende acceso o renovación desde una sesión cuyo usuario ya no pertenece al gremio, ENTONCES el sistema DEBERÁ denegar la operación y revocar esa sesión.
- **R20.** CUANDO se evalúe la autorización de un miembro, el sistema DEBERÁ calcular el privilegio global exclusivamente a partir de la presencia actual del ID `DISCORD_ADMIN_ROLE_ID` en sus roles Discord.
- **R21.** SI un miembro autenticado sin el rol Maestro de gremio solicita una operación administrativa, ENTONCES el sistema DEBERÁ responder HTTP 403.
- **R22.** SI una petición de modificación o renovación de sesión no acredita el origen web autorizado, ENTONCES el sistema DEBERÁ rechazarla como protección CSRF.
- **R23.** SI el proveedor de Discord no permite resolver de forma fiable la pertenencia o los roles, ENTONCES el sistema DEBERÁ denegar temporalmente el acceso protegido.
- **R24.** El sistema DEBERÁ proporcionar una configuración de permisos por defecto versionada en un archivo JSON, sin concesiones granulares a otros roles.
- **R25.** CUANDO un Maestro de gremio consulte la configuración de permisos, el sistema DEBERÁ devolver la política efectiva, el rol administrador inmutable, los roles Discord del gremio y las capacidades configurables registradas.
- **R26.** CUANDO un Maestro de gremio guarde una configuración válida de permisos con la revisión vigente, el sistema DEBERÁ persistirla de forma atómica en PostgreSQL.
- **R27.** SI se intenta guardar una política con campos desconocidos, roles inválidos, capacidades no registradas o una modificación del administrador global, ENTONCES el sistema DEBERÁ rechazar íntegramente la actualización.
- **R28.** SI se intenta guardar una política con una revisión obsoleta, ENTONCES el sistema DEBERÁ rechazar íntegramente la actualización por conflicto.
- **R29.** DONDE el backend ejecute el modo simulado de Discord en desarrollo o pruebas, el sistema DEBERÁ permitir reproducir perfiles de Maestro de gremio, miembro, usuario externo y errores OAuth/Discord sin credenciales ni conexiones reales.
- **R30.** SI se intenta habilitar el modo simulado fuera de desarrollo o pruebas, ENTONCES el sistema NO DEBERÁ iniciar la API HTTP.
- **R31.** El sistema DEBERÁ documentar la configuración privada del backend, las rutas públicas de OAuth y el uso de un mismo origen web mediante proxy local y reescritura Vercel.
- **R32.** El sistema DEBERÁ excluir credenciales, códigos, verificadores y tokens de los cuerpos JSON, URLs públicas de retorno final, registros y cachés compartidas.
- **R33.** El sistema DEBERÁ preservar los datos existentes del catálogo y del dominio del gremio al aplicar las migraciones de autenticación y permisos.
- **R34.** El sistema DEBERÁ mantener disponible la API de salud y la integración del bot previamente verificadas con una configuración válida.

## Correspondencia con el backlog

| Criterio | Requisitos |
| --- | --- |
| Inicio de sesión, retorno, identidad y cierre mediante tokens propios | R3–R19, R22, R32 |
| Configuración privada y despliegue web/backend | R1–R2, R12, R31–R32, R34 |
| Pertenencia y único rol administrador | R6–R8, R19–R21, R23 |
| Protección de operaciones administrativas | R15, R20–R23, R25–R28 |
| JSON por defecto y persistencia configurable desde el dashboard | R24–R28, R33 |
| Simulación segura y pruebas | R29–R30 y trazabilidad completa del diseño |
