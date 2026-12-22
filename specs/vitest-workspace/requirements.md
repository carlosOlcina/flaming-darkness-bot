# Requisitos — Infraestructura de testing con Vitest

## Objetivo

Completar la infraestructura de pruebas del monorepo para que las futuras funcionalidades del frontend React y del backend NestJS dispongan de pruebas automatizadas, repetibles y ejecutables antes de introducir lógica de negocio.

## Alcance

- Configuración de Vitest para React y TypeScript en `apps/web`.
- Integración de la suite web con la ejecución de pruebas unitarias del monorepo mediante Turborepo.
- Conservación de las suites unitarias y E2E existentes de `apps/bot`.
- Actualización de los comandos y criterios de verificación del repositorio.

## Requisitos

- **R1.** El sistema DEBERÁ ejecutar pruebas de componentes React en un entorno DOM simulado desde `apps/web`.
- **R2.** El sistema DEBERÁ ejecutar pruebas de TypeScript sin DOM desde `apps/web`.
- **R3.** CUANDO se ejecute `pnpm test` desde la raíz, el sistema DEBERÁ ejecutar las suites unitarias de `apps/bot` y `apps/web`.
- **R4.** CUANDO se ejecute `pnpm --filter bot test:e2e`, el sistema DEBERÁ ejecutar exclusivamente la suite E2E del backend.
- **R5.** El sistema DEBERÁ conservar los resultados esperados de las pruebas unitarias y E2E existentes del backend.
- **R6.** CUANDO se ejecuten las suites automatizadas sin credenciales de Discord, el sistema DEBERÁ completar su ejecución correctamente.
- **R7.** El sistema DEBERÁ documentar en `docs/verification.md` los comandos vigentes de pruebas unitarias y E2E.
- **R8.** El sistema DEBERÁ documentar en `docs/verification.md` los criterios de cobertura y trazabilidad aplicables a las futuras funcionalidades.

## Correspondencia con los criterios de aceptación

| Criterio de `feature_list.json` | Requisitos |
| --- | --- |
| Vitest para componentes React y lógica TypeScript en la web | R1, R2 |
| Ejecución unitaria del monorepo y E2E independiente | R3, R4 |
| Preservación de las pruebas existentes y repetibilidad sin credenciales | R5, R6 |
| Documentación de testing y cobertura | R7, R8 |

La aceptación exige además que superen todas las comprobaciones obligatorias de lint, tipos, tests y build recogidas en `docs/verification.md`.
