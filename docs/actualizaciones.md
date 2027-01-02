# Actualizaciones de la app Android

## Qué está implementado y qué no
| Pieza | Estado |
|---|---|
| Datos (emisión, catálogo, cuenta) con copia local | Ya existía; no cambia |
| Aviso de APK nuevo desde GitHub Releases con manifiesto firmado | Código y pruebas; desactivado hasta configurar la clave |
| Descarga, SHA-256 e instalación | La app descarga en caché, compara tamaño y SHA-256 firmados y solo entonces abre Android |
| OTA (`expo-updates`) | Flujo en `main` implementado; se activa solo después de configurar servidor y certificado |
| CI y release firmado | Plantillas en `docs/ci-pendiente/`, **inactivas** y nunca ejecutadas |
| Validación en teléfono | Pendiente |

## Activar los workflows
El token usado para publicar esta rama no tiene permiso `workflow`, así que GitHub no permitió crear workflows
activos. **No muevas todas las plantillas a la vez.** Si el propietario autoriza más adelante el APK de prueba:
```
git mv docs/ci-pendiente/build-android-debug-pr24.yml .github/workflows/build-android-debug-pr24.yml
```
GitHub solo permite `workflow_dispatch` para workflows presentes en la rama por defecto. Por eso esta plantilla no se
puede ejecutar desde PR24 mientras siga solo en `docs/ci-pendiente/`; requiere autorización `workflow` y que el
workflow llegue a `main`. Este lote **no lo movió, no lo activó, no fusionó ni publicó**. Los workflows de CI y
release existentes siguen aparte e inactivos.

## APK de prueba de PR24
`docs/ci-pendiente/build-android-debug-pr24.yml` es una plantilla manual que toma la rama `replit/update-infrastructure`
(PR24, apilada sobre PR23), instala dependencias Bun bloqueadas, genera Android desde `app.config.js`, compila
`assembleDebug`, verifica paquete y firma de depuración y deja un artefacto de un día. No crea un Release.

Usa Java 17, Node 24, Bun 1.4.5, Android API/build-tools 36 y 37, NDK 27.1.12297006, CMake 3.22.1 y el wrapper
Gradle generado por Expo 9.4.1 con checksum verificado. Solo lee las variables públicas Lovable que ya utiliza el build; no consume secretos,
keystore de distribución ni clave definitiva. El APK de depuración sí lleva una firma de prueba; Android necesita que
todo APK instalable esté firmado. Esa firma no permite actualizar encima de una instalación con otro certificado.

El repositorio es público: los artefactos de Actions pueden descargarse por lectores del repositorio, aunque no sean
Releases. En GitHub Free, los runners estándar para repos públicos no consumen minutos de pago, pero los artefactos
comparten el límite de almacenamiento incluido de 500 MB con Packages; el exceso puede tener costo. El uso actual no
es visible desde esta credencial, así que no se ejecutó ningún build remoto ni se generó APK.

### Permisos mínimos de las plantillas
- CI, comprobaciones y compilación de APK: `contents: read`; no requieren secretos ni permisos de escritura.
- Guardia del release: `contents: read` y `actions: read` para consultar el entorno protegido.
- Solo `sign-and-draft`: `contents: write` para subir APK y manifiesto al release borrador. Los secretos quedan limitados al entorno `release`, después de la aprobación.
- Mover/crear workflows en GitHub requiere el scope `workflow` además del acceso de escritura al repositorio para la credencial que sube el cambio. Esto es distinto de los permisos de `GITHUB_TOKEN` que usan las ejecuciones.

Las plantillas conservan esos alcances y siguen inactivas; esta revisión no modificó permisos ni las activó.

## Antes del primer release: la firma
Android solo actualiza sobre la app instalada si paquete y certificado coinciden.
El identificador configurado en este proyecto es `app.animewatchplanner.rmzg3s`; no hay un APK instalado ni un certificado original disponible en este entorno para compararlos. No se leyó ninguna clave ni se generó una clave definitiva.

