# Tareas — Integración base del bot con Discord y el gremio

- [x] T1. Implementar la configuración tipada de Discord, la validación del identificador y token, los errores sanitizados y la selección cerrada de modo por entorno. Preparar las pruebas unitarias de configuración. (Covers: R4, R5, R6, R7, R8, R14, R17)
- [x] T2. Crear el servicio de diagnóstico y el dispatcher compartido de interacciones, con validación de servidor previa a la llamada al servicio de diagnóstico. Añadir sus pruebas unitarias de respuesta, rechazo y delegación. (Covers: R10, R11, R12)
- [x] T3. Definir la composición dinámica de Discord y del módulo raíz. Integrar Necord y discord.js en modo real, registrar el handler `/ping` únicamente en el servidor autorizado, conservar HTTP y gestionar el ciclo de vida y fallo de autenticación sin divulgar el token. (Covers: R1, R2, R3, R9, R10, R11, R15, R16, R17)
- [x] T4. Implementar el controlador mock con su contrato HTTP y validación de entradas, disponible exclusivamente en ese modo. Conectar el mismo dispatcher y servicio de diagnóstico sin iniciar ningún cliente Discord. (Covers: R3, R11, R12, R13, R14, R15, R20)
- [x] T5. Actualizar el E2E existente de HTTP y añadir los recorridos E2E del modo real con dobles de red y del modo simulado, incluyendo cierre, registro guild-only, respuestas, denegación, ausencia del endpoint mock en real y fallo de arranque. (Covers: R1, R2, R3, R9, R10, R11, R12, R13, R14, R15, R16, R17, R20)
- [x] T6. Configurar la transferencia privada de variables de Discord en Turbo, actualizar la plantilla y los ejemplos documentados, y añadir pruebas de configuración del workspace y documentación. (Covers: R4, R5, R6, R7, R13, R14, R17, R18, R19)
- [x] T7. Adaptar los smoke tests Docker y sus comprobaciones estáticas a la selección explícita de modo simulado en el entorno de pruebas, conservar las regresiones HTTP/migraciones, comprobar el rechazo de mock en producción y proteger el token nuevo frente a su inclusión en el contexto. (Covers: R3, R13, R14, R17, R18)
- [x] T8. Ejecutar `pnpm lint`, `pnpm --filter bot exec tsc --noEmit`, `pnpm --filter web exec tsc -b`, `pnpm test`, `pnpm --filter bot test:e2e`, `pnpm build`, `pnpm bot:docker:check` y `pnpm bot:docker:smoke`. Revisar la trazabilidad requisito-prueba, registrar resultados y corregir los fallos dentro de la feature antes de solicitar revisión. (Covers: R1, R2, R3, R4, R5, R6, R7, R8, R9, R10, R11, R12, R13, R14, R15, R16, R17, R18, R19, R20)

## Trazabilidad de pruebas propuestas

Cada caso automatizado debe identificar los R correspondientes en su nombre o comentario de trazabilidad. Los nombres se emplean como referencia para la implementación. Las credenciales y los identificadores utilizados por las pruebas son sintéticos.

| Requisito | Suite prevista | Caso y aserción concreta |
| --- | --- | --- |
| R1 | `discord.e2e-spec.ts` | `R1 logs in through the real Necord module and starts HTTP`: la instancia real de Necord invoca login del cliente controlado una vez con el token configurado, y HTTP responde 200. |
| R2 | `discord.e2e-spec.ts` | `R2 destroys the Discord client on Nest shutdown`: al cerrar NestJS se verifica una invocación a destroy. |
| R3 | `app.e2e-spec.ts`, `discord.e2e-spec.ts` | `R3 preserves GET / in both modes`: HTTP 200 y cuerpo Hello World! con persistencia aislada; también se conserva el smoke Docker de salud HTTP. |
| R4, R5 | `discord.config.spec.ts` | `R4 R5 resolves guild ID and bot token from the provided environment`: configuración exacta y valor del ID conservado como cadena. Modo omitido resuelve real. |
| R6 | `discord.config.spec.ts` | `R6 rejects invalid guild IDs`: ausencia, vacío, caracteres, espacios, cero inicial y límite superior de 64 bits excedido producen DiscordConfigurationError. |
| R7 | `discord.config.spec.ts` | `R7 requires a valid real-mode token`: ausencia, vacío y espacios generan error nominando la variable antes de construir el módulo. |
| R8 | `discord.config.spec.ts` | `R8 rejects unsupported integration modes`: modo desconocido o vacío genera DiscordConfigurationError. |
| R9 | `discord.e2e-spec.ts` | `R9 registers ping only in the authorized guild`: tras activar el evento ready real de Necord controlado, se observa el registro de ping con exactamente el guild ID configurado y ninguna llamada de registro global. |
| R10 | `discord-interaction.service.spec.ts`, `discord.e2e-spec.ts` | `R10 delegates allowed ping and replies privately`: el resultado refleja el servicio inyectado; el evento real interactionCreate con ping causa una llamada a reply con contenido Pong! y flag ephemeral. |
| R11 | `discord-interaction.service.spec.ts`, `discord.e2e-spec.ts` | `R11 denies foreign and direct-message interactions before delegation`: casos de servidor ajeno, null y undefined devuelven denegación y cero llamadas al servicio; el handler real responde privadamente, y mock representa la denegación como HTTP 403. |
| R12, R13 | `discord.e2e-spec.ts`, `discord.config.spec.ts` | `R12 R13 runs the mock flow without a Discord client or token`: NestJS mock no contiene cliente Discord, los espías de login/solicitudes de Discord permanecen sin invocaciones y las peticiones HTTP de ping autorizado, ajeno y DM siguen el dispatcher común; la configuración mock descarta cualquier token. |
| R14 | `discord.config.spec.ts`, `discord.e2e-spec.ts`, smoke Docker | `R14 rejects mock outside development and test`: acepta exclusivamente development/test, rechaza production, NODE_ENV ausente y demás valores; no se inicia HTTP ni cliente. El contenedor con production y mock finaliza con error. |
| R15 | `discord.e2e-spec.ts` | `R15 does not expose the mock route in real mode`: la misma petición contra la aplicación real con red aislada recibe 404. |
| R16 | `discord.e2e-spec.ts` | `R16 aborts bootstrap if Discord login fails`: login rechazado, el arranque devuelve error, se limpia la aplicación y nunca se publica el listener HTTP. |
| R17 | `discord.config.spec.ts`, `discord.e2e-spec.ts`, smoke Docker | `R17 omits token contents from errors and startup logs`: valores centinela no aparecen en errores de configuración ni diagnóstico ante fallo de login; se verifica ausencia de token o valores centinela en imagen/contexto. |
| R18 | `discord-configuration.spec.ts`, comprobación Docker estática | `R18 documents safe configuration`: ejemplo con modo mock explícito, entorno development, identificador sintético, token vacío y documentación con variables y procedimiento real/mock. |
| R19 | `prisma-workspace.spec.ts` | `R19 forwards Discord variables only to bot development`: plan Turbo en modo strict muestra las variables en bot#dev y excluidas de web#dev y de las claves globales; mantiene DATABASE_URL. |
| R20 | `discord.e2e-spec.ts` | `R20 rejects malformed mock interactions`: cuerpo ausente, tipo erróneo, comando desconocido, ID ausente, malformado o numérico obtienen HTTP 400, sin invocar el dispatcher de aplicación. |
