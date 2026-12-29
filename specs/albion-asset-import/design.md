# Diseño — Procesamiento e importación de assets de Albion a S3

## 1. Fuente y formatos (R5–R9)

Se propone el servicio Render alojado por Sandbox Interactive en `render.albiononline.com`, anunciado para herramientas comunitarias en junio de 2020. Su interfaz pública devuelve PNG de objetos y habilidades a partir de sus identificadores. Se utilizan exclusivamente las identidades del catálogo de equipables y habilidades ya importado en PostgreSQL.

| Clase | Petición HTTPS GET | Tamaño solicitado |
| --- | --- | --- |
| `item` | `https://render.albiononline.com/v1/item/<id>.png?quality=1&size=217&locale=en` | 217 px |
| `skill` | `https://render.albiononline.com/v1/spell/<id>.png?size=172&locale=en` | 172 px |

El segmento `<id>` se codifica a partir del `uniqueName` original (sección 3), conservando el sufijo de encantamiento y usando calidad normal 1 para objetos. Se utiliza el idioma `en` en las solicitudes. El anuncio de 2020 describe encantamientos 0–3, mientras que la guía comunitaria de 2026 describe hasta 4; si el catálogo contiene `@4`, se solicita exactamente ese ID. El importador no solicita automáticamente un objeto base como sustituto.

Referencias consultadas el 28-12-2026:

