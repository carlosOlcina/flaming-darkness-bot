# Historical Log (Append-Only)

> Whenever a session closes, its summary is appended here.
> Never edit prior entries. Append only at the bottom.

---

## 2026-12-22 - Configuración inicial de Olcina-IA

- Instalado el entorno SDD para Codex, Antigravity, Claude Code, Gemini CLI, OpenCode y GitHub Copilot, con español como idioma de trabajo.
- Contexto del MVP, decisiones técnicas y funcionalidades futuras registrados en `feature_list.json` y `docs/architecture.md`.
- Verificación inicial correcta: lint, comprobación de tipos en ambas apps, test unitario del bot, test E2E del bot y compilación del monorepo.
- Pendiente inicial: configurar Vitest en la web. Prisma, OAuth2 con simulación local, Docker y funcionalidades del producto se desarrollarán mediante sus especificaciones SDD.

## 2026-12-22 - Backlog del MVP

- Definidas y ordenadas 11 features SDD en `feature_list.json`, todas pendientes y con criterios de aceptación en español.
- Confirmado con el usuario que cada jugador podrá cambiar a otra plaza disponible y cancelar su propia inscripción.
- Primera feature prevista: `vitest-workspace`. Las demás siguen pendientes de sus especificaciones y aprobaciones individuales.
- El validador SDD, el lint, TypeScript, los tests unitarios y E2E existentes y la compilación han pasado.

## 2026-12-22 - Infraestructura de testing con Vitest (`vitest-workspace`)

- Completada y aprobada la especificación SDD en español, con R1–R8 y T1–T7 implementadas y verificadas.
- Incorporados Vitest, jsdom y Testing Library en `apps/web`, con tres pruebas del contador React y cinco pruebas de infraestructura TypeScript ejecutadas en Node.
- Integradas las suites unitarias de ambas aplicaciones en `pnpm test`. La suite E2E del bot se ejecuta de forma independiente y se mantienen las pruebas previas. Actualizada la documentación de verificación y trazabilidad.
- Corregida la invalidación de caché de `web#test` para los seis archivos externos del monorepo que leen las pruebas de infraestructura. Se comprobó que la modificación de la documentación cambia el hash de esta tarea y que la restauración recupera el hash original.
- Verificación completa en verde, con 0 errores y avisos en lint, tipos correctos, 9 pruebas unitarias, 1 prueba E2E y build de ambas aplicaciones. Las suites se repitieron sin credenciales de Discord y sin reutilizar caché.
- Segunda revisión independiente `APPROVED`, con R1–R8, T1–T7 y checkpoints C1–C6 conformes. Informes en `progress/impl_vitest-workspace.md` y `progress/review_vitest-workspace.md`.
- El usuario aceptó explícitamente la implementación y solicitó invocar a `commiter`. Estado de la feature `done`. Cierre Git y PR delegados a `commiter`.

## 2026-12-22 - Infraestructura de persistencia con Prisma y PostgreSQL (`prisma-postgresql`)

- Completada y aprobada la especificación SDD en español. Los 13 requisitos R1–R13 y siete tareas T1–T7 están implementados y verificados.
- Incorporado Prisma 7.10.1 a `apps/bot`, con esquema PostgreSQL, generación del cliente, ciclo de migraciones y proveedor integrado con el ciclo de vida de NestJS. La configuración privada se valida mediante `DATABASE_URL` y se documentó su uso.
- Incorporadas pruebas unitarias, E2E con persistencia aislada y una suite de integración real contra un PostgreSQL 17 descartable. El esquema queda preparado para las migraciones de dominio de las siguientes features.
- Corregida la entrega exclusiva de `DATABASE_URL` al entorno `bot#dev` de Turbo tras la primera revisión `CHANGES_REQUESTED`. Se verificó el arranque real de `pnpm dev` con respuestas HTTP 200 para ambos servidores y se cerraron sus procesos.
- Verificación final en verde, con lint sin errores ni avisos, tipos correctos, 42 pruebas unitarias, 1 prueba HTTP E2E, 3 pruebas reales de PostgreSQL, compilación del monorepo e instalación reproducible desde cero. El contenedor descartable se eliminó tras la revisión.
- Segunda revisión independiente `APPROVED`, con R1–R13, T1–T7 y checkpoints C1–C6 conformes. Informes en `progress/impl_prisma-postgresql.md` y `progress/review_prisma-postgresql.md`.
- El usuario aceptó explícitamente la implementación y autorizó su cierre mediante PR. Estado de la feature `done`. Cierre Git y PR delegados a `commiter`.
- Verificación de cierre repetida por `leader`: lint, tipos de ambas aplicaciones, 42 pruebas unitarias, 1 prueba HTTP E2E y build satisfactorios. La integración PostgreSQL ya había sido verificada tras los últimos cambios de implementación.

