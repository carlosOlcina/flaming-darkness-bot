# Requisitos — Importación y actualización de datos estáticos de Albion

## Alcance

La feature incorpora una herramienta TypeScript de importación explícita y reutiliza el catálogo relacional migrado por `albion-game-data-schema`. La revisión de Git determina el conjunto completo de archivos del catálogo. La versión vigente se sustituye de forma atómica y los elementos retirados conservan su identidad. El alcance comprende los objetos y variantes equipables del catálogo formateado, las categorías y ranuras de origen. Se importan únicamente los nombres en inglés (`EN-US`) y español (`ES-ES`) de objetos, categorías y habilidades seleccionados. Los recursos y materiales sin ranura efectiva quedan excluidos de la carga de objetos. Las habilidades y sus traducciones quedan acotadas a las vinculadas explícitamente a objetos equipables por jugadores, incluidos equipo, armas, mano secundaria, monturas y consumibles de ranura. Los precios, los assets gráficos, los datos propios del gremio, los jobs programados y la API son responsabilidad de otras features.

## Requisitos

### R1 — CLI de importación

CUANDO el operador ejecute el comando de importación con una revisión Git válida y la configuración requerida, el sistema DEBERÁ iniciar la carga de esa revisión independientemente del backend.

### R2 — Ayuda de la CLI

CUANDO el operador invoque la CLI sin argumentos o con `--help`, el sistema DEBERÁ mostrar la sintaxis documentada con código de salida cero.

### R3 — Origen fijado por revisión

El sistema DEBERÁ obtener los cuatro archivos del origen aprobado utilizando la misma revisión Git completa e inmutable para todos ellos.

### R4 — Orden de revisión

SI una revisión solicitada es anterior, divergente o de orden no verificable respecto al catálogo vigente o a la revisión de referencia de origen en una primera importación, ENTONCES el sistema DEBERÁ rechazar la actualización.

### R5 — Procedencia

CUANDO se confirme una importación, el sistema DEBERÁ registrar un `AlbionCatalogRelease` por archivo con la fuente, revisión, ruta y SHA-256 calculado de sus bytes.

### R6 — Validación de entrada

SI falta un archivo, su descarga falla, el JSON es inválido, su estructura requerida es incompatible, el conjunto contiene identidades ambiguas o la selección válida de objetos equipables resulta vacía, ENTONCES el sistema DEBERÁ rechazar el conjunto completo antes de escribir en PostgreSQL.

### R7 — Identidad, atributos y variantes de objetos

El sistema DEBERÁ normalizar exclusivamente los objetos y variantes identificados por `UniqueName` en el catálogo formateado que posean una ranura efectiva explícita en origen, conservando el identificador completo y los atributos de tier, ranura, categoría y encantamiento verificables en su definición de origen.

### R8 — Categorías y ranuras

El sistema DEBERÁ normalizar las categorías a partir de sus rutas jerárquicas completas y las ranuras a partir de sus códigos de origen.

### R9 — Habilidades

El sistema DEBERÁ normalizar exclusivamente las habilidades activas, pasivas y toggles definidas en el origen que posean al menos una asociación explícita válida con un objeto o variante equipable del catálogo vigente.

### R10 — Nombres localizados

El sistema DEBERÁ normalizar exclusivamente las traducciones inequívocas con códigos de idioma exactos `EN-US` y `ES-ES` de objetos seleccionados por R7, categorías y habilidades seleccionadas por R9, conservando dichos códigos de origen.

### R11 — Asociaciones válidas

El sistema DEBERÁ normalizar exclusivamente las asociaciones explícitas verificables de habilidades de objetos equipables, conservando el grupo y el orden por variante de acuerdo con su definición efectiva.

### R12 — Datos opcionales y vínculos sin destino

CUANDO el origen omita la ranura efectiva de un objeto, otro atributo opcional, una traducción en `EN-US` o `ES-ES` o presente una referencia a una categoría o habilidad que no exista, el sistema DEBERÁ aplicar las reglas de ausencia documentadas en el diseño sin inventar datos.

### R13 — Integridad de la primera carga

CUANDO se confirme la primera importación sobre el esquema migrado vacío, el sistema DEBERÁ persistir el conjunto normalizado completo con sus relaciones y procedencia por archivo.

### R14 — Reimportación idempotente

CUANDO el operador reintente la revisión vigente con los mismos cuatro hashes, el sistema DEBERÁ devolver un resultado de éxito con el estado persistido idéntico al de la primera carga de esa revisión.

### R15 — Inmutabilidad de procedencia

SI una revisión registrada presenta una huella diferente en alguno de sus archivos al reintentar la importación, ENTONCES el sistema DEBERÁ rechazar la importación conservando los metadatos de origen existentes.

### R16 — Actualización de elementos vigentes

CUANDO se confirme una revisión posterior válida, el sistema DEBERÁ reflejar los atributos, nombres y asociaciones vigentes de cada elemento presente mediante sus claves estables.

### R17 — Retirada y reaparición

CUANDO se confirme la revisión posterior válida, el sistema DEBERÁ reconciliar la disponibilidad y la última revisión observada de objetos y habilidades según su presencia en el nuevo catálogo, incluida la pérdida o recuperación de ranura efectiva en un objeto y del último vínculo de una habilidad con un objeto equipable.

### R18 — Conservación de referencias

CUANDO se actualice el catálogo, el sistema DEBERÁ conservar las claves de entidades existentes y las referencias persistentes del gremio.

### R19 — Atomicidad

SI una escritura falla tras comenzar la persistencia de una revisión, ENTONCES el sistema DEBERÁ revertir la totalidad de las escrituras de esa importación.

### R20 — Concurrencia

CUANDO varias ejecuciones de la CLI intenten actualizar el mismo catálogo, el sistema DEBERÁ serializar sus confirmaciones bajo control de la revisión vigente esperada.

### R21 — Resultado de la CLI

CUANDO finalice la ejecución del comando de importación, el sistema DEBERÁ emitir un resultado verificable de éxito o error según el contrato de salida documentado.

### R22 — Configuración de persistencia

El sistema DEBERÁ obtener la conexión de importación exclusivamente de `DATABASE_URL` validada antes de iniciar la descarga o persistencia.

## Trazabilidad con feature_list.json

| Criterio de aceptación | Requisitos |
|---|---|
| CLI TypeScript, comando documentado y versión importada | R1, R2, R3, R4, R5, R21, R22 |
| SDK con validación y normalización de identificadores, nombres, variantes y relaciones | R6, R7, R8, R9, R10, R11, R12 |
| Carga inicial y reintentos idempotentes sin duplicados | R13, R14, R15 |
| Cambios, elementos retirados y referencias persistentes del gremio | R16, R17, R18 |
| Errores verificables y ausencia de importaciones parciales | R4, R6, R15, R19, R20, R21, R22 |
| Pruebas reproducibles unitarias y con PostgreSQL dedicado | Todos los requisitos, con casos concretos en tasks.md |
