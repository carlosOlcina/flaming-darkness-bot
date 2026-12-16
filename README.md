# flaming-darkness-bot

Monorepo gestionado con [Turborepo](https://turborepo.dev) y `pnpm` para el bot de Discord de Flamming Darkness.

## Aplicaciones

- `apps/web`: Frontend en React + Vite + TypeScript.
- `apps/bot`: Backend en NestJS (ESM) con soporte para bot de Discord (`necord` + `discord.js`) y endpoints HTTP.
- `packages/`: Reservado para paquetes compartidos cuando se defina la arquitectura.

## Comandos

```bash
pnpm install
pnpm dev
pnpm build
pnpm lint
pnpm test
```