## 2026-12-22 - Estructura modular del monorepo Turborepo (`monorepo-structure`)

- Especificación SDD aprobada en español, con 20 requisitos R1–R20 y siete tareas T1–T7 implementados y verificados.
- Integrados en pnpm y Turborepo los cuatro paquetes TypeScript ESM privados `albion-sdk`, `database`, `contracts` e `image-renderer`, con Zod y Sharp como dependencias de ejecución de los paquetes correspondientes. La consulta de precios de mercado quedó reservada para una integración futura fuera del MVP.
- Trasladada la configuración, generación, esquema, migraciones y adaptador Prisma a `packages/database`, conservando el ciclo de vida de NestJS y los wrappers Prisma del bot. Añadidas las bases de los importadores de assets en Rust y datos estáticos en TypeScript, y el directorio reservado de workflows de GitHub.
- Verificada la instalación limpia con lockfile congelado, recuperación desde la caché Turbo y ejecución de `pnpm dev` con respuestas HTTP 200 para ambas aplicaciones. Corregidos tras la primera revisión `CHANGES_REQUESTED` el reenvío de flags de generación de Prisma y los tiempos de espera de la prueba de entorno.
- Verificación final independiente satisfactoria, con lint sin errores ni avisos, tipos correctos, 60 pruebas unitarias sin caché, 1 prueba E2E, 3 pruebas reales de PostgreSQL, 2 pruebas Rust y siete builds. Se retiró el contenedor PostgreSQL descartable tras la revisión.
- Segunda revisión independiente `APPROVED`, con R1–R20, T1–T7 y checkpoints C1–C6 conformes. Informes en `progress/impl_monorepo-structure.md` y `progress/review_monorepo-structure.md`.
- El usuario aceptó explícitamente la implementación y autorizó su cierre mediante PR. Estado de la feature `done`. Cierre Git y PR delegados a `commiter`.
- Verificación general de cierre repetida por `leader` con exit 0 para lint, tipos, 60 pruebas unitarias, 1 E2E y siete builds. La integración PostgreSQL y las pruebas Rust ya habían sido verificadas tras los últimos cambios de implementación.

## 2026-12-23 - Modelo de datos estáticos de Albion y migraciones PostgreSQL (`albion-game-data-schema`)

- Spec SDD aprobada en español, con los nueve requisitos R1–R9 y seis tareas T1–T6 implementados y verificados.
- Identificada y documentada la revisión `d277a5cf8a76535f1dccadbf35b36350ae2665aa` de `ao-data/ao-bin-dumps`, con huellas SHA-256 de los cuatro archivos examinados, mapeo de identificadores, variantes, categorías, equipamiento, nombres y habilidades. Se eliminaron los dumps temporales utilizados para la inspección.
- Añadidos nueve modelos Prisma, identificadores estables de Albion, traducciones por idioma, asociaciones de habilidades, índices, procedencia por archivo y disponibilidad que permite preservar IDs retirados. Migración PostgreSQL inicial versionada y reproducible sobre una base vacía.
- Verificación independiente `APPROVED`, con trazabilidad de R1–R9 y T1–T6 completadas. Informes en `progress/impl_albion-game-data-schema.md` y `progress/review_albion-game-data-schema.md`.
- El usuario aceptó explícitamente la implementación. Verificación de cierre repetida y en verde: lint 8/8 sin errores ni avisos, tipos de ambos proyectos correctos, 60 pruebas unitarias, 1 prueba E2E, build 7/7 y 9 pruebas PostgreSQL reales. Se detuvo y retiró el contenedor descartable dedicado.
- Estado final `done`. Cierre Git y PR delegados a `commiter`.

