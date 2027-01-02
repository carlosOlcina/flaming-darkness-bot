# PR — API de composiciones, parties y roles de combate

- **Feature:** `composition-management-api`
- **Estado SDD:** `done`
- **Rama:** `feat/composition-management-api`
- **Base de la PR:** `main` (`d4e3d83`)
- **Base de los commits de composiciones:** `feat/discord-oauth-access-control` (`159a8c9`)
- **PR:** [#14 — feat(composition): incorpora la API de composiciones](https://github.com/carlosOlcina/flaming-darkness-bot/pull/14)
- **Veredicto:** `APPROVED` y aceptación humana final registrada.

## Commits

| Commit | Mensaje | Agrupación |
| --- | --- | --- |
| `11687be` | `docs(sdd): registra la especificación de composiciones` | Requisitos, diseño y tareas aprobados. |
| `d0659eb` | `feat(composition): incorpora la API de composiciones` | Implementación, permisos, contratos, migración, documentación y pruebas. |
| `6718027` | `docs(progress): registra el cierre aprobado de composiciones` | Backlog, historial e informes SDD. |

Este registro se incorpora mediante el commit `docs(progress): registra la PR de composiciones`.

## Publicación y dependencias

La PR se publicó contra `main` y se verificó en GitHub como `OPEN`, sin borrador. Las PR [#12 de la integración base de Discord](https://github.com/carlosOlcina/flaming-darkness-bot/pull/12) y [#13 de OAuth y permisos](https://github.com/carlosOlcina/flaming-darkness-bot/pull/13) siguen abiertas. La rama de composiciones parte de OAuth y mantiene separados sus commits propios. El diff de la PR incluye temporalmente las dependencias, que se deberán integrar mediante merges normales en el orden #12, #13 y #14. La descripción de #14 recoge este orden de integración.

## Verificación

El árbol aprobado superó las verificaciones repetidas independientemente por el revisor: lint sin errores ni avisos, tipos de bot y web, 141 pruebas unitarias, 36 E2E, build 7/7, integración PostgreSQL bot 35/35 e importador 14/14, Docker check 9/9 y Docker smoke 15/15. Se completaron R1–R46, T1–T10 y C1–C6. Los resultados y la trazabilidad están en el [informe de implementación](impl_composition-management-api.md) y el [informe de revisión](review_composition-management-api.md). Se validó `git diff --check` sobre los cambios preparados y se publicaron los commits sin cambios de código posteriores a la revisión.
