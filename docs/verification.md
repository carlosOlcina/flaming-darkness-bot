# Verification — Proving the Work Functions

> Golden rule: **an agent never claims "it works" — it proves it**.
> Every feature ends with executable evidence, never bare assertions.
> This file is the single source of truth for the project's verification commands.

## Project Commands (flaming-darkness-bot)

| Check | Command | Status |
|---|---|---|
| **Lint / static analysis** | `pnpm lint` | Mandatory, active |
| **Typecheck / compilation** | `pnpm --filter bot exec tsc --noEmit && pnpm --filter web exec tsc -b` | Mandatory, active |
| **Tests** | `pnpm test && pnpm --filter bot test:e2e` | Mandatory, active |
| **Build** | `pnpm build` | Mandatory when applicable or before release |

Current coverage: `pnpm test` currently runs the bot unit tests only. Add Vitest to `apps/web` as part of the frontend testing setup so that the root test command also runs web tests. Keep the bot E2E suite up to date and run it alongside unit tests for every feature that affects the bot or API.

## Verification Levels

### Level 1 — Unit and Integration Tests (Mandatory)

Every new public function, service, or module with logic must have at least one test that:
1. Covers the happy path and asserts the concrete expected outcome.
2. Covers at least one relevant error path or edge case.

```bash
pnpm test && pnpm --filter bot test:e2e
```

### Level 2 — Static Analysis and Typecheck (Mandatory)

```bash
pnpm lint
pnpm --filter bot exec tsc --noEmit && pnpm --filter web exec tsc -b
```

Both must finish with `0` errors and `0` warnings.

### Level 3 — Build (When Applicable or Before Release)

```bash
pnpm build
```

### Level 4 — Requirement Traceability (Mandatory for `"sdd": true`)

Every `R<n>` in `specs/<name>/requirements.md` must map to at least one concrete test in the project test suite. `reviewer` rejects the feature if coverage is missing.

## Anti-Patterns (Do Not)

- ❌ "I added the feature, it looks good." → missing executable evidence.
- ❌ A test that only checks no exception was thrown → must assert concrete outputs or side effects.
- ❌ Reporting tests green when the runner does not exist or ran only a partial filter without stating so.
- ❌ Marking a feature `done` while lint, typecheck, build, or tests fail.

## Final Verification Before Closing a Session

```bash
pnpm lint && pnpm --filter bot exec tsc --noEmit && pnpm --filter web exec tsc -b && pnpm test && pnpm --filter bot test:e2e && pnpm build
```

If any check fails or required test infrastructure is missing, **do not** mark the feature `done`. Document the blocker in `progress/current.md` and set `"status": "blocked"` in `feature_list.json`.