## 2026-12-26 - Importación y actualización de datos estáticos de Albion (`albion-game-data-import`)

- Especificación SDD aprobada en español, con dos revisiones de alcance posteriormente aprobadas: habilidades vinculadas explícitamente a equipables, selección exclusiva de objetos y variantes con ranura efectiva y traducciones exactas EN-US/ES-ES. R1–R22 y T1–T9 completados.
- Incorporados el SDK de datos estáticos y la CLI TypeScript independiente con descarga fijada por SHA Git, verificación de huellas, Zod, normalización, procedencia por archivo, actualizaciones atómicas, idempotencia, bloqueo consultivo, retirada/reactivación por pérdida de ranura o último vínculo válido y conservación de referencias.
- Verificada la carga real de la revisión fijada en un esquema PostgreSQL aleatorio descartable: 8.155 objetos equipables, 1.023 habilidades vinculadas, 1.105 categorías, diez ranuras, 19.654 traducciones EN-US/ES-ES y 7.060 asociaciones. Reintento unchanged con recuentos y procedencia idénticos; esquema eliminado. No se almacenaron volcados ni se cargó una base persistente.
- Revisión independiente final APPROVED: lint sin errores ni avisos, tipos de ambas aplicaciones, 76 pruebas unitarias sin caché, 1 E2E, build de siete tareas, integración PostgreSQL bot 9/9 e importador 10/10. Contenedor descartable detenido. Informes en progress/impl_albion-game-data-import.md y progress/review_albion-game-data-import.md.
- El usuario aceptó explícitamente la implementación final y autorizó su cierre mediante commits atómicos y PR contra main. Estado done. Cierre Git y PR delegados a commiter.

## 2026-12-28 - Entorno de desarrollo local con Docker Compose (`local-development-compose`)

- Especificación SDD en español aprobada, con R1–R15 y T1–T6 completados. El usuario confirmó la elección de RustFS compatible con S3 y rclone como cliente efímero, sin servicios AWS ni credenciales de producción.
- Incorporado `compose.yaml` con PostgreSQL 17 de desarrollo persistente, PostgreSQL 17 descartable en el perfil `test`, RustFS 1.1.0 persistente y rclone 1.76.1 efímero en el perfil `tools`; imágenes fijadas, puertos limitados a loopback, credenciales ficticias y datos separados. Añadidos `dev:infra:check` y `dev:infra:smoke`, y documentados los flujos de desarrollo, integración y parada sin pérdida de volúmenes.
- Corregidos tras una primera comprobación real del usuario los healthchecks prematuros, la autenticación por loopback del contenedor PostgreSQL y la ruta de consola; se incorporaron espera acotada, consultas TCP por DNS del servicio, validación de HTML real y pruebas de regresión. No se modificaron módulos de aplicación, dependencias ni volúmenes persistentes.
- Verificación final y revisión independiente `APPROVED`: lint sin errores ni avisos, tipos de ambas aplicaciones, 76 pruebas unitarias, 1 prueba E2E, build 7/7 y configuración Compose 17/17. Las verificaciones reales se acreditan con las salidas íntegras del host aportadas por el usuario: smoke 7/7, integración PostgreSQL bot 9/9 e importador 10/10. El acceso al daemon Docker permanece restringido en el sandbox y no se atribuyen al agente las ejecuciones del host. R1–R15, T1–T6 y C1–C6 conformes.
- Informes: `progress/impl_local-development-compose.md` y `progress/review_local-development-compose.md`. El usuario aceptó definitivamente la feature el 2026-12-28. Estado `done`; cierre Git mediante commits atómicos y PR contra `main` delegado a `commiter`.
- Actualización de cierre: `commiter` notificó permisos de solo lectura en `.git` y base local pendiente de reconciliar. La implementación conserva la aceptación y las verificaciones en verde, pero el estado vuelve a `blocked` hasta completar commits y PR. Plan en `progress/pr_local-development-compose.md`.
- Cierre Git reanudado: base remota `main` confirmada en `9e5fd86` con las dos PR anteriores integradas y árbol equivalente al de la rama previa. Rama propia creada, verificaciones ordinarias y de configuración repetidas en verde, aceptación previa y evidencia del host conservadas. Estado restaurado a `done`. Registro de publicación en `progress/pr_local-development-compose.md`.

