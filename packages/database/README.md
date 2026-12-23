# database

Paquete ESM de persistencia PostgreSQL con Prisma. El esquema y las migraciones pertenecen a este paquete. Exporta PrismaClient, Prisma, requireDatabaseUrl y createPrismaAdapter. NestJS conserva la gestión de su conexión.

La configuración CLI toma DATABASE_URL del entorno del proceso o de apps/bot/.env, con prioridad para el entorno. La instalación y la generación del cliente no necesitan PostgreSQL.

- `pnpm --filter @flaming-darkness/database build`
- `pnpm --filter @flaming-darkness/database prisma:validate`
- `pnpm --filter @flaming-darkness/database prisma:migrate:dev --name migration_name`
- `pnpm --filter @flaming-darkness/database prisma:migrate:deploy`
- `pnpm --filter @flaming-darkness/database prisma:migrate:status`

El bot conserva sus comandos equivalentes. La verificación con una base local descartable se documenta en apps/bot/README.md.
