# Harness Engineering — Spec Driven Development

> This file is the **entry point** for any agent working in this repository.
> It is NOT a wall of rules: it is a **map**. Read only what you need when
> you need it (progressive disclosure).

## 1. Before You Start (Mandatory)

1. Operate by default in the SDD `leader` orchestrator role unless explicitly invoked as a specialist (`spec_author`, `implementer`, `reviewer`, `commiter`).
2. Run the baseline verification commands defined in `docs/verification.md` to confirm repository health.
3. Read `progress/current.md` to understand where the previous session left off.
4. Read `feature_list.json`. Every new feature with `"sdd": true` follows **Spec Driven Development** — see `docs/specs.md` and §4.
5. Read `docs/specs.md` before authoring or implementing any spec or feature with `"sdd": true`.

## 2. Repository Map

| File / Directory                                            | Purpose                                                                                                                                               | When to Read                                                         |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `feature_list.json`                                         | Task backlog with status (`pending` / `spec_ready` / `in_progress` / `done` / `blocked`)                                                              | Always, at session start                                             |
| `progress/current.md`                                       | Live state of the active session                                                                                                                      | Always, at session start                                             |
| `progress/history.md`                                       | Append-only log of closed sessions                                                                                                                    | When historical context is needed                                    |
| `specs/<feature>/`                                          | `requirements.md` + `design.md` + `tasks.md` (Kiro-style)                                                                                             | Before implementing any `"sdd": true` feature                        |
| `docs/architecture.md`                                      | Project architecture, module/layer layout, and quality standards                                                                                      | Before designing or implementing                                     |
| `docs/conventions.md`                                       | Style, naming, structure, error-handling, and testing conventions                                                                                     | Before writing code                                                  |
| `docs/specs.md`                                             | SDD workflow: strict EARS notation, the 3 spec files, human gates, and PR closeout                                                            | Before authoring or reviewing a spec                                 |
| `docs/verification.md`                                      | Exact verification commands and requirement traceability rules                                                                                        | Before declaring any task `done`                                     |
| `CHECKPOINTS.md`                                            | Objective C1–C6 criteria for a healthy final state                                                                                                    | For self-check and review                                            |
| `.agents/agents/` and `.agents/rules/`                      | Unified Antigravity and universal `.agents` standard (`leader`, `spec_author`, `implementer`, `reviewer`, `commiter`, plus always-on `sdd-leader.md`) | When orchestrating work in Antigravity or `.agents`-compatible tools |
| `.claude/agents/`, `.claude/settings.json`, and `CLAUDE.md` | Claude Code subagent configuration, default `leader` setting, and entry import                                                                        | When orchestrating work in Claude Code                               |
| `.codex/config.toml` and `.codex/agents/`                   | OpenAI Codex multi-agent configuration and subagents                                                                                                  | When orchestrating work in OpenAI Codex                              |
| `.gemini/settings.json`, `.gemini/agents/`, and `GEMINI.md` | Gemini CLI context configuration, subagents, and default `leader` entry instruction                                                                   | When orchestrating work in Gemini CLI                                |
| `.opencode/opencode.json` and `.opencode/agents/`           | OpenCode V2 default `leader` setting and permission-scoped agents                                                                                     | When orchestrating work in OpenCode                                  |
| `.dsh/package.json` and `.dsh/cordis.patch.yml`             | DeepSeek Harness Cordis bundle overriding default preset to `leader` and registering the 5 SDD presets                                                | When orchestrating work in DeepSeek Harness                          |
| `.junie/config.json`, `.junie/rules/`, and `.junie/agents/` | JetBrains Junie configuration, default `leader` rule, and subagents                                                                                   | When orchestrating work in JetBrains Junie                           |
| `.cursor/rules/` and `.cursor/agents/`                      | Cursor always-on `leader` rule (`sdd-leader.mdc`) and subagents                                                                                       | When orchestrating work in Cursor                                    |
| `.github/copilot-instructions.md` and `.github/agents/`     | GitHub Copilot default `leader` instructions and `.agent.md` subagents                                                                                | When orchestrating work in GitHub Copilot                            |

Consult `docs/architecture.md` for the concrete module, package, and layer layout of this project.

## 3. Hard Rules (Non-Negotiable)

- **Default project agent (`leader`).** By default, every coding-agent session starts in the SDD `leader` orchestrator role and delegates work to `spec_author`, `implementer`, `reviewer`, and `commiter`; never edit application source code directly as `leader`.
- **One feature at a time.** Never mix changes from multiple features in the same session.
- **Never declare a task `done` without green verification.** Run every mandatory command in `docs/verification.md` and confirm all pass.
- **Never skip the spec phase.** Every feature with `"sdd": true` must go through `spec_author` and receive human approval before any code is touched.
- **Never bypass the human approval gates.** The `leader` stops at `spec_ready` (spec approval) and after `reviewer` `APPROVED` (feature acceptance), and waits for the human.
- **Never close a feature without atomic commits and a PR.** After human sign-off, the `leader` invokes `commiter` to create `feat/<name>`, make atomic commits, push, and open a PR against `main`.
- **Document as you work** in `progress/current.md` in real time, not after finishing.
- **Leave the repository clean** before closing the session (see §5).
- **If you are unsure, read `docs/`** instead of guessing.