## 2026-12-29 - Procesamiento e importación de assets de Albion a S3 (`albion-asset-import`)

- Especificación SDD aprobada en español, con R1–R22 y T1–T7 completados. El usuario confirmó Albion Render como fuente, conservación de transparencia original, PNG de 128 × 128 y almacenamiento compatible con S3.
- Incorporados el exportador de catálogo consistente en JSON, el contrato de claves compartido con el SDK y la CLI Rust independiente para validar entradas, obtener y transformar iconos, calcular SHA-256, publicar de forma idempotente y recuperar fallos parciales. Se preservan las referencias de recursos retirados.
- Verificación final y revisión independiente `APPROVED`: lint sin errores ni avisos, tipos de ambas aplicaciones, 79 pruebas unitarias sin caché, E2E 1/1, build 7/7, Cargo build y 21/21 pruebas Rust, integración PostgreSQL bot 9/9 e importador 12/12. Se detuvo y retiró únicamente la instancia descartable PostgreSQL. Las pruebas utilizan imágenes sintéticas y almacenamiento simulado, sin descargar iconos reales ni modificar servicios de desarrollo.
- R1–R22, T1–T7 y checkpoints C1–C6 conformes. Informes en `progress/impl_albion-asset-import.md` y `progress/review_albion-asset-import.md`.
- El usuario aceptó explícitamente la implementación y solicitó su publicación mediante PR contra `main`. Estado `done`. Cierre Git y PR delegados a `commiter`.
- Verificación de cierre repetida por `commiter`: lint 9/9 sin avisos, tipos bot/web, 79 pruebas unitarias con caché normal de Turbo, E2E 1/1, build 7/7, Cargo build y 21/21 pruebas, PostgreSQL bot 9/9 e importador 12/12. Se detuvo y retiró solo `postgres-test`. Rama propia creada a partir de `main` confirmado y sincronizado; publicación registrada en `progress/pr_albion-asset-import.md`.


## 2026-12-30 - Modelo de datos del gremio y migraciones del MVP (`guild-domain-schema`)

- Especificación SDD en español aprobada, con R1–R20 y T1–T7 completados. El modelo utiliza composiciones reutilizables con parties, roles y plazas individuales, identidades Discord, CTA e inscripciones independientes por evento.
- Incorporados siete modelos Prisma, enum `CtaStatus` y migración PostgreSQL aditiva con DDL transaccional, claves foráneas compuestas restrictivas, unicidad de plaza e inscripción por CTA y restricciones CHECK. La migración histórica de Albion se conserva intacta y se valida la independencia de los datos del gremio durante las actualizaciones de catálogo.
- Se verificaron la persistencia, las relaciones y restricciones, la contención real entre transacciones independientes, el rollback de un cambio de plaza conflictivo, la cancelación y la migración de un catálogo importado. Se documentó el contrato de persistencia y transacciones para las features de servicios posteriores.
- Revisión independiente `APPROVED`, con R1–R20, T1–T7 y checkpoints C1–C6 conformes. Verificación final correcta: lint 9/9 sin errores ni avisos, tipos de ambas aplicaciones, 79 pruebas unitarias, E2E 1/1, build 7/7, PostgreSQL bot 17/17 e importador 14/14. Ambas integraciones fueron ejecutadas secuencialmente y la instancia descartable quedó detenida y retirada. Informes en `progress/impl_guild-domain-schema.md` y `progress/review_guild-domain-schema.md`.
- El usuario aceptó explícitamente la implementación final. Estado `done`. Cierre Git mediante commits atómicos y PR contra `main` delegado a `commiter`.

