# Tareas — Infraestructura de testing con Vitest

- [x] T1. Incorporar las dependencias de testing de la web, registrar `test: vitest run` en su `package.json` y actualizar `pnpm-lock.yaml`. (Covers: R1, R2, R3)
- [x] T2. Integrar Vitest en `apps/web/vite.config.ts`, configurar `jsdom`, el descubrimiento de las pruebas TypeScript y TSX, y el typecheck para los tests en Node. (Covers: R1, R2)
- [x] T3. Implementar las pruebas representativas del componente `App`, comprobando el estado inicial, la interacción del usuario, pulsaciones sucesivas y el aislamiento entre montajes. (Covers: R1, R6)
- [x] T4. Actualizar `docs/verification.md` con los comandos reales de ambas aplicaciones, el E2E independiente y los criterios de cobertura y trazabilidad. (Covers: R7, R8)
- [x] T5. Implementar la prueba TypeScript de infraestructura en Node para verificar los contratos de ejecución de los scripts y la configuración del monorepo, el E2E segregado y las pautas de testing documentadas. (Covers: R2, R3, R4, R7, R8)
- [x] T6. Ejecutar individualmente la suite web y las suites unitarias del monorepo, verificando la ejecución de los dos paquetes; comprobar el E2E del bot y las aserciones de las pruebas existentes. Repetir las suites sin credenciales de Discord mediante ejecuciones sin reutilización de caché. (Covers: R1, R2, R3, R4, R5, R6)
- [x] T7. Ejecutar `pnpm lint`, `pnpm --filter bot exec tsc --noEmit`, `pnpm --filter web exec tsc -b`, `pnpm test`, `pnpm --filter bot test:e2e` y `pnpm build`. Registrar resultados y trazabilidad completa en `progress/impl_vitest-workspace.md`. (Covers: R1, R2, R3, R4, R5, R6, R7, R8)
