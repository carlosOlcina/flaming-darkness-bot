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