## 2026-12-30 - Imagen Docker del backend y bot de Discord (`backend-docker`)

- Especificación SDD inicial aprobada y posteriormente revisada con aprobación humana explícita para ejecutar `prisma migrate deploy` antes de iniciar NestJS en cada arranque normal. La versión final en español comprende R1–R19 y T1–T7 completados.
- Incorporada una imagen Linux multi-stage reproducible del backend con Node.js 24.14.0 fijado por digest OCI, pnpm 12.16.1, dependencias congeladas, NestJS y cliente Prisma compilados, Prisma CLI 7.10.1 y migraciones de la misma revisión. El punto de entrada sin privilegios valida la URL, aplica las migraciones, aborta si fallan y ejecuta Node como PID 1 después del éxito.
- Verificados el primer arranque sobre PostgreSQL vacío, la migración previa al acceso HTTP, la protección ante errores de configuración y permisos de migración, la espera por bloqueo, el reinicio idempotente conservando los datos e historial, los arranques concurrentes, la salud HTTP y la migración manual con la misma imagen. Los importadores siguen siendo operaciones independientes.
- Verificación final y revisión independiente `APPROVED`: comprobaciones estáticas Docker 7/7 y smoke real 13/13, lint 9/9 sin errores ni avisos, tipos de ambas aplicaciones, 79 pruebas unitarias, E2E 1/1, build 7/7, integración PostgreSQL bot 17/17 e importador 14/14 ejecutadas secuencialmente. R1–R19, T1–T7 y checkpoints C1–C6 conformes. Se retiraron los recursos temporales de Docker y la instancia descartable PostgreSQL. Informes [de implementación](impl_backend-docker.md) y [de revisión](review_backend-docker.md).
- El usuario aceptó explícitamente la implementación final. Estado `done`. Cierre Git mediante commits atómicos y PR contra `main` delegado a `commiter`.

## 2026-12-31 - Integración base del bot con Discord y el gremio (`discord-bot-foundation`)

- Especificación SDD en español aprobada expresamente, con R1–R20 y T1–T8 completados.
- Integrados Necord y discord.js en el proceso NestJS que ofrece HTTP. Configuración de servidor autorizado y token por entorno, ámbito exclusivo de registro de `/ping` fijado antes del login, respuestas privadas y autorización compartida de interacciones. El modo simulado solo se habilita en desarrollo y pruebas, mediante un endpoint de diagnóstico sin conexiones a Discord ni credenciales reales, y se rechaza en producción.
- Se conservaron HTTP y PostgreSQL. Se actualizaron la transferencia privada de variables de Turbo, la documentación y las comprobaciones del contenedor para el modo simulado.
- La primera revisión `CHANGES_REQUESTED` detectó que Necord podía escribir el token en el diagnóstico y la traza de un fallo de registro de comandos. Se corrigió R17 con un logger sanitizado instalado antes del arranque real. Las nuevas regresiones E2E y unitaria verifican la protección de ambas salidas preservando diagnóstico, gestión de errores y registro exclusivo del servidor. La comprobación dirigida del backend compilado confirmó ausencia de divulgación y de rechazos sin atender.
- Segunda revisión independiente `APPROVED`, con R1–R20, T1–T8 y checkpoints C1–C6 conformes. Verificación final en verde, con lint 9/9 sin errores ni avisos, tipos de ambas aplicaciones, 112 pruebas unitarias sin caché, E2E 19/19, build 7/7, Docker estático 8/8, smoke real 14/14 e integración PostgreSQL bot 17/17. Se retiraron los recursos temporales de Docker y la instancia descartable PostgreSQL. Informes [de implementación](impl_discord-bot-foundation.md) y [de revisión](review_discord-bot-foundation.md).
- El usuario aceptó explícitamente la implementación final. Estado `done`. Cierre Git mediante commits atómicos y PR contra `main` delegado a `commiter`.

