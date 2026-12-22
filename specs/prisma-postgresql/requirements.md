# Requisitos — Infraestructura de persistencia con Prisma y PostgreSQL

## Alcance

Establecer la infraestructura de persistencia de `apps/bot` mediante Prisma y PostgreSQL. Las próximas features definirán los modelos de composición, CTA e inscripciones. En esta fase el acceso real a datos se verificará con SQL de prueba y migraciones de una fixture temporal.

## Requisitos

- **R1 — Generación reproducible.** CUANDO se prepare o compile el backend, el sistema DEBERÁ generar Prisma Client desde el esquema versionado sin requerir una conexión a PostgreSQL.
- **R2 — Integración con NestJS.** El sistema DEBERÁ exponer una instancia compartida de Prisma Client mediante un proveedor inyectable de NestJS compatible con el código TypeScript ESM compilado.
- **R3 — Configuración.** El sistema DEBERÁ obtener la URL de PostgreSQL de la variable privada `DATABASE_URL` del backend.
- **R4 — Configuración inválida.** SI `DATABASE_URL` está ausente, vacía o tiene un formato incompatible con una URL de PostgreSQL, ENTONCES el sistema DEBERÁ rechazar el inicio del backend con un diagnóstico de configuración sin datos sensibles.
- **R5 — Conexión.** CUANDO el backend se inicialice con una configuración válida y un servidor PostgreSQL accesible, el sistema DEBERÁ establecer una conexión capaz de ejecutar una consulta SQL mediante Prisma Client.
- **R6 — Error de conexión.** SI PostgreSQL no está accesible durante la inicialización, ENTONCES el sistema DEBERÁ cancelar el inicio con un diagnóstico de conexión sin datos sensibles.
- **R7 — Cierre.** CUANDO se cierre la aplicación NestJS, el sistema DEBERÁ liberar los recursos de conexión de Prisma Client.
- **R8 — Esquema y migraciones.** El sistema DEBERÁ disponer de un esquema PostgreSQL versionado sin modelos de dominio y de una ubicación versionable para sus migraciones.
- **R9 — Desarrollo.** El sistema DEBERÁ proporcionar un comando pnpm para generar y aplicar migraciones de desarrollo desde el esquema Prisma.
- **R10 — Despliegue.** CUANDO se ejecute el comando de despliegue de migraciones contra una base PostgreSQL preparada, el sistema DEBERÁ aplicar las migraciones versionadas pendientes sin reaplicar las ya registradas.
- **R11 — Verificación ordinaria.** CUANDO se ejecuten las pruebas unitarias o E2E ordinarias del monorepo, el sistema DEBERÁ aislar la persistencia de cualquier servidor PostgreSQL real.
- **R12 — Destino de pruebas.** SI se solicita la suite de integración real sin una `TEST_DATABASE_URL` válida para una base dedicada de pruebas, ENTONCES el sistema DEBERÁ rechazar su ejecución antes de realizar conexiones o migraciones.
- **R13 — Configuración de ejemplo.** El sistema DEBERÁ proporcionar un ejemplo documentado de las variables de persistencia sin credenciales reales versionadas.

## Correspondencia con los criterios del backlog

| Criterio | Requisitos |
| --- | --- |
| Prisma Client integrado con NestJS, ESM y monorepo | R1, R2, R5, R6, R7 |
| `DATABASE_URL` y ejemplo seguro | R3, R4, R13 |
| Generación y migraciones reproducibles | R1, R8, R9, R10 |
| Aislamiento y pruebas automatizadas de acceso a datos | R5, R6, R7, R11, R12 |
| Infraestructura extensible a composición, CTA e inscripciones | R2, R8 |

## Criterio de aceptación

Todos los requisitos tendrán pruebas automatizadas trazables según `design.md`. Además de lint, tipos, tests unitarios y E2E ordinarios y build de ambas aplicaciones, se ejecutará la suite independiente de integración contra una base PostgreSQL de pruebas dedicada conforme a `docs/verification.md`.
