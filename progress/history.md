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
