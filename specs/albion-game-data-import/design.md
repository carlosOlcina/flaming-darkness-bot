# Diseño — Importación y actualización de datos estáticos de Albion

## 1. Fuente y control de revisiones (R3–R6, R15)

Se mantiene la decisión de [albion-game-data-schema](../albion-game-data-schema/design.md). La fuente comunitaria es [ao-data/ao-bin-dumps](https://github.com/ao-data/ao-bin-dumps) y el formato de referencia corresponde a la revisión `d277a5cf8a76535f1dccadbf35b36350ae2665aa` (26-11-2026).

| Ruta fija | SHA-256 de la revisión de referencia |
|---|---|
| `formatted/items.json` | `06f2b8845f2a72683feb5c7c7229a2c7a6a57eefa71ba7af80d3a4d9b320fdcb` |
| `items.json` | `9b6346d1ed5cc9be2dde9af54cb47ade1d94dd9efeaafb099cdf38e5a185b956` |
| `spells.json` | `0ca66d6feb5bf8bee9adfb7b032998e4b1a868d1b1c5f4c3f3a62d5fb229a0ca` |
| `localization.json` | `6be23525d2ebacb4bd817295a5be301351b5433567511e62a99e13d4a94c462d` |

- La CLI exige el SHA Git completo de 40 caracteres hexadecimales en minúsculas. Cada URL se construye a partir del patrón fijo `https://raw.githubusercontent.com/ao-data/ao-bin-dumps/<revision>/<path>`; se descargan únicamente las cuatro rutas de la tabla. El origen registrado en PostgreSQL es `https://github.com/ao-data/ao-bin-dumps`.
- El SDK comprueba HTTP exitoso, lectura completa, UTF-8 y JSON de cada respuesta. Calcula SHA-256 de los bytes antes de decodificarlos. Para la revisión fija compara además las cuatro huellas conocidas. Se imponen tiempos de espera finitos y se rechazan redirecciones a orígenes distintos de los aprobados. Se conservan las huellas en la memoria del proceso hasta terminar.
- Un SHA de Git identifica contenido y carece de orden cronológico por sí mismo. Para una primera carga se admite la revisión de referencia o un descendiente suyo. Para actualizar, la CLI exige `--expected-current <sha>` con la revisión que el operador espera encontrar en PostgreSQL. El SDK verifica mediante `GET https://api.github.com/repos/ao-data/ao-bin-dumps/compare/<base>...<head>` que el SHA solicitado es idéntico al de referencia o avance respecto al SHA base (estado `ahead`, SHA de base coincidente y respuesta válida). La base para comparar es el valor de `--expected-current` o la referencia fija cuando se omite. La identidad de la revisión base con la solicitada permite comprobar reintentos sin petición de comparación. Estados `behind`, `diverged`, respuestas desconocidas, fallos HTTP o límites de servicio se rechazan sin escrituras. La comprobación de la revisión efectiva bajo bloqueo se describe en la sección 4.
- No se utilizan nombres de ramas mutables, ni endpoints de precios, ni rutas arbitrarias del usuario. La ejecución es explícita. El README advierte de que la revisión examinada carece de un archivo de licencia, identifica su procedencia comunitaria y deja al operador la verificación de las condiciones de uso para el entorno en que descargue los datos. El código y las pruebas versionan el formato, los metadatos de origen y ejemplos sintéticos mínimos. Los volcados descargados no se versionan ni se incluyen en distribuciones del proyecto.

## 2. Arquitectura y contratos públicos (R1, R3, R6–R12, R22)

El CLI es el consumidor independiente de dos paquetes del workspace. `packages/albion-sdk` conoce el formato del proveedor y normaliza datos sin Prisma ni NestJS. `tools/game-data-importer` coordina la descarga, validación, persistencia y presentación del resultado. `packages/database` mantiene el esquema y el cliente.

```text
CLI import
  -> SDK: comprobar revisión, descargar, validar y normalizar
  -> Prisma (paquete database): guardar revisión completa
  -> CLI: presentar resultado y liberar conexión
```

### Contratos del SDK

Se amplía el export existente `@flaming-darkness/albion-sdk/game-data`. Los tipos de entrada desconocidos se validan con Zod antes de usarlos y los contratos independientes de Prisma incluyen:

- `SourceFilePath`: unión literal de las cuatro rutas fijas.
- `SourceFile`: `{ path: SourceFilePath; sha256: string; bytes: Uint8Array }`.
- `SourceSnapshot`: `{ source: string; revision: string; files: readonly SourceFile[] }`.
- `SupportedLocale`: unión literal `"EN-US" | "ES-ES"`.
- `LocalizedName`: `{ locale: SupportedLocale; name: string }`.
- `CatalogCategory`: `{ code: string; parentCode: string | null; sortOrder: number | null; names: readonly LocalizedName[] }`.
- `CatalogSkill`: `{ uniqueName: string; names: readonly LocalizedName[] }`.
- `CatalogItemSkill`: `{ skillUniqueName: string; group: "active:1" | "active:2" | "active:3" | "passive" | "consume"; sortOrder: number | null }`.
- `CatalogItem`: `{ uniqueName: string; categoryCode: string | null; slotCode: string; tier: number | null; enchantmentLevel: number | null; names: readonly LocalizedName[]; skills: readonly CatalogItemSkill[] }`.
- `NormalizedCatalog`: fuente, revisión, lista de metadatos `{ path; sha256 }` de archivo, categorías, códigos de ranura, objetos equipables seleccionados, habilidades vinculadas y diagnósticos de omisiones. Los IDs de procedencia de Prisma se resuelven durante la carga.

Contratos de funciones:

```ts
verifyRevisionOrder(baseRevision: string, revision: string, fetcher?: typeof fetch): Promise<void>
downloadCatalog(revision: string, fetcher?: typeof fetch): Promise<SourceSnapshot>
normalizeCatalog(snapshot: SourceSnapshot): NormalizedCatalog
```

La función de descarga admite la inyección de `fetch` para simular respuestas HTTP en tests. El ejecutable de producción utiliza `globalThis.fetch`, sin un modo de datos simulados ni un selector de origen alternativo. `normalizeCatalog` comprueba que las cuatro rutas aparezcan exactamente una vez, valida la estructura y realiza la transformación determinista. Los diagnósticos incluyen código, entidad, ruta de origen y recuento; no son entidades inventadas.

### Validación y normalización (R6–R12)

La revisión de referencia permite comprobar las formas concretas de los contenedores mientras se implementan los esquemas Zod. Los atributos consumidos se enumeran a continuación. Se toleran atributos adicionales del proveedor y las formas reales de lista, singleton u omisión que admita ese formato XML convertido a JSON. Una identidad ausente, un tipo incompatible en un atributo consumido, un valor fuera del rango o una contradicción en una identidad requerida produce un error de validación con ruta de archivo y entidad. La fuente distingue atributo ausente de valor inválido.

| Archivo / campo | Regla de normalización |
|---|---|
| `formatted/items.json`, `UniqueName` | Es el conjunto autorizado de candidatos a objetos y variantes. Se seleccionan para catálogo los candidatos con ranura efectiva; se preserva exactamente su ID completo en `uniqueName`. Se rechazan IDs vacíos o duplicados en este conjunto. El listado de objetos y el conjunto bruto de definiciones de habilidades del volcado deben ser no vacíos. |
| `formatted/items.json`, `LocalizedNames` | Diccionario de código de idioma a nombre; para los objetos seleccionados se conservan exclusivamente los códigos exactos `EN-US` y `ES-ES` y sus nombres inequívocos no vacíos. La ausencia de ambos idiomas implica cero traducciones. |
| `items.json`, fichas `@uniquename` | Índice por ID de ficha, recorriendo las familias de objetos presentes en el formato de referencia y excluyendo el árbol de categorías. El ID exacto tiene prioridad; para una variante se cruza su parte base con la ficha que declara el nivel en `enchantments.enchantment`. Atributos explícitos de la variante prevalecen donde existan. Un candidato cuya definición sea insuficiente para determinar la ranura efectiva queda excluido del catálogo. La ausencia de ficha utilizable genera aviso. |
| `@tier`, `enchantments.enchantment` | Se leen como enteros del formato de origen (incluidas las cadenas numéricas del volcado). El nivel base es 0 cuando existe una definición de encantamientos, y las variantes utilizan el nivel explícito correspondiente a su sufijo `@n`. Los rangos constatados son tier 1–8 y encantamiento 0–4. La ficha sin nivel deja tier o encantamiento nulo. Discrepancias entre IDs y niveles declarados son errores, salvo ausencia de la ficha o del nivel en la fuente, en cuyo caso los candidatos con ranura efectiva conservan su ID formateado, nivel no verificable nulo y aviso. |
| `items.shopcategories`, `@id`, `@value` | Se recorre la jerarquía respetando el orden de los nodos. La ruta completa de `@id` separada por `/` identifica cada categoría. El padre debe ser su ruta inmediata o nulo para raíz. Los códigos de un segmento se repiten bajo padres distintos. El orden ordinal del origen se conserva si existe. |
| `@shopcategory`, `@shopsubcategory1`…`3` | Se construye la ruta jerárquica de la ficha con los segmentos explícitos. Si falta un intermedio o no existe la ruta generada en el árbol, `categoryCode` queda nulo; un caso sin ruta completa genera diagnóstico. |
| `@slottype` | Se conserva el código de ranura de origen y se deduplica el catálogo de ranuras observadas. Si falta la ranura efectiva tras resolver la definición aplicable, el candidato queda excluido del conjunto de objetos y sus traducciones y asociaciones. |
| `spells.json`, `spells.activespell`, `passivespell`, `togglespell` | Se indexan las definiciones válidas por `@uniquename` de estas familias. Definiciones contradictorias de la misma identidad producen error. Las habilidades normalizadas se seleccionan posteriormente por los vínculos explícitos con equipables. |
| `localization.json`, `tmx.body.tu[].@tuid`, `tuv[].@xml:lang`, `seg` | Se indexan las entradas de localización por clave exacta y los códigos de idioma `EN-US` y `ES-ES`. Para las categorías se considera primero la clave nominal explícita de `@value` cuando pertenece a las familias observadas. Si no está presente, se buscan por igualdad exacta las claves `@MARKETPLACEGUI_ROLLOUT_SHOPCATEGORY_<ID>` en raíces y `@MARKETPLACEGUI_ROLLOUT_SHOPSUBCATEGORY_<ID>` en descendientes, con el token de ID/valor textual en mayúsculas. Para las habilidades seleccionadas por sus asociaciones con equipables se consultan por igualdad exacta `@SPELLS_<ID>` o `@SPELLS_<ID>_NAME`, excluyendo claves de descripción. Si varias claves candidatas producen nombres distintos para el mismo código e idioma, o no hay correspondencia inequívoca, se omite esa traducción con aviso. El mapeo se contrasta con la revisión de referencia durante la implementación y las formas adicionales requieren evidencia del origen. Nunca se genera un nombre por traducción automática ni por aproximación de IDs. |
| `craftingspelllist.craftspell`, `@uniquename`, `@slots` | Se conservan únicamente los vínculos explícitos de la definición aplicable a un objeto o variante equipable. `@slots` explícito 1, 2 o 3 da `active:n`; la omisión en pasivas da `passive`. Si una selección declara varias ranuras de forma explícita, se separan en los grupos declarados. `sortOrder` es el índice de origen (base cero) dentro del listado correspondiente. Los vínculos explícitos de variante sustituyen a los de la ficha base cuando se declaran como su lista de selección. Una lista omitida hereda la definición base aplicable. |
| `@consumespell` | En un objeto o variante equipable da el grupo `consume`, con orden nulo. |
| Referencias a habilidades | Se conserva únicamente una relación de un equipable cuyo ID exista en el índice de definiciones de habilidades de la misma revisión. Esta relación selecciona el ID para el conjunto de habilidades normalizadas. Si falta el destino, se omite el vínculo y se registra aviso. La identidad de asociación es objeto, habilidad y grupo; repeticiones idénticas se deduplican conservando la primera posición. |

### Selección de idiomas (R10, R12)

La lista cerrada de códigos admitidos para las traducciones normalizadas es `EN-US` (inglés) y `ES-ES` (español), tal como aparecen en la fuente. La comparación es exacta y conserva los códigos originales; los demás locales, sus variantes regionales y grafías alternativas quedan fuera del resultado. Esta regla se aplica uniformemente a objetos equipables, categorías y habilidades seleccionadas. La normalización valida el formato de origen y filtra nombres por idioma antes de elaborar las colecciones de salida. Cada idioma es independiente y opcional; si uno o ambos nombres faltan, están vacíos o resultan ambiguos, solamente se omite la traducción correspondiente según la política de diagnósticos existente. No se genera un nombre mediante otro idioma, traducción automática, fallback al ID ni transformación de código. La entidad permanece disponible si cumple sus demás condiciones de selección.

### Selección de objetos equipables y sus habilidades (R7–R12)

La condición de equipable se determina por el atributo efectivo de origen `@slottype` válido y no vacío, después de resolver el objeto o variante por las reglas de la tabla. Los códigos de ranura observados en la revisión fijada incluyen `mainhand` (arma), `offhand` (mano secundaria), `head` (cabeza), `armor` (pecho), `shoes` (pies), `cape` (capa), `bag` (bolsa), `mount` (montura), `potion` (poción) y `food` (comida). Se admiten otros códigos de ranura explícitos suministrados por una revisión válida del origen. Los recursos, materiales y demás candidatos sin ranura efectiva se excluyen del conjunto normalizado de objetos, traducciones de objeto y asociaciones de habilidades, incluso si disponen de nombre localizado o declaran vínculos. La normalización de todas las categorías y códigos de ranura de origen mantiene el contrato de R8; sus traducciones se ajustan a R10. Una categoría de tienda, un prefijo de nombre, un icono o la existencia de una habilidad en el volcado por sí solos carecen de valor probatorio para determinar si el objeto es equipable.

El SDK sigue este orden:

1. Validar todas las definiciones de habilidades de `spells.json` y construir un índice por ID de origen, manteniendo las reglas de identidades contradictorias.
2. Validar todos los candidatos del catálogo formateado, incluidos los que finalmente queden fuera. Resolver su ranura, listas de selección y habilidad de consumo efectivas de la definición base, encantamiento y ficha exacta según la precedencia documentada. Incorporar a `NormalizedCatalog.items` solo los candidatos con ranura efectiva, con sus traducciones y restantes atributos verificables. Cada variante conserva sus vínculos explícitos propios; una lista específica sustituye la correspondiente lista base y una lista omitida hereda la definición aplicable. La ausencia de una definición utilizable que permita probar su ranura excluye al candidato.
3. Para cada objeto o variante con ranura efectiva, seleccionar exclusivamente los vínculos explícitos de `craftingspelllist.craftspell` y `@consumespell` cuyo ID se resuelva en el índice validado. Los vínculos sin destino conservan el diagnóstico `UNRESOLVED_SKILL`. Los candidatos descartados por ausencia de ranura quedan excluidos aun cuando su ficha declare un vínculo.
4. Formar la unión de IDs de todas las asociaciones normalizadas de equipables. Solo estos IDs integran `NormalizedCatalog.skills` y reciben sus traducciones mediante las claves exactas de localización. Las habilidades de NPC, habilidades de otros orígenes y definiciones sin vínculo equipable quedan fuera de esa unión, aunque posean una definición y nombre traducido. Una habilidad compartida por distintas ranuras o variantes se conserva una sola vez. Las definiciones descartadas por alcance son datos válidos del proveedor y su ausencia del catálogo normalizado carece de carácter de error.

El catálogo vigente de objetos disponibles equivale exactamente a los candidatos formateados con ranura efectiva. El catálogo vigente de habilidades disponibles equivale exactamente a esa unión; los recuentos se calculan sobre el conjunto filtrado. El número de definiciones brutas del volcado fijado (9.080 en la inspección realizada durante la implementación) sirve como contraste de alcance, no como cantidad esperada de habilidades persistidas. El conjunto normalizado de habilidades puede quedar vacío si existe al menos un objeto equipable y el conjunto de entrada íntegro carece de asociaciones válidas con equipables. Una selección vacía de objetos equipables, aunque los listados brutos sean válidos, se clasifica como `INVALID_SNAPSHOT` y se rechaza antes de persistir, para evitar retirar en masa el catálogo por una fuente incompatible o sin equipo y preservar la identificación de la revisión vigente. La existencia de las cuatro fuentes y las definiciones brutas requeridas continúa siendo obligatoria.

Las colecciones de salida se ordenan de forma determinista por claves y los órdenes de origen permanecen en sus propios campos. Las categorías se ordenan topológicamente para persistir padres antes que hijos. Los nombres admitidos se deduplican por identidad y locale. Un conjunto incompleto de archivos, un JSON vacío, un contenedor requerido ausente o un listado principal vacío produce error, aunque otros archivos sean válidos. En la revisión fija se han observado 12.255 IDs de objetos y 1.105 rutas de categorías, que son referencias para verificar durante la implementación el mapeo completo de dicha revisión, no cifras exigidas a versiones posteriores.

## 3. CLI y contrato operativo (R1, R2, R21, R22)

Los siguientes comandos se ejecutan desde la raíz y requieren previamente las migraciones existentes:

```bash
pnpm --filter @flaming-darkness/database prisma:migrate:deploy
pnpm build
pnpm --filter @flaming-darkness/game-data-importer start --help
pnpm --filter @flaming-darkness/game-data-importer start import --revision d277a5cf8a76535f1dccadbf35b36350ae2665aa
pnpm --filter @flaming-darkness/game-data-importer start import --revision <new-sha> --expected-current <current-sha>
```

- `DATABASE_URL` es una variable de entorno explícita de la herramienta e identifica el PostgreSQL migrado. Se reutilizan `requireDatabaseUrl`, `createPrismaAdapter` y `PrismaClient` del paquete database. La CLI valida argumentos y conexión antes de descargar. No inicia NestJS ni el bot, ni ejecuta migraciones, ni carga el archivo de entorno de otra aplicación.
- Sin argumentos, con `--help` o con `-h` se presenta ayuda de uso (código 0) sin red ni conexión. Opciones repetidas, desconocidas o sin valor dan error de argumentos. Se conserva la entrada existente `dist/index.js` y la asignación de `process.exitCode`. El comando `import` pasa a ser asíncrono.
- `run(args: readonly string[], dependencies?: CliDependencies): Promise<CliResult>` coordina las fases; `CliDependencies` permite inyectar fuente, configuración y persistencia en pruebas. La entrada real adquiere las dependencias de producción y desconecta Prisma en `finally`.
- `CliResult`: mantiene `{ message: string; exitCode: number }`. La importación emite una sola línea JSON a stdout en éxito y una sola línea JSON a stderr en error. La ayuda permanece en texto.

Resultado de éxito (`exitCode=0`): `ImportReport`, con `status: "imported" | "unchanged"`, revisión, cuatro rutas y hashes, recuentos de objetos seleccionados por R7 y habilidades seleccionadas por R9, vigentes y retirados, categorías, ranuras, traducciones admitidas por R10 y asociaciones del conjunto importado, más resumen de diagnósticos por código. En un reintento sin cambios se consultan los mismos recuentos efectivos y se conserva la procedencia existente.

| Código | Error / salida |
|---|---|
| 1 | `INVALID_ARGUMENTS` o `INVALID_CONFIGURATION`: falta o error de argumento/URL. |
| 2 | `SOURCE_ERROR`: transporte, HTTP, tiempo de espera, lectura o fallo verificando el orden en origen. |
| 3 | `INVALID_SNAPSHOT`: JSON, hash de referencia, esquema o relaciones requeridas inconsistentes. |
| 4 | `REVISION_CONFLICT` o `IMPORT_BUSY`: revisión obsoleta, divergente, estado vigente inesperado, hashes de procedencia en conflicto o importación concurrente activa. |
| 5 | `PERSISTENCE_ERROR`: conexión, esquema sin migrar, estado persistido inconsistente o escritura fallida. |

El error incluye `{ status: "error", code, revision?, message }`, indicando fase y entidad/archivo cuando proceda. Los errores y diagnósticos de usuario nunca incluyen credenciales, URL de conexión, respuestas completas del proveedor ni stack trace. La desconexión de la base se ejecuta en todos los flujos que hayan creado cliente.

## 4. Persistencia y estrategia de actualización (R5, R13–R20)

Se reutilizan los nueve modelos y migraciones de `packages/database`. No se añade una tabla de historial ni se redefine la identidad de un objeto. Se publica la operación interna:

```ts
persistCatalog(
  client: PrismaClient,
  catalog: NormalizedCatalog,
  expectedCurrentRevision: string | null,
): Promise<ImportReport>
```

### Unidad atómica y concurrencia

1. Descargar y normalizar los cuatro archivos completos antes de abrir una transacción de escritura. Validar que la selección de objetos equipables contenga al menos una identidad; una entrada vacía recibida directamente en la operación de persistencia también se rechaza antes de escribir. Validar todas las claves y referencias recogidas, así como los hashes de referencia y su orden Git mediante el SDK.
2. Abrir una única transacción interactiva de PostgreSQL con Prisma, aislamiento `ReadCommitted`, plazo y espera explícitos acordes al tamaño del catálogo (15 minutos máximo de operación, 10 segundos para adquirir conexión). Adquirir en dicha transacción un bloqueo consultivo exclusivo de ámbito PostgreSQL mediante `pg_try_advisory_xact_lock` y una clave fija del importador. Si la adquisición devuelve falso, terminar sin escribir y devolver `IMPORT_BUSY`. El bloqueo se libera en el commit o rollback. Las consultas de revisión se ejecutan después de adquirirlo.
3. Identificar la revisión vigente de manera independiente de las fechas y del orden lexicográfico del SHA. Cada revisión confirmada contiene al menos un objeto disponible. Todos los objetos disponibles apuntan al registro de `formatted/items.json`, que determina la revisión vigente. Si existen habilidades disponibles, todas apuntan al registro de `spells.json` de la misma fuente/revisión. La ausencia total de habilidades disponibles es un estado explícito válido del conjunto filtrado. Se comprueba que las filas de procedencia de la revisión vigente contienen exactamente las cuatro rutas, incluida `spells.json` aunque el catálogo vigente de habilidades esté vacío. Se considera inicial el estado vacío de catálogo y procedencia. Una mezcla de revisiones activas, un estado incompleto o una fuente distinta genera error de persistencia.
4. Si la revisión solicitada ya está registrada, comparar las cuatro rutas y hashes. Una diferencia genera conflicto de origen. Si es exactamente la vigente e igual byte a byte, devolver `unchanged` sin escrituras y sin actualizar fechas. Si es una revisión registrada que ya no es vigente, devolver conflicto. Para una nueva revisión, exigir que la revisión actual coincida con `expectedCurrentRevision`. La ausencia de dicho argumento solo se admite en la primera importación o en la repetición idéntica de la revisión vigente. La verificación de orden en origen y el control bajo bloqueo impiden regresiones y sobrescrituras por operarios concurrentes.
5. Crear los cuatro registros `AlbionCatalogRelease` dentro de la transacción, uno por ruta de la revisión. Para los objetos utilizar el ID de procedencia de `formatted/items.json`, y para habilidades el de `spells.json`. Los archivos de detalles y localización conservan su propio registro de procedencia asociado a la misma revisión.
6. Aplicar en orden categorías (padres primero), ranuras, habilidades, objetos, traducciones y asociaciones. Insertar o actualizar por claves declaradas. Reconciliar las traducciones y asociaciones de elementos presentes con sus nuevas listas: se actualizan nombres/orden de existentes, se insertan nuevas y se eliminan únicamente las que han desaparecido de esos elementos presentes. Para las traducciones de objetos y habilidades presentes/disponibles y categorías presentes, también se eliminan las filas de idiomas distintos de `EN-US` y `ES-ES` que pudieran existir, pues están fuera de la lista normalizada. Las traducciones previamente almacenadas de entidades retiradas o categorías ausentes se conservan según la política histórica de este diseño. La repetición de una revisión vigente con los mismos cuatro hashes conserva su comportamiento idempotente. Las cargas reales anteriores se realizaron únicamente en esquemas descartables, por lo que este cambio no requiere recuperar datos de una base persistente de la misma revisión.
7. Marcar los objetos y habilidades presentes como disponibles y actualizar su `lastSeenReleaseId`. Los anteriormente disponibles ausentes del conjunto nuevo reciben `isAvailable=false`, conservando su último `lastSeenReleaseId` y sus traducciones y asociaciones anteriores. Un objeto previamente importado se retira igualmente si, aun figurando en el listado formateado, pierde su ranura efectiva en la nueva revisión. Conserva su PK, atributos de última observación (incluida su última ranura), procedencia, traducciones, relaciones históricas y referencias externas. Al recuperar ranura efectiva, la misma fila se reactiva y se actualizan sus atributos y relaciones. Una habilidad previamente importada cuya definición permanezca en `spells.json` se retira igualmente si pierde su último vínculo válido con un equipable de la nueva revisión. Un vínculo eliminado de un objeto presente se reconcilia como relación obsoleta. La retirada conserva la identidad, metadatos de última observación y referencias externas de la habilidad. La reaparición de un objeto o la recuperación de un vínculo válido con un equipable restaura disponibilidad, nueva procedencia y atributos y relaciones actuales utilizando la misma PK.
8. Conservar categorías y ranuras retiradas (el esquema carece de indicador de disponibilidad para estas tablas). Conservar todas las entradas históricas de procedencia. El importador accede exclusivamente a las tablas del catálogo; no altera tablas de gremio ni elimina entidades catalogadas susceptibles de tener referencias persistentes. Si una restricción de un futuro consumidor impide retirar una relación obsoleta, la transacción falla íntegramente en vez de eliminar la referencia externa.
9. Calcular el resultado en la misma transacción; únicamente emitir éxito después de que Prisma confirme el commit. Cualquier excepción revierte también metadatos de procedencia, modificaciones y marcas de retirada. Un fallo de conexión tras un posible commit se trata como error de persistencia; el operador puede reintentar el mismo SHA y obtener `unchanged` si la confirmación se alcanzó.

### Volumen de datos

El conjunto contiene miles de objetos con traducciones en hasta dos idiomas. Las operaciones de escritura y reconciliación trabajan por lotes acotados de hasta 500 filas (o menos si lo requieren los parámetros de consulta). Para altas/actualizaciones masivas se utilizan sentencias PostgreSQL parametrizadas mediante `Prisma.sql` y sus helpers, con tablas, columnas y claves de conflicto explícitas. Se reutilizan las operaciones de Prisma para selecciones, borrado de relaciones obsoletas acotadas y recuentos. Se mantienen los lotes dentro de la misma transacción y se evitan consultas fila a fila. La preparación de la descarga no guarda los volcados en el repositorio. La referencia de origen y su tamaño sirven para comprobar la viabilidad manual durante la implementación mediante el comando de descarga explícita sobre una base de desarrollo descartable.

## 5. Archivos y dependencias

| Ruta | Cambio previsto |
|---|---|
| `packages/albion-sdk/src/game-data/index.ts` | Exportar contratos y funciones de datos estáticos. |
| `packages/albion-sdk/src/game-data/source.ts` | Fuente y rutas fijas, hash, descarga y comparación de revisiones. |
| `packages/albion-sdk/src/game-data/schemas.ts` | Esquemas Zod para los cuatro formatos. |
| `packages/albion-sdk/src/game-data/types.ts`, `normalize.ts` | Tipos normalizados, índices de identidades y mapeo de catálogo. |
| `packages/albion-sdk/package.json`, `README.md`, `test/game-data.test.ts` | Zod como dependencia de este consumidor real; Vitest de desarrollo y tareas de evaluación de sus tests; documentación y pruebas unitarias. |
| `tools/game-data-importer/src/cli.ts`, `index.ts` | Argumentos, ciclo de vida, resultados y configuración. |
| `tools/game-data-importer/src/persist-catalog.ts` | Transacción y persistencia masiva. |
| `tools/game-data-importer/src/types.ts` | Contratos de CLI y reporte de importación. |
| `tools/game-data-importer/package.json`, `README.md`, `test/cli.test.ts` | Dependencias reales `@flaming-darkness/albion-sdk` y `@flaming-darkness/database` mediante `workspace:*`, documentación y pruebas de CLI. |
| `tools/game-data-importer/test/catalog.integration.ts`, `vitest.config.integration.ts` | Suite dedicada con PostgreSQL real, fixtures sintéticos y configuración que excluye integración de tests ordinarios. |
| `tools/game-data-importer/test/fixtures/`, `packages/albion-sdk/test/fixtures/` | Ejemplos sintéticos mínimos del formato en tests, con dos o más revisiones reproducibles; se compartirán mediante archivos de fixture de test si alguna representación se repite. |
| `packages/database/src/prisma-adapter.ts` | Opción de esquema explícita para la conexión aislada de integración, preservando la firma existente para los consumidores habituales. |
| `packages/database/src/test-database-url.ts`, `packages/database/package.json`, `apps/bot/test/prisma-test-database.ts` | Compartir la validación existente de `TEST_DATABASE_URL` mediante una entrada de test-support del paquete database. El helper del bot conserva la misma interfaz. |
| `packages/database/README.md`, `docs/verification.md`, `pnpm-lock.yaml` | Documentar la operación, la nueva suite y actualizar el lockfile. |
| `turbo.json` | Ajustar las dependencias de tareas del importador si el grafo existente no garantiza construir las declaraciones de sus dos paquetes antes de lint, test y build. |

Se preservan el build TypeScript NodeNext y los exports ESM actuales. Las dependencias y tests nuevos deben ser descubiertos por `pnpm test`, con los imports relativos terminados en `.js`.

## 6. Pruebas y aislamiento

- Los tests ordinarios de SDK y CLI emplean datos sintéticos y `fetch` inyectado. Comprueban formato, normalización, procedencia, códigos de error y órdenes de revisión, sin descargar datos reales ni conectarse a PostgreSQL.
- La suite del importador ejecuta `pnpm --filter @flaming-darkness/game-data-importer test:integration` con `TEST_DATABASE_URL` explícita, validada con las mismas reglas que la suite existente del bot (host de loopback, puerto explícito, base `flaming_darkness_test`, ausencia de parámetros adicionales). Se construyen los paquetes, se aplican las migraciones reales mediante la CLI de database a un esquema aleatorio de prueba, y el cliente Prisma utiliza ese esquema. El fixture de conexión pertenece a la prueba, nunca a configuración de producción. Cada caso usa datos reproducibles con independencia entre tests; en `finally` se cierran conexiones y se elimina exclusivamente el esquema creado por la prueba.
- Las pruebas de persistencia ejecutan el normalizador y la operación real de persistencia del importador sobre el catálogo migrado con SHAs y bytes sintéticos separados de la revisión fija. Las pruebas de comparación y de descarga usan respuestas HTTP inyectadas. Incluyen fixtures con habilidades de NPC o no referenciadas y vínculos exclusivos de objetos sin ranura. Se verifica su ausencia de AlbionSkill, traducciones y asociaciones, la exclusión inicial de candidatos sin ranura y sus traducciones, la retirada y reactivación al perder y recuperar ranura efectiva o el último vínculo de una habilidad con un equipable, incluso con cero habilidades disponibles. Se rechazan las selecciones sin objetos equipables, preservando la revisión y los datos previos. Los fixtures incluyen las dos traducciones admitidas, otros códigos de idioma y ausencias de traducción en los tres tipos de entidad; se comprueba que las filas de los idiomas excluidos no se crean inicialmente, se reconcilian para entidades vigentes y se preserva el estado histórico de entidades retiradas. Incluyen una tabla de prueba externa con FK restrictiva a objetos y habilidades, simulando las referencias del gremio sin introducir sus modelos. Se usa una restricción de prueba que falla durante una escritura tardía para comprobar rollback de la carga completa. La concurrencia se comprueba con clientes Prisma independientes y resultados de revisión esperada. Se comparan filas persistidas y hashes, no solamente resultados de ejecución.
- Se preservan las pruebas de PostgreSQL existentes del bot. Los comandos de integración se ejecutan de forma secuencial con el build concluido. La suite del importador es obligatoria para esta feature y se añade a `docs/verification.md`.

## 7. Alternativas descartadas

- Descargar cuatro archivos de la rama más reciente: una actualización de la rama entre peticiones podría combinar versiones incompatibles y dificultaría reproducir los datos. Fijar los cuatro archivos por SHA de Git evita ese problema.
- Vaciar las tablas y reconstruirlas o confirmar cada lote por separado: las referencias del gremio podrían romperse y una importación fallida dejaría datos visibles de varias revisiones. Una transacción integral, claves estables y retirada lógica mantienen la coherencia.
- Ejecutar la importación durante el arranque de NestJS: haría depender la disponibilidad del bot de la red, del volumen del catálogo y de las actualizaciones. La CLI permite planificar la operación independientemente.
