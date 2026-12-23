# Code Conventions

> Extreme consistency. Both humans and AI agents work faster and more reliably
> when the entire repository follows the same conventions everywhere.

## Language and Communication

- **Code, identifiers, comments, and reusable SDD templates:** always in **English** (English by default).
- **Harness documentation (`AGENTS.md`, `docs/`, `specs/`, `progress/`):** español para documentación y resultados de trabajo SDD, con plantillas reutilizables e identificadores del flujo en inglés.
- **Commits:** **Conventional Commits** format (`<type>[scope]: <imperative description>`).

## Language, Style, and Formatting

- **Primary stack and version:** TypeScript ESM, React 19 + Vite, NestJS 12, necord, discord.js 14, pnpm + Turborepo. Prisma y PostgreSQL en packages/database, Sharp en packages/image-renderer y Rust para la CLI independiente tools/asset-importer.
- **Formatting:** `pnpm format` following the repository's configured rules.
- **Static analysis / lint:** `pnpm lint` without disabling rules unless explicitly justified.
- **Typing and contracts:** Usar TypeScript con tipos explícitos en los límites públicos y contratos. En apps/bot, imports relativos con extensión .js por ESM. Evitar any y conservar la configuración de cada aplicación.
- **Constants:** extract repeated or meaningful literals into descriptive named constants; avoid magic numbers and strings.

## Naming Conventions

| Element | Convention | Example |
|---|---|---|
| Domain modules / services | Convenciones de NestJS y React; archivos kebab-case para módulos y servicios del backend, PascalCase para componentes React | `composition.service.ts / CompositionList.tsx` |
| Pure utilities | Archivos kebab-case, funciones camelCase | `validate-composition.ts` |
| Types / models / contracts | PascalCase | `PartyComposition` |
| Unit / integration tests | *.spec.ts / *.test.tsx y *.e2e-spec.ts para E2E del bot | `composition.service.spec.ts / CompositionList.test.tsx / cta.e2e-spec.ts` |

## Tests

- Every new public function, domain module, or stateful unit must have concrete tests covering both happy paths and error or edge cases.
- Use descriptive test names expressing expected behavior (`rejects a signup when the selected role is full`).
- For `"sdd": true` features, every test must map to an `R<n>` requirement in `specs/<name>/requirements.md`.

## Error Handling

- Validate external inputs and potentially missing or null values at system boundaries.
- Handle errors explicitly and consistently; never swallow exceptions silently or expose internal stack traces to end users.
- Tratar explícitamente errores de Discord, OAuth, persistencia y permisos; dar retroalimentación comprensible en Discord y HTTP sin revelar datos sensibles.

## SDD Output Language

Write workflow prose and Conventional Commit descriptions in the effective language defined in `docs/specs.md`. Keep Conventional Commit types and workflow identifiers stable.
