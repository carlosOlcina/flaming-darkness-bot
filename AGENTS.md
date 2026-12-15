# AGENTS.md

## Descripción del proyecto

`flaming-darkness-bot` es un monorepo gestionado con **Turborepo** y **pnpm**.

El stack principal está compuesto por:

- **Frontend (`apps/web`)**: aplicación web en **React** (Vite + TypeScript).
- **Backend y bot de Discord (`apps/bot`)**: aplicación en **NestJS** (ESM + TypeScript) que cumple **doble función**:
  1. Funciona como **bot de Discord** (usando `necord` + `discord.js`).
  2. Expone **endpoints HTTP** para que el frontend de React consuma las mismas capacidades.

El motivo de unificar bot y API en NestJS es que muchas acciones del proyecto podrán ejecutarse tanto desde **Discord** como desde el **frontend de React**.

> Nota sobre dependencias: aunque inicialmente se mencionó "NestCord", el paquete `nestcord` sin scope está abandonado desde 2022 (v0.0.4), por lo que se instaló **`necord`** (`necord.org`) junto con `discord.js` por ser la librería estándar y compatible con NestJS 12 y Discord.js 14.

## Estado actual

La arquitectura todavía **no está definida**. Por ahora el repositorio solo contiene la configuración base de Turborepo, los scaffolds mínimos de `apps/web` y `apps/bot`, la dependencia `necord` (+ `discord.js`) instalada en `apps/bot`, y la carpeta `packages/` reservada para futuros paquetes compartidos.

## Comandos principales

Ejecutar desde la raíz del monorepo:

- `pnpm install` — instala dependencias del workspace.
- `pnpm dev` — levanta las apps en modo desarrollo mediante Turborepo.
- `pnpm build` — compila las apps del monorepo.
- `pnpm lint` — ejecuta el linter (`oxlint`) en las apps.
- `pnpm test` — ejecuta los tests configurados (Vitest en `apps/bot`).

## Convenciones técnicas base

- `apps/bot` usa **NestJS 12 en modo ESM** (`"type": "module"`): los imports relativos deben terminar en `.js` y los tests usan **Vitest**.
- `apps/web` usa **React + Vite + TypeScript** en modo ESM.
- Evitar introducir arquitectura, módulos de dominio o abstracciones compartidas hasta que el diseño esté definido.
