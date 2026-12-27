# albion-sdk

Integraciones con Albion. La entrada `@flaming-darkness/albion-sdk/game-data` obtiene y valida el catálogo estático de la fuente comunitaria [ao-data/ao-bin-dumps](https://github.com/ao-data/ao-bin-dumps).

- `verifyRevisionOrder(baseRevision, revision)` comprueba la ascendencia Git de dos SHA completos.
- `downloadCatalog(revision)` obtiene los cuatro JSON de una revisión y calcula sus hashes.
- `normalizeCatalog(snapshot)` valida sus estructuras con Zod y normaliza objetos, variantes, categorías, ranuras, habilidades, traducciones y asociaciones.

Se conservan únicamente objetos formateados y variantes con ranura efectiva de origen. Los nombres de objetos, categorías y habilidades se limitan a EN-US y ES-ES, sin fallback. Las habilidades y sus traducciones se seleccionan exclusivamente mediante vínculos explícitos de objetos o variantes con ranura efectiva de origen, incluidos equipo, armas, mano secundaria, monturas, bolsas, capas, pociones y comida. Las habilidades de NPC y definiciones sin vínculo equipable quedan fuera. Una habilidad compartida se normaliza una sola vez; una revisión íntegra puede tener cero habilidades seleccionadas.

El SDK es independiente de Prisma y NestJS. El importador coordina la persistencia. Los datos no se versionan en el repositorio. Los tests utilizan ejemplos sintéticos y una función `fetch` inyectada.

`game-info` y `render` quedan reservadas. La consulta de precios de mercado queda fuera del MVP.

```bash
pnpm --filter @flaming-darkness/albion-sdk build
pnpm --filter @flaming-darkness/albion-sdk test
```