### Comparar la identidad sin revelar claves privadas
Haz la comparación en tu equipo y teléfono autorizados. Solo se necesita leer el certificado público; no envíes keystores, contraseñas ni claves privadas.

1. Antes de cambiar o desinstalar la app, conecta el teléfono con depuración USB autorizada y confirma el paquete instalado:
   ```
   adb shell pm list packages app.animewatchplanner.rmzg3s
   adb shell pm path app.animewatchplanner.rmzg3s
   ```
   Extrae el `base.apk` que devuelve `pm path` (si Android permite leerlo mediante `adb pull`) y confirma su identidad:
   ```
   installed_path="$(adb shell pm path app.animewatchplanner.rmzg3s | sed -n 's/^package://p' | head -1 | tr -d '\r')"
   test -n "$installed_path"
   adb pull "$installed_path" installed.apk
   $ANDROID_HOME/build-tools/VERSION/apksigner verify --print-certs installed.apk
   ```
   Conserva el valor `Signer #1 certificate SHA-256 digest`. Si `adb pull` devuelve permiso denegado, no intentes eludirlo: consigue el APK original o la huella de quien lo firmó.
2. Comprueba el candidato sin instalarlo:
   ```
   $ANDROID_HOME/build-tools/VERSION/aapt2 dump badging candidato.apk | head -1
   $ANDROID_HOME/build-tools/VERSION/apksigner verify --print-certs candidato.apk
   ```
   `aapt2` debe mostrar `package: name='app.animewatchplanner.rmzg3s'`. La huella SHA-256 del certificado de firma del candidato debe coincidir exactamente con la del APK instalado. Quita los dos puntos y compara sin distinguir mayúsculas. Confirma también que su `versionCode` sea mayor:
   ```
   $ANDROID_HOME/build-tools/VERSION/aapt2 dump badging candidato.apk | head -1
   ```
   Una huella distinta significa que Android no permitirá actualizar encima con ese APK. El nombre de paquete igual, por sí solo, no basta.
3. Si tienes el keystore original, puedes comparar su certificado público localmente, sin exportar ni compartir la clave privada:
   ```
   keytool -list -v -keystore RUTA_LOCAL -alias ALIAS
   ```
   La línea `SHA256` debe coincidir con `Signer #1 certificate SHA-256 digest` del APK instalado. No pongas la ruta, contraseña ni alias real en el repositorio, chat o comandos compartidos. Si el certificado no coincide, detente: busca el APK/keystore correcto antes de publicar.

No es posible recuperar la clave privada desde un APK. El identificador configurado sí está disponible en el proyecto, pero la identidad criptográfica solo se puede conservar al firmar con el mismo certificado original y su clave correspondiente.

### Respaldo antes de una reinstalación
Primero intenta una actualización normal sobre la instalación existente: no desinstales la app. Si Android rechaza el certificado, cancela el instalador y no borres la app.

Si confirmaste que tendrás que instalar desde cero:
1. En la app actual abre Cuenta → Respaldo local → Compartir / guardar respaldo.
2. Guarda el texto JSON fuera del teléfono o en un lugar que siga accesible después de desinstalar. Confirma que puedes volver a abrir/copiar ese texto.
3. Solo entonces desinstala, instala el APK nuevo y abre Cuenta → Respaldo local.
4. Pega el JSON en el campo del respaldo y elige Restaurar respaldo pegado; confirma que calendario y valoraciones locales reaparecieron.

La reinstalación borra los datos privados de la app. El respaldo guarda calendario y valoraciones locales, pero no cachés ni traducciones de SQLite; se vuelven a obtener.

Guarda la clave y sus contraseñas en dos lugares seguros; perderlas obliga a reinstalar.

## Configuración en GitHub (la hace el propietario)
1. Settings → Environments → `release`: **Required reviewers** y despliegue limitado a `main`.
2. Secretos **del entorno `release`** (no del repositorio): `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`,
   `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`, `UPDATE_SIGNING_PRIVATE_KEY`.
