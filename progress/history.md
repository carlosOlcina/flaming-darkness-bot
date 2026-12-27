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
