# Requisitos — Modelo de datos estáticos de Albion y migraciones PostgreSQL

## Alcance

Esta feature define el esquema persistente del catálogo estático de Albion Online en el paquete database. El modelo conserva identificadores originales del juego, admite nombres localizados por idioma y prepara relaciones para composiciones y builds futuras. La importación se implementará en la feature albion-game-data-import. Los precios de mercado quedan fuera del alcance.

## Requisitos

### R1 — Fuente y versión del catálogo

El sistema DEBERÁ identificar la fuente, la revisión fijada, los archivos utilizados y la huella SHA-256 de cada conjunto de datos estáticos representado en el esquema.

### R2 — Identidad y atributos del objeto

El sistema DEBERÁ representar cada objeto catalogado con su identificador estable UniqueName de Albion como clave primaria, su categoría, su ranura de equipamiento cuando corresponda, su nivel de tier y su nivel de encantamiento cuando esos atributos existan en la fuente.

### R3 — Nombres localizados

El sistema DEBERÁ almacenar los nombres de un objeto asociados a un código de idioma, con unicidad por identificador del objeto e idioma.

### R4 — Categorías, ranuras y habilidades

El sistema DEBERÁ representar las categorías jerárquicas de objetos, las ranuras de equipamiento y las habilidades asociadas a objetos cuando esas relaciones estén presentes en la fuente seleccionada.

### R5 — Integridad referencial del catálogo

El sistema DEBERÁ imponer claves foráneas y restricciones de unicidad para las categorías, ranuras, traducciones y asociaciones de habilidades representadas.

### R6 — Migraciones reproducibles

CUANDO se aplique el conjunto de migraciones a una base PostgreSQL vacía, el sistema DEBERÁ crear el esquema del catálogo con todas sus claves, relaciones e índices declarados.

### R7 — Retirada de elementos

CUANDO un elemento deje de aparecer en una revisión posterior del catálogo, el sistema DEBERÁ conservar su identificador persistido y permitir marcarlo como no disponible sin borrar referencias existentes.

### R8 — Separación de datos de mercado

El sistema NO DEBERÁ incluir precios, órdenes ni historiales de mercado en las tablas del catálogo estático.

### R9 — Verificación PostgreSQL

El sistema DEBERÁ contar con pruebas de integración sobre PostgreSQL que verifiquen la aplicación de migraciones, las relaciones y restricciones del catálogo, y la conservación de identificadores existentes ante una actualización de versión.

## Trazabilidad con feature_list.json

| Criterio de aceptación | Requisito |
|---|---|
| Fuente, versión, formato, identificadores y alcance documentados | R1, R2, R4 |
| Objetos/equipamiento, categorías, ranuras, tier, encantamiento, habilidades y nombres localizados | R2, R3, R4 |
| Relaciones, restricciones, claves e índices aptos para referencias futuras | R5 |
| Migraciones versionadas y aplicación sobre PostgreSQL vacío | R6 |
| Actualizaciones que preservan referencias y excluyen precios | R7, R8 |
| Pruebas de integración del esquema y restricciones | R9 |