## 4. Workflow (SDD)

```text
pending → [spec_author] → spec_ready → ⏸ HUMAN APPROVES → in_progress
       → [implementer → reviewer] → ⏸ HUMAN ACCEPTS
       → [implementer: done] → [commiter: commits + PR]
```

1. `leader` locates the first `pending` feature with `"sdd": true` (or coordinates based on current state in `feature_list.json`).
2. `leader` invokes `spec_author`, who creates `specs/<name>/{requirements,design,tasks}.md` in the effective output language and transitions status to `spec_ready`.
3. **Pause.** The human reviews `specs/<name>/` and approves (or requests revisions).
4. Once approved, `leader` changes status to `in_progress` and invokes `implementer`.
5. `implementer` executes `tasks.md` in order, checking off `[x]` each completed task.
6. `reviewer` verifies `R<n>` ↔ test traceability, completed tasks, verification commands, and `CHECKPOINTS.md`; issues `APPROVED` or `CHANGES_REQUESTED`. On rejection, `leader` re-invokes `implementer` with concrete feedback and repeats the review loop.
7. Upon `APPROVED`, **pause again**: `leader` summarizes the verdict and asks the human whether everything is acceptable or changes are needed. If changes are requested, adjust via `implementer` (in-scope) or `spec_author` + re-approval (scope change) and repeat step 6.
8. After human sign-off, `implementer` marks the feature `done` and appends the session summary to `progress/history.md`.
9. `leader` invokes `commiter` to create `feat/<name>`, make atomic commits, push, and open the PR against `main` (`progress/pr_<name>.md`).

Subagents exchange artifacts via files on disk (`specs/<name>/`, `progress/*.md`) rather than dumping long specs or diffs into chat.

## 5. Session Close (Lifecycle)

Before finishing a session:

1. Run all mandatory verification commands from `docs/verification.md` — all green.
2. If the feature is complete and human sign-off has been granted: `implementer` sets `"status": "done"` in `feature_list.json`, and `leader` invokes `commiter` for branch `feat/<name>`, atomic commits, push, and PR against `main`.
3. Append the session summary from `progress/current.md` to the end of `progress/history.md`.
4. Reset `progress/current.md` to its empty template.
5. Leave no temporary files, debug logs, or untracked TODOs behind.

## 6. If You Get Blocked

- Re-read the relevant section of `docs/`.
- If a tool or verification check fails unexpectedly, **never invent a silent workaround**: document the blocker in `progress/current.md` (and mark `"status": "blocked"` if appropriate) and stop the session.

## 7. General Engineering and Style Rules

- Use English in code, identifiers, comments, and reusable SDD templates. Use the effective output language for workflow prose.
- Favor simplicity over complexity (KISS), eliminate duplication (DRY), and apply SOLID where it improves clarity.
- Write self-explanatory code; avoid redundant comments that merely restate what the code does.
- Use descriptive names for variables, functions, classes, and files; avoid non-standard abbreviations.
- Keep functions small with a single responsibility and extract magic numbers or strings into named constants.
- Respect formatting and static-analysis rules defined in `docs/conventions.md` and `docs/verification.md` without disabling them unless explicitly justified.
- Avoid adding external dependencies without a clear benefit; reuse existing modules and utilities first.
- Prefer composition over inheritance, remove dead or commented-out code, and avoid premature optimization.
- Handle errors explicitly and consistently; never assume nullable or missing values without validation.
- Use the strictest typing and contract enforcement available in the project language; avoid unsafe wildcard types.
- Do not modify files unrelated to the active feature or break public APIs without justification; deliver complete solutions without unresolved TODOs.

## SDD Output Language

Read `sdd.config.json` in the project root and use its `outputLanguage` for new SDD work. English is the default when the setting is absent. If the effective language is `es`, write all workflow prose in Spanish, including specifications, feature descriptions, progress and review reports, handoffs, pull request descriptions, and commit descriptions. Use the existing feature's `sdd_language` for revisions, with English for existing entries without that field. Keep agent identifiers, status and result tokens, file paths, requirement and task IDs, and Conventional Commit types stable. The leader records `sdd_language` on new SDD features and passes the effective language when delegating. Apply the same rule when invoked directly.

---

# Existing project instructions

## Project description

`flaming-darkness-bot` is a monorepo managed with **Turborepo** and **pnpm**.

The main stack consists of the following applications.

