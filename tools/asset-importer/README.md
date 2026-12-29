# asset-importer

CLI Rust independiente para obtener iconos de objetos equipables y habilidades del catálogo persistido y publicarlos en un bucket compatible con S3. No requiere Discord, backend ni acceso directo a PostgreSQL. Requiere Cargo para sus comandos explícitos.

## Procedencia y formato

La herramienta solicita los iconos por identificador exacto al [servicio Render de Albion Online](https://forum.albiononline.com/index.php/Thread/131017-Update-on-API-New-Endpoints/), con variantes de encantamiento y calidad normal 1 para objetos. Se utilizan los endpoints `/v1/item/<id>.png?quality=1&size=217&locale=en` y `/v1/spell/<id>.png?size=172&locale=en` descritos en el [diseño aprobado](../../specs/albion-asset-import/design.md). La API puede cambiar el contenido sin una revisión gráfica consultable y no ofrece garantía de disponibilidad. La revisión incluida en el manifiesto identifica el catálogo persistido. Una respuesta 200 con una imagen genérica del proveedor puede resultar indistinguible de un icono válido por formato.

Albion Online y sus recursos pertenecen a Sandbox Interactive. Esta herramienta es independiente. Antes de importar y servir iconos, comprueba los derechos aplicables y las [condiciones de Albion Online](https://albiononline.com/terms_and_conditions) para la obtención, almacenamiento y uso previstos. Las pruebas usan únicamente imágenes sintéticas propias y no contactan con Albion.

Se procesan PNG de hasta 8 MiB y 1024 × 1024 píxeles, con decodificación acotada a 32 MiB. La salida siempre es PNG RGBA de 128 × 128. Se conserva el alfa original y se ajusta proporcionalmente mediante Lanczos3 sin ampliar imágenes menores, centrando el resultado sobre un lienzo transparente. No se elimina el fondo ni se segmenta el icono. Cada identidad se solicita secuencialmente con 500 ms como mínimo entre comienzos de peticiones, 30 s de tiempo límite por petición, máximo tres intentos ante fallos de transporte/408/429/5xx y esperas de 1 y 2 s. Ante 429 se respeta un `Retry-After` mayor hasta 60 s; si excede ese límite o persiste el 429, se detiene el lote. No se siguen redirecciones ni se sustituyen IDs fallidos por otros.

## Generar el manifiesto

Desde la raíz, tras importar el catálogo y definir `DATABASE_URL` con una base migrada. La exportación usa una lectura consistente, selecciona las identidades disponibles, valida la procedencia y genera JSON UTF-8 sin BOM. En PowerShell (7+):

```powershell
pnpm build
node tools/game-data-importer/dist/index.js export-assets > catalog-assets.json
$manifest = (Resolve-Path catalog-assets.json).Path
```

En shell:

```bash
pnpm build
node tools/game-data-importer/dist/index.js export-assets > catalog-assets.json
manifest="$(pwd)/catalog-assets.json"
```

El archivo operativo se excluye de Git. Regenera la instantánea después de actualizar el catálogo. Las rutas se hacen absolutas porque Cargo se ejecuta en el directorio del paquete. Usa una instantánea vigente y un solo operador por bucket/prefijo durante la importación.

## Configuración S3 y ejecución local

RustFS está disponible en `http://127.0.0.1:9000` y la consola web en `http://127.0.0.1:9001/rustfs/console/auth/login/`. Desde la raíz, sigue el [README raíz](../../README.md) para arrancar los servicios, crear el bucket y comprobar la infraestructura con credenciales exclusivamente locales:

```bash
docker compose up -d --wait
docker compose run --rm s3-client mkdir assets:flaming-darkness-assets-dev
```

La CLI recibe todas sus variables de forma explícita desde el entorno del proceso. Usa el endpoint de API, no el de consola. No carga perfiles AWS, roles, valores Compose automáticamente, archivos `.env` ni metadatos de instancias cloud.

| Variable | Contrato |
| --- | --- |
| `ASSET_S3_ENDPOINT` | Endpoint HTTP solo en loopback o HTTPS, sin usuario, contraseña, query, fragmento ni ruta distinta de `/`. |
| `ASSET_S3_BUCKET` | Nombre de un bucket S3 estándar ya creado. |
| `ASSET_S3_REGION` | Región de firma explícita. |
| `ASSET_S3_ACCESS_KEY_ID` | Identificador de acceso. |
| `ASSET_S3_SECRET_ACCESS_KEY` | Secreto de acceso. |
| `ASSET_S3_SESSION_TOKEN` | Token temporal opcional, no vacío si se configura. |

Ejemplo PowerShell con valores ficticios del Compose local (sustituye los dos valores si usas otros `DEV_S3_ACCESS_KEY` y `DEV_S3_SECRET_KEY` de desarrollo):

```powershell
$env:ASSET_S3_ENDPOINT = 'http://127.0.0.1:9000'
$env:ASSET_S3_BUCKET = 'flaming-darkness-assets-dev'
$env:ASSET_S3_REGION = 'us-east-1'
$env:ASSET_S3_ACCESS_KEY_ID = 'flaming_darkness_local'
$env:ASSET_S3_SECRET_ACCESS_KEY = 'flaming_darkness_local_secret'
pnpm --filter @flaming-darkness/asset-importer cargo:run import --manifest $manifest
```

En shell, con los mismos valores ficticios:

```bash
export ASSET_S3_ENDPOINT=http://127.0.0.1:9000
export ASSET_S3_BUCKET=flaming-darkness-assets-dev
export ASSET_S3_REGION=us-east-1
export ASSET_S3_ACCESS_KEY_ID=flaming_darkness_local
export ASSET_S3_SECRET_ACCESS_KEY=flaming_darkness_local_secret
pnpm --filter @flaming-darkness/asset-importer cargo:run import --manifest "$manifest"
```

El cliente S3 utiliza firma SigV4, direccionamiento por ruta, TLS verificado cuando procede, máximo tres intentos y 60 s por operación. El operador necesita permisos efectivos para `HeadBucket` (consulta/listado del bucket), `HeadObject` (lectura de metadatos y permiso de listado para distinguir ausencias) y `PutObject` en el prefijo `albion/v1/`. No se gestiona creación de buckets, ACL pública ni políticas de permisos.

## Contrato de claves, idempotencia y fallos

Claves literales S3 `albion/v1/items/<id-codificado>.png` y `albion/v1/skills/<id-codificado>.png`. El identificador se preserva y se codifica porcentualmente byte a byte según RFC 3986. Por ejemplo, `FIXTURE@4` se representa como `albion/v1/items/FIXTURE%404.png`. El SDK TypeScript expone `assetKey(kind, uniqueName)` en `@flaming-darkness/albion-sdk/render` para resolver las mismas claves. Las claves literales se pasan al SDK S3 sin codificación adicional manual.

Se calcula SHA-256 sobre los bytes PNG de salida y se almacena como `x-amz-meta-sha256`, con `Content-Type: image/png` y longitud exacta. Después de consultar los metadatos, una reejecución omite salidas coincidentes y actualiza las distintas en la misma clave. Este contrato confía en la huella administrada por la CLI; si un objeto se altera de manera externa, debe corregirse o retirarse su metadato de huella para forzar su reposición. Se conservan los objetos de IDs retirados para las referencias históricas. No se emiten borrados, claves temporales ni sustitutos. Cada PUT escribe un objeto completo; el lote puede finalizar parcialmente y la siguiente ejecución permite recuperarlo. Dos operadores concurrentes con una fuente mutable tendrán el resultado del último PUT confirmado.

El resultado JSON de un lote válido contiene `status` (`complete` o `partial`), `catalogRevision`, `total`, `created`, `updated`, `skipped`, `failed`, `unprocessed` y `errors` (clase, ID, fase y código saneado por cada fallo). Los cinco recuentos suman `total`. Si falla la comprobación inicial de bucket, se incluye `globalError` y todos los recursos quedan sin procesar. Los errores previos al lote son JSON por stderr, con estado `error`, fase y código; la CLI no muestra secretos ni respuestas crudas.

| Código de salida | Resultado |
| --- | --- |
| 0 | Ayuda o lote completo de éxito, incluidos los objetos omitidos por coincidencia. |
| 1 | Uso o configuración inválidos. |
| 2 | Manifiesto inválido o ausente. |
| 3 | Lote parcial o sin procesar por errores de origen o almacenamiento. |

## Verificación

```bash
pnpm --filter @flaming-darkness/asset-importer cargo:build
pnpm --filter @flaming-darkness/asset-importer cargo:test
pnpm --filter @flaming-darkness/asset-importer cargo:run --help
```

Las pruebas ejecutan adaptadores HTTP y S3 simulados en loopback con credenciales ficticias, fixtures JSON sintéticos y PNG generados. No necesitan Docker ni conectarse a Albion o a un bucket de producción. Para comprobar RustFS real independientemente de los iconos, inicia los servicios persistentes de desarrollo y la instancia descartable PostgreSQL según el README raíz, después ejecuta `pnpm dev:infra:smoke`. El smoke comprueba la escritura, lectura y eliminación de un objeto aislado en un bucket de prueba, sin modificar los recursos de desarrollo.
