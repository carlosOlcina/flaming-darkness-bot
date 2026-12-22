# Architecture — What "Doing a Good Job" Means

> This document defines the technical structure and quality bar of the repository.
> Agents (`spec_author`, `implementer`, `reviewer`) consult and evaluate work against this file.
> Adapt every `{{...}}` placeholder to the target repository's real architecture without editing generic agent definitions.

## Project Structure (flaming-darkness-bot)

Monorepo Turborepo con pnpm, TypeScript y ESM. Actualmente contiene apps/web (React 19, Vite) y apps/bot (NestJS 12, necord y discord.js 14), con scaffolds mínimos. NestJS alojará tanto el bot de Discord como la API HTTP utilizada por la web, compartiendo la lógica de negocio entre ambas entradas. Está prevista la persistencia mediante Prisma y PostgreSQL gestionado externamente, la autenticación web con Discord OAuth2 y la autorización según el gremio y los permisos del servidor de Discord. El backend se desplegará como imagen Docker, el frontend en Vercel y la base de datos en un servicio gestionado. Se definirá el Dockerfile del backend como feature SDD. Las credenciales OAuth se configurarán mediante variables de entorno del backend (DISCORD_CLIENT_ID y DISCORD_CLIENT_SECRET), con valores de ejemplo vacíos y secretos reales excluidos de Git. Se facilitarán respuestas simuladas de Discord para desarrollo local y pruebas sin claves reales, con autenticación real en producción. La arquitectura de módulos, contratos y persistencia se decidirá mediante specs antes de implementarla.

```text
apps/
├── bot/      # NestJS: bot de Discord y API HTTP
└── web/      # React + Vite
packages/     # Reservado para paquetes compartidos cuando sean necesarios
```

## Architectural Principles

1. **Project orchestration and tooling:**
   Mantener Turborepo, pnpm, TypeScript ESM, oxlint y Prettier. Utilizar Node compatible con el proyecto. Incorporar Prisma, PostgreSQL, el despliegue Docker del backend y Vitest en la web mediante specs, respetando los requisitos del MVP.

2. **Separation of concerns and layer boundaries:**
   Los controladores HTTP y los handlers de Discord delegan en servicios de aplicación compartidos para evitar duplicar lógica. El frontend consume contratos HTTP de la API. Persistencia y OAuth están previstos en el backend. Definir los módulos concretos mediante SDD.

3. **Clean dependency boundaries:**
   Evitar acoplamientos directos entre apps/web y apps/bot, dependencias circulares y abstracciones anticipadas. Conservar packages/ como ubicación de paquetes compartidos cuando exista una necesidad concreta.

4. **Contracts and code quality:**
   Mantener los tests unitarios al día en cada cambio y usar Vitest en todo el monorepo. El bot debe incluir tests E2E actualizados. Cubrir permisos de administración y de creador, composición fija y flujos de inscripción y cancelación. Simular Discord en tests y desarrollo sin credenciales reales; usar la integración real en producción. Validar entradas y proteger secretos.

5. **Verification and testing:**
   Every new feature with meaningful logic must ship with automated tests and keep every mandatory command in `docs/verification.md` green.

## What Not To Do

- ❌ Duplicar la lógica de negocio entre comandos de Discord y controladores HTTP o implementar reglas sensibles en el frontend.
- ❌ Depender de Discord real o de credenciales para los tests, introducir datos simulados en producción, versionar secretos o incorporar builds individuales y expulsiones antes de la feature correspondiente.
- ❌ Do not introduce circular dependencies between modules or leave debug logs in production code.
- ❌ Do not skip mandatory verification commands in `docs/verification.md` when closing a feature.