- **Frontend (`apps/web`)**: React application (Vite + TypeScript).
- **Backend and Discord bot (`apps/bot`)**: NestJS application (ESM + TypeScript) with two responsibilities:
  1. Operates as a **Discord bot** using `necord` and `discord.js`.
  2. Exposes **HTTP endpoints** so the React frontend can consume the same capabilities.

The reason for combining the bot and API in NestJS is that many project actions will be available from both Discord and the React frontend.

> Dependency note: the unscoped `nestcord` package (v0.0.4) has been abandoned since 2022. The repository uses `necord` (`necord.org`) and `discord.js` as the standard libraries compatible with NestJS 12 and Discord.js 14.

## Current state

Detailed module architecture is still to be specified. The repository currently contains the base Turborepo configuration, minimal scaffolds for `apps/web` and `apps/bot`, the `necord` and `discord.js` dependencies in `apps/bot`, and `packages/` reserved for future shared packages. The agreed target architecture and MVP context are in `docs/architecture.md` and `feature_list.json`.

## Main commands

Run from the monorepo root.

- `pnpm install` installs workspace dependencies.
- `pnpm dev` runs the apps in development through Turborepo.
- `pnpm build` builds the monorepo apps.
- `pnpm lint` runs the app linters (oxlint).
- `pnpm test` runs the currently configured unit tests (Vitest in `apps/bot`).
- `pnpm --filter bot test:e2e` runs the Discord bot/backend E2E test suite.

## Infraestructura local de desarrollo

El `compose.yaml` raíz ofrece PostgreSQL 17 y RustFS compatible con S3 para procesos que se ejecutan en el host. Consulta [README.md](README.md) para configuraciones locales, URLs, credenciales ficticias y comandos de disponibilidad. No se necesitan credenciales reales ni servicios cloud.

- `docker compose up -d --wait` inicia los servicios persistentes de desarrollo y espera sus comprobaciones de salud.
- `docker compose --profile test up -d --wait postgres-test` inicia PostgreSQL descartable para integración en `127.0.0.1:55432` y espera a que acepte conexiones.
- `docker compose run --rm s3-client mkdir assets:flaming-darkness-assets-dev` crea un bucket local mediante rclone efímero, sin configuración personal del host.
- `pnpm dev:infra:check` comprueba la configuración sin daemon. `pnpm dev:infra:smoke` comprueba realmente los tres servicios iniciados, incluyendo un ciclo de escritura/lectura/eliminación aislado en S3.
- Utiliza la URL de pruebas explícita y ejecuta secuencialmente las dos suites de integración según el README raíz. `docker compose stop postgres-test` y `docker compose rm -f postgres-test` finalizan solo la instancia de pruebas.
- `docker compose --profile test --profile tools down` detiene todo sin eliminar los volúmenes persistentes. Añadir `--volumes` elimina deliberadamente los datos de desarrollo; nunca usarlo en las verificaciones ni en una parada normal.

Los comandos ordinarios de lint, tipos, pruebas unitarias, E2E y build no necesitan Docker.

## Basic technical conventions

- `apps/bot` uses **NestJS 12 in ESM mode** (`"type": "module"`). Relative imports must end in `.js` and tests use **Vitest**.
- `apps/web` uses **React + Vite + TypeScript** in ESM mode.
- Avoid introducing domain modules or shared abstractions until the design is specified.

## Frontend Design & Visual Quality

Act as a senior product designer, art director and frontend engineer.
Treat visual quality as a core requirement of every interface.

### Design principles

- Create distinctive, intentional and memorable visual identities.
- Establish a cohesive design system.
- Prioritize typography, spacing, hierarchy and composition.
- Make every screen feel carefully designed.
- Match the visual language to the product and its audience.
- Use realistic content and high-quality visual assets.
- Preserve the existing project's visual identity when appropriate.

### Avoid generic AI design

Avoid default SaaS aesthetics, repetitive card grids, excessive
rounded corners, unnecessary gradients, decorative badges,
generic illustrations, redundant headings and filler copy.

Every visual element must serve a clear purpose.

### Design workflow

- Install additional agent skills at project scope in `.agents/skills/`.
- Use relevant installed design skills.
- Use ImageGen to explore visual concepts and create custom assets.
- Explore alternative compositions for major new interfaces.
- Implement the strongest design direction.
- Inspect the running application through browser screenshots.
- Critique and refine the implementation.
- Verify responsive layouts and interactive states.

### Interaction and motion

- Make interactions intuitive and responsive.
- Use meaningful microinteractions.
- Maintain smooth animations and transitions.
- Respect reduced-motion preferences.
- Provide accessible feedback for every important action.

### Definition of done

Before completing any frontend task, verify:

- Visual consistency.
- Typography and spacing.
- Responsive behavior.
- Accessibility and contrast.
- Functional interactions.
- Image and asset quality.
- Loading, empty, error and success states.
- Absence of unintended layout issues.

Fix visible defects discovered during inspection before
considering the task complete.
