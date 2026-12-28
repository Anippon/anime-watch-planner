# PR24: artefacto y caché, opt-in

Esta propuesta está inactiva. Ningún workflow actual sube APKs ni guarda cachés; el run `52166108449` no se modifica.

## Artefacto debug

El fragmento `pr24-artifact-cache-opt-in.yml` sube un solo APK, únicamente cuando el propietario define `AWP_PR24_DEBUG_APK_ARTIFACT_OPT_IN=true`, y fija `retention-days: 1` (mínimo documentado; el máximo configurable por acción es 90 días). Si la variable no existe o vale otra cosa, se omite el paso. El nombre del artefacto usa el número del run y no incluye logs, `.env`, keystores ni otros archivos.

Límites y coste verificados en la documentación de GitHub:

- GitHub Free incluye **500 MB** de almacenamiento de artefactos, compartidos con Packages; el exceso se puede cobrar salvo que el presupuesto detenga el uso.
- `upload-artifact` documenta **500 artefactos por job** y la cuota compartida; no especifica un límite menor por archivo en su README. La cuota efectiva de esta cuenta no está disponible desde este entorno.
- El enlace de descarga puede requerir iniciar sesión en GitHub. El runner estándar de un repositorio público no consume minutos de pago, pero eso no elimina el límite de almacenamiento.

No activar la variable hasta comprobar el uso compartido de Actions/Packages y la política de presupuesto de la cuenta. El conteo de artefactos de este repositorio estaba en cero; eso no demuestra que la cuota de la cuenta esté libre. La ruta gratuita sin almacenamiento remoto es ejecutar `bash scripts/build-android-debug-local-only.sh` en un equipo con Java 17 y Android SDK: el APK queda local.

## Caché de dependencias

- **Bun:** `oven-sh/setup-bun` instala y cachea el ejecutable de Bun, pero no ofrece caché del almacén de paquetes. `bun pm cache` muestra la ruta efectiva; en Linux es `$HOME/.cache/.bun/install/cache`. El script actual usa `HOME` temporal, así que esa caché desaparece al terminar el run. Persistirla con `actions/cache` requeriría fijar explícitamente la ruta y consume almacenamiento; no se habilita mientras no se verifique su uso.
- **Gradle:** `gradle/actions/setup-gradle` puede reutilizar el wrapper y dependencias de Gradle. La caché mejorada figura como gratuita para repositorios públicos, pero GitHub documenta un límite predeterminado de **10 GB por repositorio**, eliminación de entradas sin uso por más de 7 días y posible cobro por exceso. El script local-only usa un `HOME` temporal y entorno limpio; para usar caché habría que pasar de forma explícita un `GRADLE_USER_HOME` controlado, sin conservar configuración ni credenciales.

Por seguridad y coste, no activé ninguna caché. El run actual conserva su entorno aislado y no lo cancelé ni dupliqué.

## Prueba estática

Ejecutar `node scripts/test-pr24-artifact-cache-policy.mjs`. La prueba comprueba que el fragmento exige opt-in, retiene un día, limita la ruta al APK y que los workflows actuales siguen sin subida ni caché activa. No ejecuta builds ni ocupa almacenamiento de Actions.

Fuentes oficiales:

- [Uso incluido y coste por exceso en GitHub](https://docs.github.com/en/billing/reference/product-usage-included)
- [Retención y límites de upload-artifact](https://github.com/actions/upload-artifact#usage)
- [Caché de dependencias de Actions](https://docs.github.com/en/actions/reference/workflows-and-actions/dependency-caching)
- [Caché de Gradle en Actions](https://github.com/gradle/actions/blob/main/docs/setup-gradle.md)
- [Inputs de setup-bun](https://github.com/oven-sh/setup-bun#inputs)