3. Variables del repositorio (públicas): `EXPO_PUBLIC_UPDATE_PUBLIC_KEY`, `ANDROID_CERT_SHA256`,
   `EXPO_PUBLIC_LOVABLE_API_URL` y las `EXPO_PUBLIC_LOVABLE_AUTH_*` de la app actual.
4. Proteger `main` y las etiquetas `v*`.

Clave del manifiesto, generada en tu equipo (nunca en el repositorio):
```
openssl genpkey -algorithm ed25519 -out awp-manifest.pem
openssl pkey -in awp-manifest.pem -pubout -outform DER | tail -c 32 | base64   # EXPO_PUBLIC_UPDATE_PUBLIC_KEY
```

## Publicar
Actions → Release Android (en `main`) → aprobar → probar el APK del borrador actualizando sobre la versión
instalada y comprobar que conserva los datos → publicar el borrador a mano (como «latest»).

## Integridad: alcance real
La app verifica la firma Ed25519 del manifiesto, el paquete, que la versión sea superior y que la descarga sea de
este repositorio. La descarga queda en la caché privada de la app; comprueba que su tamaño sea idéntico al firmado y
calcula el SHA-256 nativo del archivo antes de abrir el instalador. Si cualquiera de esas verificaciones falla, borra
el archivo y no inicia la instalación. Se limita el tamaño anunciado a 250 MiB para evitar descargas anómalas. Android
también exige el mismo certificado para actualizar sobre una instalación existente. La comprobación del hash no prueba
que el APK preserve datos ni sustituye la revisión del certificado.

El manifiesto Ed25519 se valida antes de descargar: forma y longitudes de clave/firma, firma, versión/esquema,
paquete, URL bajo las publicaciones de este repositorio, huellas, tamaño y fecha. Los datos inválidos o sin clave
provocan rechazo; no se ofrece continuar sin verificación.

## Recuperación
- APK defectuoso: publicar la corrección con un número mayor. Android no permite bajar de versión sin desinstalar.
- No publicar un APK que cambie el formato local sin probar la actualización y el respaldo.
- Si se filtra la clave del manifiesto: cambiar clave y publicar; los APK anteriores dejan de aceptar avisos nuevos
  y hay que instalar a mano el siguiente.

## OTA: infraestructura preparada

`expo/app.config.js` ahora habilita `expo-updates` por defecto para las compilaciones nativas, usando el endpoint público y el certificado público incluido en `expo/ota-codesign-cert.pem`. Las variables `AWP_OTA_URL` y `AWP_OTA_CERTIFICATE` pueden sobrescribir esos valores. Las variables y secretos OTA ya están en GitHub y el Worker `awp-ota` quedó publicado por el workflow de arranque en Cloudflare. El endpoint es `https://awp-ota.mgs-metal-gear-solid.workers.dev`; requiere los encabezados del protocolo Expo y sin ellos devuelve una solicitud inválida. El Worker vacío responde sin actualización cuando todavía no hay bundle firmado para un runtime.

No se compiló ni se dejó una APK base, de acuerdo con la instrucción de usar Lovable para conservar recursos. La instalación actual, que tiene OTA desactivada, no puede recibir bundles OTA. La próxima compilación nativa de Lovable incluirá el endpoint y certificado OTA sin tener que configurar variables privadas. El runtime del workflow de publicación debe coincidir exactamente con el fingerprint de esa compilación. La publicación de bundles no compila APK.

Un cambio nativo seguirá requiriendo una compilación. Los cambios compatibles con el mismo runtime pueden publicarse mediante `ota-publish.yml`; el Worker entrega el manifiesto y la firma generados por el script de publicación, y no acepta manifiestos sin firma.

## OTA coordinada con Lovable en `main`

