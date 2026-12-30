# Requisitos — Imagen Docker del backend y bot de Discord

## Contexto

El backend NestJS y sus módulos de Discord se desplegarán juntos como una imagen Docker. El estado actual de `apps/bot` incluye la API HTTP, las dependencias de Discord y la conexión PostgreSQL mediante Prisma. La integración activa de Discord se especificará en `discord-bot-foundation`. PostgreSQL se aloja en un servicio externo y el frontend se desplegará independientemente en Vercel.

## Requisitos

### Construcción y alcance

- **R1.** El sistema DEBERÁ construir la imagen Linux del backend desde la raíz del monorepo utilizando una versión fija de Node.js compatible con el proyecto, la versión de pnpm declarada en `packageManager` y el lockfile en modo congelado.
- **R2.** El sistema DEBERÁ incorporar a la imagen ejecutable el código compilado de `apps/bot`, las dependencias de producción de su grafo de trabajo y el cliente Prisma generado y compilado de `@flaming-darkness/database` y la CLI con su configuración, esquema y migraciones versionadas.
- **R3.** El sistema DEBERÁ excluir de la imagen ejecutable el frontend, los importadores, los servicios de datos y las herramientas exclusivamente de compilación y prueba ajenas al grafo de ejecución y migración.
- **R4.** El sistema DEBERÁ construir la imagen sin requerir credenciales de servicios ni una conexión a PostgreSQL.
- **R5.** El sistema DEBERÁ excluir del contexto de construcción los archivos locales de entorno, credenciales y artefactos generados en el host.

### Arranque y configuración

- **R6.** El sistema DEBERÁ ejecutar el backend compilado como proceso principal del contenedor con un usuario sin privilegios de root.
- **R7.** El sistema DEBERÁ obtener la configuración privada del backend exclusivamente de las variables de entorno suministradas al contenedor en tiempo de ejecución.
- **R8.** CUANDO se inicie el contenedor contra PostgreSQL disponible con una URL válida y sus migraciones desplegadas correctamente, el sistema DEBERÁ responder a la API HTTP en el puerto interno configurado mediante `PORT` o en el puerto 3000 por defecto.
- **R9.** SI `DATABASE_URL` está ausente, es inválida o PostgreSQL no acepta la conexión, ENTONCES el sistema DEBERÁ finalizar el arranque con un código de error.
- **R10.** CUANDO el contenedor ejecute su comprobación de salud, el sistema DEBERÁ indicar éxito exclusivamente cuando el endpoint HTTP responda satisfactoriamente dentro del tiempo límite.

### Persistencia y despliegue

- **R11.** CUANDO se inicie el contenedor en modo servidor, el sistema DEBERÁ ejecutar el despliegue de las migraciones versionadas del catálogo de Albion y del gremio mediante `prisma migrate deploy`, incluso sobre una base previamente migrada.
- **R12.** CUANDO se ejecute el contenedor del backend contra PostgreSQL externo migrado, el sistema DEBERÁ permitir consultas a los modelos del catálogo de Albion y del gremio mediante el cliente Prisma incluido.
- **R13.** CUANDO se inicie el backend, el sistema NO DEBERÁ ejecutar automáticamente los importadores de datos ni de assets.
- **R14.** El sistema DEBERÁ proporcionar comandos documentados y reproducibles para construir el backend, iniciar el contenedor con migración automática, ejecutar las migraciones manualmente cuando proceda, ejecutar los importadores por separado y comprobar su funcionamiento.
- **R15.** El sistema DEBERÁ conservar la ejecución independiente de las verificaciones ordinarias del monorepo sin depender del daemon Docker.
- **R16.** MIENTRAS el despliegue de migraciones de un arranque esté pendiente, el sistema NO DEBERÁ iniciar el servidor NestJS.
- **R17.** SI el despliegue de migraciones falla durante el arranque, ENTONCES el sistema DEBERÁ finalizar el contenedor con un código de error sin iniciar el servidor NestJS.
- **R18.** CUANDO se reinicie el contenedor contra una base previamente migrada por la misma revisión, el sistema DEBERÁ conservar íntegros sus datos y el historial de migraciones completadas.
- **R19.** SI varias instancias de la misma revisión intentan aplicar sus migraciones concurrentemente contra una base PostgreSQL externa compartida, ENTONCES el sistema DEBERÁ garantizar un único registro exitoso por migración.

## Alcance

Se entrega una imagen ejecutable específica de `apps/bot`, la aplicación automática de migraciones antes de cada arranque del servidor y las comprobaciones automatizadas de la imagen con una base PostgreSQL descartable real. El comportamiento HTTP y el ciclo de vida de Prisma existentes sirven para verificar el arranque. La publicación a un registro, la selección de plataforma cloud, TLS público, el frontend en Vercel, la participación real en Discord y los cambios de esquema o importadores corresponden a su configuración o a sus features respectivas.

## Cobertura del backlog

| Criterio de aceptación de backend-docker | Requisitos |
| --- | --- |
| Construcción reproducible, código compilado y cliente Prisma generado | R1, R2, R4, R6 |
| Variables y secretos de ejecución sin archivos de entorno en la imagen | R4, R5, R7, R9 |
| API y PostgreSQL externo, migraciones automáticas antes del servidor e importaciones explícitas | R8–R13, R16–R19 |
| Comandos documentados y verificados, pruebas del backend preservadas | R14, R15 |
| Imagen exclusiva del backend y despliegues separados | R3, R13 |
