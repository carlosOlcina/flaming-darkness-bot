# Architecture — What "Doing a Good Job" Means

> This document defines the technical structure and quality bar of the repository.
> Agents (`spec_author`, `implementer`, `reviewer`) consult and evaluate work against this file.
> Adapt every `{{...}}` placeholder to the target repository's real architecture without editing generic agent definitions.

## Project Structure (flaming-darkness-bot)

Monorepo Turborepo con pnpm, TypeScript y ESM. Contiene apps/web (React 19, Vite), apps/bot (NestJS 12, necord y discord.js 14), paquetes compartidos ESM y herramientas independientes. NestJS aloja tanto el bot de Discord como la API HTTP utilizada por la web, compartiendo lógica de negocio entre ambas entradas. La persistencia mediante Prisma y PostgreSQL gestionado externamente se centraliza en packages/database. La autenticación web con Discord OAuth2 comprueba la pertenencia al gremio y el rol Maestro de gremio configurado mediante DISCORD_ADMIN_ROLE_ID. El backend mantiene las sesiones y la política editable de permisos en PostgreSQL, y comparte los contratos HTTP desde packages/contracts. El backend se desplegará como imagen Docker, el frontend en Vercel y la base de datos en un servicio gestionado. Las credenciales OAuth se configuran mediante variables de entorno del backend (DISCORD_CLIENT_ID y DISCORD_CLIENT_SECRET), con valores de ejemplo vacíos y secretos reales excluidos de Git. WEB_ORIGIN define el origen público fijo de la web que reenviará las rutas API al backend. Hay respuestas simuladas de Discord para desarrollo local y pruebas sin claves reales, con autenticación real en producción. La arquitectura de nuevos módulos, contratos y persistencia se decide mediante specs antes de implementarla.

```text
apps/
├── bot/      # NestJS: bot de Discord y API HTTP
└── web/      # React + Vite
packages/
├── albion-sdk/src/  # game-info, market, game-data, render
├── database/        # Cliente, esquema, migraciones y conexión Prisma
├── contracts/       # DTO, tipos y Zod
└── image-renderer/  # Node.js y Sharp
tools/
├── asset-importer/    # CLI Rust de assets y futura subida a S3
└── game-data-importer/ # CLI TypeScript de datos estáticos
.github/workflows/
```

Las entradas del SDK Albion se reservan para implementar las integraciones futuras. La consulta de precios de mercado queda fuera del MVP. El paquete image-renderer usa Node.js y Sharp para la futura composición dinámica de imágenes del bot. Rust queda destinado a la CLI independiente asset-importer para el futuro procesamiento masivo de assets y subida a S3.

## Architectural Principles

1. **Project orchestration and tooling:**
   Mantener Turborepo, pnpm, TypeScript ESM, oxlint y Prettier. Utilizar Node compatible con el proyecto. Incorporar Prisma, PostgreSQL, el despliegue Docker del backend y Vitest en la web mediante specs, respetando los requisitos del MVP.

2. **Separation of concerns and layer boundaries:**
   Los controladores HTTP y los handlers de Discord delegan en servicios de aplicación compartidos para evitar duplicar lógica. El frontend consume contratos HTTP de la API. La persistencia pertenece a packages/database y la capa NestJS gestiona su ciclo de vida. OAuth y la autorización del gremio se gestionan en el backend. Definir los nuevos módulos concretos mediante SDD.

3. **Clean dependency boundaries:**
   Evitar acoplamientos directos entre apps/web y apps/bot, dependencias circulares y abstracciones anticipadas. El bot consume @flaming-darkness/database y @flaming-darkness/contracts mediante workspace:*. Contracts queda disponible para ambas aplicaciones; database y image-renderer son paquetes de servidor. Las herramientas se ejecutan explícitamente. No se declaran dependencias de workspace sin consumidores reales.

4. **Contracts and code quality:**
   Mantener los tests unitarios al día en cada cambio y usar Vitest en todo el monorepo. El bot debe incluir tests E2E actualizados. Cubrir permisos de administración y de creador, composición fija y flujos de inscripción y cancelación. Simular Discord en tests y desarrollo sin credenciales reales; usar la integración real en producción. Validar entradas y proteger secretos.

5. **Verification and testing:**
   Every new feature with meaningful logic must ship with automated tests and keep every mandatory command in `docs/verification.md` green.

## What Not To Do

- ❌ Duplicar la lógica de negocio entre comandos de Discord y controladores HTTP o implementar reglas sensibles en el frontend.
- ❌ Depender de Discord real o de credenciales para los tests, introducir datos simulados en producción, versionar secretos o incorporar builds individuales y expulsiones antes de la feature correspondiente.
- ❌ Do not introduce circular dependencies between modules or leave debug logs in production code.
- ❌ Do not skip mandatory verification commands in `docs/verification.md` when closing a feature.
