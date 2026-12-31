# QA virtual — Anime Watch Planner

Rama de validación Android y web basada directamente en main, sin modificar la app ni las ramas de cuenta/portadas. No toca pantallas, cuenta, backend, claves, binarios ni la compilación diagnóstica ARM64 en curso. El CI usa runners Linux estándar de GitHub Actions y herramientas locales abiertas; no consume créditos Replit/Lovable ni llama a modelos de pago. Los minutos, almacenamiento y políticas del repositorio deben revisarse antes de ampliar la frecuencia. No se habilitan runners de pago.

## Ejecución
- En cada PR relevante: pruebas unitarias existentes web/Expo/Worker, TypeScript, exportación de Expo Web y navegación Playwright en 390 × 844 con servidor de datos ficticios de solo lectura.
- Android: etiqueta `qa-native` en un PR, ejecución manual de QA virtual, PR inicial de rama QA, o distribución. Android 15 (API 35), KVM, APK autónomo x86_64, Maestro, pulsaciones únicas con comprobación del resultado. No se usa Expo Go.
- El modo aislado compila un APK exclusivamente de QA: endpoint local, sin login, sin secretos; la modificación de HTTP solo afecta el manifiesto nativo generado por CI, jamás el código fuente ni el APK de distribución.
- El candidato de distribución debe incluir arm64-v8a y x86_64; se instala el mismo archivo (copia con firma efímera si no está firmado) y se prueba con datos públicos de inicio de invitado. No se usan cuentas reales ni se ejecutan inferencias. Un APK exclusivo ARM64 no se certifica mediante un emulador x86_64.
- Informes: Actions → ejecución → artefactos qa-web y qa-android (3 días). Capturas, traza Playwright, JSON del recorrido, JUnit de Maestro, registros acotados del emulador/JS y SHA-256. Son materiales para una revisión posterior por ChatGPT/Claude/otras IA; no hay análisis visual automático ni envío a servicios externos.

## Qué se bloquea
En release-android, la firma y la creación del borrador dependen de QA virtual con candidato del mismo run. Si una prueba crítica falla, se cancela, se omite o no hay APK, no se firma ni se crea el borrador. Se comprueba además el SHA-256 del candidato probado antes de firmar. Es una barrera del workflow de release, no una restricción global de GitHub: no publicar manualmente fuera del flujo. La publicación final sigue siendo explícita, desde un borrador, y requiere revisar los pendientes reales de aceptación. El entorno protegido ya exigido por PR24 continúa siendo obligatorio. No se cambian rulesets ni permisos de repositorio.

## Cobertura honesta
| Flujo | Estado propuesto |
|---|---|
| Inicio invitado, navegación de las seis secciones, catálogo por título/personaje, reinicio | Maestro + Playwright |
| Botones semana siguiente/Hoy, error de inicio sin configuración | Playwright |
| Reglas de calendario, cuenta/sincronización por propietario, IA sin gasto, preferencias de portadas y enlaces | Suites existentes y nuevas pruebas del servidor fixture; no equivalen a integración real |
| Sesión Google real, restauración después de desinstalar, aislamiento entre dos cuentas reales, inferencia de cada proveedor | Pendiente: cuentas de prueba separadas y servicios activos; nunca reutilizar cuenta personal/credenciales en CI público |
| Cobertura visual de portadas y logos, comparación por plataforma, OCR, carga de imágenes reales | Pendiente: fixtures sintéticos de arte y comparaciones visuales con tolerancia; las primeras capturas sirven para inspección manual |
| Firma de distribución instalada sobre APK anterior, OTA, Android ARM físico | Pendiente de aceptación en dispositivo; la prueba virtual de x86_64 no sustituye ARM real |

Una compilación exitosa, un emulador arrancado o un botón que existe NO se consideran pruebas exitosas. No usar `continue-on-error` para fallos críticos. No marcar como probado lo que se omitió; corregir primero selectores/infraestructura si la primera ejecución revela incompatibilidades. Mantener la rama #28 y sus compilaciones diagnósticas intactas hasta integrar esta QA mediante revisión.

### Primer resultado real
Run 52206128493: 71/71 Vitest y 1/1 fixture pasaron; 15 errores Web TypeScript (TS4111 en account-preferences y state API, TS2375 en offline). Informados en PR28. En modo diagnóstico se permite recopilar resultados independientes aunque un control falle, pero el job conserva su fallo. En modo distribución el candidato no pasa a firma si falla cualquier control.

Run 52206392870: también pasó el protocolo/servidor Node (51/51), Bun Expo (79/79), TypeScript Expo y exportación Expo Web. Playwright recorrió inicio invitado, semana, seis pestañas y cambio búsqueda; falló por texto duplicado al regresar al calendario (selector, no se atribuye a un fallo funcional comprobado). Ajustado a pestaña seleccionada y barra de avance accesible. Android diagnóstico de este run se ejecuta por separado; no lanzar otro emulador por un ajuste exclusivamente web.

Run 52206753260: el selector de pestaña seleccionada tampoco encontró su estado esperado. El artefacto descargado confirmó cero excepciones JS, las cuatro etapas anteriores completadas, URL final raíz y captura de calendario. Se cambia a comprobación de URL raíz más marcador visible; el retorno y persistencia aún deben pasar juntos. No confundir fallo del selector con botón roto.


## Pruebas OTA proporcionales
Desde la incorporación de la [política de riesgo OTA](qa-ota-riesgo.md), el publicador invoca perfiles visual, móvil o completo según el diff acumulado del manifiesto firmado. El flujo manual y el de distribución conservan su cobertura completa.