## 2026-12-31 - Autenticación Discord OAuth2 y permisos del gremio (`discord-oauth-access-control`)

- Especificación SDD en español aprobada expresamente por el usuario, con R1–R34 y T1–T10 completados. Todos los miembros del gremio pueden autenticarse mediante Discord OAuth2 con PKCE y la pertenencia se verifica en el servidor.
- Incorporadas sesiones persistentes con tokens opacos en cookies HttpOnly, access token de dos horas, refresh token de 30 días con rotación, huellas criptográficas en PostgreSQL, revocación y control de concurrencia. La autorización global corresponde al rol Maestro de gremio configurado mediante DISCORD_ADMIN_ROLE_ID y se comprueba la pertenencia y los roles actuales en Discord.
- Implementada una política JSON inicial y API administrativa de permisos con persistencia y control de revisión para el futuro dashboard. Se documentaron las variables de entorno, los flujos de proxy web de mismo origen, OAuth y perfiles simulados de desarrollo. Se añadieron contratos compartidos, migraciones y pruebas de preservación de datos del catálogo y dominio existentes.
- Revisión independiente `APPROVED`. Verificación final correcta: lint sin errores ni avisos, tipos de bot y web, 121 pruebas unitarias, E2E 31/31, build 7/7, integración PostgreSQL bot 22/22 e importador 14/14, Docker config 9/9 y smoke Docker 15/15. Las integraciones se ejecutaron secuencialmente y la instancia descartable PostgreSQL quedó retirada. Informes [de implementación](impl_discord-oauth-access-control.md) y [de revisión](review_discord-oauth-access-control.md).
- El usuario aceptó explícitamente la implementación final. Estado `done`. Cierre Git mediante commits atómicos y PR contra `main` delegado a `commiter`.

## 2027-01-02 - API de composiciones, parties y roles de combate (`composition-management-api`)

- Especificación SDD en español aprobada expresamente, con R1–R46 y T1–T10 completados. Se estableció un permiso individual de creación y se mantuvo el acceso a la consulta de composiciones para todos los miembros del gremio.
- Implementada la API HTTP de cinco rutas, los contratos Zod y la persistencia transaccional del árbol de parties, roles y plazas individuales. El permiso `composition.create` se concede o revoca mediante la política de permisos existente y tiene efecto durante una sesión en curso; los administradores conservan las operaciones de gestión.
- Incorporado el borrado lógico de composiciones, con protección frente a CTA presentes y futuros y a reutilización concurrente mediante trigger de PostgreSQL. Se mantienen los CTA pasados, las inscripciones y los identificadores históricos.
- Revisión independiente `APPROVED`, con R1–R46, T1–T10 y checkpoints C1–C6 conformes. Verificación final correcta: lint 10/10 sin errores ni avisos, tipos de ambas aplicaciones, 141 pruebas unitarias, E2E 36/36, build 7/7, integración PostgreSQL bot 35/35 e importador 14/14, Docker config 9/9 y smoke Docker 15/15. Las integraciones se ejecutaron secuencialmente y la instancia descartable PostgreSQL quedó retirada. Informes [de implementación](impl_composition-management-api.md) y [de revisión](review_composition-management-api.md).
- El usuario aceptó explícitamente la implementación final. Estado `done`. Cierre Git mediante commits atómicos y PR contra `main` delegado a `commiter`.