El workflow `.github/workflows/ota-publish.yml` genera el bundle desde la misma fuente de Expo, conserva las variables públicas de Lovable, firma el manifiesto fuera del repositorio y despliega los archivos al Worker de Cloudflare. El workflow de arranque `.github/workflows/ota-bootstrap.yml` publica el Worker sin compilar ni publicar una APK.

La infraestructura quedó configurada en GitHub:

- Las cuatro variables públicas `EXPO_PUBLIC_LOVABLE_*` ya estaban configuradas.
- Variables OTA: `AWP_OTA_URL`, `AWP_OTA_CERTIFICATE_PEM` y `CLOUDFLARE_ACCOUNT_ID`.
- Secretos OTA: `AWP_OTA_PRIVATE_KEY` y `CLOUDFLARE_API_TOKEN`.
- `ota/public/.gitkeep` mantiene el directorio de assets requerido por Wrangler vacío hasta que exista un bundle para publicar.
- El certificado público y la clave privada corresponden; la clave privada permanece como secreto y fuera del repositorio.

El Worker de arranque se publica mediante Actions y expone el endpoint configurado en `AWP_OTA_URL`. El despliegue de arranque no contiene actualizaciones ni activa OTA en instalaciones existentes. `app.config.js` solo habilita `expo-updates` cuando `AWP_OTA_URL` y `AWP_OTA_CERTIFICATE_PEM` se incluyen en una compilación nativa. Por instrucción del usuario no se genera APK base. La app actualmente instalada, compilada con OTA desactivada, no puede recibir bundles OTA.

Para publicar bundles posteriormente, el input `runtime` de «Publicar actualización OTA» debe ser exactamente el fingerprint de una compilación nativa que ya lleve OTA habilitada y el mismo certificado. Un cambio nativo seguirá requiriendo una nueva compilación. El código fuente, la integración OTA y las variables públicas de Lovable permanecen en `main`.


## Estado operativo verificado (2026-12-28)

La compilación conectada de main generó el runtime 810c975938b085064b5c71c25ae5039e1e99d77d. El flujo ota-publish.yml publicó el bundle firmado de ese runtime y terminó correctamente en GitHub Actions. La UI de Ajustes muestra por separado el estado OTA de código/recursos y el canal de APK completa para cambios nativos; el botón OTA consulta, descarga y ofrece reiniciar para aplicar.

Se agregó una validación posterior al despliegue: el workflow consulta al Worker con los encabezados Expo, exige la firma OTA y comprueba que el manifiesto y el bundle correspondan al runtime publicado. La instalación actual debe tener el APK compilado con OTA habilitada. Una instalación anterior compilada sin OTA no puede recibir este bundle y necesita instalar una compilación OTA una vez.


### Corrección de confianza OTA (2026-12-28)
La compilación 2 rechazó el manifiesto firmado: el certificado incrustado no tenía Key Usage Digital Signature ni Extended Key Usage Code Signing (OID 1.3.6.1.5.5.7.3.3). Se reemitió con el mismo par RSA existente y CA:FALSE; se conserva la firma Android y el paquete. El certificado público de **expo/ota-codesign-cert.pem** es la única fuente para publicar y compilar en CI. La variable AWP_OTA_CERTIFICATE_PEM deja de utilizarse para evitar reintroducir el certificado inválido. Se valida el perfil en Node/OpenSSL y Java, y se compara el certificado realmente incrustado en el AndroidManifest binario antes de entregar el APK. La compilación 3 (1.0.2) es indispensable porque la confianza OTA está incorporada en código nativo. Ajustes muestra origen del código e ID activo. La publicación verifica el manifiesto firmado y los SHA-256 de los recursos servidos. Instalación y descarga OTA confirmadas en teléfono real (véase confirmación al final); el canal APK completa sigue pendiente de configuración separada.

