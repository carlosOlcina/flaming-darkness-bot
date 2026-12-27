# Diseño — Modelo de datos estáticos de Albion y migraciones PostgreSQL

## Decisiones

### Fuente y versionado

Fuente seleccionada para definir el esquema: [ao-data/ao-bin-dumps](https://github.com/ao-data/ao-bin-dumps/tree/d277a5cf8a76535f1dccadbf35b36350ae2665aa), revisión Git `d277a5cf8a76535f1dccadbf35b36350ae2665aa`, actualización del 26-11-2026. Se examinaron los cuatro JSON de esta revisión y se calcularon sus huellas SHA-256 sobre los bytes recibidos:

| Archivo | SHA-256 | Atributos empleados |
|---|---|---|
| `formatted/items.json` | `06f2b8845f2a72683feb5c7c7229a2c7a6a57eefa71ba7af80d3a4d9b320fdcb` | `UniqueName`, `LocalizedNames` |
| `items.json` | `9b6346d1ed5cc9be2dde9af54cb47ade1d94dd9efeaafb099cdf38e5a185b956` | `@uniquename`, `@tier`, `@slottype`, `@shopcategory`, `@shopsubcategory1` a `3`, `shopcategories`, `enchantments.enchantment`, `craftingspelllist.craftspell`, `@consumespell` |
| `spells.json` | `0ca66d6feb5bf8bee9adfb7b032998e4b1a868d1b1c5f4c3f3a62d5fb229a0ca` | `spells.activespell`, `passivespell`, `togglespell`, sus `@uniquename` |
| `localization.json` | `6be23525d2ebacb4bd817295a5be301351b5433567511e62a99e13d4a94c462d` | `tmx.body.tu[].@tuid`, `tuv[].@xml:lang` y `seg` |

Mapeo verificado:

- IDs: hay 12.255 `UniqueName` únicos en el catálogo formateado, incluyendo variantes como `T4_MAIN_SWORD@1` a `@4`. Se conserva cada ID completo tal como consta en ese archivo; se obtiene el tier de la ficha base y el encantamiento de los niveles explícitos. Hay niveles de tier del 1 al 8 y de encantamiento del 1 al 4, además del nivel base. Los atributos ausentes quedan nulos. El importador posterior comprobará la correspondencia de variantes y fichas.
- Categorías: `items.shopcategories` define la jerarquía (`@id` y `@value`), pero el ID simple se repite bajo distintos padres. Se utilizará la ruta completa de IDs separados por `/` (1.105 rutas únicas observadas), con referencia al `parentCode`. La categoría del objeto corresponde a la ruta de sus atributos de tienda. Se encontraron dos rutas de objetos sin correspondencia completa; cuando no se resuelva una ruta, se conservará el objeto sin inventar una categoría.
- Ranuras: se observan `mainhand`, `offhand`, `head`, `armor`, `shoes`, `cape`, `bag`, `food`, `potion`, `mount` y objetos sin ranura.
- Nombres de objetos: `LocalizedNames` contiene códigos como `EN-US` y `ES-ES` y hasta 15 idiomas observados. Los nombres de categorías y habilidades se obtienen mediante las entradas establecidas de localización, por ejemplo `@MARKETPLACEGUI_ROLLOUT_SHOPCATEGORY_*`, `@MARKETPLACEGUI_ROLLOUT_SHOPSUBCATEGORY_*` y `@SPELLS_*`. Se conserva el código de idioma suministrado y solo se crea traducción si hay nombre inequívoco.
- Habilidades: los vínculos de `craftingspelllist.craftspell` contienen `@uniquename`, `@slots` (1–3 para activa, omitido en pasivas) y orden en el array. `@consumespell` identifica una habilidad de consumo. Se representa el grupo `active:1`, `active:2`, `active:3`, `passive` o `consume`; las asociaciones cuyo ID no exista en `spells.json` se omitirán de la importación para no inventar relaciones. Se encontró un ID de prueba ausente. La PK compuesta por objeto, habilidad y grupo conserva asociaciones explícitas y evita duplicados.

El árbol de la revisión no contiene un archivo de licencia. Se trata de datos publicados por la comunidad sin atribuirles carácter oficial ni presumir licencia de redistribución. Esta feature solo versiona esquema y metadatos de origen; la descarga y distribución de datos se evaluarán en la feature de importación.

Los identificadores UniqueName serán claves de interoperabilidad. La fuente podrá aportar traducciones en varios idiomas; cada nombre se guardará con locale, sin columnas por idioma. Una traducción ausente no invalidará el objeto.

### Modelos Prisma

Los modelos pertenecen a packages/database/prisma/schema.prisma:

- AlbionCatalogRelease: id, source, sourceRevision, sourceFile, sha256 y recordedAt. Restricción única sobre fuente, revisión y archivo.
- AlbionCategory: code estable basado en la ruta completa, parentCode nullable para jerarquía, orden opcional y relación con objetos.
- AlbionCategoryTranslation: categoryCode, locale y name; clave compuesta por categoría e idioma.
- EquipmentSlot: clave textual estable code para las ranuras catalogadas por la fuente.
- AlbionItem: uniqueName como clave primaria, categoría, ranura nullable, tier nullable, enchantmentLevel nullable o cero para el nivel base, isAvailable y referencia a la última revisión donde aparece.
- AlbionItemTranslation: itemUniqueName, locale y name; clave compuesta por objeto e idioma.
- AlbionSkill: uniqueName como clave primaria y disponibilidad/revisión observada.
- AlbionSkillTranslation: skillUniqueName, locale y name; clave compuesta por habilidad e idioma.
- AlbionItemSkill: itemUniqueName, skillUniqueName, grupo no nulo derivado de la ranura explícita y orden de elección opcional en el formato de origen; clave compuesta que impide duplicar la misma asociación.

La ubicación exacta de tier y encantamiento se ajustará a los valores que represente cada UniqueName en la fuente fijada. El identificador completo se conserva sin reconstruirlo desde esos campos. Solo se modelará una asociación item-skill si la fuente expone un vínculo inequívoco.

### Relaciones, integridad y actualización

Las relaciones de categoría y ranura serán opcionales donde el objeto no sea equipamiento o la fuente no determine el dato. Las asociaciones item-skill solo existirán para vínculos explícitos. Las traducciones se eliminarán junto con su entidad solo cuando la eliminación de esta sea válida; las actualizaciones ordinarias no borrarán entidades que puedan ser referenciadas por datos propios del gremio. Los objetos que ya no aparezcan se conservarán con isAvailable = false; su clave no se reciclará. La política de borrado de objetos catalogados será restrictiva para claves referenciadas.

El esquema mantendrá el catálogo vigente, no snapshots históricos completos. AlbionCatalogRelease registrará procedencia, no una versión de cada atributo. La feature posterior de importación será responsable de aplicar cambios en transacciones y marcar ausencias al completar una importación íntegra. Este esquema no incluirá precios ni datos de mercado.

### Migraciones y pruebas

Archivos previstos:

- Modificar packages/database/prisma/schema.prisma.
- Crear una migración versionada bajo packages/database/prisma/migrations/.
- Extender las pruebas PostgreSQL dedicadas existentes en apps/bot/test/prisma.integration.ts y sus fixtures si hacen falta para comprobar DDL, claves únicas, claves foráneas y conservación de IDs al retirar elementos.
- Actualizar packages/database/README.md con los modelos y comandos de migración acordados.

La verificación obligatoria es pnpm --filter bot test:integration con PostgreSQL de pruebas dedicado, además de lint, typecheck, unitarias, E2E y build indicados en docs/verification.md. La prueba de migración cubrirá una base vacía y una actualización en la que exista al menos un objeto previamente catalogado.

### Alternativa descartada

Se descarta guardar todo el volcado en una columna JSONB: dificultaría imponer integridad entre objeto, traducción, categoría y habilidad, y produciría consultas por locale inconsistentes. Se descarta almacenar una columna separada por idioma porque cada idioma nuevo exigiría una migración y un cambio de contrato; la clave compuesta por entidad e idioma mantiene las traducciones extensibles.

## Errores y límites

PostgreSQL rechazará claves foráneas inválidas, traducciones duplicadas para el mismo idioma, revisiones repetidas de un mismo archivo y asociaciones duplicadas. Las migraciones abortarán si falla el DDL, sin dejar un esquema parcial. Esta feature define el modelo y las migraciones; no descarga datos ni ejecuta actualizaciones de catálogo.