- [Anuncio del equipo de Albion Online sobre los endpoints Render (02-06-2020)](https://forum.albiononline.com/index.php/Thread/131017-Update-on-API-New-Endpoints/).
- [Wiki de Albion Online, integración de las etiquetas personalizadas](https://wiki.albiononline.com/wiki/Help:Custom_AO_Editor_Tags), sobre iconos de objetos y el uso de la API. El anuncio remite también a [API:Render service](https://wiki.albiononline.com/wiki/API:Render_service), cuya página completa no estuvo accesible durante la consulta.
- [Guía comunitaria de Albion Free Market, 2026](https://albionfreemarket.com/articles/view/albion-online-api-guide), que documenta el uso de Render por ID, encantamientos hasta 4 y almacenamiento en caché del lado consumidor. Es evidencia comunitaria, no una garantía de servicio ni una autorización de redistribución.
- [Términos y condiciones de Albion Online](https://albiononline.com/terms_and_conditions) y [reglas oficiales del foro de Albion Online](https://forum.albiononline.com/index.php/Thread/208761-Albion-Online-Forum-Rules-Guidelines-Please-read-before-posting/). Identifican condiciones de uso y el contexto de herramientas comunitarias no comerciales. Antes de importar y servir iconos, el operador comprobará que la obtención, almacenamiento y uso previstos para su gremio cumplen las condiciones aplicables y los derechos de los titulares; la exposición pública de una API no acredita por sí sola derechos de redistribución. El README identificará a Sandbox Interactive como titular de los recursos de Albion Online y la naturaleza independiente de la herramienta. Se versionan código, metadatos de procedencia y fixtures sintéticos propios.

Render puede modificar sus PNG sin revisión consultable. La revisión de la instantánea proviene del catálogo de datos, no de una versión de los gráficos. El resultado representa el icono que el proveedor devuelve al solicitar una identidad determinada. La CLI verifica formato, límites e identidad solicitada, pero una imagen genérica servida con estado exitoso por el proveedor no puede identificarse inequívocamente por su contenido sin un contrato de origen adicional. Los consumidores contemplarán la ausencia de iconos en sus propias features.

### Obtención y procesamiento

- Una petición en curso como máximo, con un mínimo de 500 ms entre comienzos de peticiones, incluidos reintentos. No se conoce una cuota contractual del proveedor.
- Tiempo máximo de 30 s por petición, incluida la lectura del cuerpo; TLS verificado, origen fijo y redirecciones rechazadas. La longitud declarada y el cuerpo recibido se limitan a 8 MiB. Se valida estado 200, tipo MIME `image/png` (se admiten parámetros MIME), firma y decodificación PNG. Límites de decodificación: ancho y alto entre 1 y 1024 px, y memoria de imagen acotada a 32 MiB.
- Hasta tres intentos totales por identidad ante errores de transporte, 408, 429 y HTTP 5xx, con espera inicial de 1 s (segunda espera 2 s). Para 429 prevalece una espera válida `Retry-After` mayor (segundos o fecha HTTP) hasta 60 s. Ante espera superior o 429 persistente, detener el lote y registrar identidades pendientes como no procesadas. Otros estados HTTP y errores de contenido fallan sin reintento.
- Descodificación a RGBA8 y ajuste proporcional mediante Lanczos3 (`image`), sin superar 128 px en ninguna dimensión ni ampliar imágenes de origen menores que el destino. Centrado sobre un lienzo RGBA transparente de 128 × 128 px; si un margen es impar, el píxel adicional se asigna a la derecha o abajo. Se codifica un PNG RGBA sin pérdidas adicionales y con parámetros fijos, sin marcas ni metadatos de origen. Se conserva la relación de aspecto. Los bytes se mantienen únicamente durante el procesamiento individual.

PNG conserva el alfa y es compatible con navegadores y Sharp ya establecido en `packages/image-renderer`. La dimensión uniforme de 128 × 128 px es una propuesta para el futuro panel y composición; otras calidades y tamaños quedan fuera de esta feature.

## 2. Contrato con el catálogo persistido (R1–R4, R18)

Rust queda desacoplado de PostgreSQL, Prisma y los paquetes TypeScript por una instantánea JSON exportada desde el importador de datos existente. `tools/game-data-importer` incorpora `export-assets`, que reutiliza `DATABASE_URL`, el adaptador Prisma, las constantes de procedencia y la comprobación de revisión vigente de `persist-catalog.ts`. Esta comprobación se extraerá a un módulo compartido con el persistidor conservando sus reglas actuales. La exportación usa una transacción de lectura con aislamiento `RepeatableRead` para recuperar revisión, procedencia e IDs de un mismo estado, incluso si otro proceso actualiza el catálogo. No hay migraciones ni escrituras a PostgreSQL.

Se recuperan `AlbionItem.uniqueName` y `AlbionSkill.uniqueName` con `isAvailable=true`. Se preservan IDs exactos sin deducir variantes ni usar traducciones. Los IDs de habilidades ya proceden de las asociaciones de equipables normalizadas en el catálogo. Se verifica la revisión vigente y los cuatro archivos de procedencia registrados. Una revisión sin objetos o una incoherente produce un resultado de error con código distinto de cero, sin instantánea en stdout. Una lista de habilidades vacía es válida si existen objetos.

Contrato del archivo intercambiado (identidades sintéticas):

```json
{
  "schemaVersion": 1,
  "catalogSource": "https://github.com/ao-data/ao-bin-dumps",
  "catalogRevision": "0123456789abcdef0123456789abcdef01234567",
  "items": ["FIXTURE_ITEM", "FIXTURE_ITEM@4"],
  "skills": ["FIXTURE_SKILL"]
}
```

- `schemaVersion` es entero 1; `catalogSource` es el origen establecido en `albion-game-data-import`; `catalogRevision` es un SHA Git hexadecimal de 40 caracteres en minúsculas.
- `items` tiene al menos un ID y `skills` puede estar vacío. Los IDs son válidos según la sección 3, sin repetición dentro de la misma clase. Dos clases pueden contener el mismo texto porque sus claves son distintas. Las listas se exportan ordenadas por ID y Rust procesa primero objetos y luego habilidades, por orden de bytes UTF-8. Solo se aceptan los campos del formato 1.
- El exportador valida que todos los IDs son representables por el contrato de claves antes de emitir la instantánea. Rust vuelve a validar el archivo completo al inicio, antes de construir clientes de red. El JSON es UTF-8 sin BOM, de hasta 16 MiB. Se excluyen URL, nombres localizados, rutas a objetos y credenciales.

Firma del auxiliar TypeScript: `exportAssetManifest(client: PrismaClient): Promise<AssetManifest>`. Se amplía la rama de argumentos y ayuda de `cli.ts`, conservando `import --revision ...` y sus resultados. El exportador entrega éxito JSON por stdout y fallos por stderr. Opción inválida o configuración ausente: código 1. Catálogo inválido o error de lectura: código 5, diagnóstico saneado.

Ejemplo PowerShell desde raíz, tras el build y con `DATABASE_URL` explícita:

```powershell
pnpm build
node tools/game-data-importer/dist/index.js export-assets > catalog-assets.json
$manifest = (Resolve-Path catalog-assets.json).Path
pnpm --filter @flaming-darkness/asset-importer cargo:run import --manifest $manifest
```

El README incluye un ejemplo equivalente en shell y usa la ruta absoluta porque Cargo se ejecuta en el directorio del paquete. Se genera de nuevo el manifiesto tras actualizar el catálogo. El archivo operativo se excluye de Git.

## 3. Identidad, claves y contrato de consumo (R3, R10–R11)

Cada identificador es una cadena UTF-8 válida entre 1 y 255 bytes (JS sin sustituciones de surrogates inválidos). Se rechazan caracteres de control ASCII (00–1F y 7F), barras `/` y `\`, identificadores compuestos exclusivamente por espacios ASCII (U+0020) y segmentos `.` y `..`. Se conserva el texto exacto, incluidas mayúsculas, Unicode y sufijos. Ninguna identidad se recorta, normaliza ni pasa a minúsculas. Se codifica cada byte que no forme parte de `A–Z a–z 0–9 - _ . ~` con escape hexadecimal RFC 3986 de dos dígitos en mayúsculas.

| Clase / ID | Clave S3 |
| --- | --- |
| `item`, `FIXTURE_ITEM` | `albion/v1/items/FIXTURE_ITEM.png` |
| `item`, `FIXTURE_ITEM@4` | `albion/v1/items/FIXTURE_ITEM%404.png` |
| `skill`, `FIXTURE_ITEM` | `albion/v1/skills/FIXTURE_ITEM.png` |

El prefijo `v1` identifica el contrato de representación y extensión, no una revisión del catálogo ni de Render. La codificación es inyectiva entre IDs válidos, el separador de clase garantiza espacios de identidad independientes y la longitud resultante es inferior al máximo S3 de 1024 bytes. El texto generado es el valor literal de `Key` que se entrega al SDK S3; para acceso HTTP se codifica según el protocolo de URL adicionalmente. Se evita un mapeo basado en filesystem local.

```ts
// packages/albion-sdk/src/render/index.ts
export type AssetKind = "item" | "skill";
export function assetKey(kind: AssetKind, uniqueName: string): string;
```

```rust
// tools/asset-importer/src/key.rs
pub enum AssetKind { Item, Skill }
pub fn asset_key(kind: AssetKind, unique_name: &str) -> Result<String, AssetError>;
```

La función TS devuelve la clave literal o lanza `TypeError` para entradas inválidas y es pura, sin credenciales ni red. Se exporta mediante el subpath existente `@flaming-darkness/albion-sdk/render`. Los futuros consumidores web y renderer resuelven la clave sin consultar un manifiesto de resultados ni conocer el proveedor original. La obtención autorizada de URLs, proxy, cache y presentación se definirá en las features consumidoras. No se añade una dependencia de SDK a ninguna aplicación todavía.

Los dos lenguajes se validan con el mismo archivo de vectores sintéticos JSON para clases, mayúsculas, idéntico ID entre clases, encantamiento 0–4 explícito, guion, puntos, porcentaje, Unicode válido e identidades inválidas. Los clientes S3 reciben la clave literal y las URL de origen se comprueban aparte con la identidad codificada exactamente una vez.

## 4. Publicación compatible con S3 (R12–R21)

Se utiliza `aws-sdk-s3` con configuración explícita, SigV4 y direccionamiento por ruta (path-style). La [documentación del builder del SDK Rust](https://docs.rs/aws-sdk-s3/latest/aws_sdk_s3/config/struct.Builder.html) contempla endpoint personalizado, región, credenciales y path-style. Se utiliza un bucket ya creado, como el de desarrollo que describe el README raíz, sin creación automática, ACL pública, política de bucket ni eliminación de objetos.

| Variable | Contrato |
| --- | --- |
| `ASSET_S3_ENDPOINT` | Obligatoria. URL absoluta HTTP exclusivamente en loopback o HTTPS, sin usuario, contraseña, query ni fragmento y sin path distinto de `/`. |
| `ASSET_S3_BUCKET` | Obligatoria. Nombre apto para un bucket S3 estándar (3–63 caracteres ASCII, minúsculas, números, guiones y puntos), sin ARN ni barra; valida las reglas de nombre del bucket aplicables. |
| `ASSET_S3_REGION` | Obligatoria. Región de firma no vacía, p. ej. `us-east-1` en RustFS. |
| `ASSET_S3_ACCESS_KEY_ID` | Obligatoria y no vacía. |
| `ASSET_S3_SECRET_ACCESS_KEY` | Obligatoria y no vacía. |
| `ASSET_S3_SESSION_TOKEN` | Opcional. Si está presente, es un token temporal no vacío. |

La CLI utiliza exclusivamente estas variables, sin inferir valores de las credenciales Compose, perfiles, archivos .env, roles de instancia o metadatos de servicios cloud. El proveedor de credenciales para S3 se construye explícitamente con región y endpoint definidos por el operador. Los timeouts, reintentos y política TLS del cliente se acotan de manera documentada (máximo tres intentos, tiempo límite por operación de 60 s). No se incluyen valores sensibles en diagnóstico ni se propagan errores crudos de SDK, headers, URLs autenticadas o respuestas de red. El README enlaza el ejemplo local existente y explica el mapeo explícito de `DEV_S3_*` de desarrollo a `ASSET_S3_*` en el proceso host y la creación del bucket mediante rclone. No se añaden secretos ni defaults de destino.

### Reejecución y cambios

La importación conserva un objeto vigente por clase e ID en el prefijo `albion/v1/` del bucket. Tras descargar y procesar cada icono, calcula SHA-256 hexadecimal en minúsculas de los bytes PNG **de salida**. Un cambio en origen que no modifica el resultado tampoco requiere subirlo. Se ejecuta `HeadObject` sobre la clave calculada:

1. Ausencia inequívoca (respuesta 404 y bucket existente): `PutObject` con los bytes completos, `Content-Type: image/png`, longitud exacta y metadato personalizado `sha256` igual a la huella calculada; clasificar como `created` tras éxito.
2. Objeto existente con longitud, tipo MIME y metadato `sha256` coincidentes: `skipped`, sin PUT. La comparación confía en el metadato de integridad administrado por la CLI y no realiza lectura de todos los bytes cada vez. Si terceros modifican objetos fuera del contrato, eliminar o corregir ese metadato permite reponerlos.
3. Objeto existente con huella, longitud o tipo distintos o incompletos: PUT en la misma clave con los nuevos bytes y metadatos; clasificar `updated` tras éxito.
4. Fallos de HEAD, incluidos permisos denegados, timeouts o respuestas ambiguas: `failed` sin intentar PUT. Fallos de PUT reciben `failed`; la CLI no emite DELETE, no inventa objetos de sustitución ni escribe bajo una clave temporal. Si una respuesta se pierde tras una subida exitosa, el reintento del lote verifica estado por HEAD. Los permisos mínimos del destino incluyen consulta de bucket/objeto y escritura del prefijo. `HeadBucket` verifica el bucket explícito una vez antes de contactar Render.

Los objetos se escriben exclusivamente mediante una operación de objeto completo; esta semántica se describe en [Amazon S3, PutObject](https://docs.aws.amazon.com/AmazonS3/latest/API/API_PutObject.html). Para otros proveedores compatibles se necesita la misma semántica de escritura por objeto. No hay transacción multiobjeto: una parte del lote puede haber terminado con éxito cuando falla otra. La reejecución verifica todos los recursos, conserva una clave por identidad y actualiza exclusivamente las salidas distintas. Si hay versionado S3 administrado externamente, la historia de versiones pertenece al operador; el importador nunca crea una clave adicional por intento. Los objetos de IDs retirados o ausentes del manifiesto se preservan para las referencias históricas del gremio.

Se documenta la ejecución por un operador único por bucket/prefijo en cada actualización, con una instantánea del catálogo vigente. La misma clave es segura frente a una reejecución y un PUT individual es completo. Si se ejecutan operadores simultáneos con fuentes mutables, el último PUT confirmado prevalece; no se ofrecen transacciones de catálogo ni coherencia temporal global entre iconos. El origen no reproduce una revisión antigua de gráficos.

### Resultado y fallos

El comando Rust ofrece `import --manifest <path>` y `--help`. El resumen de un lote se emite como JSON por stdout y los fallos de configuración/uso por stderr. Ejemplo:

```json
{
  "status": "partial",
  "catalogRevision": "0123456789abcdef0123456789abcdef01234567",
  "total": 3,
  "created": 1,
  "updated": 0,
  "skipped": 1,
  "failed": 1,
  "unprocessed": 0,
  "errors": [
    { "kind": "skill", "uniqueName": "FIXTURE_SKILL", "stage": "source", "code": "HTTP_NOT_FOUND" }
  ]
}
```

Los cinco contadores suman `total`, contando cada identidad una sola vez. Cada identidad fallida recibe diagnóstico con clase, ID, fase (`source`, `decode`, `storage`) y código estable, sin cuerpo de respuestas. Las categorías distinguen recurso no encontrado, límite del proveedor, transporte, HTTP inesperado, imagen inválida, tamaño, permiso, HEAD o PUT fallidos. Los errores específicos de identidad permiten continuar con las demás salvo bloqueo global del proveedor según la política de 429. Si falla `HeadBucket`, ninguna identidad se procesa, todo el lote pasa a `unprocessed` y se añade al informe un campo `globalError` con fase `storage` y código estable. Si se detiene por 429 persistente, se registra el error de la identidad en curso y las demás pasan a `unprocessed`.

Códigos de salida: 0 únicamente para ayuda o lote completo de éxito (incluido todo omitido), 1 para argumento o configuración inválidos, 2 para manifiesto inválido, 3 para fallos parciales o identidades sin procesar por causas de origen/almacenamiento. `status` vale `complete` o `partial` para lote válido y `error` en errores previos, estos presentan fase y código saneados. La CLI no imprime el contenido de archivos ni valores de credenciales.

## 5. Componentes y archivos (R1–R22)

```text
PostgreSQL -> game-data-importer export-assets -> manifest.json
  -> asset-importer (validación + configuración)
    -> cliente Render -> decodificación y normalización PNG -> SHA-256
    -> clave estable -> cliente S3 (HeadObject / PutObject) -> informe JSON

Consumidores futuros -> @flaming-darkness/albion-sdk/render -> clave literal
```

| Ruta | Acción propuesta |
| --- | --- |
| `tools/game-data-importer/src/cli.ts`, `types.ts` | Añadir subcomando de exportación respetando el existente y cierre del cliente. |
| `tools/game-data-importer/src/export-asset-manifest.ts`, `src/catalog-revision.ts` | Exportar instantánea con procedencia consistente; reutilizar comprobación de revisión corriente. |
| `tools/game-data-importer/src/persist-catalog.ts` | Consumir el auxiliar de revisión extraído, manteniendo el comportamiento importador. |
| `tools/game-data-importer/test/cli.test.ts`, `test/catalog.integration.ts` | Pruebas de CLI y exportación con PostgreSQL dedicado. |
| `packages/albion-sdk/src/render/index.ts` | Implementar el contrato puro de resolución. |
| `packages/albion-sdk/test/render.test.ts`, `test/fixtures/asset-key-cases.json` | Vectores comunes de claves para ambos lenguajes. |
| `tools/asset-importer/Cargo.toml`, `Cargo.lock` | Declarar crates necesarios con versiones compatibles con Rust edición 2024; actualizar y versionar el lock de Cargo. |
| `tools/asset-importer/src/main.rs`, `src/lib.rs`, `src/manifest.rs`, `src/key.rs`, `src/config.rs` | Punto de entrada, ejecución, validación de manifiesto, clave y configuración. |
| `tools/asset-importer/src/source.rs`, `src/processing.rs`, `src/storage.rs`, `src/report.rs` | Adaptadores de origen y S3, procesamiento y salida del lote. |
| `tools/asset-importer/tests/` | Pruebas del flujo Rust y adaptadores locales simulados con PNG sintéticos generados en test. |
| `tools/asset-importer/README.md`, `tools/game-data-importer/README.md`, `docs/verification.md` | Contratos, ejemplos PowerShell y shell, origen, configuración local y comandos verificables. |
| `.gitignore` | Excluir el manifiesto operativo `catalog-assets.json`. |

Dependencias Rust propuestas: `serde` y `serde_json` para contrato e informe, `reqwest` con TLS para HTTP, `image` con feature PNG para procesamiento, `sha2` para el hash, `tokio` para I/O y tiempos asíncronos, `aws-sdk-s3`/`aws-config` para almacenamiento, y una utilidad de fecha HTTP y codificación de segmentos si resulta necesaria para implementar los contratos sin lógica duplicada. Se fijará el conjunto mínimo de features y versiones compatibles en `Cargo.toml` y `Cargo.lock`, respetando `cargo --locked`. Se mantiene el scaffold pnpm y Cargo fuera del grafo ordinario Turbo.

El flujo se prueba por límites de E/S inyectables: un adaptador de origen que recibe la identidad tipada y devuelve bytes validados, y un adaptador S3 que expone comprobación de bucket, metadatos opcionales de objeto y escritura de bytes. La composición en producción utiliza los adaptadores HTTP y SDK reales; las pruebas de protocolos utilizan servidores HTTP de loopback y credenciales ficticias. El ejecutable delega en la función de entrada de la librería y aplica su resultado a stdout/stderr y al código de proceso. Los tests del flujo inyectan dobles en esa función; el binario real se invoca para comprobar ayuda y casos previos a la red, sin añadir un selector de origen simulado a la CLI de producción. Los tipos mínimos son `Manifest`, `AssetKind`, `AssetIdentity`, `ProcessedAsset` (bytes y SHA-256), `AssetError` (fase y código saneado) y `BatchReport`. El procesamiento es puro, con una función `process_png(bytes: &[u8]) -> Result<ProcessedAsset, AssetError>`.

## 6. Alternativas consideradas

| Alternativa | Razón de descarte |
| --- | --- |
| Extraer Unity assets del cliente de juego o usar dumps gráficos de terceros. | Requiere herramientas y formatos dependientes de versión, resolver atlas y correspondencias no establecidas y comprobar derechos de redistribución. Render ya implementa la conversión por ID. |
| Consultar el volcado comunitario nuevamente desde Rust para decidir qué imágenes procesar. | Duplicaría la selección de objetos y habilidades ya verificada por el SDK y podría incluir identidades distintas de las persistidas en PostgreSQL. |
| Conectar Rust directamente a PostgreSQL. | Acoplaría una herramienta de imágenes con el esquema y reglas de procedencia del catálogo, cuya autoridad está centralizada en Prisma y el importador TypeScript. |
| Usar URL externas directas en web o Discord. | Cada consumo dependería de disponibilidad y contenido mutable del proveedor. El catálogo del gremio necesita un destino configurable controlado por sus servicios. |
| Incluir revisión del catálogo, calidad o fecha como parte de todas las claves. | Provocaría claves duplicadas de la misma representación en reejecuciones y exigiría a cada consumidor resolver la revisión. El prefijo de formato versionado es suficiente para la representación única elegida. |

## 7. Verificación y trazabilidad

| Requisito | Prueba automatizada concreta prevista |
| --- | --- |
| R1 | `tools/game-data-importer/test/catalog.integration.ts`: exporta revisión e IDs exactos disponibles de una revisión real sintética; verifica exclusión de retirados, lista de habilidades vacía y coherencia al actualizar concurrentemente. |
| R2 | Misma suite: rechaza catálogo vacío y procedencia incoherente; `test/cli.test.ts`: fallo de lectura no emite una instantánea. |
| R3 | `tools/asset-importer/tests/manifest.rs`: versión desconocida, origen, SHA, UTF-8, IDs duplicados, inválidos, archivo ausente/limitado y campos desconocidos fallan antes de cualquier invocación a clientes. |
| R4 | `tools/asset-importer/tests/cli.rs`: el binario muestra ayuda y la función de entrada ejecuta la importación simulada desde manifiesto sin configuración de Discord ni PostgreSQL. |
| R5 | `tests/source.rs`: servidor local verifica método, ruta, codificación, tipo y query de item (incluidos @4 y variantes explícitas) y skill; los fallos de identidad no activan rutas alternativas. |
| R6 | `tests/source.rs`: reloj controlado confirma intervalo y secuencia, cuerpo sobredimensionado truncado/rechazado, redirección y tiempo límite. |
| R7 | `tests/source.rs`: sucesión de 5xx/éxito, 429 con Retry-After, agotamiento, rechazo de espera mayor al límite, 404 sin reintento. |
| R8 | `tests/source.rs` y `tests/processing.rs`: 404, MIME incorrecto, PNG corrupto, exceso de tamaño y dimensiones producen códigos distintos y no publican. |
| R9 | `tests/processing.rs`: PNG rectangular sintético genera RGBA 128×128, bordes transparentes y centro con píxeles verificables; entrada menor centrada sin ampliación, transparencia y determinismo. |
| R10 | `tests/key.rs` usa vectores comunes y verifica unicidad, caja, variantes y rechazo de identidades inválidas. |
| R11 | `packages/albion-sdk/test/render.test.ts`: mismos vectores y resultados exactos con `assetKey`, incluidos errores. |
| R12 | `tests/config.rs` y `tests/storage.rs`: entorno ficticio construye destino personalizado; servidor local confirma path-style, región de firma y credenciales de prueba; no toma valores ambientales de otros perfiles. |
| R13 | `tests/config.rs`: parámetros ausentes/vacíos, endpoint inválido, bucket inválido; `tests/cli.rs`: ningún contacto de red al fallar el preflight de configuración. |
| R14 | `tests/storage.rs`: HEAD de clave ausente y PUT de PNG recuperable en servidor simulado con tipo y SHA-256 exactos. |
| R15 | `tests/batch.rs`: segunda importación con imágenes y metadatos idénticos tiene recuento skipped y cero PUT adicionales. |
| R16 | `tests/batch.rs`: origen cambiado y metadatos incorrectos fuerzan actualización en misma clave; número de claves constante. |
| R17 | `tests/storage.rs` y `tests/batch.rs`: HEAD 403/500 no hace PUT; PUT fallido no genera DELETE ni clave temporal; reejecución recupera el estado. |
| R18 | `tests/batch.rs`: manifiesto posterior excluye ID previo; objeto antiguo permanece intacto y no se invoca DELETE. |
| R19 | `tests/batch.rs`: mezcla de creados, actualizados, omitidos, fallidos y pendientes por 429; JSON y sumas concretas; bucket inaccesible produce diagnóstico global. |
| R20 | `tests/cli.rs`: lote completo código 0, lote parcial/abortado código 3, argumentos/configuración código 1 y manifiesto inválido código 2. |
| R21 | `tests/cli.rs`: errores de red y configuración con secretos ficticios conocidos no los incluyen en stdout/stderr. |
| R22 | `pnpm --filter @flaming-darkness/asset-importer cargo:test`: pruebas sin dependencia de Albion, Docker ni credenciales reales, usando PNG generados y servidores de loopback controlados. |

Ejecutar los comandos ordinarios de `docs/verification.md` y los específicos Rust:

```text
pnpm lint
pnpm --filter bot exec tsc --noEmit
pnpm --filter web exec tsc -b
pnpm test
pnpm --filter bot test:e2e
pnpm build
pnpm --filter @flaming-darkness/asset-importer cargo:build
pnpm --filter @flaming-darkness/asset-importer cargo:test
```

La nueva exportación y extracción del auxiliar de procedencia afectan a la ruta de acceso persistida del importador. Se ejecutarán también las dos suites PostgreSQL existentes, secuencialmente y con `TEST_DATABASE_URL` descartable según el README raíz (bot primero, importador después). Las pruebas Rust de S3 simulado son obligatorias. Como comprobación adicional de infraestructura real, el README describe iniciar RustFS mediante Compose y ejecutar una comprobación con bucket local y credenciales ficticias. Las verificaciones ordinarias no obtienen iconos de Albion ni escriben en buckets de producción.