Resultado del 28-12-2026: APK 1.0.2 (3) verificada; runtime 536594cb2874020939a9e7a93b5a090128bf6c3f; OTA 2ffdbe76-019f-4254-9aaa-bab84c15f5c6 publicada y comprueba 49 archivos y firma contra el certificado incluido en el APK. La validación inmediata de despliegue falló por propagación y ahora espera el ID exacto. Flujo independiente `Verificar OTA publicada sin recompilar` permite comprobar la publicación viva sin generar una APK ni publicar otra OTA.

### Confirmación en teléfono real — 28-12-2026, 14:30–14:31 Chile
La compilación 3 descargó y verificó la OTA desde Ajustes; tras reiniciar, la aplicación muestra «Código activo: OTA aplicada · 2ffdbe76», y una segunda búsqueda indica que tiene el código más reciente. El ID coincide con `2ffdbe76-019f-4254-9aaa-bab84c15f5c6`. [Verificación independiente del servidor](https://github.com/Anippon/anime-watch-planner/actions/runs/52342558598): 49/49 recursos, manifiesto y firma válidos. La incidencia de OTA queda cerrada para ese runtime y esa compilación; las futuras actualizaciones compatibles de código y recursos no requieren reinstalar un APK. La comprobación visual de fichas y conservación general de datos es independiente. El canal APK completa sigue sin configurar; no se modificó por esta confirmación.


## Comprobación OTA automática en Android (2026-12-29)

La configuración nativa conserva `checkAutomatically: "ON_LOAD"`. Además, `AutomaticOtaUpdates` ejecuta una comprobación silenciosa al iniciar (después de dar tiempo al chequeo nativo) y al volver la app a primer plano. Si encuentra una OTA compatible y firmada, la descarga y la aplica reiniciando la app, sin notificaciones ni intervención manual. Las consultas se limitan a una cada 15 minutos por proceso y se evita más de una descarga simultánea. Si no hay conexión o falla la consulta, la app continúa con el bundle instalado o en caché.

Esta mejora es JavaScript/Expo y se distribuye por OTA al runtime compatible; no cambia la configuración nativa ni requiere recompilar APK. La validación del workflow y la confirmación en teléfono real siguen siendo necesarias antes de considerar cerrada la incidencia.


## Asistente IA: fuentes web, citas y marcas de tiempo (2027-01-02)

Las consultas del asistente pueden adjuntar resultados de APIs y feeds web; la instrucción del modelo ya no niega esa búsqueda ni permite inventar explicaciones cuando la evidencia no confirma una causa. El chat muestra enlaces derivados de las fuentes citadas, hora en cada mensaje nuevo y fecha cuando el mensaje es de otro día. El estado de traducción de sinopsis se movió fuera del historial a un acceso compacto «Traducción de sinopsis · Ver más», que abre el detalle de la cola y consumo. El flujo de publicación despliega también el Worker de IA después de validar tipos y antes de publicar la OTA.


## Respaldo del asistente cuando los proveedores fallan (2027-01-02)

El servidor intenta hasta cuatro modelos gratuitos por consulta, incluyendo un modelo Cloudflare si Gemini y el primer proveedor alternativo no responden. Cuando ninguno funciona, el error del chat incluye el nombre/modelo y un código técnico acotado para distinguir cuota, tiempo de espera o error de red; nunca devuelve claves ni cuerpos de proveedor.


## Fuentes y distinción visual del chat IA (2027-01-02)

Las palabras relacionadas con suspensión o ausencia de episodio activan los feeds y búsquedas de noticias del asistente. La interfaz muestra enlaces de las fuentes web recibidas, elimina marcadores numéricos sin destino y distingue visualmente los mensajes del usuario y del asistente con tonos y etiquetas.


## Fuentes del chat plegables (2027-01-02)

El chat muestra solo las fuentes relacionadas con los índices de evidencia elegidos para la respuesta, elimina enlaces repetidos, limita la lista a tres y presenta etiquetas breves basadas en títulos. Los enlaces quedan detrás de «Fuentes consultadas · Ver más» para no alargar la conversación.
