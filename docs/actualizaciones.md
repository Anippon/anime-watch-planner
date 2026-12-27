# Actualizaciones de la app Android

## Qué está implementado y qué no
| Pieza | Estado |
|---|---|
| Datos (emisión, catálogo, cuenta) con copia local | Ya existía; no cambia |
| Aviso de APK nuevo desde GitHub Releases con manifiesto firmado | Código y pruebas; desactivado hasta configurar la clave |
| Descarga e instalación | Las hace el navegador y Android, con confirmación del usuario |
| OTA (`expo-updates`) | Incluido y **desactivado**; falta servidor y certificado |
| CI y release firmado | Plantillas en `docs/ci-pendiente/`, **inactivas** y nunca ejecutadas |
| Validación en teléfono | Pendiente |

## Activar los workflows
El token usado para publicar esta rama no tiene permiso `workflow`, así que GitHub no permitió crearlos.
Para activarlos, con una credencial propia que sí lo tenga:
```
git mv docs/ci-pendiente/*.yml .github/workflows/
```
Haz primero la configuración de abajo y revisa la primera ejecución de CI: el APK nunca se ha compilado con Gradle.

## Antes del primer release: la firma
Android solo actualiza sobre la app instalada si paquete y certificado coinciden.
El repositorio no contiene la clave del APK actual (puede tenerla quien lo compiló, p. ej. Lovable).
- Si la consigues, úsala. 
- Si no, hará falta **una** reinstalación: exporta el respaldo (Cuenta → Respaldo local), guárdalo fuera de la app, desinstala, instala el APK nuevo y restaura.
  El respaldo no incluye cachés ni traducciones de SQLite: se vuelven a obtener.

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
este repositorio. **No calcula el SHA-256 del archivo descargado** (lo muestra para compararlo). Android rechaza
instalar sobre la app un APK firmado con otra clave. Una instalación desde cero no tiene esa protección.

## Recuperación
- APK defectuoso: publicar la corrección con un número mayor. Android no permite bajar de versión sin desinstalar.
- No publicar un APK que cambie el formato local sin probar la actualización y el respaldo.
- Si se filtra la clave del manifiesto: cambiar clave y publicar; los APK anteriores dejan de aceptar avisos nuevos
  y hay que instalar a mano el siguiente.

## OTA pendiente
`app.config.js` la activa solo con `AWP_OTA_URL` (HTTPS) y `AWP_OTA_CERTIFICATE`; `runtimeVersion` usa la huella
nativa, así que un cambio nativo exige APK nuevo. GitHub Releases no sirve como servidor OTA (el protocolo de
`expo-updates` necesita cabeceras propias). Opciones: EAS Update (cuota gratuita limitada; revisar en su web si la
firma de actualizaciones exige plan de pago) o un servidor propio del protocolo, p. ej. en Workers Free.
Ninguna está contratada ni probada.
