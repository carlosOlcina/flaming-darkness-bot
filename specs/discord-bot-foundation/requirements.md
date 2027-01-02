# Requisitos — Integración base del bot con Discord y el gremio

## Alcance

La feature habilita la entrada de Discord en el mismo backend NestJS que ya ofrece HTTP. Incluye la configuración, un comando de diagnóstico para verificar el recorrido completo, una frontera de autorización por servidor y una simulación local. La autenticación OAuth2, los permisos de administradores, la persistencia de identidades y los comandos de negocio pertenecen a features posteriores.

## Requisitos funcionales (EARS)

- **R1.** CUANDO el backend arranque con configuración real válida, el sistema DEBERÁ iniciar la sesión del cliente Discord integrado mediante Necord en la misma aplicación NestJS que sirve HTTP.
- **R2.** CUANDO la aplicación NestJS real se cierre, el sistema DEBERÁ destruir la conexión del cliente Discord.
- **R3.** El sistema DEBERÁ conservar el contrato HTTP existente de `GET /`, con respuesta 200 y cuerpo `Hello World!` cuando el backend arranque correctamente.
- **R4.** El sistema DEBERÁ obtener el identificador del servidor autorizado mediante `DISCORD_GUILD_ID`.
- **R5.** El sistema DEBERÁ obtener el token del bot real mediante `DISCORD_BOT_TOKEN`.
- **R6.** SI la configuración del identificador del servidor está ausente o contiene un identificador Discord inválido, ENTONCES el sistema DEBERÁ rechazar el arranque antes de iniciar la conexión a Discord.
- **R7.** SI se solicita el modo real sin un token presente y válido sintácticamente, ENTONCES el sistema DEBERÁ rechazar el arranque antes de iniciar la conexión a Discord.
- **R8.** SI el modo de integración configurado es desconocido, ENTONCES el sistema DEBERÁ rechazar el arranque.
- **R9.** CUANDO el cliente real registre los comandos de esta aplicación, el sistema DEBERÁ registrarlos exclusivamente en el servidor autorizado.
- **R10.** CUANDO se reciba el comando de diagnóstico `/ping` desde el servidor autorizado, el sistema DEBERÁ responder con `Pong!` obtenido de un servicio de aplicación inyectado.
- **R11.** SI se recibe una interacción de aplicación manejada por el bot cuyo identificador de servidor difiere del autorizado o está ausente, ENTONCES el sistema DEBERÁ rechazarla antes de invocar el servicio de aplicación.
- **R12.** CUANDO se arranque el backend en modo simulado en desarrollo o pruebas, el sistema DEBERÁ ofrecer una interacción simulada del comando de diagnóstico que utilice el mismo flujo de autorización y servicio de aplicación que la integración real.
- **R13.** MIENTRAS el backend opere en modo simulado, el sistema NO DEBERÁ iniciar una sesión ni realizar solicitudes de red a Discord.
- **R14.** SI se solicita el modo simulado fuera de los entornos de desarrollo y pruebas, ENTONCES el sistema DEBERÁ rechazar el arranque.
- **R15.** MIENTRAS el backend opere en modo real, el sistema NO DEBERÁ exponer el endpoint de simulación.
- **R16.** SI falla la autenticación inicial del cliente real, ENTONCES el sistema DEBERÁ finalizar el arranque con error sin publicar el servidor HTTP.
- **R17.** El sistema NO DEBERÁ incluir el token del bot en mensajes de diagnóstico de configuración o arranque.
- **R18.** El sistema DEBERÁ proporcionar una plantilla y ejemplos documentados de configuración de Discord utilizables sin secretos versionados.
- **R19.** CUANDO el backend se ejecute en desarrollo desde la raíz con `pnpm dev`, el sistema DEBERÁ recibir las variables Discord del entorno en la tarea de desarrollo del bot exclusivamente.
- **R20.** SI una petición de simulación presenta datos que no cumplen su contrato, ENTONCES el sistema DEBERÁ responder HTTP 400.

## Cobertura de los criterios de aceptación

| Criterio del backlog | Requisitos |
| --- | --- |
| Arranque conjunto con configuración real | R1, R2, R3, R16 |
| Configuración por entorno, validación y ejemplos seguros | R4–R8, R17–R19 |
| Restricción a un solo servidor | R9, R10, R11 |
| Simulación local sin credenciales y deshabilitada en producción | R12–R15, R20 |
| Handlers delegados en servicios y pruebas repetibles | R10–R13, R20 |
