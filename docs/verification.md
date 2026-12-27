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
| **PostgreSQL integration** | `pnpm --filter bot test:integration` | Obligatoria para features de persistencia |
| **Importador PostgreSQL** | `pnpm --filter @flaming-darkness/game-data-importer test:integration` | Obligatoria para features de importación del catálogo |
| **Build** | `pnpm build` | Mandatory when applicable or before release |

## Suites de pruebas

- `pnpm test` ejecuta las pruebas unitarias de `apps/web`, `apps/bot`, `packages/database`, `packages/albion-sdk`, `packages/image-renderer` y `tools/game-data-importer` a través de Turborepo.
- `pnpm --filter web test` ejecuta las pruebas del frontend. Las pruebas de React utilizan `jsdom` y Testing Library, y las pruebas TypeScript sin DOM utilizan el entorno Node de Vitest.
- `pnpm --filter bot test:e2e` ejecuta la suite E2E del backend de forma independiente, mediante su propia configuración de Vitest. Mantener esta suite al día y ejecutarla junto con las pruebas unitarias en cada feature que afecte al bot o a la API.
- `pnpm --filter bot test:integration` compila el backend y ejecuta la suite real de PostgreSQL, independiente de las suites ordinarias. Requiere `TEST_DATABASE_URL` explícita para la base local descartable `flaming_darkness_test`, según el procedimiento de `apps/bot/README.md`. Ejecutarla y registrar los resultados en cada feature que afecte a la persistencia o a las migraciones. Fallará si la URL está ausente, no es válida o PostgreSQL no está disponible.

La suite `pnpm --filter @flaming-darkness/game-data-importer test:integration` se ejecuta tras el build, con la misma TEST_DATABASE_URL local explícita, y utiliza datos sintéticos, migraciones reales y esquemas de prueba aislados. Ejecuta esta suite y la del bot secuencialmente en features del importador.

Las pruebas deben aislar los servicios externos mediante simulaciones cuando sea necesario y ejecutarse sin credenciales reales de Discord. Para verificar de nuevo las suites unitarias sin reutilizar la caché de Turborepo, ejecutar `pnpm test --force`.

La instalación de dependencias y los scripts habituales del backend preparan el cliente Prisma de packages/database sin conexión a PostgreSQL. Turbo ordena la compilación de database y restaura sus outputs en caché. Si se modifica el esquema y se invoca TypeScript directamente, ejecutar previamente `pnpm --filter bot prisma:generate`. Las pruebas unitarias y E2E habituales no necesitan `DATABASE_URL` ni PostgreSQL.

Los paquetes TypeScript y la CLI de datos estáticos verifican los tipos mediante su compilación estricta. El renderer incluye una prueba de composición real con Sharp. La CLI Rust queda fuera de las tareas generales y se verifica explícitamente cuando se dispone de Cargo:

```bash
pnpm --filter @flaming-darkness/asset-importer cargo:build
pnpm --filter @flaming-darkness/asset-importer cargo:test
```

## Verification Levels

### Level 1 — Unit and Integration Tests (Mandatory)

Cada función pública, servicio o módulo nuevo con lógica debe tener pruebas que:

1. Cubran el caso de éxito y comprueben el resultado concreto esperado.
2. Cubran al menos un caso de error o caso límite relevante.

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

Cada requisito `R<n>` de `specs/<name>/requirements.md` debe estar asociado a al menos una prueba automatizada concreta del proyecto. `reviewer` rechaza la feature si falta cobertura.

## Anti-Patterns (Do Not)

- ❌ "I added the feature, it looks good." → missing executable evidence.
- ❌ A test that only checks no exception was thrown → must assert concrete outputs or side effects.
- ❌ Reporting tests green when the runner does not exist or ran only a partial filter without stating so.
- ❌ Marking a feature `done` while lint, typecheck, build, or tests fail.

## Final Verification Before Closing a Session

```bash
pnpm lint && pnpm --filter bot exec tsc --noEmit && pnpm --filter web exec tsc -b && pnpm test && pnpm --filter bot test:e2e && pnpm build
```

Para features de persistencia, añadir `pnpm --filter bot test:integration` con la base de pruebas dedicada disponible.

If any check fails or required test infrastructure is missing, **do not** mark the feature `done`. Document the blocker in `progress/current.md` and set `"status": "blocked"` in `feature_list.json`.
