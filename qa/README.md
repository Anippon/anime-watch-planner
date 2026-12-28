# QA de Anime Watch Planner

Primera entrega incremental, sobre la versión de cuenta y portadas PR #28. No modifica las ramas de desarrollo ni las compilaciones vigentes. Herramientas locales, runner estándar, sin servicios de nube de Maestro, sin IA pagada ni nuevas credenciales. GitHub puede contabilizar minutos/almacenamiento según el plan; una ejecución web y Android en secuencia, límites de 15/40 minutos, evidencia 2 días. No se publica ni se ejecuta una segunda compilación ARM64 por defecto.

## Qué verificamos

- Pruebas existentes de cuenta, sincronización/IA, portadas y configuración/ABI. No equivalen a una sesión Google real.
- Playwright: Expo export real con viewport Pixel 7; arranque limpio, invitado, cambio a semana futura y vuelta a Hoy, seis pestañas, filtro visible, ficha, cambio efectivo de banca a calendario y persistencia tras recarga. Las llamadas a dominios externos se bloquean en el navegador; el backend ficticio de solo lectura no acepta cuentas ni escrituras.
- Maestro local: Android 15 x86-64, instalación y arranque de APK con bundle embebido, invitado, semana futura, navegación, capturas y reinicio. Usa paquete aislado `.qa` y servidor de ejemplo por `adb reverse`; no se usa ningún token de Google, MAL ni IA. Los servicios de consulta públicos pueden recibir solicitudes de lectura en Android si una pantalla las requiere; no se evalúa su disponibilidad. La APK QA nunca se sube ni reemplaza el APK del teléfono. El manifest HTTP de prueba solo existe en ese entorno efímero.
- Evidencia por SHA: JUnit, capturas, HTML/trazas Playwright al fallar, pasos Maestro y registros Android de errores/crash. No incluyen una cuenta real. Revisar antes de afirmar que UI es correcta; una captura no es una validación visual automática.
- Puerta de calidad: no acepta informes ausentes, sin casos, con fallos u omitidos; exige ambos trabajos en éxito. La tarea opcional `candidate-apk` únicamente genera un artefacto ARM64 privado de ese mismo commit después de pasar la puerta y las comprobaciones de firma/configuración/integridad. No publica ni fusiona. La compilación anterior y otros workflows no quedan retroactivamente protegidos hasta adoptar el flujo nuevo; la protección de rama o configuración de publicación externa requerirá aprobación.

## Próximas fases

1. Confirmar primera ejecución real y corregir primero cualquier fallo reproducible. Mantener registro con SHA, ruta, captura y resultado real; no ocultar tests fallidos mediante retries o tolerancias.
2. Añadir comparación de capturas en 360/390 dp, temas oscuros, safe-area, recortes, botones y portadas de obras/mock exactos. Pruebas por ID de obra y favoritas, logos/títulos, rotación y error de imagen. Mantener fixtures independientes de la disponibilidad regional.
3. Pruebas de progreso, estados de sincronización autenticada simulada, respaldo/restauración, actualización sin pérdida de datos y casos de 426. QA de inicio de sesión Google real y persistencia tras reinstalación requiere cuenta de prueba autorizada y backend compatible; no usar Gmail personal en CI ni recolectar tokens. Validar además el APK ARM64 físico, firma permanente y OTA.
4. Adoptar el flujo único y la puerta como condición de distribución una vez validada. Nunca confundir una APK QA x86-64 con una ARM64; no es un ensayo sobre el mismo binario. No exigir publicación ni cambios de permisos o servicios antes de aprobación.
