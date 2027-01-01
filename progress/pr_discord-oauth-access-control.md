# PR — Autenticación Discord OAuth2 y permisos del gremio

- **Feature:** `discord-oauth-access-control`
- **Estado SDD:** `done`
- **Rama:** `feat/discord-oauth-access-control`
- **Base de la PR:** `main` (`d4e3d83`)
- **Base de los commits de OAuth:** `feat/discord-bot-foundation` (`ccc6f69`)
- **PR:** [#13 — feat(auth)!: integra OAuth2 de Discord y permisos del gremio](https://github.com/carlosOlcina/flaming-darkness-bot/pull/13)
- **Veredicto:** `APPROVED` y aceptación humana final registrada.

## Commits

| Commit | Mensaje | Agrupación |
| --- | --- | --- |
| `8c8f7a9` | `docs(sdd): registra la especificación OAuth de Discord` | Requisitos, diseño y tareas aprobados. |
| `1ed37e4` | `feat(auth)!: integra OAuth2 de Discord y permisos del gremio` | Implementación, persistencia, configuración, contratos, documentación y pruebas. |
| `bf9ad3e` | `docs(progress): registra el cierre aprobado de OAuth` | Backlog, historial e informes de implementación y revisión. |

Este registro se incorpora mediante el commit `docs(progress): registra la PR de OAuth`.

## Publicación y dependencia

La PR se publicó contra `main` y se verificó en GitHub como `OPEN`, sin borrador. La [PR #12 de integración base de Discord](https://github.com/carlosOlcina/flaming-darkness-bot/pull/12) continúa abierta. Por dependencia técnica, los commits propios de OAuth se crearon sobre la rama de esa feature y permanecen separados de ella. El diff de la PR contra `main` incluye temporalmente los cambios de #12; la descripción de #13 registra la dependencia y el orden de integración. Una fusión de #12 mediante merge normal permitirá que el diff se limite a OAuth. No se modificó ni fusionó la rama anterior.

## Verificación

El árbol aprobado superó lint, tipos de bot y web y build; 121 pruebas unitarias, 31 E2E, 22 pruebas de integración PostgreSQL del bot, 14 del importador, 9 comprobaciones Docker config y 15 smoke Docker. Se completaron R1–R34 y T1–T10. Consultar [el informe de implementación](impl_discord-oauth-access-control.md) y [la revisión independiente](review_discord-oauth-access-control.md). El cierre Git validó `git diff --check` sobre los cambios preparados y mantuvo la base y el árbol de aplicación aprobados.
