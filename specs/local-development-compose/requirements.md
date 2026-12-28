# Requisitos — Entorno de desarrollo local con Docker Compose

## Alcance

Infraestructura local reproducible para desarrollar el backend y los importadores del monorepo. Incluye PostgreSQL 17 de desarrollo, PostgreSQL 17 descartable de integración, RustFS compatible con S3 y rclone como cliente efímero. S3 es el protocolo de almacenamiento, no una elección de proveedor: no se necesitan servicios, cuenta ni credenciales de AWS, ni credenciales de Discord. No modifica los modelos Prisma, el backend, los importadores, los flujos de producción ni el despliegue futuro.

## Requisitos

### R1 — Servicios de desarrollo

CUANDO el operador ejecute `docker compose up -d` desde la raíz del proyecto, el sistema DEBERÁ iniciar los servicios PostgreSQL 17 de desarrollo y RustFS.

### R2 — Versiones de imágenes

El sistema DEBERÁ utilizar referencias con versiones explícitas para todas las imágenes de Compose.

### R3 — Exposición local

El sistema DEBERÁ publicar todos los puertos de los servicios exclusivamente en `127.0.0.1`.

### R4 — Persistencia de desarrollo

El sistema DEBERÁ almacenar los datos de PostgreSQL de desarrollo y los objetos de RustFS en volúmenes nombrados independientes.

### R5 — PostgreSQL de pruebas optativo

CUANDO el operador inicie explícitamente el servicio PostgreSQL de pruebas mediante el perfil `test`, el sistema DEBERÁ proporcionar una instancia independiente en `127.0.0.1:55432` con la base `flaming_darkness_test` y las credenciales ficticias del contrato `TEST_DATABASE_URL` existente.

### R6 — PostgreSQL de pruebas descartable

MIENTRAS el servicio PostgreSQL de pruebas esté habilitado, el sistema DEBERÁ mantener su almacenamiento temporal separado de los volúmenes de desarrollo.

### R7 — Configuración de credenciales locales

El sistema DEBERÁ exponer variables de configuración específicas de desarrollo para las credenciales de PostgreSQL y RustFS mediante un ejemplo versionado que contenga exclusivamente valores ficticios locales.

### R8 — Acceso S3 local

MIENTRAS RustFS esté iniciado, el sistema DEBERÁ ofrecer su API S3 en `http://127.0.0.1:9000`.

### R9 — Consola S3 local

MIENTRAS RustFS esté iniciado, el sistema DEBERÁ ofrecer su consola web en `http://127.0.0.1:9001`.

### R10 — Cliente reproducible

CUANDO el operador invoque explícitamente el cliente S3 de Compose, el sistema DEBERÁ ejecutar rclone con configuración exclusiva del endpoint RustFS local y las credenciales locales de desarrollo.

### R11 — Operaciones S3 reales

CUANDO el operador ejecute la verificación real de S3, el sistema DEBERÁ confirmar el ciclo de creación de un bucket aislado, escritura, lectura íntegra y eliminación del objeto de prueba.

### R12 — Comprobación de PostgreSQL

CUANDO el operador ejecute la verificación real de PostgreSQL, el sistema DEBERÁ confirmar el acceso autenticado a las instancias de desarrollo y de pruebas configuradas.

### R13 — Verificación de configuración

CUANDO el operador ejecute la comprobación específica de configuración, el sistema DEBERÁ validar y comprobar el contrato de Compose sin contactar al daemon de Docker.

### R14 — Aislamiento de las suites ordinarias

El sistema NO DEBERÁ exigir Docker, servicios locales iniciados ni credenciales reales para ejecutar lint, comprobación de tipos, pruebas unitarias, E2E ordinarias y build.

### R15 — Instrucciones reproducibles

El sistema DEBERÁ documentar en `AGENTS.md` y en los README y guías pertinentes el inicio, la comprobación, el acceso, la creación de un bucket local, el uso de las suites de integración, la detención y la limpieza deliberada de volúmenes.

## Criterios de aceptación del backlog

| Criterio | Requisitos |
| --- | --- |
| Compose raíz, versiones, persistencia y loopback | R1, R2, R3, R4 |
| PostgreSQL independiente, optativo y descartable | R5, R6 |
| Credenciales, conexiones, consola y cliente S3 | R7, R8, R9, R10, R11, R12 |
| Instrucciones del entorno y del ciclo de vida | R15 |
| Verificación automática y aislamiento de suites | R11, R12, R13, R14 |
