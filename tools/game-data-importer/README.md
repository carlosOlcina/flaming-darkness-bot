# game-data-importer

CLI TypeScript para importar explícitamente los datos estáticos de Albion en PostgreSQL. Requiere Node.js compatible con el proyecto, pnpm y una base migrada. La CLI se ejecuta independientemente del backend.

## Configuración e importación inicial

Define `DATABASE_URL` en el entorno de la herramienta como una URL PostgreSQL válida; configura el esquema mediante el parámetro `schema` cuando proceda. Para desarrollar localmente, inicia `docker compose up -d --wait` desde la raíz; la URL predeterminada es `postgresql://flaming_darkness_dev:flaming_darkness_dev@127.0.0.1:5432/flaming_darkness_dev`, según el [README raíz](../../README.md). No se carga el entorno del bot y la herramienta no aplica migraciones automáticamente.

Desde la raíz:

```bash
pnpm --filter @flaming-darkness/database prisma:migrate:deploy
pnpm build
pnpm --filter @flaming-darkness/game-data-importer start --help
pnpm --filter @flaming-darkness/game-data-importer start import --revision d277a5cf8a76535f1dccadbf35b36350ae2665aa
```

La fuente comunitaria es [ao-data/ao-bin-dumps](https://github.com/ao-data/ao-bin-dumps). Esa revisión de referencia fija los cuatro archivos `formatted/items.json`, `items.json`, `spells.json` y `localization.json`; sus SHA-256 constan en la [especificación](../../specs/albion-game-data-import/design.md). La revisión examinada carece de un archivo de licencia. Comprueba las condiciones de uso aplicables a tu entorno antes de descargar. Los volcados descargados no se versionan ni se incluyen en distribuciones del proyecto.

## Alcance del catálogo

Se conservan únicamente los objetos y variantes de `formatted/items.json` con ranura efectiva explícita en origen. La selección de habilidades utiliza únicamente las asociaciones explícitas válidas de objetos con ranura efectiva del origen (`@slottype`): arma, mano secundaria, cabeza, pecho, pies, capa, bolsa, montura, poción, comida y otros códigos de ranura explícitos. Las variantes heredan los atributos y vínculos aplicables de su ficha base, con prioridad para sus definiciones específicas.

Las habilidades de NPC y otras definiciones sin un vínculo válido con un equipable quedan fuera de la carga, junto con sus traducciones. Los objetos sin ranura y sus traducciones y asociaciones quedan fuera. Solo se importan nombres EN-US y ES-ES de objetos, categorías y habilidades; cada idioma es opcional, sin fallback. Las habilidades compartidas se importan una sola vez.

## Actualización o reintento

```bash
pnpm --filter @flaming-darkness/game-data-importer start import --revision <new-sha> --expected-current <current-sha>
```

Utiliza SHA Git completos de 40 caracteres hexadecimales en minúsculas. Se comprueba el historial de GitHub, que debe ser un avance de la revisión esperada. Una revisión divergente, antigua o no verificable se rechaza antes de escribir. Una actualización exige la revisión que realmente está vigente en PostgreSQL. Si hubo un conflicto, consulta el catálogo y vuelve a ejecutar con la revisión vigente y una revisión posterior válida.

Repetir exactamente la revisión vigente devuelve `unchanged` sin modificaciones. El reintento puede usar el mismo comando original. Los objetos y habilidades ausentes quedan indisponibles, conservando su identidad, referencias y última procedencia observada; si reaparecen, vuelven a estar disponibles. Cada carga utiliza una única transacción y un bloqueo consultivo de PostgreSQL.

Cuando un objeto pierde su ranura, se retira conservando su identidad y nombres históricos; se reactiva si recupera una ranura. Cuando una habilidad pierde su último vínculo válido con un equipable, queda retirada aunque su definición siga en el volcado. Si recupera un vínculo válido, se reactiva con la misma identidad. Una revisión íntegra puede tener cero habilidades disponibles y seguir admitiendo reintentos y actualizaciones. Una revisión sin objetos equipables se rechaza como INVALID_SNAPSHOT.

## Resultado

Un éxito emite una línea JSON a stdout con estado `imported` o `unchanged`, revisión, rutas y hashes, recuentos de objetos/habilidades vigentes y retirados, categorías, ranuras, traducciones y asociaciones importadas, y recuentos de diagnósticos por código. La ayuda permanece en texto.

`availableSkills` cuenta exclusivamente las habilidades seleccionadas por vínculos equipables en la revisión vigente, mientras que `retiredSkills` cuenta las habilidades anteriormente importadas que han perdido todos sus vínculos válidos. Las definiciones ajenas al alcance que nunca se importaron no se cuentan como retiradas.

Los errores emiten una línea JSON a stderr con `status: "error"`, código, revisión si procede y mensaje. No se incluyen credenciales.

| Salida | Código |
|---|---|
| 0 | Éxito o ayuda |
| 1 | INVALID_ARGUMENTS, INVALID_CONFIGURATION |
| 2 | SOURCE_ERROR |
| 3 | INVALID_SNAPSHOT |
| 4 | REVISION_CONFLICT, IMPORT_BUSY |
| 5 | PERSISTENCE_ERROR |

Ante un error de persistencia, la carga se revierte. Si se perdió la conexión durante la confirmación, repetir la misma revisión permite determinar si quedó aplicada.

## Exportación de identidades para iconos

Tras importar un catálogo válido, `node tools/game-data-importer/dist/index.js export-assets` desde la raíz exporta únicamente la revisión vigente y los identificadores disponibles de objetos y habilidades a stdout en formato JSON 1. La lectura usa una transacción de aislamiento Repeatable Read y comprueba la procedencia de la revisión. Los retirados quedan excluidos y una lista de habilidades vacía es válida. Un catálogo vacío o incoherente produce un error saneado en stderr con código 5, sin emitir manifiesto utilizable. El comando usa DATABASE_URL y no descarga ni modifica el catálogo.

Guarda la salida en `catalog-assets.json` (PowerShell 7+ o shell con redirección UTF-8), tras verificar el código de salida. Consulta [asset-importer](../asset-importer/README.md) para el procesamiento Rust independiente y configuración local compatible con S3.

## Pruebas

```bash
pnpm --filter @flaming-darkness/game-data-importer test
pnpm --filter @flaming-darkness/game-data-importer test:integration
```

La suite de integración utiliza la base PostgreSQL local descartable documentada en el [README raíz](../../README.md) y exige `TEST_DATABASE_URL` explícita. Desde la raíz, inicia `docker compose --profile test up -d --wait postgres-test` y comprueba su disponibilidad con `docker compose exec -T postgres-test pg_isready -h postgres-test -U prisma_test -d flaming_darkness_test`. Ejecuta primero `pnpm build` y utiliza la URL `postgresql://prisma_test:prisma_test@127.0.0.1:55432/flaming_darkness_test` en el entorno del proceso. En el README raíz se documentan los comandos para PowerShell y shell, así como la ejecución secuencial de ambas suites. Los casos crean esquemas aleatorios exclusivos, aplican las migraciones existentes y eliminan sus esquemas al finalizar. Los datos de prueba son sintéticos. Finaliza la instancia temporal con `docker compose stop postgres-test` y `docker compose rm -f postgres-test`.
