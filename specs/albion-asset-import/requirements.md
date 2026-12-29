# Requisitos — Procesamiento e importación de assets de Albion a S3

## Objetivo y alcance

Procesar los iconos de los objetos equipables y las habilidades disponibles del catálogo persistido de Albion para utilizarlos en el panel web y en la composición de imágenes del bot. La CLI Rust es un proceso independiente, recibe una instantánea identificable del catálogo y publica los resultados en almacenamiento compatible con S3. En esta feature se propone el servicio Render de Albion como proveedor de iconos; la documentación identifica su procedencia y condiciones de uso. La aprobación de la especificación incluye esta elección, el tamaño de salida y la convención de claves.

Se incluyen iconos de objetos con su variante exacta de encantamiento y calidad normal (1), e iconos de habilidades por sus identificadores únicos. Quedan fuera las imágenes de personajes, el destino (Destiny Board), mapas, fondos, logos, modelos 3D, extracción de archivos del cliente, importación de precios, diseño de la interfaz, composición de builds y cambios en las tablas del catálogo.

## Requisitos EARS

- **R1 — Instantánea del catálogo.** CUANDO se solicite la exportación de assets, el sistema DEBERÁ emitir una instantánea JSON versionada que contenga la revisión vigente y los identificadores exactos de los objetos y habilidades disponibles en un mismo estado consistente del catálogo.
- **R2 — Exportación inválida.** SI el catálogo está vacío o su procedencia vigente es inconsistente, ENTONCES el sistema DEBERÁ rechazar la exportación sin emitir una instantánea utilizable.
- **R3 — Entrada válida.** SI la instantánea suministrada a la CLI Rust está ausente, tiene una versión de formato desconocida, contiene identidades inválidas, duplicadas dentro de su clase o datos incoherentes, ENTONCES el sistema DEBERÁ rechazar el lote antes de acceder al proveedor o al destino S3.
- **R4 — Ejecución independiente.** El sistema DEBERÁ ofrecer un comando Rust de importación en lote de la instantánea con ejecución independiente de las aplicaciones web y bot.
- **R5 — Origen por identidad.** CUANDO se procese una identidad seleccionada, el sistema DEBERÁ solicitar su icono al endpoint de Render correspondiente a su clase e identificador exacto, con los parámetros fijos definidos en el diseño.
- **R6 — Límites de origen.** El sistema DEBERÁ acotar el consumo del servicio Render mediante peticiones secuenciales, intervalo mínimo, límites de respuesta y tiempo de espera finito según el diseño.
- **R7 — Reintentos de origen.** CUANDO ocurra un fallo temporal de red o HTTP reintentable, el sistema DEBERÁ aplicar la política acotada de reintentos y espera especificada.
- **R8 — Imagen inválida.** SI la respuesta del proveedor no es un PNG válido en los límites definidos o no corresponde a una respuesta HTTP exitosa, ENTONCES el sistema DEBERÁ registrar un error de obtención o decodificación para esa identidad.
- **R9 — Formato de salida.** CUANDO se procese un PNG válido, el sistema DEBERÁ producir un PNG RGBA sin pérdidas de codificación de 128 × 128 píxeles, centrado y ajustado proporcionalmente sobre una superficie transparente según el diseño.
- **R10 — Clave estable.** CUANDO se resuelva una identidad del catálogo, el sistema DEBERÁ obtener la clave S3 determinista y unívoca por clase e identificador exacto de la convención `albion/v1/`.
- **R11 — Contrato de consumo.** El sistema DEBERÁ exponer en `@flaming-darkness/albion-sdk/render` una función de resolución de claves que produzca los mismos resultados que la CLI Rust para todas las identidades válidas.
- **R12 — Destino configurable.** El sistema DEBERÁ construir el cliente S3 a partir de las variables de entorno explícitas del importador descritas en el diseño.
- **R13 — Configuración inválida.** SI la configuración de destino es incompleta o inválida, ENTONCES el sistema DEBERÁ terminar con error de configuración antes de emitir peticiones al proveedor o al destino S3.
- **R14 — Publicación.** CUANDO el procesamiento produzca un resultado válido cuya clave esté ausente en S3, el sistema DEBERÁ publicar sus bytes PNG en la clave resuelta con el tipo MIME y metadatos de integridad definidos en el diseño.
- **R15 — Reejecución idéntica.** CUANDO exista un objeto en la clave resuelta con la huella y metadatos de salida esperados, el sistema DEBERÁ omitir su nueva escritura.
- **R16 — Cambio de contenido.** CUANDO exista un objeto en la clave resuelta con contenido o metadatos distintos de los esperados, el sistema DEBERÁ sustituirlo mediante una operación de escritura por objeto en esa misma clave.
- **R17 — Error de almacenamiento.** SI falla una consulta o una escritura S3 para una identidad, ENTONCES el sistema DEBERÁ registrar el fallo de esa identidad sin emitir operaciones de borrado o crear claves temporales.
- **R18 — Conservación de referencias.** CUANDO una identidad previamente publicada deje de estar disponible en el catálogo, el sistema NO DEBERÁ eliminar su objeto existente durante las importaciones posteriores.
- **R19 — Resultado del lote.** CUANDO termine una importación válida, el sistema DEBERÁ emitir un informe JSON con revisión, recuentos de creados, actualizados, omitidos, fallidos y no procesados, y los diagnósticos por identidad fallida especificados en el diseño.
- **R20 — Estado de salida.** CUANDO exista al menos una identidad fallida o no procesada, el sistema DEBERÁ finalizar el comando con un código de salida distinto de cero.
- **R21 — Protección de credenciales.** El sistema NO DEBERÁ incluir secretos de almacenamiento en informes, mensajes de error ni registros de la CLI.
- **R22 — Verificación reproducible.** El sistema DEBERÁ proporcionar una suite Rust ejecutable con datos sintéticos y proveedor HTTP y S3 simulados, sin conexión con Albion ni credenciales de producción.

## Aceptación y trazabilidad

| Criterio del backlog | Requisitos |
| --- | --- |
| Fuente, tipos, salida, dimensiones y claves | R5–R10, R11 |
| CLI Rust de procesamiento por lotes | R3–R9, R19–R20 |
| Publicación S3, reejecución, cambios y fallos | R12–R20 |
| Correspondencia verificable con el catálogo y resolución por consumidores | R1–R3, R10–R11, R18 |
| Independencia y configuración por entorno | R4, R12–R13, R21 |
| Pruebas Rust reproducibles, sin producción | R22 y las pruebas específicas de R1–R21 |

La matriz de pruebas concretas se encuentra en [design.md](design.md). Todas las tareas deberán completarse tras aprobación de esta spec.
