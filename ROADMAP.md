# Pendientes confirmados por CI y diagnóstico — 2026-12-31

## Estado de Fase 2, parte 1
- [Fusionado] PR #37 integrado en main, commit `e54f4b52c52c16d25d205af181460dacb71f7e6e`. Incluye respaldo campo por campo AniList/MAL/Kitsu, fallback de Seiyūs y Equipo cuando AniList entrega listas vacías y tratamiento de 0 en episodios/duración como valor desconocido.
- [Pruebas] Las 7 pruebas nuevas/adaptadas pasan; typecheck y exportación/regresión web de Expo pasan. No se validó en teléfono ni con fuentes reales. No hubo prueba de emulador Android.
- [Secuencia] Traducción con IA aún no iniciada.

## Revisión de los fallos globales
- [Reemplazos — 2 pruebas fallidas, no 3] `src/lib/replacement.test.ts` espera que el candidato id `3` se excluya por tener estreno futuro; el algoritmo lo elige porque está en banca y tiene más popularidad/nota. Esto contradice el requisito del usuario: cualquier título en banca puede ocupar el cupo y se ordena por hype o nota. La segunda prueba espera id `1`, por lo que falla en la comprobación inicial del reemplazo y no alcanza a probar el deshacer. Diagnóstico: expectativas desactualizadas respecto de la regla vigente; no modificar la lógica de reemplazo ni editar tests solo para hacer pasar CI sin decidir primero la regla final.
- [Logos — divergencia real entre plataformas] `src/test/service-brand.test.ts` falla al exigir igualdad exacta entre `src/lib/service-brand.ts` y `expo/lib/service-brand.ts`. Expo Android ya contiene metadatos para Bilibili e iQIYI y web no. El test se detiene en la comparación de archivos, por lo que esa ejecución no verifica cada PNG. La cobertura web está fuera del alcance móvil actual; conservar el fallo como diferencia conocida y verificar específicamente los logos Android reportados antes de cambiar assets.
- [HIDIVE — prueba desactualizada] `expo/tests/regional-alt-eligibility.test.ts` espera que evidencia sintética de HIDIVE oculte la alternativa. La política de Expo excluye HIDIVE del grupo de proveedores oficiales para LATAM; coincide con el requisito vigente de dejar esos títulos como alternativa/descartado. No ampliar el allowlist para satisfacer esta prueba.
- [Marca de enlace — contrato de prueba distinto] `expo/tests/integration-review.test.ts` espera una etiqueta vacía para URL inválida; `expo/lib/service-brand.ts` devuelve el rótulo genérico `Streaming`. Es una diferencia de fallback textual, no una falla de acceso al enlace. Revisar si el diseño móvil debe mantener el rótulo genérico o si el test debe reflejarlo.
- [TypeScript en fuentes] `npx tsc --noEmit` reporta errores reales en `src/lib/sources.ts`: usar acceso por índice para `sources["Taizen"]` (la fuente tiene firma de índice) y normalizar `sourceUrl` a `string | null` antes de crear un `Theme` con `exactOptionalPropertyTypes`. No se modificó aquí.
- [TENRAI — mock de pruebas incompleto] Cuatro importaciones fallan en `expo/tests/link.test.ts` porque `tests/helpers/public-api-mock.ts` no exporta `TENRAI`; el módulo de producción `expo/lib/public-api.ts` sí lo exporta. Corregir el mock compartido para reflejar las exportaciones reales; no hay evidencia de una falla de la app.
- [Baseline main] No hay ejecución de Actions registrada para el SHA base anterior de main. Se compararon los tests y módulos de las fallas con main: son iguales; las fallas de test no provienen de los tres archivos del PR #37. Aún no existe una ejecución independiente de CI sobre main que demuestre el resultado completo.

## Segunda fuente para títulos y datos por episodio — 2026-12-31
- [Fuente adicional] Se conectó Data from Taizen mediante el ID MAL exacto y el número de episodio. Cuando hay cobertura, aporta título inglés, japonés nativo, overview e imagen; los campos siguen siendo opcionales y se mantienen los datos de MAL/Tenrai si la fuente no responde o no tiene ese episodio.
- [Uso] La respuesta de Taizen se cachea en el teléfono y la ficha muestra su crédito requerido.
- [Otras fuentes revisadas] AniList expone `streamingEpisodes` con título, URL, sitio y miniatura, pero su cobertura puede ser parcial y no declara el idioma del título; queda como apoyo para encontrar enlaces, no como garantía de `[esp]`. Algunas wikis españolas citan Crunchyroll para los títulos localizados; se usarán para corroborar episodios concretos cuando la página oficial esté identificada, sin asignar traducciones por coincidencia aproximada.
- [Esfuerzo] La integración es trabajo normal de código y no requiere procesamiento alto.
- [Español] Los títulos traducidos no se completan con rōmaji ni traducción automática. La fuente prioritaria prevista es la página oficial localizada de Crunchyroll cuando su episodio se pueda emparejar de forma exacta; la asociación global MAL↔Crunchyroll sigue pendiente.
- [Publicación] OTA 2026.12.31.3 publicada y verificada por GitHub Actions; manifiesto firmado `8b513829-6b6c-4efa-9a54-619146f3fd8f`, runtime `79478580694d44f678d795293957430bd2b366f3`, 51 recursos y 8.949.161 bytes.

## Corrección de nombres e información de episodios — 2026-12-31
- [Presentación] Se retiró el rōmaji como variante visible de título. Se mantiene el título de MAL y el japonés original en escritura nativa, pequeño y copiable. El título español se mostrará cuando se relacione con el episodio exacto en la página española de Crunchyroll.
- [Episodios] Tenrai/MAL entrega miniaturas e información de sinopsis; la app ahora presenta una miniatura y un extracto en la lista, y la sinopsis completa al abrir el detalle.
- [Fuente española] Crunchyroll tiene páginas públicas localizadas con títulos y sinopsis de episodios. Falta resolver de forma fiable el identificador Crunchyroll correspondiente a cada obra/episodio del catálogo para poblar [esp], evitando emparejar por parecido de nombre.
- [Publicación] OTA 2026.12.31.2 publicada y verificada por GitHub Actions; manifiesto firmado `a0624ce2-21d0-4e8f-ae29-6abac551849f`, runtime `79478580694d44f678d795293957430bd2b366f3`, 51 recursos y 8.943.509 bytes.

## Ajuste de títulos y enlaces de canciones — 2026-12-31
- [Episodios] Se compactaron títulos por idioma y se usa el rōmaji de Tenrai cuando MAL/Jikan lo entrega; el título japonés nativo queda como referencia pequeña y copiable. No se muestra dos veces un título equivalente.
- [Español] La vista admite un título [esp] solo si una fuente lo entrega como dato identificado; no se presenta una traducción automática como título oficial de Crunchyroll.
- [Canciones] Título y artista romanizados se presentan juntos. El título japonés y el nombre original del artista quedan en una referencia compacta copiable. TV/Full abren la URL directa que aporta la fuente y se ocultan cuando no existe.
- [Publicación] OTA 2026.12.31.1 publicada y verificada por GitHub Actions; manifiesto firmado `4e78e03b-26f1-46c3-878a-b5114f539343`, runtime `79478580694d44f678d795293957430bd2b366f3`, 51 recursos y 8.941.901 bytes.

## Fase 4 — auditoría y ajuste de distintivos — 2026-12-30
- [Código] Se verificó que la ficha ya separa enlaces de versión TV y Full, distingue «Abrir» de «Buscar» y permite editar el enlace alternativo por obra mostrando el host en una tarjeta.
- [Marca] El Jolly Roger ya usa un asset dedicado. Se reemplazó el wordmark Prime Video dibujado a mano por el icono local oficial proveniente del listado de App Store.
- [Límite de fuente] AnimeThemes aporta títulos/artistas pero no URL de reproducción TV/Full; hoy el botón recurre a búsqueda externa si no hay URL por tema. No se añadió reproductor interno porque no hay fuente de reproducción autorizada integrada. Esto no implica descargar audio en la app.
- [Pendiente] Completar enlaces exactos oficiales, comprobar evidencia territorial por título y revisar en teléfono real; el entorno Android 15/emulador sigue descartado.
- [Publicación] OTA 2026.12.30.18 publicada y verificada tras reintento del chequeo de propagación; manifiesto firmado `240b61f3-3cd9-4bcc-91d1-178c5699642c`, 51 recursos y 8.926.101 bytes. Runtime Android conservado.

## Vínculos seguros de obras del informe — 2026-12-30
- [Informe] 17 incidencias de catálogo: 10 portadas de series, 4 IDs faltantes y 3 portadas de películas. Calendario y SQLite pasan; el reloj/zona y la traducción local también. El registro de reparación es histórico y algunas consultas de MAL/AniList que aparecen allí no se completaron.
- [Fuentes] Confirmadas en AniList las fichas y formatos/temporadas para Otherworldly Munchkin (183960), Mera × Death (217433), NABETAMA (213498), Love Live! Hasunosora (210157) y Nijigasaki Final Chapter 3 (186603).
- [Código] Se agregaron esos títulos al reparador con su validación existente de formato y año. No se fuerza coincidencia para otros títulos cuando la fuente no da una ficha segura.
- [Aplicación de datos] El diagnóstico no reescribe el calendario: tras instalar la OTA, las incidencias elegibles se pueden reparar desde el control de reparación. No se recibió respaldo del calendario ni se alteró el progreso.
- [Publicación] OTA 2026.12.30.17 publicada y verificada por CI; manifiesto firmado `770bf34e-18b5-4873-a7e7-d5bc8f0bae5f`, 51 recursos y 8.926.477 bytes. Runtime Android conservado.

## Afinado de la prueba manual de servicios — 2026-12-30
- [Informe del teléfono] La exportación adjunta solo contenía la prueba manual: Jikan terminó con solicitud cancelada y AniList respondió HTTP 400. No había hallazgos locales ni comprobación profunda en ese archivo; no demuestra que el calendario o el teléfono estén dañados.
- [Código] Se sustituyó el chequeo de AniList por una consulta GraphQL pública mínima de un anime. La prueba ahora separa timeout de error de transporte y conserva hasta 220 caracteres del cuerpo de error HTTP para distinguir validación, limitación o respuesta del servicio.
- [Privacidad] Las solicitudes siguen sin incluir cuenta, calendario ni notas y solo ocurren al tocar el botón manual.
- [Publicación] OTA 2026.12.30.16 publicada y verificada por CI; manifiesto firmado `386282c7-2b7b-40bc-bd49-df2626b3dc27`, 51 recursos y 8.925.597 bytes. Runtime Android conservado.

## Diagnóstico ampliado de compatibilidad del teléfono — 2026-12-30
- [Código] La comprobación profunda informa fecha/hora local, zona horaria y fecha usada por el calendario; muestra versión, compilación, runtime y si corre código embebido u OTA.
- [Persistencia] Lee el estado guardado del calendario y contrasta conteos e IDs de series/películas con la sesión visible. No restaura ni escribe contenido.
- [Sesión] Un marcador local distingue retorno normal desde segundo plano, reinicio esperado de OTA y cierre ocurrido mientras estaba activa. Es una señal, no un registro nativo de causas o stack traces.
- [Conectividad] Se agregó una acción manual para probar respuestas públicas mínimas de AniList y Jikan. No corre sola ni envía identidad, cuenta, calendario o notas.
- [Límite OTA] El sistema no expone a este runtime el estado de optimización de batería. Se informa como no disponible hasta que haya una APK con puente nativo.
- [Publicación] OTA 2026.12.30.15 publicada y verificada por CI; manifiesto firmado `78100aa1-e94a-455a-a206-f2bea05670c0`, 51 recursos y 8.924.319 bytes. Runtime Android conservado.

# Roadmap permanente — Anime Watch Planner

## Reparación de metadatos detectados en teléfono — 2026-12-30
- [Informe] El JSON local mostró sistema local sano, más 14 series sin portada, 8 sin ID de catálogo (incluidas entre esas 14) y 3 películas sin portada. No eran duplicados ni daño de SQLite. Las búsquedas guardadas eran del 28–29 dic.
- [Código] Añadidos cinco IDs AniList revisados para títulos abreviados/alternativos: The World’s Finest Assassin S2 (169579), I Got a Cheat Skill S2 (209980), Final-Boss Prince (207782), I Lost My Adventurer’s License (205430) y Middle-Aged Sage (211258). Se valida formato y año antes de enlazar. La versión de reparación sube a v3 para reintentar los fallos anteriores; elementos ambiguos permanecen manuales.
- [Fuentes] IDs contrastados con las fichas de AniList para Assassin, Cheat Skill, Final-Boss Prince, Adventurer’s License y Middle-Aged Sage.
- [Publicación] OTA 2026.12.30.4; pendiente validar regresión, TypeScript y manifiesto firmado en Actions.


## Informe local de diagnóstico — 2026-12-30
- [Código] Después de una comprobación profunda en Android, se puede guardar un JSON en una carpeta elegida mediante el selector de documentos. Incluye versión, controles y hallazgos agrupados con los casos de obra necesarios para interpretar posibles incidencias.
- [Privacidad] No se envía a GitHub ni incluye credenciales, sesión, calendario completo, progreso ni valoraciones. El usuario adjunta el archivo manualmente al chat si quiere que se analice.
- [Publicación] OTA 2026.12.30.3; regresión, TypeScript, exportación, publicación y manifiesto firmado verificados en Actions `52665119420`.


## Confirmación antes de aplicar OTA — 2026-12-29
- [Código] La carga nativa automática se deshabilita (`checkAutomatically: NEVER`); la app consulta la OTA y pide confirmación antes de descargarla y reiniciar.
- [CI] Se corrigió la compilación fallida por el acceso a `isUpdatePending`, no disponible en la versión instalada de `expo-updates`; la acción ahora presenta un solo aviso claro antes del proceso.
- [Distribución] Este cambio requiere instalar una nueva APK. Se omite la publicación OTA en el commit de reconstrucción para que las APK antiguas no apliquen otra actualización sin aviso.
- [Verificación] La compilación ARM64 de teléfono se ejecutará en GitHub Actions. No se usan emuladores.


## Corrección Fruits Basket y aviso OTA — 2026-12-29
- [Código] La ficha calcula el inicio secuencial de T1, T2 y Final según 25/25/13 episodios de lunes a viernes: 04/01, 08/02 y 15/03 de 2027.
- [Código] La película *Fruits Basket -prelude-* queda programada para el viernes 02/04/2027, después de completar la serie.
- [Código] La sección de canciones filtra los temas locales por temporada y conserva los temas recuperados para la adaptación seleccionada.
- [Aviso] Se incorpora el resumen de estos cambios al diálogo de actualización OTA dentro de la app, incluyendo el peso total que calcula el publicador.
- [Completado 29/12/2026] Regresión y TypeScript aprobados; OTA firmada publicada para runtime Android `536594cb2874020939a9e7a93b5a090128bf6c3f`. Manifiesto vivo y 49 assets verificados por SHA-256; descarga total 8.745.609 bytes (8,75 MB). El publicador incorpora automáticamente `awpReleaseNotes` desde `ota-history.json`, por lo que el aviso dentro de la app muestra versión, peso y los tres cambios.


## Enlace externo y Jolly Roger — 2026-12-30
- [Código] El enlace alternativo guardado aparece como ficha de sitio con dominio y acción para abrir. La URL completa se muestra al editar y sigue siendo HTTPS validada.
- [Código] El emblema alternativo usa la marca de los Sombrero de Paja; se conserva la atribución de la fuente del asset.
- [Publicación] Las notas de OTA se registran al completar Actions; no se cambió el runtime nativo.

Actualizado: 2026-12-29 (se retiraron Android 15/KVM/Maestro de CI por decisión del usuario; no reactivar ni programar emuladores. CI actual usa pruebas de código/build/OTA sin dispositivo virtual).

## Panel visual de avance — 2026-12-27

Estimaciones heredadas y no comparables; el porcentaje de Fase 2 (71 %) queda retirado porque no refleja las intervenciones del 28–30 dic ni separa implementación de bloqueos de fuente/dispositivo. Historial de estimaciones: Fase 1 73 % → 85 % → 86 % (GitHub Issues validado con envíos reales el 26 dic), Fase 2 55 % → 68 % tras la intervención Lovable del 26 dic (código y pruebas locales; sin validación en teléfono). Segunda intervención Lovable del 26 dic (noche): Fase 1 86 % → 89 %, Fase 2 68 % → 71 %, Fase 3 20 % → 42 % (código, 32 pruebas del teléfono y recorrido en Quick view; nada validado en Android; API oficial MAL sin probar contra MAL real hasta guardar `MAL_CLIENT_ID`). Tercera intervención Lovable (27 dic): solo Fase 3, 42 % → 55 % (código, 44 pruebas del teléfono y recorrido en Quick view; validación Android parcial posterior: APK instalado y traducción Google visible en Frieren; descarga de modelos, modo avión y persistencia aún pendientes). Cuarta intervención Lovable (27 dic): solo Fase 1, 89 % → 90 % (código y 4 pruebas nuevas; API oficial MAL comprobada contra MAL real; nada validado en Android; **PR #16 sin revisar ni integrar**: el entorno no pudo leer su código). Fase 2 sin cambios.

Leyenda de estados usada desde esta intervención: **[Pend]** pendiente · **[Parc]** implementado parcialmente · **[C]** implementado en código · **[P]** verificado con pruebas automatizadas · **[Q]** recorrido en Quick view (web, no Android) · **[A]** verificado en Android real · **[B]** bloqueado.

| Fase | Progreso estimado | Avance | Pendientes principales |
|---|---|---|---|
| 1 — Infraestructura | `██████████████████░░` **90%** | SQLite, coordinador con API oficial MAL (vía servidor) → AniList → Kitsu → Jikan solo respaldo, red real, precarga de fichas, diagnóstico por obra con estados y elección manual de ficha, informe GitHub con temporada/pantalla/fuente/detecciones/estado, respaldo, tarea en segundo plano | Validar en Android ARM la reparación por nombres alternativos, portada de otra fuente y causas; elegir obras ambiguas; medir rendimiento; validar WorkManager, respaldo/restauración y reconexión/solo Wi-Fi; continuidad de firma y distribución |
| 2 — Catálogo y fichas | **Estado por bloque; porcentaje heredado retirado** | Filtros, rankings, valoraciones, calendario, catch-up, ficha y relaciones, reemplazos desde banca, canciones, galerías disponibles y notificaciones locales están implementados en código según la revisión del 30-12 | Validación de comportamiento en teléfono físico; datos regionales, retratos de temporada y galería histórica sin fuente autorizada; widget nativo fuera del alcance Expo actual |
| 3 — Idioma e identificación | `███████████░░░░░░░░░` **55%** | Traductor local Google ML Kit como principal (sin red, sin cuota) con MyMemory como respaldo opcional; guardado verificado y permanente de traducciones (SQLite + almacenamiento de respaldo); cola persistente, cancelable y reanudable de la biblioteca; gestión de modelos en/es/ja; biografías de personajes y artistas traducibles; rōmaji por defecto; búsqueda por variantes e ID | **Validación Android parcial [A]**: APK instalado y traducción Google visible en Frieren; verificar descarga de modelos por Wi-Fi, traducción offline, persistencia y calidad ja→es; sinopsis de episodios solo al abrirlos; rōmaji de artistas/seiyuus; español oficial (sin fuente gratuita) |
| 4 — Multimedia | `██████░░░░░░░░░░░░░░` **30%** | Enlaces y canciones parcialmente disponibles; clasificación directa/búsqueda y esquema de evidencia territorial [C][P], sin datos regionales reales | Versiones exactas TV/Full, reproducción y confirmar licencias y disponibilidad en Chile con fuentes separadas |
| 5 — Perfiles y redes | `███░░░░░░░░░░░░░░░░░` **15%** | Avance estimado previo; cobertura no auditada | Perfiles independientes, cuentas oficiales, noticias, lector nativo y navegador con bloqueo publicitario |
| 6 — IA integrada | `███░░░░░░░░░░░░░░░░░` **15%** | [C][P] Worker Free, 4 modelos, clave privada, actualización de servidor desde GitHub verificada; interfaz móvil, 22 pruebas y typecheck Expo nativo/web aprobados | Inferencia real autenticada, Android, visión, fuentes, acciones, memoria completa y OTA |


### Desglose visual del desarrollo por fase

Cada fila representa un bloque funcional, no una unidad de esfuerzo equivalente. Los estados se basan en el registro de este ROADMAP; no constituyen una nueva auditoría. 🟢 Verificado en el alcance indicado · 🟡 Código/parcial, sin cierre nativo · ⚪ Pendiente o por auditar. No se inventan porcentajes por bloque.

#### Fase 1 — Infraestructura

| Bloque | Estado |
|---|---|
| SQLite y catálogo histórico | 🟢 Código y pruebas locales (formato v3 con géneros y estudios; reimporta una vez) |
| Caché, visor y precarga de imágenes | 🟡 Código y pruebas locales parciales; identidad de portada estricta por temporada en web y Expo [C][P, run 52372857188]; evita heredar la portada raíz cuando falta ID exacto; validar Android |
| Precarga integral de fichas (datos, reparto, equipo, episodios, relaciones, retratos) | 🟡 Código (28c0114); incremental y con límites; validar Android |
| Coordinador y modos de conexión | 🟡 [C][P] Local → API oficial MAL (servidor, secreto `MAL_CLIENT_ID`) → AniList → Kitsu → Jikan solo respaldo; salud, pausa y recuperación por proveedor; 8 pruebas (caída de Jikan, caída de MAL oficial, ambas, sin sesión, lote). API oficial comprobada contra MAL real con `MAL_CLIENT_ID` (26 y 27 dic, HTTP 200) |
| API oficial de MyAnimeList (nota original, votantes, seguidores, ranking, títulos alternativos, temporada, canciones, relaciones, imágenes) | 🟡 [C][P] Rutas `malAnime` y `malList`; exige sesión; sin secreto responde «no configurado» y la app usa el respaldo. Episodios, personajes y equipo no existen en la API oficial: siguen AniList → Jikan |
| Detección real de red, reanudación y «solo Wi-Fi» | 🟡 Código y prueba unitaria (e68f3cc); requiere APK nuevo |
| Respaldo y restauración | 🟡 Código; validar Android |
| Diagnóstico automático diario + análisis profundo + reparación masiva verificada | 🟡 Diagnóstico y envío APK anterior comprobados por usuario [A]; reparación por obra con coincidencia por temporada («Season 3» = «3rd Season»), año y formato [C][P]; filtro de año omitido en series continuas para no descartar temporadas vigentes [C][P, run 52373116442]; estados por incidencia (no comprobado / no disponible / revisión manual / reparable / persistente) con historial de intentos [C][P]; pantalla «Elegir la ficha a mano» para ambiguas [C][P][Q]; 27 dic: nombres alternativos «A (B)», portada de otra fuente cuando la original rechaza la descarga, causa por incidencia y sin repetir búsquedas agotadas [C][P]; comprobación profunda del teléfono ampliada en OTA 2026.12.30.2; revisar el resultado local tras aplicarla |
| Diagnóstico visual (solapamientos, recortes, toques < 44 px) | 🟡 Código y 3 pruebas; solo componentes instrumentados |
| Comprobación profunda automática del teléfono | 🟢 [C][P] Comprueba recorrido de respaldo en memoria (IDs, días, progreso, notas y ajustes), disponibilidad/registro del trabajo Android y análisis local de SQLite, catálogo, cabeceras de portadas y duplicados; cancelable y sin red, escrituras ni reparaciones. El botón «Guardar informe local para compartir» exporta JSON con hallazgos detallados a una carpeta elegida por la persona; no incluye calendario completo ni datos de cuenta. OTA 2026.12.30.3. OTA 2026.12.30.4 añade cinco vínculos AniList explícitos, filtrados por formato/año, y reintenta casos guardados manuales anteriores. |
| GitHub Issues seguro | 🟢 Envío Android anterior verificado (#11–#14). 🟡 Informe detallado (títulos, IDs, intentos, y ahora temporada, pantalla, fuente, primera/última detección y estado) [C][P con GitHub simulado]; repositorio comprobado **privado** el 26 dic; el servidor rechaza informes con títulos si deja de serlo; validar APK nuevo |
| Trabajo en segundo plano Android (WorkManager) | 🟡 Código; no ejecutable en Quick view; validar en APK |
| Compilación, UI y validación Android | 🟡 Los recorridos Android 15/KVM de diciembre fueron pruebas históricas; el usuario descartó esa ruta el 29 dic y se retiró de CI (commit `624edf1`). No volver a ejecutarla. Inspección nativa queda limitada a teléfono ARM64 físico; CI valida lógica, empaquetado y OTA sin dispositivo virtual. |
| Continuidad de distribución Android 2027 | ⚪ Pendiente: titularidad de firma y paquete, registro de distribución personal gratuita, prueba de instalación/actualización sin perder datos, ruta independiente y respaldo web |
| Pruebas APK en emulador CI | ⛔ Ruta descartada por el usuario el 29 dic. Runs anteriores son solo evidencia histórica; no reactivar ni ejecutar Android 15, AVD, KVM, x86_64 ni Maestro. Usar pruebas de lógica/build/OTA y, cuando se disponga, teléfono ARM64 físico. |

#### Fase 2 — Catálogo y fichas

Estado reconciliado: 2026-12-30. El detalle de abajo sustituye el estado heredado de 2026-12-29 y el panel porcentual antiguo. Las funciones indicadas como implementadas están en el código Android y sus validaciones automáticas constan en las intervenciones posteriores; la OTA 2026.12.30.5 quedó verificada en Actions `52672089612`. No se ejecutaron emuladores. La inspección física de interacciones no se puede certificar desde CI.

| Bloque | Estado |
|---|---|
| Filtros, orden y rankings | 🟡 [C][P] género, estudio, «En mi lista», «Por descubrir» y «Solo sin nota» en SQL antes de paginar; filtro por plataforma informada en resultados cargados, con aviso explícito de que no acredita disponibilidad territorial; rankings y temporadas por API oficial MAL cuando hay consulta equivalente exacta; nota MAL original sin ponderar, votantes y seguidores separados. Las licencias regionales de Beerus usan la lista oficial y excluyen HBO Max en Chile según la página oficial local; patrón de fecha corregido para que la evidencia se acepte (`e736c1b`). [B parcial] La disponibilidad efectiva/licencia por obra y país sigue requiriendo fuente verificable; la lista de plataformas del catálogo es informativa y no se presenta como licencia chilena. |
| Valoraciones personales y episodios | 🟢 [C][P] Valoraciones separadas y sincronizadas; «Quitar nota» elimina la clave elegida para series, temporadas, episodios y canciones. Cobertura selectiva pasó en la suite de regresión Android/OTA (`52583095009`). Interacción física pendiente. |
| «Ponerme al día» | 🟢 [C][P] 13 pruebas automáticas y recorrido histórico en Quick view; CI Android sin emulador superada en build reciente. Inspección física final pendiente. |
| Edición de días y añadir al calendario desde el teléfono | 🟡 Código existente; requiere inspección funcional en teléfono real para confirmar gestos, guardado y sincronización. |
| Reemplazos automáticos desde la banca | 🟢 [C][P] Al descartar una serie, se elige entre todas las series en banca, sin filtros de tipo, estreno o episodio disponible para ese día; el día solo determina el cupo y el orden usa nota o hype. Publicado en OTA 2026.12.30.1; falta observar el flujo en el teléfono cuando vuelva a presentarse. |
| Estrellas de canciones ocultas por TV/Full | 🟢 Corrección y pruebas de regresión registradas; inspección física pendiente. |
| Galería de portadas | 🟡 [C][Q] Portada + imágenes de la ficha oficial MAL de la misma obra/adaptación (requiere `MAL_CLIENT_ID`); no atribuir autor ni fecha cuando la fuente no los proporciona. Pendiente comprobar carga y expansión HD en teléfono real y revisar enlaces de origen. |
| Fichas completas, relaciones y producción | 🟡 [C][P] Relaciones con respaldo en API oficial MAL; películas/OVA/ONA/especiales cubiertos por la misma ficha y pruebas de formato. La ficha debe conservar identidad independiente por adaptación/temporada. Falta auditoría funcional integral en teléfono real. |
| Reparto e imágenes de personajes por temporada | 🟡 Datos e identidad por adaptación parcialmente implementados; no sustituir retratos por imágenes genéricas de otra temporada. [B] No se incorporarán retratos de temporada sin fuente oficial/licenciada verificable para esa adaptación. |
| Notas públicas por episodio | 🟡 [C][P lógica] Cuadrícula de encuesta MAL por episodio (escala 1–5 vía Jikan); no presentar como nota oficial de MAL si la fuente es indirecta y mostrar ausencia de datos cuando no haya votos. |
| Galería histórica de ilustraciones | ⚪ Pendiente/bloqueada por fuentes: no hay una fuente autorizada que proporcione ilustración, autoría y episodio verificables. No raspar ni atribuir imágenes sin evidencia. |
| Notificaciones locales de episodios | 🟡 Código de programación implementado: ventana de 14 días, avisos antes/en el horario/después, horario silencioso, exclusión de vistos y acción «Marcar visto». Falta verificar permiso, entrega, zona horaria, deduplicación y reprogramación en el teléfono real. Cambios externos de fecha requieren sincronización; no se prometen avisos con la app cerrada sin push/fuente que informe el cambio. Notificaciones OTA siguen desactivadas. |
| Reportes a GitHub desde Android | ⚪ Retirados del alcance: el repositorio está público y el usuario decidió eliminar este apartado tras el 403. El diagnóstico local exportable en JSON (OTA 2026.12.30.3) es la vía vigente para compartir hallazgos manualmente. |
| Widget nativo | ⛔ Fuera del alcance técnico actual del proyecto Expo; se mantiene tarjeta «Hoy» y notificaciones. No bloquear el cierre de las funciones de catálogo por esta extensión. |

### Criterio de cierre de Fase 2
- El cierre de implementación se mide contra el alcance verificable en código; CI y OTA no equivalen a una prueba de interfaz en el teléfono.
- Filtros de plataformas por país, retratos por temporada y galería histórica permanecen abiertos hasta disponer de fuentes autorizadas, identificables y utilizables. No inferir datos ni atribuir imágenes sin evidencia.
- La confirmación física de notificaciones, gestos, expansión de imágenes y pantallas requiere el teléfono ARM64 del usuario. No ejecutar Maestro, Android 15 virtual, AVD, KVM, x86_64 ni pruebas de dispositivo virtual.
- Mantener el manifiesto firmado, runtime y hashes de cada OTA comprobados en vivo.

#### Fase 3 — Idioma e identificación

| Bloque | Estado |
|---|---|
| Persistencia de traducciones | 🟢 [C][P][Q] Defecto corregido (39bdd3c): la escritura en SQLite se relee y compara (`putCacheVerified`); si falla se guarda en un segundo almacenamiento (AsyncStorage) y el fallo queda registrado; si fallan ambos, la ficha lo avisa. Las traducciones no caducan por tiempo, cuota, proveedor, reinicio ni actualización; solo se rehacen si cambia el original (otra huella) o con «Volver a traducir». Las de MyMemory (`tr1:es:<huella>`) se conservan sin migración. Diagnóstico: Ajustes → Idioma → «Comprobar almacenamiento» y registro de errores. Falta ver en Android [A] |
| Traductor local Google ML Kit | 🟡 [C][P lógica] `@hzblj/expo-translation` 0.1.4 (módulo Expo, ML Kit `translate:17.0.3`), cargado de forma opcional (`expo/lib/mlkit.ts`). Proveedor principal; MyMemory solo respaldo opcional (interruptor). Modelos es/ja (inglés incluido): descarga automática solo con Wi-Fi confirmado, manual desde Ajustes según «solo Wi-Fi», estado por modelo, espacio ocupado (medido si el teléfono lo permite; si no, estimación ~30 MB por modelo), borrado. La traducción japonesa local usa japonés→inglés→español con los modelos instalados; traducir nunca descarga por sorpresa. Atribución «Traducción automática de Google». **Sin validar**: compilación nativa, descarga y traducción reales (solo APK en Android). ML Kit no informa porcentaje de descarga: se muestra estado, no porcentaje |
| Cola de traducción de la biblioteca | 🟡 [C][P] `translate-queue.ts`: prioridad (1 obras activas del calendario, 2 resto, 3 obras relacionadas; las fichas abiertas se traducen al momento), sin duplicados por huella, persistente en SQLite (`trq1:`), pausa/reanudar/cancelar, espera sin perder nada si no hay traductor, descarta tras 3 fallos, se detiene en segundo plano, un texto a la vez con pausa entre textos. Progreso en Ajustes → Idioma. Validar Android |
| Alcance de la traducción | 🟡 [C] Sinopsis de series/películas/OVA/ONA/especiales (cola + ficha), descripciones de obras relacionadas (cola, lotes de 50 desde AniList), biografías de personajes, seiyuus y equipo bajo demanda con «Ver biografía» (AniList; spoilers marcados eliminados) [P limpieza], sinopsis de episodios al abrir el episodio (no se precargan: exigiría una consulta a Jikan por episodio). Nombres propios protegidos; si el traductor deforma las marcas se traduce sin ellas [P]. «Ver original», «Copiar», «Volver a traducir» |
| Romaji y variantes oficiales | 🟡 [C] Obras y canciones conservan las variantes entregadas por la fuente sin generar rōmaji. Seiyuus/equipo muestran y permiten copiar nombre romanizado, nativo y alternativas de AniList; artistas permiten copiar el nombre de la fuente y el original japonés cuando existe; estudios copian el nombre de fuente; episodios permiten copiar título de fuente y título japonés cuando existe. La cobertura de cada fuente sigue siendo parcial; no se rellena a mano ni se presenta una variante ausente como oficial. Validar la copia en Android. |
| Copia y búsqueda multilingüe | 🟡 [C] Cada variante se copia por separado; búsqueda local por japonés, rōmaji, inglés y sinónimos (títulos alternativos de la API oficial incluidos); abrir ficha por «MAL 38680», «AL 105334» o enlace. [P] coincidencia sin mezclar temporadas, remakes ni películas (Fruits Basket 2001/2019/Prelude); búsqueda local por personajes en catálogo y biblioteca, con alias, orden alternativo, varios nombres y tolerancia a errores. Solo usa repartos ya guardados en SQLite y muestra su cobertura; no descarga personajes en masa |

#### Fase 4 — Multimedia

| Bloque | Estado |
|---|---|
| Canciones y enlaces existentes | 🟡 Parcial; ficha y nota por tema, fuentes MAL/AnimeThemes y rōmaji de nombres cubiertos; faltan enlaces oficiales por canción y auditoría de integridad/duplicados |
| TV/Full, MV y reproductor | 🟡 Botones TV/Full separados; si no hay URL exacta usan búsqueda externa. Sin fuente autorizada integrada para reproducción interna; MV pendiente |
| Estructura de evidencia de licencias territoriales | 🟡 [C][P] Registros por servicio, variante, alcance, exclusiones y referencia fechada; sin claims reales cargados |
| Enlaces exactos y streaming Chile | 🟡 [C][P] Botones móviles con logos y disponibilidad territorial; enlaces alternativos editables por obra, mostrados como nombre de host en tarjeta. El Jolly Roger usa el asset original de los Sombrero de Paja; Prime Video usa ahora su icono oficial local. Pendiente: verificar destinos/deep links y evidencia de disponibilidad por título en Chile; sin prueba visual de Android. |
| Correcciones manuales y sincronización MAL | ⚪ Pendiente |
| Validación local de directo frente a búsqueda | 🟡 [C][P] Solo HTTPS en dominio oficial coincidente y ruta no identificada como búsqueda; no confirma disponibilidad en Chile |

#### Fase 5 — Perfiles y redes

| Bloque | Estado |
|---|---|
| Personajes, seiyuus y artistas existentes | 🟡 Parcial; pendiente de auditoría |
| Perfiles independientes y relaciones | ⚪ Pendiente |
| Redes oficiales e identidad visual | ⚪ Pendiente |
| Noticias y lector integrado | ⚪ Pendiente (requisito: lectura sin anuncios, bloqueo integrado por defecto y navegación original opcional) |
| Navegador interno y privacidad | ⚪ Pendiente: protección multicapa, filtros actualizables, excepciones por sitio y apertura en Samsung Internet/navegador preferido |

#### Fase 6 — IA integrada

| Bloque | Estado |
|---|---|
| Arquitectura, proveedor y privacidad | 🟡 Worker remoto desplegado; bindings IA y cuota; 16/16 pruebas simuladas remotas; 7 adaptadores (4 modelos nativos configurados, 6 proveedores externos sin claves); secreto privado cifrado verificado; SecureStore en PR |
| Consultas y acciones autorizadas | 🟡 [C][P] Revisión textual, traducción y preguntas por adaptación/ID exacto con AniList; solo propuestas. Endpoint remoto rechaza accesos sin código; prueba autenticada pendiente |
| Agente de mantenimiento | 🟡 [Parc] Revisión manual por ID y detección de discrepancias; sin visión, búsqueda web general ni autoreparación; validación real pendiente |
| Memoria persistente | 🟡 [Parc] Última propuesta local SQLite por adaptación y borrado manual; no conversación completa ni sincronización |
| Actualizaciones internas e independencia de Lovable | 🟡 [C] Catálogo remoto actualizado al abrir Cuenta o manualmente; lógica del Worker actualizable sin APK. OTA de código móvil [Pend] requiere proyecto Expo, firma y APK base |

Actualizar también este desglose al cambiar el estado de cualquier bloque; añadir nuevos bloques cuando se incorporen requisitos, sin eliminar los anteriores. Registrar evidencia y alcance de cada verificación. Mantener los porcentajes generales como estimaciones separadas hasta disponer de una metodología de medición acordada.

### Mantenimiento del panel
- Actualizar barras, porcentajes, fecha y desglose de cada fase al registrar avances o regresiones; conservar historial de estimaciones y evidencias de commits/pruebas. ChatGPT, Lovable y Claude deben consultar el panel y el detalle de requisitos antes de intervenir.
- Diferenciar pendiente, implementado en código y verificado en Android; no incrementar porcentajes por documentación sola ni declarar una fase cerrada sin pruebas pertinentes. No asignar porcentajes a subtareas sin evidencia suficiente.
- Las barras son texto Markdown compatible con GitHub, sin dependencias externas. El detalle de cada fase permanece en sus secciones correspondientes.

## Continuidad y alcance
- Único objetivo: Anippon/anime-watch-planner, app móvil conectada a Lovable. Limitar cambios a los componentes autorizados de Lcr.
- Leer este archivo antes de cada intervención, incluso en chats nuevos. Registrar cada mejora nueva en su fase, sin borrar requisitos previos; actualizar memoria y este archivo incluso en Instant cuando GitHub esté disponible.
- Distinguir pendiente, implementado y verificado; registrar commits, pruebas, errores, decisiones y limitaciones. No pedir al usuario repetir información ya registrada.
- Agrupar implementaciones por fase para ahorrar créditos; Instant para documentación, Medio para cambios simples, Alto para integración, Muy alto para arquitectura. No garantizar consumo exacto. Probar antes de integrar cambios funcionales a main; preservar datos personales.
- Política de ejecución por tarea: antes y durante cada fase, evaluar qué subtareas pueden completarse correctamente en Instantáneo (documentación, ajustes simples, enlaces, cambios acotados y verificables); usar el menor esfuerzo suficiente y reservar Medio/Alto/Muy alto para dependencias, arquitectura, integración o riesgos que lo justifiquen. No elevar toda una fase por defecto ni sacrificar pruebas, seguridad o estabilidad por ahorrar créditos. Informar bloqueos y resultados reales; evitar trabajo duplicado.
- Antes de intentar elevar el modo de razonamiento, explicar al usuario la necesidad técnica, qué subtareas lo requieren y solicitar autorización expresa. Mantener Instantáneo por defecto.
## Prioridad de desarrollo
- Prevalece el roadmap actual: perfeccionar primero las series de anime. Películas de anime, OVA, ONA y especiales mantienen soporte complementario y relaciones independientes. Live action (series y películas) queda para desarrollo posterior; conservar funcionalidades y datos existentes, sin dedicarles prioridad ni créditos de las fases actuales.
- Consolidación del roadmap original (roadmap.md): sus tres pendientes se conservan abajo; su estado actual debe verificarse antes de marcarlos completos.
## Reglas permanentes del calendario
- Chile, horario local, lunes a viernes cuatro slots: 1–3 simulcast, 4 no simulcast. Sábado y domingo 12 espacios cada día.
- Mostrar cada estreno solo desde su fecha efectiva; episodios, cuenta regresiva en vivo, retrasos/cancelaciones, actualización diaria automática y botón manual. Orden de nuevas temporadas por popularidad/seguidores MAL, no por nota.
- Licencias Chile, LATAM, Sudamérica, Américas y global según exclusiones; distinguir licencia de disponibilidad real. Enlaces directos a serie en plataforma correspondiente.
- TV, películas, OVA, ONA y especiales: fichas independientes y relacionadas; consultar relaciones no agrega al calendario. Película el primer viernes estrictamente posterior al final de la serie.
- Fruits Basket: 2019 S1 4 ene–5 feb 2027; S2 8 feb–12 mar; Final 15–31 mar; Prelude viernes 2 abr; versión 2001 solo consulta.
## Fase 1 — Infraestructura (parcialmente implementada)
- Commit previo e0c434f74953b6ebf0b724fd4c8db6d3bb7b5217: SQLite, catálogo histórico local, navegación inferior (Calendario, Banca, Pendientes, Colección, Catálogo, Ajustes), caché y actualización progresiva. Según registro anterior: TypeScript, cuatro pruebas y bundle Android correctos; falta validar en teléfono y nueva compilación nativa.
- Pendiente: verificar safe area Android, velocidad real (objetivo apertura local <1 s, no medido), persistencia offline y conservación de datos vistos.
- Precarga automática implementada para la edición del catálogo histórico y las imágenes conocidas de la biblioteca al iniciar sesión, sin bloquear el primer render; tiene estado por categoría, límite de espacio y reintentos seguros. Queda pendiente un servicio Android verdaderamente persistente fuera de la sesión de la app y la precarga enriquecida de episodios, relaciones, producción, música y artistas, que pertenece a las fases de datos correspondientes.
- Base inicial estimada 62 MB; 5 GB fue estimación orientativa de biblioteca enriquecida, no medición ni límite. Respetar licencias y cuotas de fuentes; no hacer descarga masiva prohibida.
- Imágenes auténticas de máxima resolución disponible, caché persistente, miniaturas solo para vistas pequeñas; pantalla completa, zoom y proporciones originales para portadas, personajes, seiyuus, artistas, álbumes y episodios. No ampliar artificialmente como sustituto de HD.
- Pendiente heredado: probar inicio de sesión en teléfono real con una versión nueva instalada.
- Implementación Instantáneo 50410f6d3245c39f9bd75cd3e0b299a333c13cf0: indicador de carga, fecha de última descarga histórica, mensaje de reintento y protección contra importaciones simultáneas. Código remoto verificado; compilación y teléfono pendientes. Safe area y navegación inferior ya tienen tratamiento de insets en código; validar en teléfono antes de modificar. Almacenamiento real, visor ampliable y zoom por botones ya están implementados.
- Avance Instantáneo: visor de retratos de personajes/seiyuus sin recorte (c6e8bd4e39f85ffece1b5a3efe86bafccce165f1); medición de archivos de imágenes persistentes en Ajustes (59d8cf54a6d27141f62dbf8fc60481fb459c5472 y 0139cdfcc800e429892987afc821d0c1dbfaeecb). Portadas ampliables y tamaño SQLite ya están implementados; queda verificar caché temporal/auxiliares, compilación y pruebas reales.
- Avance Instantáneo: portadas ampliables en fichas calendario/catálogo (54471e82e564a80e9d9720999e149558c71875fb, 7583b1e37db88437ce149b8c3054919054da98dc, 8268f7d08d32dc460c2d568bff848fb9590112d0); tamaño lógico SQLite mediante PRAGMA y visualización en Ajustes (ce61875a6d55f7fcf7406e74653b038e98c5e161, d3086db1d5fd43d623c8e45d5130093a0b431758). Gestos zoom y auxiliares persistentes principales ya están implementados; quedan pruebas nativas y validar caché temporal/WAL.
- Visor compartido de portadas y retratos con botones zoom 100–400%, restablecer, desplazamiento, safe area y reintento de imagen (7e50bba9e837cb6593c78d10f8ac095762ffd38a, ae62d7de2872c66c29ca64ae39901405ccf7d0be, 48fb1330ac30df71c8a975c220e1634a6c6adeaa). Pinch zoom ya está implementado con af1f606a; faltan pruebas nativas y no equivale a aumentar resolución original.
- Prueba Android del usuario 26 dic: apertura prácticamente instantánea (observación, no medición); faltan algunas portadas y calidad HD insuficiente. Auditar archivos ausentes/corruptos, fallback remoto, reintentos y resolución original; no declarar precarga completa por intentos fallidos.

- Respaldo exportable/importable de calendario, progreso, banca, pendientes, colección, favoritos, ajustes y correcciones manuales; validar formato, previsualizar conflictos, preservar datos recientes y excluir credenciales. Pantalla de diagnóstico sin IA: portadas ausentes, enlaces faltantes/rotos, fechas sin confirmar, errores de sincronización, reintentos individuales y por lote; conectar con agente fase 6 posteriormente.

- **Continuidad de distribución Android (requisito del propietario, diciembre 2026).** Google anuncia expansión global de verificación en 2027 para dispositivos certificados; no equivale a eliminación de APK. Seguir cronograma oficial https://developer.android.com/developer-verification y https://developer.android.com/developer-verification/guides/limited-distribution . Priorizar cuenta Android Developer Console de distribución limitada, gratuita para uso personal, hasta 20 dispositivos autorizados (requiere cuenta Google, 2FA y perfil de pagos sin tarifa de registro en esta modalidad); evitar compromisos comerciales y pagos sin autorización. Revisar requisitos vigentes antes de proceder. Conservar vías legales de instalación avanzada o ADB para pruebas y uso propio, sin relajar protecciones por defecto en dispositivos ajenos.
- Verificar identificador de paquete nativo y huella SHA-256 del certificado del APK actual y el siguiente; determinar quién controla la clave privada de la firma Lovable y si puede emplearse de forma autorizada para registrar el paquete y construir actualizaciones propias. No generar firma incompatible, transferir secretos al repositorio, cambiar identificador, desinstalar ni sobrescribir datos para resolver esta incertidumbre. Si la clave depende de Lovable, documentar ruta soportada de continuidad y respaldo antes de cualquier transición. Mantener repositorio privado GitHub, dependencias fijadas, reproducibilidad y copia de seguridad exportable/importable; versión web funcional como respaldo, explicando diferencias nativas. Coordinar con fase 6 las actualizaciones compatibles de código/servidor y OTA con firma verificable; no prometer OTA nativa sin implementación.
- [Cancelado por decisión del usuario, 2026-12-29] No evaluar ni reactivar emulador/ADB/Maestro ni pruebas Android 15 virtuales. Las verificaciones nativas futuras solo se harán en un teléfono ARM64 físico cuando esté disponible; CI de lógica/build/OTA no debe iniciar un dispositivo virtual.

## Fase 2 — Catálogo y fichas (alcance original; estado actualizado en el bloque de cierre del 30-12-2026)
- Pendiente heredado: permitir agregar series/películas y editar días desde el teléfono con la misma cuenta; el registro original indicaba que se hacía desde la web. Verificar estado actual antes de implementar; prioridad anime.
- Unificar fichas de calendario y catálogo, detalles completos, carga progresiva sin bloqueos; episodios funcionales con título, fecha, duración, descripción, imagen, estado visto y enlace si disponible.
- Filtros locales persistentes: año, temporada, formato, estado, género, estudio, plataforma, puntuación mínima, votos, incluir sin nota. Mostrar notas MAL/AniList; ordenar por popularidad, nota, fecha o alfabético. No agregar obras automáticamente.
- Identidad general de personaje y representación específica por obra/adaptación/temporada: diseño, edad, vestuario, transformaciones, rol, descripción sin spoilers y seiyuu correspondiente. Priorizar imagen oficial de temporada, luego adaptación, luego general etiquetada; si no fiable, placeholder. Caso de prueba Dragon Ball Super: Beerus muestra actualmente diseños de Z.
- Relaciones navegables e independientes; consultar antes de decidir agregar. Reparto y producción completos cuando existan datos.
- Puntuaciones individuales por episodio: cuadrícula pulsable por temporada, número y nota 0–10, intensidad de color creciente según valoración (verde más intenso para notas altas; escala propuesta 0–4.9 rojo, 5–6.9 naranja, 7–7.9 amarillo, 8–8.9 verde, 9–9.4 verde intenso, 9.5–10 verde oscuro). Gris sin nota/no estrenado; no inventar datos. Mostrar fuente, votos y fecha si disponibles; distinguir nota del episodio de nota global. Evaluar IMDb u otras fuentes autorizadas, guardar y actualizar incrementalmente; verificar correspondencia exacta temporada/episodio. Referencia visual del usuario 2026-12-26: cuadrículas The Ramparts of Ice y You and I Are Polar Opposites; cifras de captura no verificadas.
- Galería por obra/temporada: múltiples imágenes oficiales, key visuals, pósteres alternativos, material promocional y personajes; máxima resolución original disponible, procedencia, ampliación y caché persistente según permisos.

- Galería histórica por obra, temporada y episodio: ilustraciones conmemorativas de capítulos, finales, especiales, aniversarios, cumpleaños, festividades, colaboraciones y otros hitos; incluir publicaciones oficiales y de animadores, equipo creativo, mangakas y artistas reconocidos con autoría verificable, diferenciando oficial de homenaje independiente. Registrar autor, fecha, motivo, episodio si confirmado, fuente y enlace a publicación original; mostrar en ficha del episodio y galería general sin duplicar archivos. Máxima resolución original autorizada, visor ampliable, zoom, caché según permisos, actualización incremental y protección de spoilers según progreso. No atribuir ni asociar episodios sin evidencia.
- Notificaciones nativas Android prioritarias para el calendario (fase 2, con infraestructura fase 1): recordatorios independientes de estreno oficial y visionado personal, configurables antes, a la hora y después; distinguir disponibilidad confirmada de horario previsto, avisar retrasos/cancelaciones y reprogramar sin duplicados. Cancelar recordatorios de visionado al marcar visto; respetar zona horaria Chile, cambios de calendario, horarios silenciosos, permisos Android, preferencias globales/por obra, resumen diario opcional y enlaces a ficha/episodio/plataforma confirmada. Programación local offline y actualización al sincronizar; evaluar push para cambios externos con app cerrada, restricciones Android y pruebas reales. IA fase 6 podrá gestionar preferencias por petición del usuario.

- Modo ponerme al día: propuesta reversible de redistribución de atrasos, máximo configurable, respetar 4 espacios laborables (1–3 simulcast, 4 no simulcast), 12 por día de fin de semana, orden de franquicias y fechas disponibles; confirmar antes de aplicar. Widget nativo Android Hoy: episodios previstos, progreso, acceso directo a ficha/calendario, actualización local y al sincronizar; evaluar soporte nativo y compilación.

- Valoraciones personales independientes de notas públicas: obra/temporada, episodio y canción individual (OP, ED, insert), categorías opcionales animación, dirección, guion, personajes, OST, actuación vocal y extensibles; escala 0–10 con medios puntos y sin nota diferenciada, nota general manual independiente del promedio. Rankings personales «Lo mejor» por temporada/año/histórico y categoría, actualizar al editar, distinguir en emisión/finalizado, empates y sin valorar. Persistencia local, sincronización de cuenta y respaldo.

- Ampliar «Lo mejor» a exploración histórica por año y temporada (incluido 2017 y anteriores según cobertura): modos ranking personal, comunidad MAL y por descubrir (no vistos), puntuaciones públicas separadas de personales, filtros formato/género/estado, mínimo de votos configurable, ordenar por nota o popularidad sin confundirlas, fecha de actualización y caché local. Permitir abrir ficha independiente y agregar a pendientes, banca o calendario según reglas existentes y confirmación, sin programar automáticamente al explorar. Importar historial MAL autorizado cuando disponible, no inventar notas personales anteriores a la activación.

## Fase 3 — Idioma e identificación (pendiente)
- Sinopsis, episodios y biografías en español automático, traducción cacheada por versión de texto, botón traducir y ver original. Proveedor por decidir.
- Nombres oficiales: romaji por defecto, japonés original, inglés/español si oficiales; no inventar traducciones de títulos. Aplicar a obras, episodios, canciones, artistas, personajes, seiyuus y estudios.
- Copia individual de cada variante japonesa/romaji/oficial y de textos originales/traducidos; búsqueda interna y externa cruzando variantes e IDs.
## Fase 4 — Multimedia (pendiente)
- Canciones solo en su sección, sin duplicados; OP/ED TV y Full, MV, trailers. Reproductor YouTube oficial integrado con fallback externo si restringido; no descargar vídeos.
- Enlaces exactos verificados a canción y versión en YouTube, YouTube Music, Apple Music, Spotify, YMusic si admite intent Android, TIDAL/Deezer cuando disponibles. Preferencia de app, abrir app instalada si compatible; búsqueda como fallback explícitamente etiquetado, no confundir con enlace directo. Fruits Basket es referencia de enlaces directos funcionales.
- Revisar diariamente enlaces de streaming de Chile, incluso obras ya disponibles con botón Buscar; revalidar al estreno, guardar deep link confirmado, distinguir Abrir serie, Buscar y Próximamente; no inventar enlaces ni confundir licencia con disponibilidad. La clasificación local valida HTTPS, dominio oficial coincidente y ruta no identificada como búsqueda; AniList no entrega región y esto no confirma disponibilidad en Chile.
- Estructura local para claims de licencia con referencia, por servicio y variante, con territorios Chile/LATAM/Sudamérica/Américas/global y exclusiones por territorio o código de país. La normalización exige alcance, HTTPS y fecha para conservar un claim; si falta evidencia lo deja desconocido. No contiene disponibilidad real ni verifica el contenido de la fuente.

- Corrección manual de enlaces de streaming por obra/plataforma: validar URL, guardar prioridad manual persistente sobre actualización automática, permitir restablecer enlace automático; incluir en respaldo.

- Integración MyAnimeList autenticada mediante API oficial y consentimiento: sincronizar nota general compatible (entero 1–10 o sin nota), progreso/estado según preferencias, previsualizar redondeo y conflictos, conservar precisión y valoraciones detalladas locales; no asumir soporte MAL para notas por episodio/canción/aspecto. No sobrescribir sin política explícita, proteger credenciales.

## Fase 5 — Perfiles y redes oficiales (pendiente)
- Fichas internas independientes de artistas y seiyuus, roles/personajes interpretados, biografía, discografía, canciones/animes relacionados y favoritos; identidad única y relaciones cruzadas.
- Enlaces oficiales de artistas, seiyuus, personajes si existen, anime, estudios y producción: webs, agencias, sellos, YouTube, X, Instagram y demás redes públicas verificadas. Múltiples cuentas por red, distinguir personal, profesional, staff, sello y proyecto; guardar usuario, URL, evidencia y fecha de verificación. Enlaces directos a perfiles musicales y apps.
- Identidad visual oficial: foto, avatar, logo o ilustración según presencia pública; no usar fotos de homónimos. Caso Minami 美波, カワキヲアメク / Kawaki wo Ameku (Domestic na Kanojo), cuentas personal y staff 373: verificar identidad mediante canciones, nombres japoneses, IDs y enlaces oficiales; no asumir URLs.
- Noticias contextuales en fichas de anime, seiyuus, producción y artistas musicales: fuentes oficiales y medios fiables, español original o traducción cacheada, fecha, enlace original, deduplicación, identificación inequívoca, actualización frecuente según cuotas y sin prometer tiempo real universal; evitar spoilers y rumores no confirmados. Infraestructura de noticias compartida, no feed genérico obligatorio.

- Lector de noticias integrado sin salir de la app: artículo completo solo si autorizado, resumen y enlace original en otros casos, navegador interno para página original, traducción al español cuando permitida, original, tamaño de letra, modo oscuro, guardados y lectura offline según permisos. No eludir restricciones ni paywalls.
- **Experiencia sin publicidad intrusiva (requisito funcional del propietario, activada por defecto).** Priorizar lector nativo de artículos autorizados (texto, imágenes relevantes, fuente, enlace y traducción local/cacheada), sin cargar scripts, banners ni rastreadores de la página. No incorporar publicidad propia de la aplicación. Navegador interno opcional para consultar la publicación original, no sustituto del lector.
- Protección del navegador en capas: respetar el DNS privado elegido por el usuario; bloquear recursos publicitarios y rastreadores mediante motor local de reglas con listas compatibles y licencias verificadas; filtros cosméticos para espacios/anuncios restantes, bloqueo de ventanas emergentes y redirecciones publicitarias, reproducción automática desactivada por defecto. Actualizar las listas de manera automatizada, verificable y eficiente sin cuota de IA; conservar última edición válida cuando no haya red. No exigir VPN, certificados de interceptación HTTPS, claves de API ni cambiar el DNS del dispositivo.
- Ajustes accesibles: protección activada por defecto y estado visible; excepciones reversibles por dominio, recarga y opción de abrir en el navegador predeterminado (Samsung Internet en el caso del propietario, con sus complementos existentes al abrirlo externamente). No afirmar que los complementos de Samsung funcionen dentro de WebView o Custom Tabs; probarlo en el teléfono. No prometer bloqueo absoluto; no omitir paywalls, inicios de sesión, controles de acceso ni permisos de los artículos.
- Arquitectura propuesta: lector nativo primero; Android WebView (Chromium) separado del estado de la app, con filtrado local de red y elementos según capacidad técnica. Evaluar alternativas solo si las pruebas justifican mayor complejidad; usar APIs/RSS oficiales autorizadas antes de navegador, mantener caché y minimizar batería, memoria, datos y uso de IA. Sin acceso a tokens, archivos o biblioteca desde páginas externas, sin puentes JS privilegiados; verificar enlaces, limitar permisos y bloquear esquemas externos inseguros.
- Criterios de aceptación [Pend]: probar anuncios de terceros y del mismo dominio, popups, redirecciones, rastreo, autoplay, noticias autorizadas, imágenes legítimas, excepciones, idioma, enlaces originales y modo offline; contrastar con DNS activo y Samsung Internet en Android real; medir tiempos, RAM, batería y consumo de red, registrar fallos y preservar funcionamiento de páginas legítimas. Implementar sin alterar calendario, colección, firma o almacenamiento seguro. No confundir requisito documentado con función implementada.
## Fase 6 — Agente IA especializado (primer bloque en rama propuesta)
- Asistente conversacional integrado en la app móvil, especializado en anime, con acceso controlado a biblioteca SQLite, calendario, historial, colección, pendientes y preferencias.
- Consultas en tiempo real mediante fuentes autorizadas: estrenos, retrasos, disponibilidad legal Chile, orden de visionado, música, artistas, personajes, seiyuus, puntuaciones por episodio y recomendaciones personalizadas sin spoilers según progreso.
- Sugerir espacios y cambios de calendario; no modificar datos personales sin autorización. Mostrar fuentes, fecha de consulta y distinguir información local de datos actualizados; no inventar respuestas.
- Arquitectura híbrida: consultas locales sin tokens cuando sea posible, recuperación selectiva de contexto, API de IA para razonamiento y modelo local opcional sujeto a capacidad del dispositivo. Evaluar proveedor, privacidad, credenciales seguras, costes, límites y permisos antes de implementar; Plus no incluye automáticamente API. Consolidar fases 1–5 primero.
- Agente operativo, no solo informativo: ejecutar acciones disponibles al usuario mediante funciones autorizadas de la app (agregar a pendientes/colección/calendario, marcar episodios vistos, favoritos musicales, reorganizar slots respetando reglas, planificar franquicias y registrar seguimientos si existen notificaciones). Solicitudes explícitas y reversibles pueden ejecutarse directamente; cambios masivos/destructivos requieren confirmación y vista previa. Historial, deshacer cuando sea viable, validación de reglas y permisos; sin acceso a modificar código, GitHub ni estructura interna. No afirmar ejecución sin resultado confirmado.
- Agente de mantenimiento fase 6: detectar fallos observables (imágenes, enlaces, fichas, duplicados, sincronización, rendimiento), recibir reportes y sugerencias conversacionales, recopilar diagnóstico mínimo con consentimiento (versión, pantalla, IDs, error, pasos, captura opcional; excluir secretos y datos privados), deduplicar, clasificar por fase y prioridad, registrar en bandeja local y opcionalmente GitHub Issues mediante servicio seguro de permisos mínimos. Vincular incidencias al ROADMAP y permitir consolidación revisada por asistente de desarrollo; no editar código ni dar acceso directo a credenciales GitHub. Estados, seguimiento y confirmación de resolución; no prometer envío automático a una conversación ChatGPT ni reparación autónoma sin integración autorizada.
- Memoria persistente del agente fase 6 desde activación: historial conversacional según preferencias, hechos y preferencias editables, acceso a datos estructurados previos de calendario/progreso/notas/rankings, recuperación selectiva con fechas y procedencia, continuidad entre sesiones/dispositivos según sincronización, exportación/borrado, límites de contexto y almacenamiento, no prometer recuerdo perfecto ni enviar historial completo al proveedor en cada consulta.

## Desarrollo posterior — Live action (pendiente)
- Pendiente heredado: utilizar fechas reales de emisión para avisar retrasos en series live action; el registro original indicaba cálculo semanal desde el estreno. Verificar estado actual. No ampliar este alcance hasta consolidar la prioridad anime.
## Fuentes y calidad transversal
- Referencia funcional Meronpan: calendario con posters, hora local, episodios, cuenta regresiva, fichas, traducción, relaciones y enlaces oficiales.
- Evaluar Anime Offline Database (manami-project), AnimeAPI (nattadasu), Jikan/MAL, AniList, Kitsu, AnimeThemes, AniSongDB, MusicBrainz, Apple Music/iTunes, Spotify, YouTube, Simkl, AnimeSchedule, LiveChart, AniDB, ANN, Anime-Planet, TMDB, IMDb y fuentes oficiales. Distinguir API directa de enlaces por IDs cruzados; no afirmar integraciones inexistentes. Cumplir términos (especialmente restricciones de almacenamiento masivo de AniList), límites y atribución.
- Commit anterior bb4d2d78bb2a2b254e77fd99b065f8c5640e0b91: integración inicial y fichas; pruebas simuladas no equivalen a verificación en Android ni fuentes reales.
- Regresiones reportadas: menú inferior desaparecido, cabecera bajo barra Android, catálogo 5–8 s, fichas incompletas, capítulos no funcionales, sinopsis inglés, canciones repetidas y enlaces de búsqueda, imágenes borrosas, diseño de personajes incorrecto. Verificar explícitamente al cerrar cada fase.
- No usar hojas Excel manuales por anime como estrategia principal. Priorizar automatización fiable, datos locales, fuentes verificadas y ausencia de datos inventados.

- Avances Instantáneo: recuperación de inicialización SQLite (953e7fa), actualización manual y fecha de consulta catálogo (01bbb29), límite de concurrencia de imágenes y espacio libre (7f55f4f, 00defb4), reinicio y accesibilidad del visor (6add835). Compilación y pruebas pendientes. No se han implementado descarga completa, pinch zoom ni sincronización incremental completa.

- Cierre adicional de Fase 1 en Instantáneo: 7b2d25bc, 367d4927 (precarga automática tras iniciar sesión: catálogo histórico de ~62 MB, comprobación de nuevas ediciones, imágenes conocidas y estado visible); ab214e04 (importación atómica conserva la edición activa si la nueva descarga falla); 90d48d7/ea53b38 (arranque no bloqueante desde StoreProvider); a5d6d9c (progreso en Cuenta y ajustes). El catálogo solo se activa después de validar JSONL y filas mínimas; las imágenes usan caché persistente y límite de tres descargas. Pendiente de esta fase: compilar la nueva versión nativa y medir en un teléfono real; el gesto pinch-to-zoom y la descarga de imágenes de todo el catálogo siguen fuera de este lote por riesgo/coste de red.
- Visor: af1f606a añade pellizco para ampliar de 100–400% con ajuste a pasos de 50%, manteniendo botones y desplazamiento. Debe validarse en Android porque el conflicto entre GestureDetector y ScrollView depende del dispositivo.

- Último lote de Fase 1: 367d4927/818b3c6/8aebc86 comprueban nuevas ediciones sin invalidar el catálogo local cuando la red falla; 67554b3 corrige el arranque de precarga; af1f606 implementa pinch-to-zoom. El estado remoto queda en main; falta únicamente compilar/instalar y medir en Android real.


## Implementación conectada — 2026-12-26
Esta tanda se aplicó exclusivamente a `expo/` (app móvil) y a módulos compartidos permitidos; no se modificó la versión web ni migraciones de Lovable.

### Fase 1 — completado en código, pendiente de verificación nativa
- Respaldo JSON de calendario, progreso, colección, valoraciones y preferencias; restauración mediante texto pegado con validación de aplicación/versión y sin credenciales.
- Pantalla de diagnóstico en Ajustes para portadas ausentes, identificadores faltantes, plataformas y series sin días, con reintento indicado sin modificar datos.
- Sincronización offline ampliada para valoraciones y preferencias de notificaciones.
- Recuperación de portadas corruptas: si el archivo persistente no abre, se vuelve a la URL original sin perder la ficha.
- Recordatorios locales Android/iOS conectados al calendario: antes, al momento y después del episodio, sin duplicados, con hora silenciosa, permisos y cancelación implícita al marcar visto.
- Sigue pendiente probar en el teléfono una nueva compilación y, si se requiere ejecución fuera del proceso de la app, añadir/validar un servicio de background nativo; eso no se puede confirmar solo con el editor remoto.

### Fase 2 — implementado en código (registro histórico; ver estado reconciliado arriba)
- Valoración personal 0–10 con medios puntos para obra y categorías de animación, dirección, guion, personajes, OST y actuación vocal; se mantiene separada de MAL/AniList.
- Valoración individual de cada episodio desde la ficha, con color progresivo por nota (rojo, naranja, amarillo y verdes intensos) y sin inventar notas públicas.
- Edición de días de visionado desde el teléfono para series ya planificadas.
- Catálogo con año, temporada, formato, estado, nota mínima y votos mínimos; los filtros se envían a AniList/MAL cuando la fuente los admite y se mantienen como filtro local de seguridad.
- «Lo mejor»: ranking personal, ranking de comunidad MAL y modo por descubrir, con filtros por año/temporada y apertura de ficha sin añadir automáticamente.
- «Ponerme al día»: cálculo de atrasos y aplicación reversible de días adicionales únicamente a series finalizadas cuando existe cupo; las series en emisión conservan su día oficial.
- Galería ampliable de las portadas y artes alternativos ya disponibles en caché/AniList, con visor persistente. La galería histórica de ilustraciones por episodio requiere todavía incorporar una fuente de publicaciones oficiales y su evidencia de autor/episodio.
- Las pruebas reales de Android, precisión de imágenes HD, widget nativo, importación de fuentes masiva y galería histórica permanecen como verificación o trabajo nativo posterior; no se declaran completadas sin probarlas en el dispositivo.

### Regresiones Android 26 dic — fases 1 y 2
- Usuario confirma 30.974 obras locales, filtros con resultados escasos, ranking Jikan timeout e interfaz saturada. cdaea548 filtra año en SQLite antes de paginar; 5e4e24e corrige reintento y fallback de ranking; c333e887 compacta filtros y fuentes. Pendiente verificar compilación, aplicar temporada/nota/votos y orden global antes de paginar, enriquecer notas locales con fuentes autorizadas, ranking histórico completo cacheado y distinguir votos de popularidad AniList. No declarar resuelto hasta pruebas.

### Prioridad transversal: biblioteca local y diagnóstico autónomo (26 dic)
- Fase 1: descargar anticipadamente toda información autorizada disponible de catálogo, notas/votos, fichas, episodios, relaciones, imágenes originales, personajes, reparto, producción, música, artistas, plataformas y noticias permitidas, sin exigir abrir fichas; fases posteriores aportan sus respectivos datos. SQLite como fuente primaria; sincronización diaria incremental silenciosa, manifiestos/versiones, reanudación, deduplicación, límites de fuentes, conservación de datos válidos, Wi-Fi configurable y progreso opcional. No prometer descarga de bases no autorizadas ni ejecución exacta con Android cerrado.
- Fase 1: diagnóstico integral automático, no solo imágenes: integridad SQLite, fichas, episodios, enlaces, duplicados, notas, traducciones, fechas, sincronización y rendimiento. Cada incidencia debe abrir detalle y ofrecer acción real cuando reparable; selección múltiple, seleccionar todo, reparar/reintentar por lote, progreso, cancelación, verificación posterior, distinguir no disponible de error y evitar reintentos infinitos. Registrar fallo de interacción observado por usuario.
- Fases 1/6: exportar informe técnico estructurado y habilitar envío agrupado de incidencias a GitHub Issues mediante backend autorizado de permisos mínimos, sin credenciales en APK ni datos personales; deduplicación, evidencia, versión, estado, seguimiento. No requiere IA para diagnóstico básico; agente futuro interpreta y prioriza. Mantener ROADMAP vinculado y no editar código desde la app.

### Conectividad y fuentes — fase 1
- Modos automático (predeterminado, local primero), offline explícito y online bajo demanda; conexión disponible no implica consultar API. Detectar pérdida/recuperación de red, aviso discreto, conservar datos y reanudar trabajos pendientes. Mostrar última sincronización exitosa, última consulta externa exitosa por fuente/entidad, último intento y próxima actualización estimada; no confundir consulta local con actualización remota.
- Coordinador central de consultas: caché persistente, TTL por tipo de dato, deduplicación de solicitudes simultáneas, colas y límites por proveedor, backoff con Retry-After, circuit breaker, actualización incremental mediante manifiestos/ETag/Last-Modified cuando soportados, prioridad de datos actuales, fallback autorizado y procedencia. Evitar consultas masivas al abrir pantallas y reintentos infinitos. Revisar periódicamente fuentes alternativas, datasets descargables y APIs oficiales según cobertura, licencia, cuotas y estabilidad; integrar solo tras validar compatibilidad, sin eludir límites ni mezclar métricas incompatibles. Sincronización diaria silenciosa cuando Android lo permita, actualización manual opcional y diagnóstico de proveedores.

### Regresión visual Android: música y valoraciones (26 dic)
- Fase 2: corregir estrellas de canciones ocultas por botones TV/Full; separar filas, adaptar a ancho y escala de fuente, asegurar diez controles accesibles sin solapamiento. Música solo en su sección; comprobar navegación por pestañas. Fases 3/4: romanización y enlaces exactos de canciones, búsqueda explícita como fallback.
- Fase 1: autodiagnóstico visual y funcional mediante medición de layouts, detección de clipping/solapamiento en componentes instrumentados, pruebas de interacción y navegación, distintos tamaños de pantalla y escalas de texto. Registrar versión, ruta, dimensiones, componente, evidencia técnica y frecuencia; mostrar incidencias en app y enviar automáticamente las persistentes a GitHub Issues mediante integración segura autorizada, deduplicando y sin capturas ni datos privados por defecto. Complementar con pruebas automatizadas de UI en compilaciones Android; no garantizar detección universal de errores visuales. No exigir al usuario capturas para fallos detectables.

- Fase 1: botón manual «Análisis profundo» complementario al diagnóstico automático silencioso. Recorrer biblioteca local, integridad SQLite, archivos, relaciones, duplicados, metadatos, enlaces, componentes instrumentados y rendimiento; validar externamente solo lo necesario mediante coordinador de cuotas y caché. Progreso por categoría, cancelación, resultados verificables, selección total, reparación por lote y reporte agrupado GitHub autorizado. Respetar modo offline, distinguir comprobaciones no realizadas de ausencia de errores y no prometer cobertura visual universal.

### Lote instantáneo fase 1
- 81a2370, ba3f59f, f11e379, 6e6b10d: orden por nota en consultas ranking, conservar temporada en importación, filtros SQL temporada/nota, caché de ranking y evitar consultas con año incompleto. Pendiente migrar catálogo existente, verificar tipos/compilación y Android, enriquecer notas, distinguir votos de seguidores, aplicar orden global en pantalla catálogo y mejorar política de reintento. No se declara cierre de fase.

- Lote instantáneo siguiente: 02151204, 001c376c, f70cf8ea: separar votos MAL (scored_by) de seguidores, no atribuir votos a AniList popularity, versionar caché de páginas, filtro SQL votos y orden nota/popularidad, conectar orden de pantalla, evitar consulta año incompleto e indicar origen. Pendiente migración de catalog_seen antiguo (votos históricos ambiguos), enriquecimiento offline, filtros globales online de votos y orden fecha/alfabético, pruebas Android y compilación. No usar parámetros API no documentados.

- Fases 1/2: nota MAL original sin ponderación bayesiana ni ajuste por votos. Seguidores para hype inicial sin notas vigentes; posteriormente popularidad por cantidad real de votantes (scored_by), como indicador de participación, no calidad. Filtros y órdenes independientes por nota, votantes y seguidores, combinables; no sustituir votos desconocidos por seguidores. Mantener calendario personal fijado. Datos locales y actualización incremental autorizada.

- Lote instantáneo fase 1: 1e49e839, feaede8f, f6ba3e3e separan orden nota/votantes/seguidores en catálogo y SQL, caché v3; baa5659e deduplica GET compatibles simultáneos y respeta Retry-After sin truncar a 120 s. Pendiente verificar soporte orden scored_by Jikan, fallback AniList no equivale a votantes, migración métricas antiguas, compilación y pruebas. Coordinador parcial, no offline global ni sincronización integral.

- Fase 1 lote instantáneo: 0de06c25 pausa proveedores tras fallos consecutivos de red/timeout/5xx con backoff y registra última respuesta exitosa; 905a1ba5 muestra salud por proveedor en Ajustes y confirma restauración destructiva. Estado en memoria de sesión, pendiente persistencia, pruebas y cobertura de otras rutas fetch. Evaluar API oficial MAL con autenticación autorizada, datasets permitidos y Kitsu como complemento; Jikan no debe ser dependencia exclusiva. No se ha integrado nueva fuente ni verificado disponibilidad/cuotas actuales.

- Fase 1 instantáneo: b1ec7309 análisis local ampliado SQLite quick_check y duplicados de series; 983f68ff selección de incidencias, exportación manual minimizada y navegación a fichas de series. Pendiente reparación real masiva, selección total diferenciada, diagnóstico de toda biblioteca y archivos, progreso/cancelación, informe GitHub automático autorizado, pruebas y compilación. No equivale al análisis profundo integral.


### Fase 1 — lote de integración y pruebas locales (26 dic)
- Catálogo local: consulta SQLite que combina edición histórica y observaciones por MAL/AniList exactos y compatibles, sin duplicar ni cruzar IDs contradictorios. Filtra y ordena globalmente antes de paginar, incluidas fecha y A–Z; conserva nota original y no cuenta seguidores antiguos como votos. Las páginas guardadas se versionan; la primera descarga tras actualizar puede reimportar una vez la misma edición para recuperar temporadas omitidas. No se borra la edición activa antes de validar la siguiente. Se muestran datos conocidos, no cobertura completa de notas. El ranking conserva resultados locales parciales ante fallos y permite paginar una fuente en línea. El orden por votantes no hace fallback a la popularidad AniList.
- Coordinador: estado persistente SQLite de consultas, intentos, errores y pausas Retry-After; respuestas GraphQL sin datos no cuentan como éxito. Preferencia persistente Automático/Sin conexión/En línea en Ajustes. Pausa solicitudes centralizadas, descarga de imágenes/catálogo y sincronización de cuenta mientras se está en modo offline. No es un bloqueo del tráfico del SO: autenticación, enlaces externos, peticiones no centralizadas y componentes de imagen remota fuera de Cover y ImageViewer aún requieren auditoría. Detectar conectividad real Android y avisar pérdida/retorno sigue pendiente (no inferir conexión por fallo de una API).
- Fondo durante la sesión: comprobación de nuevas ediciones al día, conteo de imágenes efectivamente guardadas frente a fallidas, comprobación de espacio y operaciones de archivo esperadas antes de declarar éxito. Portadas AniList del catálogo consultado solicitan extraLarge cuando disponible; no crea resolución nueva. No incluye descarga de todas las portadas históricas ni servicio Android con proceso cerrado.
- Diagnóstico básico y ampliado: selección total correcta, avance por categorías, cancelación entre comprobaciones, recuento SQLite y auditoría de registros, métricas legacy, encabezados de imágenes conocidas, reparación real únicamente de portadas seleccionadas con URL conocida y nueva verificación. No se elimina contenido personal. Informe minimizado manual; GitHub Issues mediante backend protegido, auditoría visual y diagnóstico integral de todos los archivos siguen pendientes.
- Corregidos imports LiveCtx en diagnósticos, ratings móvil/compartido y recordatorios.
- Fuentes: esquema oficial Jikan https://github.com/jikan-me/jikan-rest/blob/master/storage/api-docs/api-docs.json; la documentación del cliente Jikan enumera scored_by como orden, sin prueba de endpoint real en este entorno. AniList https://docs.anilist.co/guide/terms-of-use prohíbe acopio masivo; el dataset https://github.com/cedya77/anime-offline-database es la base descargable, no equivale a todas las notas MAL, y los agregados de fuentes no se sustituyen por notas MAL. API oficial MAL con credencial propia/consentimiento, Kitsu y fuentes restantes necesitan validación y configuración antes de ampliar integraciones; no inventar claves.
- Verificación local: pruebas Node SQLite con 31.000 registros sintéticos, IDs contradictorios, métricas antiguas, filtros y orden/paginación; pruebas de coordinador con fetch/cache simulados (dedup, offline, 429 persistente y GraphQL sin datos); TypeScript estricto para módulos de infraestructura con declaraciones externas de prueba; sintaxis TS/TSX. No equivale a typecheck completo Expo, APK ni ejecución física. Mantener fase 1 abierta hasta compilar y probar en Android, incluyendo navegación inferior y persistencia. No modificar Floot ni la interfaz web.


### Fase 2 — revisión independiente Claude (26 dic)
- Regresiones reportadas en `expo/app/ponerse-al-dia.tsx`: días extra permanentes, aplicación sin confirmación, deshacer limitado a la pantalla y cálculo de cupos sin distinguir simulcast. Verificar código antes de corregir. Prioridad alta; recomendar no utilizar la función hasta resolver y validar.
- Implementar planificación temporal separada del calendario habitual, retirada al recuperar atrasos, vista previa y confirmación, deshacer persistente incluso tras reinicio, sin sobrescribir cambios posteriores. Respetar slots 1–3 simulcast y 4 no simulcast laborables, 12 diarios fin de semana, disponibilidad y orden de visionado. Añadir pruebas de reglas, persistencia, recuperación y regresiones; validar Android.
- Claude informa pruebas de catálogo local y API pública exitosas; otras dos no arrancaron por método de importación. No equivalen a pruebas Android ni a una auditoría propia. Mantener fase 2 abierta; porcentaje estimado anterior no recalculado sin metodología.


## Intervención Lovable — 2026-12-26 (fases 1 y 2)
Commits: **e68f3cc** (guardado automático de la plataforma con el primer bloque) y **28c0114** (`feat(mobile): plan temporal de Ponerme al día, diagnóstico integral, conectividad real, precarga de fichas y filtros de género/estudio`). Este registro se guarda en un commit de documentación posterior.

Leyenda: **[C]** código implementado · **[P]** prueba local superada · **[Q]** comprobado en Quick view (vista web de la app, no es Android) · **[A]** verificado en teléfono Android. **Nada de esta intervención tiene [A] todavía.**

### Corrección prioritaria: «Ponerme al día» [C][P][Q]
- Causa confirmada en el código anterior: `apply` añadía días a `series[].days` (permanente), sin vista previa ni confirmación, con deshacer en `useState` y contando todo contra `weekdayTotal`.
- Nuevo módulo puro `src/lib/catchup.ts` (copia en `expo/lib/catchup.ts`): el plan vive aparte en `state.catchUp` (`CatchUpPlan` con `extras` = serie, episodio, fecha y cupo). **Nunca modifica `series[].days`, bloques ni cupos.**
- Reglas: L–V los simulcast solo usan los cupos 1–3 (`weekdayTotal − finishedPerDay`) y los no simulcast solo el cupo 4 (`finishedPerDay`); sábado y domingo 3 bloques × `weekendPerBlock` (12 por defecto), prefiriendo el bloque propio de la serie; live action solo en su cupo. Solo se usan cupos libres del calendario habitual; lo que no cabe en 28 días queda en Pendientes y se informa.
- Orden de visionado: lo más antiguo primero y, dentro de una serie, nunca se adelanta un episodio posterior. Solo episodios ya exigibles (disponibles antes de hoy). Máximo por día configurable (1–12, por defecto 2).
- Vista previa obligatoria → confirmación en pantalla (sin `Alert`, funciona también en Quick view) → aplicar. Deshacer persistente: el plan viaja en el documento de la cuenta y en la copia local, así que se puede deshacer tras cerrar y reabrir; al no tocar el calendario habitual, deshacer no pisa cambios posteriores.
- Temporalidad: cada sesión desaparece al marcar visto el episodio; el plan se retira solo al recuperar todo o al vencer sus fechas (`pruneCatchUp` en `toggleWatched`). Una sesión vencida vuelve a ser un pendiente normal.
- Interfaz: `expo/app/ponerse-al-dia.tsx` reescrita; grupo «Ponerme al día · temporal» en el calendario del día; aviso «Reprogramado para el…» en Pendientes.
- La web también muestra el grupo temporal (`src/components/app/CalendarView.tsx`, comprobado solo por tipos). Pendiente: validar en Android.

### Errores encontrados y corregidos
- **Pérdida de datos (grave):** `normalizeState` del servidor (`src/lib/initial.ts`) descartaba `ratings` y `notificationSettings` al leer y guardar el calendario, así que las valoraciones y los recordatorios hechos en el teléfono se borraban en la siguiente sincronización con la cuenta. Ahora se conservan junto con `catchUp`. Prueba: «guardado en la cuenta». Las valoraciones ya perdidas no se pueden recuperar.
- `expo/lib/offline.ts`: la fusión offline comparaba `ratings` y `notificationSettings` por referencia (siempre distintos tras reabrir la app) y podía pisar cambios remotos; ahora compara contenido e incluye `catchUp`.
- Estrellas de canciones tapadas por TV/Full: las diez estrellas van en una fila propia sobre los botones (`expo/app/serie/[id].tsx`); mismo arreglo en las categorías de «Mi valoración» (`RatingPanel`), donde la etiqueta quedaba aplastada.
- `expo/app/mejor.tsx`: error de tipos en `ListFooterComponent` (`null` → `undefined`).
- 19 errores de tipos heredados en la web (`src/lib/profile.ts`, `catalog.ts`, `types.ts`, `AnimeProfile.tsx`) por `exactOptionalPropertyTypes`: corregidos sin cambiar comportamiento.

### Fase 1 — implementado en esta intervención
- **Conectividad real [C][P]:** `expo/lib/connectivity.ts` (+ `connectivity-state.ts`) con `expo-network`: distingue sin red, datos móviles y Wi-Fi. `requireNetwork` corta antes de consultar cuando el teléfono confirma que no hay red (no cuenta como fallo de la fuente), aviso discreto «Sin conexión · usando datos guardados» en el inicio, y al volver la red se reanudan sincronización y descargas. Preferencia «Descargas pesadas solo con Wi-Fi» en Ajustes.
- **Precarga integral de fichas [C]:** `preloadDetails` en `expo/lib/background-download.ts` guarda por adelantado datos, reparto, equipo, episodios, relaciones y retratos del reparto principal de cada obra de la biblioteca (no descartadas), con las mismas claves de caché que usa la ficha, incremental (lo vigente no se vuelve a pedir), con corte a los 10 minutos o 6 fallos seguidos y respetando cuotas del coordinador. No descarga el catálogo completo de AniList (sus términos lo prohíben).
- **Diagnóstico integral [C][Q]:** `expo/lib/diagnostics.ts` reescrito. Automático y silencioso una vez al día (`DiagnosticsBridge`); botón «Análisis profundo» con progreso por categorías 1/5–5/5, cancelación y resumen; nuevas comprobaciones: cupos excedidos, identificadores duplicados, fechas y enlaces inválidos, archivos de imagen de series y películas, sincronización pendiente, escritura en disco, fuentes en pausa, plan temporal vencido, progreso huérfano e incidencias visuales. Selección individual y total; **reparación masiva real** (`repairIssues`): redescarga de imágenes dañadas o ausentes, reintento de vinculación, asignación de días según cupos, retiro de plan vencido y actualización en línea; **verificación posterior** con un segundo análisis que informa cuántas quedaron resueltas y deja seleccionadas las que persisten. Nunca borra progreso, valoraciones ni series. Las comprobaciones no realizadas se informan como tales.
- **Diagnóstico visual [C][P]:** `expo/lib/layout-audit.ts` + `AuditBox`: detecta solapamientos, recortes, elementos sin tamaño y toques menores a 44 px en los componentes instrumentados (barra inferior, filas de canciones). No es detección universal.
- **GitHub Issues seguro [C]:** operación autenticada `reportIssues` (`src/routes/api/public/report-issues.ts`, esquema en `src/lib/api-schemas/issue-report.ts`). El token solo existe en el servidor; la app envía tipo, gravedad, cantidad y evidencia técnica, nunca títulos de la biblioteca ni credenciales; tipos de incidencia en lista cerrada; una incidencia por tipo (deduplica comentando la abierta). Las persistentes (3 o más días) se envían solas como mucho una vez por semana. **Inactivo hasta guardar el secreto `GITHUB_ISSUES_TOKEN`** (token de GitHub con permiso solo de Issues sobre `Anippon/anime-watch-planner`); mientras tanto la app lo indica y permite compartir el informe.
- **Trabajo en segundo plano [C]:** `expo/lib/background-sync.ts` con `expo-background-task` (WorkManager): cada ~6 h, cuando Android lo permita, actualiza emisión, retrasos y portadas en la caché pública; no toca calendario ni progreso. Límites reales: Android decide el momento (mínimo 15 min, sin hora exacta), puede aplazarlo por batería o red y no corre si el usuario fuerza el cierre de la app.
- Navegación inferior y safe area: sin cambios funcionales; barra inferior instrumentada para el diagnóstico visual.

### Fase 2 — implementado en esta intervención
- Filtros de **género** (12 géneros con equivalencia MAL/AniList/catálogo local) y **estudio**, aplicados en SQLite antes de paginar y combinables con los existentes; en línea se envía el género a MAL/AniList y el estudio se filtra localmente. El catálogo descargado pasa a formato 3 (guarda géneros y estudios): **se reimporta una vez (~62 MB)**.
- **Cuadrícula de notas por episodio:** modo público (encuesta de cada episodio en MyAnimeList, escala 1–5 vía Jikan, con enlace a la fuente y colores por equivalencia sobre 10) y modo «Mis notas»; gris sin datos; tocar una celda abre el episodio. La nota original MAL de la obra no se pondera ni se ajusta.
- **Añadir al calendario desde el teléfono:** botón en la ficha de catálogo que agrega la obra y le asigna días según cupos (o banca si no hay), con Deshacer. Consultar relaciones sigue sin agregar nada.
- Seguidores como hype inicial y votantes reales como popularidad posterior: ya estaban separados (commits anteriores); sin cambios.

### Pruebas ejecutadas (26 dic, entorno Lovable; ninguna en Android)
- `bunx vitest run`: **45/45** en 8 archivos, incluidas 13 nuevas en `src/test/catchup.test.ts` (días temporales, vista previa sin efectos, cupos 1–3 y 4, 12 por día de fin de semana, calendario real sin exceder cupos, máximo por día y orden, disponibilidad, desaparición al ver, sesiones vencidas, deshacer tras reabrir sin pisar cambios, planes inválidos, conservación de valoraciones y recordatorios).
- `bun test` en `expo/`: **10/10** (valoraciones, caché, diagnóstico visual, conectividad).
- `node expo/tests/catalog-local.cjs`: PASS (10 aserciones + 31.000 registros, y género/estudio); `node expo/tests/public-api.cjs`: PASS.
- Tipos: `tsgo --noEmit` en `expo/` (nativo y web) y `oj typecheck` en la web: sin errores. `oxlint` en `expo/`: 0 avisos.
- Quick view (Playwright, 390×844): vista previa → confirmar → plan activo; días habituales intactos en el estado guardado; grupo temporal en el calendario; deshacer tras recargar; estrellas sobre TV/Full sin solapamiento; análisis profundo y seleccionar todas; filtros de género visibles. Sin errores de página.
- No probado: envío real a GitHub (falta el token), tarea en segundo plano, estado de red y SQLite (no existen en Quick view), reparación de imágenes y precarga contra las fuentes reales.

### Limitaciones técnicas y bloqueos
- **Widget Android: bloqueado.** Lovable no compila extensiones de app (widgets); añadir uno haría fallar la instalación. Alternativa: tarjeta «Hoy» del inicio y notificaciones.
- **APK nuevo obligatorio:** se añadieron `expo-network`, `expo-background-task` y `expo-task-manager` (más `expo-sqlite` y `expo-file-system` de lotes anteriores). Con el APK antiguo, esas funciones aparecen como «disponible al instalar la nueva versión». Si un APK antiguo sincroniza, descarta el plan temporal (no lo conoce).
- Galería histórica de ilustraciones, imágenes de personaje por temporada y puntuaciones públicas de otras fuentes (IMDb): sin fuente autorizada integrada; no se inventan datos.
- El diagnóstico visual solo ve componentes instrumentados; faltan pruebas de UI automatizadas sobre compilaciones Android.
- En la web el plan temporal solo se muestra; crearlo y deshacerlo se hace desde el teléfono.
- `bun run lint` de la web reporta miles de avisos de formato (prettier) heredados; no afectan la compilación y no se tocaron para no ensuciar el historial.

### Próximas tareas prioritarias
1. ~~Guardar el secreto `GITHUB_ISSUES_TOKEN` y probar un envío real.~~ Hecho el 26 dic (ver «Validación de GitHub Issues»). Pendiente solo repetir el envío desde el teléfono con el APK nuevo.
2. Generar APK nuevo (Install → Try on Android) y validar en el teléfono: «Ponerme al día», estrellas, diagnóstico con reparación, aviso sin conexión, precarga de fichas, reimportación del catálogo y tarea en segundo plano. Registrar aquí cada resultado con [A].
3. Probar en el navegador el grupo temporal de la web con un plan creado desde el teléfono.
4. Instrumentar más componentes para el diagnóstico visual (chips de días, filtros del catálogo, fichas).
5. Auditoría de fichas completas por tipo (película, OVA, ONA, especial) e imágenes por temporada correcta (caso Dragon Ball Super: Beerus).
6. Medir rendimiento real (apertura < 1 s) y safe area en Android.

### Revisión independiente de código (26 dic)
- Hallazgo alto corregido: `reportIssues` permitía repetir un mismo tipo en una petición y comentar sin límite. Ahora el servidor agrupa por tipo, recuerda las incidencias creadas en la misma petición y añade como mucho un comentario al día por incidencia (límite leído de GitHub, no del teléfono). Riesgo residual documentado: dos peticiones simultáneas con un tipo aún inexistente podrían crear dos incidencias; el total sigue acotado por la lista cerrada de tipos.

## Validación de GitHub Issues — 2026-12-26 (Lovable)

Alcance: solo la integración de reportes. Leyenda: [C] código, [P] prueba automática local, [Q] vista rápida, [R] envío real a GitHub, [A] Android (ninguno todavía).

### Resultados
- **Secreto [R]:** `GITHUB_ISSUES_TOKEN` figura en los secretos del proyecto y el servidor lo usa (respuestas `configured: true`). Nunca se imprimió ni se devuelve a la app. Sin sesión iniciada la operación responde 401.
- **Envío real [R]:** incidencias de prueba creadas en `Anippon/anime-watch-planner` con la etiqueta `app-diagnostico` (#1–#10). Tipo fuera de la lista cerrada → 400. Un título con mención, HTML y saltos de línea llegó limpio (sin mención ni formato).
- **Fallo encontrado y corregido [C][R]:** la deduplicación **no funcionaba** con envíos seguidos: el primer intento creó 4 incidencias del mismo tipo. Causa: la lista de incidencias de GitHub tarda varios segundos en incluir lo recién creado (o recién cerrado), con y sin filtro de etiqueta. Corrección en `src/routes/api/public/report-issues.ts`: se listan las abiertas por prefijo de título `[app:tipo]` y, en cada envío, se conserva la más antigua de cada tipo y **se cierran solas las repetidas**.
- **Deduplicación tras la corrección [R]:** mismo tipo 30 s después → `created 0, updated 0`, misma URL (#8). Mismo tipo repetido dentro de una petición → una sola incidencia. Dos envíos simultáneos de un tipo nuevo → se crearon #9 y #10 (límite conocido de GitHub) y el siguiente envío cerró #10 solo y devolvió #9.
- **Envío automático de persistentes [P][R]:** nueva prueba `expo/tests/auto-report.test.ts` (5 casos): solo se reporta tras 3 días distintos, con `persistent: true`; no se repite antes de 7 días; sin conexión o sin cuenta no envía y lo hace al volver; si el envío falla se reintenta otro día. El servidor recibió envíos reales con `persistent: true` y los marcó «incidencia persistente (3 o más días)» (#6, #9).
- **Diagnóstico sin conexión [P][Q]:** en vista rápida con la red cortada, «Diagnóstico rápido» y «Análisis profundo» terminaron y listaron las incidencias; «Enviar a GitHub» queda deshabilitado. La prueba automática confirma que el diagnóstico rápido no usa la red y que el informe no incluye títulos de la biblioteca.
- **Cierre [R]:** las 10 incidencias de prueba quedaron cerradas (#6, #8 y #9 con comentario de validación). Incidencias abiertas en el repositorio: 0.

### Pruebas ejecutadas
- `bun test` en `expo/`: 15/15 (4 archivos). `bunx vitest run`: 45/45. Compilación de la plataforma: OK.

### No verificado y límites
- Envío desde un teléfono Android real (botón «Enviar a GitHub» y envío automático tras 3 días): requiere el APK nuevo. [A] pendiente.
- Comentario diario sobre una incidencia ya abierta (`updated`): no se ejerció, porque exige que la incidencia tenga más de 24 h sin cambios.
- Dos envíos del mismo tipo en menos de ~10 s pueden duplicar la incidencia; se corrige sola en el siguiente envío. Evitarlo del todo exigiría guardar el número de incidencia por tipo en la base de datos (no implementado).
- Las pruebas reales se hicieron contra el servidor de vista previa. No se comprobó qué servidor usa el APK instalado ni si ya tiene el secreto: se sabrá al pulsar «Enviar a GitHub» en el teléfono (si responde «aún no está activado», falta publicar o regenerar el APK).



## Revisión posterior a prueba Android — 2026-12-26 (ChatGPT)

- **[A/R anterior]** El usuario instaló el APK y envió diagnósticos reales a GitHub: #11 (27 portadas de series ausentes), #12 (4 obras sin ID), #13 (8 portadas de películas ausentes), #14 (Jikan en pausa tras fallos). Reparación masiva y análisis profundo repitieron las incidencias. No se cierran sin verificar. El envío desde teléfono ya está confirmado, no el cierre de problemas.
- **[C/P] Fase 1 — informes específicos:** autorización explícita para incluir títulos de obras personales y sus IDs públicos, tipo, URL de portada de fuente conocida sin parámetros, causa, fecha, último intento y resultado. Solo repo privado autorizado; no correo, sesiones ni credenciales. Un issue por tipo, hasta 100 casos / 55.000 caracteres de detalle; excedente indicado. Los issues antiguos se actualizan una vez de inmediato (sin esperar 24 h), después comentario máximo diario. Conserva compatibilidad con informes antiguos. Exportación manual también lleva trazas. El servidor y el APK deben actualizarse juntos.
- **[C/P] Fase 1 — reparar lo seleccionado:** para portadas e IDs, local SQLite/caché → AniList → Jikan como respaldo, con coincidencia exacta de IDs o título/alias, formato y año disponible; ante ambigüedad o conflicto, revisión manual. Restaura metadatos de la obra existente y descarga portada original, no altera días, progreso ni valoraciones. Cubre películas, OVA, ONA y especiales; obras manuales/live action sin fuente de anime quedan para revisión manual. Un ID/URL localizado no equivale a imagen almacenada; se verifica después y se conserva el aviso si falta el archivo. Persistencia local de últimas trazas (500 entradas).
- **[C/P] Fase 1 — jerarquía de fuentes, no fase 3:** SQLite / catálogo autorizado / caché como base; AniList para metadatos generales, ficha y relaciones; Kitsu (ya existente) para respaldo de información general; Jikan únicamente como complemento/fallback o datos MAL específicos (nota original, votantes, seguidores, encuestas por episodio cuando no hay otra fuente autorizada equivalente). El fallo de ranking MAL ya no marca como fallida toda la sincronización del calendario en Android. Se respeta la pausa de proveedor y no se sobrescribe el error real con llamadas en cola no realizadas. Fase 2 consume la infraestructura; fases 3–5 mantienen idioma/identificación, multimedia y perfiles. MAL original independiente, **sin ponderación bayesiana**; no sustituir votos ni nota MAL por estadísticas AniList.
- **Pendiente de infraestructura:** integrar API oficial MAL con credencial propia gestionada en Secrets, renovar de forma incremental y respetar permisos/cuotas; comprobar disponibilidad/cobertura de fuentes adicionales. Jikan sigue siendo necesario para métricas MAL específicas y episodios actualmente sin alternativa equivalente; no se ha eliminado. Música sigue con AnimeThemes + complemento Jikan. No se ha probado la disponibilidad real de nuevos endpoints ni hecho consultas masivas.
- **Pruebas [P]**: Node con TypeScript instalado: `expo/tests/diagnostic-detail.cjs` (exactitud e IDs contradictorios, ambigüedad, formato/año, local primero, orden de red, reparación sin modificar calendario/progreso, detalle y exclusión de URL privada); `src/test/issue-report-detail.cjs` (esquema nuevo y antiguo, actualización inmediata y deduplicación, bloqueo repositorio público, saneamiento); `expo/tests/public-api.cjs` (dedup, offline, 429 persistente, GraphQL); `expo/tests/catalog-local.cjs` (31.000 registros sintéticos). Sintaxis TS/TSX comprobada; TypeScript completo, Bun, compilación, despliegue y dispositivo no disponibles en este entorno. Los tests usan datos sintéticos y GitHub/red simulados; no prueban reparación real de las 39 obras ni funcionamiento de APK actualizado.
- **Siguiente prueba [A]:** publicar backend, instalar actualización sin desinstalar (respaldar antes), Cuenta → Análisis profundo → seleccionar todas → reparar → Enviar a GitHub. Verificar que #11–#14 reciben lista por obra, causas e intentos concretos, y que solo se cierran cuando se confirma resolución. Mantener estimaciones del panel sin subir porcentajes hasta esa validación.


## Segunda intervención Lovable — 2026-12-26 noche (fases 1, 2 y 3)

Commit de código: `38a1937`. Punto de partida: `ac870e6` (ChatGPT), conservado íntegro.

### Fase 1
- **[C][P] API oficial de MyAnimeList.** Rutas de servidor `GET /api/public/mal` (`malAnime`, hasta 20 fichas) y `GET /api/public/mal-list` (`malList`: búsqueda, rankings, temporada). Credencial solo en el servidor (secreto `MAL_CLIENT_ID`, cabecera `X-MAL-CLIENT-ID`); exigen sesión. Devuelven nota original (`mean`), votantes (`num_scoring_users`), seguidores (`num_list_users`), puesto por nota y por popularidad, títulos alternativos (inglés, japonés, sinónimos), temporada, formato, estado, estudios, géneros, canciones OP/ED, relaciones e imágenes. Sin secreto responden `configured:false`.
- **[C][P] Jikan degradado a respaldo.** Auditoría de llamadas a Jikan en el teléfono: ficha (`fetchMalWork`), ranking/seguidores (`refreshRanking`, `fetchMal`), canciones (`fetchTracks`), búsqueda/rankings/temporada (`malPage`), relaciones (respaldo) y ficha MAL de `profile` usan ahora primero la API oficial. Siguen solo en Jikan (la API oficial no los ofrece): episodios y encuestas por episodio, reparto y equipo cuando AniList falla, y los filtros sin equivalente exacto (género, estudio, nota/votos mínimos, orden por votantes/fecha/A–Z, año sin temporada), que además ya se resuelven en el catálogo local SQLite.
- **[C][P] Coordinador.** `providerCall` da salud, pausa progresiva y recuperación a proveedores que no pasan por `publicJson`; «sin sesión» y «sin configurar» no cuentan como caída. Las fichas pedidas a la vez viajan en un lote. Una pausa de Jikan pasa a informativa («Fuente de respaldo en pausa (sin efecto)») si otra fuente respondió en las últimas 24 h: esto atiende la #14.
- **[C][P][Q] Reparación por obra (#11, #12, #13).** Causa confirmada en el código: las 83 series del Excel nacen sin identificador ni portada y las películas no tenían vinculador; la coincidencia exigía título idéntico, así que «X Season 3» nunca casaba con «X 3rd Season», y toda búsqueda con más de una página se descartaba. Ahora: misma obra + misma temporada + misma parte + año + formato; búsqueda truncada aceptada solo si el año acota; ante ambigüedad no vincula y ofrece «Elegir la ficha a mano» (candidatas de catálogo local, AniList y MAL, con portada, año, formato e IDs), con Deshacer, sin tocar días, progreso ni valoraciones y rechazando IDs ya usados.
- **[C][P] Estados e historial.** Cada incidencia muestra estado y la traza del último intento (fuentes consultadas y resultado).
- **[C][P] Informe a GitHub.** Campos nuevos opcionales por caso: temporada/estreno, pantalla, fuente consultada, primera y última detección, estado. Compatibles con APK anteriores. Repositorio comprobado privado.
- **No hecho:** medición de apertura < 1 s, safe area y uso de almacenamiento en Android (requieren teléfono); reintento automático dentro de una misma consulta (los reintentos siguen siendo por pasada de sincronización y por pausa del proveedor).

### Fase 2
- **[C][P]** Filtros «En mi lista», «Por descubrir» y «Solo sin nota» en SQL antes de paginar.
- **[C][Q]** Galería con las imágenes de la ficha oficial MAL; el texto ya no afirma autoría.
- **[C][P]** Canciones OP/ED y relaciones desde la API oficial (antes dependían de Jikan, que no respondía).
- **[C]** Catálogo: escribir «MAL 38680», «AL 105334» o pegar un enlace abre la ficha exacta.
- **No tocado (ya existía, sin regresión en pruebas):** calendario y cupos, «Ponerme al día» (13 pruebas en verde), valoraciones, notificaciones, cuadrícula por episodio.
- **[B]** Widget (extensiones no compilables en Lovable; queda para ChatGPT con compilación propia). Galería histórica con autor/fecha/episodio, imágenes de personaje por temporada (Beerus) y notas por episodio de IMDb: sin fuente autorizada; no se inventan.

### Fase 3
- **[C][P][Q] Traducción.** `expo/lib/translate-core.ts` (puro), `translate.ts` (MyMemory + caché `tr1:es:<huella>` en SQLite), `components/app/TranslatedText.tsx` en sinopsis de ficha de serie, ficha de catálogo, ficha ampliada y sinopsis de episodio. Orden: español propio/oficial → traducción guardada → traducir una vez. Ajustes → Idioma: activar/desactivar y consumo del día. La precarga traduce las sinopsis de la biblioteca sin abrir fichas. Sin servicios de pago.
- **[C] Rōmaji y variantes**, **[C] copia individual** (`expo-clipboard`, con compartir como alternativa en APK anteriores), **[C][P] identificación** sin mezclar temporadas, remakes ni películas.

### Pruebas ejecutadas (entorno Lovable; ninguna en Android)
- `bun test` en `expo/`: **32/32** (antes 15): `mal-source` 8 (Fruits Basket: nota/votantes/seguidores, caída de Jikan, caída de MAL oficial, ambas, sin sesión, lote, sin nota, filtros), `translate` 5 (idioma, no retraducir, cambio del original, error sin parciales, nombres, troceo), `link` 4 (temporadas, Fruits Basket 2001/2019/Prelude, vincular a mano, estados).
- `node expo/tests/*.cjs`: catálogo local (+ PASS library/unscored), diagnóstico detallado (ajustado: búsqueda truncada con año), public-api: PASS. `node src/test/issue-report-detail.cjs`: PASS.
- `bunx vitest run`: 45/45. TypeScript web y teléfono: sin errores. `oxlint`: 0 avisos.
- Real: `api.myanimelist.net` responde desde el servidor de pruebas (400 «Invalid client id» sin credencial válida); la ruta `mal` responde 401 sin sesión; MyMemory tradujo conservando las marcas de nombres.
- **[Q]** Quick view 390×844: ficha de catálogo traducida con «Ver original»; Ajustes → Diagnóstico → «Elegir la ficha a mano» con Fruits Basket mostró 2001, 1st/2nd Season, The Final y Prelude; al vincular se conservaron días y episodios vistos; sin errores de página. En Quick view la traducción se volvió a pedir tras recargar porque ahí no hay SQLite: la persistencia queda por validar en Android.

### Limitaciones y bloqueos
- **Falta el secreto `MAL_CLIENT_ID`**: hasta guardarlo, la app usa el respaldo (Jikan). Nada de la API oficial se probó contra datos reales.
- La API oficial solo se usa con sesión iniciada; el modo sin cuenta sigue con el respaldo.
- La web (`src/lib/sources.ts`, `catalog.ts`, `profile.ts`) no usa aún la API oficial: las copias de `expo/lib` ya habían divergido de `src/lib` en lotes anteriores. Pendiente reunificar.
- MyMemory: ~5.000 caracteres/día por IP sin cuenta; la app se limita a 4.500 y continúa al día siguiente. Textos japoneses de una sola frase de más de 450 caracteres pueden ser rechazados.
- APK nuevo obligatorio (`expo-clipboard`); el servidor y el APK deben actualizarse juntos para los campos nuevos del informe (el servidor acepta los informes del APK anterior).

### Próximas tareas (responsable propuesto)
1. **Usuario:** guardar `MAL_CLIENT_ID`; luego **Lovable/ChatGPT:** probar `malAnime` con Fruits Basket (38680, 40417, 42938, 49310) y confirmar nota, votantes, canciones e imágenes.
2. **Usuario:** instalar APK nuevo y validar [A]: reparación de las 39 obras (#11–#13), «Elegir la ficha a mano», informe detallado, traducción sin conexión tras traducir, copia, filtros nuevos.
3. **ChatGPT/Claude:** cerrar #11–#14 solo cuando el teléfono confirme la resolución.
4. **Claude:** revisar `titleKey`/`safeMatch` con títulos reales de la temporada y reunificar `src/lib` ↔ `expo/lib`.
5. **ChatGPT:** widget Android con compilación propia; fuente autorizada para galería histórica e imágenes por temporada.
6. **Lovable/ChatGPT:** traducir biografías y descripciones de personajes; rōmaji de artistas y seiyuus; reintento único por consulta en el coordinador.


## Revisión Android posterior — portadas y traducción (ChatGPT, 26 dic 2026)
- [A/R] Informes #11–#15 recibidos: portadas series 27→11, películas 8→4 (35→15, reducción 57,1%); IDs faltantes 4→4; nuevo #15 archivo de portada Pole Princess: Croix du Nord no verificado, pese a ID AniList 219237. No cerrar incidencias sin comprobar. #14 conserva reporte anterior de Jikan; no prueba estado actual. Los informes específicos ya funcionan en Android.
- Fase 1/2 [Pend]: distinguir fecha de estreno original de fecha de episodio/visionado (Detective Conan), separar alias entre paréntesis y variantes lingüísticas sin relajar seguridad de temporada/parte/formato; revisar candidatos de #11–#13 y descarga/decodificación/fallback de #15. No modificar calendario ni asignar IDs ambiguos. Verificar API MAL real con sesión, no inferir éxito de una traza de intento.
- Fase 3 [Pend]: usuario informa cuota de traducción agotada/caducada. Código translate.ts usa MyMemory con 4.500 caracteres/día; cache-db.ts devuelve false silenciosamente si falla escritura y translate.ts no comprueba ese resultado. Investigar persistencia tras reinicio, modo avión y cambios de texto; no caducar traducciones válidas por cuota. Distinguir cuota agotada de pérdida de caché. 
- Fase 3 [Pend, prioridad]: evaluar Google ML Kit Translation local Android como proveedor principal, modelos en dispositivo descargables por Wi-Fi, sin cuota de API por caracteres; MyMemory respaldo opcional. Requiere puente nativo compatible con Expo SDK 58, compilación de desarrollo/APK, prueba de descarga de modelos en/es/ja, gestión de espacio, cola y cancelación, preservar caché existente y textos originales. Japonés→español puede pasar por inglés; evaluar calidad y atribución/condiciones de Google. No activar servicios de pago sin permiso. Alternativa DeepL API Free si elegible y autorizado. No se ha integrado módulo nativo ni ejecutado compilación en esta revisión.
- Mantener porcentajes actuales (89/71/42/30/15/0): revisión de incidencias y planificación no equivalen a implementación. Actualizar desglose tras pruebas.


## Tercera intervención Lovable — 2026-12-27 (Fase 3: traducción local)

Alcance: solo el sistema de traducción. No se modificaron calendario, valoraciones, progreso, MAL, catálogo ni sincronización. Commit de código **39bdd3c**.

### Implementado
- **Persistencia [C][P][Q].** `cache-db.ts`: `putCacheVerified` (escribe, relee y compara), `deleteCache`, `listCache`, `countCache`, `storageHealth` (fallos de escritura que antes se perdían en silencio). `translate-core.ts`: `durableTranslations` (SQLite → respaldo AsyncStorage → aviso), `translateVia` (lista ordenada de traductores, `force` para rehacer, la traducción anterior se conserva si rehacer falla). `kv-backup.ts`. Ajustes y cuota del respaldo se guardan en ambos almacenamientos.
- **Google ML Kit [C].** `expo/lib/mlkit.ts` + dependencia `@hzblj/expo-translation` (plugin en `app.json`, sin opciones: en iOS no incluye ML Kit). Requisitos comprobados en papel: Expo SDK 58 (el paquete pide ≥57), `minSdkVersion` 26 (ML Kit pide 23), módulo Expo con `expo-module-gradle-plugin`, sin permisos ni extensión de app.
- **Cola [C][P].** `translate-queue.ts` + conexión en `translate.ts`, `background-download.ts` (sinopsis, relacionadas, descarga automática de modelos con Wi-Fi) y `app-store.tsx` (reanuda al abrir y al volver a primer plano; se detiene en segundo plano).
- **Interfaz [C][Q].** `components/app/TranslationPanel.tsx` (Ajustes → Idioma): modelos, espacio, biblioteca, respaldo en línea, guardado y atribución. `TranslatedText.tsx`: atribución de Google, «Volver a traducir», aviso si no se pudo guardar, motivo exacto cuando no hay traductor. `AnimeProfile.tsx`: «Ver biografía» (solo con identificador AniList comprobado en el enlace). `lib/biography.ts`.

### Pruebas ejecutadas (entorno Lovable; ninguna en Android)
- `bun test` (expo): **44/44** (11 nuevas en `tests/translate-store.test.ts`): conservación de traducciones MyMemory con otro proveedor/cuota agotada/sin red; persistencia tras «reinicio»; fallo de SQLite → respaldo + registro + recuperación; fallo de ambos → aviso; local primero y offline; japonés sin modelo → respaldo; sin traductor → espera; recuperación ante error del traductor local; rehacer fallido conserva lo anterior; marcas de nombres deformadas; limpieza de spoilers; cola (prioridad, duplicados, persistencia, pausa, cancelación, espera, 3 fallos).
- `.cjs` del teléfono PASS, vitest web 45/45, `tsgo` (nativo y web) y oxlint limpios: sin regresiones detectadas en calendario, valoraciones, MAL, catálogo ni sincronización.
- Quick view (web, no Android) [Q]: panel de Idioma visible; «Comprobar almacenamiento» correcto en el respaldo; una sinopsis se tradujo con el respaldo en línea (traductor simulado), y tras recargar salió de lo guardado **sin** consultar al traductor; sin errores de página.
- **Simulado, no real:** todo lo de ML Kit (los dobles de prueba sustituyen al traductor). Descarga, gestión de modelos y traducción offline reales: **sin probar**.

### Limitaciones y pendientes
- [Pend][A] Generar APK nuevo y validar: que compile con ML Kit, descarga de es/ja por Wi-Fi, traducción en modo avión, que las traducciones previas de MyMemory siguen ahí, medida de espacio, calidad japonés→español (pasa por inglés).
- Si la compilación falla por el módulo nativo: registrar el error exacto aquí antes de reintentar; retirar la dependencia y el plugin devuelve la app al respaldo en línea sin otros cambios (la carga es opcional).
- ML Kit no da porcentaje de descarga por modelo. La ruta donde ML Kit guarda los modelos no está documentada: la medición de espacio puede caer a la estimación.
- Sinopsis de episodios: se traducen al abrir cada episodio, no por adelantado.
- El APK crece por las bibliotecas nativas de ML Kit (tamaño sin medir).
- Diagnóstico de almacenamiento: disponible en Ajustes → Idioma; no se añadió al diagnóstico general ni al informe de GitHub (fase 1, fuera del alcance de esta intervención).

### Próximas tareas
1. Usuario: APK nuevo → Ajustes → Idioma → descargar modelos → probar sin conexión → informar resultado.
2. Lovable/ChatGPT: según el resultado, ajustar compilación o marcar [A]; evaluar precarga de sinopsis de episodios; rōmaji de artistas y seiyuus.


## Validación Android parcial — Google ML Kit (ChatGPT)
- [A] Usuario instaló la actualización y mostró ficha de Frieren con sinopsis en español y atribución «Traducción automática de Google, hecha en este teléfono». APK funcional y resultado del traductor local visible; botones Ver original, Volver a traducir y Copiar visibles. No se comprobó su ejecución individual.
- [A parcial] Calidad comprensible pero literal: errores de género, expresiones como «su antigua parte», repetición «el resto del resto» y fragmento inglés sin traducir. Mantener ML Kit como base gratuita y autónoma; priorizar español oficial cuando exista. Evaluar protección/restauración de nombres y calidad sin inventar contenido. Mejora lingüística opcional mediante IA en fase 6, sin sustituir traducciones válidas ni activar servicios de pago sin autorización.
- [Pend] Probar traducción nueva con texto original almacenado en modo avión y respaldo MyMemory desactivado; verificar persistencia tras reinicio, conservación de traducciones previas, diagnóstico de almacenamiento, descarga/gestión de modelos y cola masiva. No confundir visualización de una traducción con prueba offline o persistencia.
- Estimaciones conservadas: fases 89/71/55/30/15/0; promedio 43,3%. No hay cambio de código en esta revisión documental ni cierre de incidencias de portadas.

## Cuarta intervención Lovable — 2026-12-27 (Fase 1: incidencias #11–#15)

Alcance: estabilidad de la fase 1. Fase 2 **no se tocó**. Código en `expo/lib/diagnostic-metadata.ts`, `diagnostic-repair.ts`, `diagnostics.ts`, `disk.ts`, `expo/app/cuenta.tsx` y `expo/tests/link.test.ts`.

### PR #16 (ChatGPT, commit a296b2e) — **no revisado ni integrado** [B]
- El PR está abierto y **no está en `main`**; el repositorio de Lovable no contiene el commit. El único acceso a GitHub de este entorno es `GITHUB_ISSUES_TOKEN`, limitado a Issues: la API devolvió 403 al pedir el PR, sus archivos, el commit y el contenido. La descripción del PR está vacía.
- No se validaron, por tanto, las correcciones de episodios y canciones, la identidad por adaptación ni la renovación de reparto de ese PR. No se duplicó ese trabajo.
- **Riesgo de conflicto al fusionar**: esta intervención toca los cuatro archivos de reparación citados arriba. Si el PR también los modifica, resolver conservando `titleParts`, `blockedCover`, `repairCause`, `REPAIR_V`/`settledManual` y `posterFailure`.
- Para continuar: fusionar el PR en `main` desde GitHub (Lovable lo recibe solo) y pedir aquí la revisión, o pegar el diff en el chat.

### Causas reales encontradas en las incidencias abiertas
- #11/#12/#13 (11 series, 4 identificadores, 4 películas; antes 27/4/8): los títulos del Excel llevan dos nombres, «From Far Away (Kanata Kara)», y se buscaban como un solo texto, que ninguna fuente reconoce. Comprobado el 27 dic contra fuentes reales: «Kanata Kara» → AniList 209463 / MAL 63753; «Xing Men» → AniList 168102 / MAL 62748 (ONA); «Medalist Movie» → MAL 63326.
- #15 (Pole Princess): la portada venía de `cdn.anime-planet.com`, que responde **HTTP 403 con una página HTML** a la descarga directa (comprobado). Repetir la descarga nunca iba a funcionar.
- #14 (Jikan en pausa): sigue siendo solo respaldo; con MAL oficial activo es informativa.

### Implementado [C][P]
- **Nombres alternativos**: «A (B)» se busca como título completo, A y B. Si una misma ficha lleva los dos nombres se vincula aunque la fuente la catalogue con otro formato o con el año de preestreno (±1). Con un solo nombre hace falta además el mismo año y formato. «(Temporada N)», «(Parte N)» y «(88 min)» no cuentan como nombre. Dos fichas que cumplan siguen siendo ambiguas y van a elección manual.
- **Portada de otra fuente**: si la portada guardada no se deja descargar y la obra ya tiene identificador, se pide la de AniList/MAL y se sustituye solo tras verificar la descarga. Las portadas de anime-planet ya no se aceptan como portada guardable.
- **Causa por incidencia** (Ajustes → Diagnóstico e informe a GitHub): sin información segura en las fuentes · fallo de conexión · fallo de conexión durante la descarga · error de descarga (la fuente rechazó el archivo) · caché dañada · fuente temporalmente no disponible.
- **Sin repetir consultas agotadas**: una obra que quedó en «elige la ficha a mano» no se vuelve a consultar en la reparación masiva durante 7 días, salvo que cambie el método de búsqueda (`REPAIR_V`) o el fallo haya sido de red.
- La reparación sigue sin tocar días, cupos, progreso, valoraciones ni traducciones (`linkWork` y el parche de reparación no cambian).

### Pruebas ejecutadas (entorno Lovable; ninguna en Android)
- `bun test` (teléfono): **48/48** (4 nuevas con los casos reales de #11–#15: doble nombre, Detective Conan no se vincula solo, causas, no repetir).
- `.cjs` del teléfono: PASS. Vitest (web): 45/45. `tsgo` (nativo y web) y oxlint: limpios.
- API oficial de MAL con `MAL_CLIENT_ID`: HTTP 200 en tres búsquedas reales. Jikan como respaldo: cubierto por las 8 pruebas de `mal-source` (sin cambios).
- No recorrido en Quick view: la reparación de archivos de portada solo existe en el teléfono.

### Pendientes reales
- Incidencias #11–#15 **siguen abiertas**: no hay evidencia en Android. Tras instalar un APK nuevo, ejecutar «Reparar» y reenviar el informe; cerrar solo lo que desaparezca.
- Esperado tras el APK: se vinculan solas las de doble nombre con ficha única (From Far Away, Star Gate y similares). Quedan para elegir a mano: Detective Conan (la ficha es de 1996), Mera × Death, Medalist: The Movie, Patlabor EZY: File 3 y las que ninguna fuente lista aún (Inherit the Winds, Resident Evil Fragments).
- Bloque 2 completo del encargo (fusión de canciones duplicadas, rōmaji de artistas, reparto por temporada, retratos provisionales, spoilers por progreso): **sin iniciar aquí**, a la espera de conocer qué cubre el PR #16.
- Punto exacto donde continuar: 1) integrar/revisar PR #16; 2) validar este bloque en Android; 3) Bloque 2 sobre lo que el PR deje sin cubrir.



## Bloque 26–27 dic — inicio de IA integrada gratuita e independiente [C][P]

- Base: `1dd2aab27a267c1080b4b3ea852d3344c30255ac` (últimos cambios Lovable); sin reescribir historial, migraciones de datos, archivos generados ni gateway existente. PR #16 conserva su revisión separada: no se da por integrado ni se reemplazan sus correcciones de Fases 1–3.
- Código: `agent/src/{core,index}.mjs` (Cloudflare Workers Free + Durable Object SQLite; límites 40 intentos/día, 4/minuto, hasta 3 alternativas por consulta); `agent/wrangler.toml`; `expo/lib/agent-client.ts`, `expo/components/app/AgentPanel.tsx`, Cuenta y vistas de serie/obra.
- OpenRouter admite solo variantes explícitas `:free` con precios cero comprobados; cinco conectores adicionales solo por confirmación de cuenta sin cargo y modelos permitidos por el propietario. Sin fallback pagado. No guardar claves de proveedor en el APK.
- Se puede consultar la ficha pública AniList por IDs y detener ante contradicción MAL/AniList; el agente sugiere, no certifica ni edita. No se heredan IDs raíz en partes de otra temporada. No sustituye API MAL ni traductor local ML Kit.
- Memoria inicial: última propuesta local de cada adaptación, separada y borrable. La actualización interna de modelos está implementada en el cliente/servidor, no activada en el APK actual. Para cambios del código móvil, OTA requiere dependencia `expo-updates`, proyecto EAS legítimo, firma verificable, canal de prueba y primer APK compatible; guía `agent/README.md`.
- Verificación: `node --test agent/test/agent.test.mjs` **14/14** (catálogo, filtros de coste, opt-in, cuota, autenticación, IDs, fallback, evidencia, límites y salida sin mutaciones). Respuestas y contador simulados, sin pruebas contra proveedores reales ni Worker desplegado. Typecheck Expo, integración nativa y ejecución Android pendientes; no se dispone de dependencias completas aquí.
- Siguiente: validar con cuenta Cloudflare gratuita y OpenRouter sin saldo, configurar opcionalmente APIs directas, probar Android con firma original y revisar PR #16 respecto de la última main; desarrollar comprobación visual por temporada, música/episodios, memoria conversacional y tareas de mantenimiento. Sin cambios a porcentajes estimados de la rama estable hasta integrar y validar.

### 27-12-2026 — Infraestructura independiente del agente IA (fase 6)
- Se incorpora solo `agent/` a main para desplegar en Cloudflare Workers Free mediante GitHub; la integración móvil sigue separada en PR #17 y no cambia el APK actual. PR #16 no debe fusionarse sin resolver sus conflictos.
- Siete adaptadores: Cloudflare Workers AI (Llama 3.1 8B FP8, Llama 3.3 70B FP8, activación explícita en plan Free), OpenRouter (catálogo gratis dinámico), Gemini, Groq, Cerebras, NVIDIA, SambaNova (claves y confirmaciones individuales pendientes).
- Servicio protegido por secreto de vinculación, cuotas globales, sin escritura automática de fichas. 16 pruebas unitarias simuladas; despliegue remoto, credenciales, inferencia real y compilación móvil pendientes de validar. Las fases anteriores, MAL, Jikan, traducción offline y calendario no se modifican.
- Próximo: confirmar Worker desplegado y habilitar su binding gratuito, vincular app tras compilación y verificar inferencia real. OTA móvil sigue pendiente.

### 27-12-2026 — Despliegue confirmado de Cloudflare
- Producción: `https://anime-watch-planner-agent.mgs-metal-gear-solid.workers.dev`, GitHub main, carpeta `agent`, compilación #37fccae4. Las 16 pruebas simuladas pasaron también en Cloudflare (16/16); Wrangler confirmó despliegue y bindings AI + QUOTA.
- Plan Workers Free; variable `CLOUDFLARE_AI_FREE_CONFIRMED=true` guardada. Modelos permitidos Llama 3.1 8B FP8 y Llama 3.3 70B FP8; 10.000 neuronas diarias compartidas del plan y máximo interno 40 intentos de modelo/día, 4/minuto. Sin plan de pago. Las otras seis integraciones requieren claves/confirmación individual; ninguna está activa aún. 
- GET /v1/config sin credenciales devolvió `UNAUTHORIZED` en remoto. Falta secreto `AGENT_ACCESS_TOKEN` del propietario, prueba autenticada de inferencia/cuota real, revisión nativa y APK. No confundir despliegue con funcionamiento de la IA en el teléfono. 
- Filtro de compilación `agent/**`, sin previews automáticas de ramas; alteraciones de calendario y documentación no deberían recompilar el Worker. Cloudflare indicó «Configured API token unavailable» en ajustes pese a que la primera compilación funcionó; comprobarlo en el siguiente despliegue antes de dar por validada la actualización automática.
- PR #17 actualizado con main sin reescribir historial; sigue borrador, sin fusionar hasta verificar compilación móvil. OTA y reparación automática verificable siguen pendientes. El usuario ya informó que el calendario y las traducciones funcionan offline en APK; no se han probado estas funciones contra el servidor de IA.

### 27-12-2026 — Vinculación privada confirmada y prueba móvil preparada
- Cloudflare: `AGENT_ACCESS_TOKEN` aparece como Secret / Value encrypted, directamente verificado en la configuración; no se leyó ni almacenó su valor fuera de Cloudflare. `CLOUDFLARE_AI_FREE_CONFIRMED=true` sigue presente. Falta probar una solicitud autenticada real.
- PR #17: URL exacta del servidor precargada en la app (sin campo editable para evitar enviar la clave a un Worker ajeno), botón «Probar respuesta de IA» que envía una frase sintética y muestra modelo, traducción y cuota, validación completa del protocolo de entrada/salida y aislamiento por ID exacto. Se incluye evidencia de canciones de la temporada únicamente cuando se encuentra por su ID exacto. Ninguna petición automática de inferencia ni envío de datos personales.
- 22 pruebas locales (16 del servidor, 6 del protocolo móvil) aprobadas con Node 24. Las 16 del servidor también habían pasado en compilación Cloudflare anterior. No equivale a typecheck Expo, APK ni prueba real de inferencia. PR #17 sigue borrador; main conserva la app estable. 
- Pendiente: validar dependencias/TypeScript Expo con CI dentro de los límites gratuitos, compilar APK con firma original, vincular desde Cuenta → IA integrada y pulsar «Probar respuesta de IA». OTA móvil todavía sin proyecto EAS, certificado ni firma verificados.

### 27-12-2026 — Validación continua gratuita y renovación de modelos
- GitHub Free: panel verificado con $0.02 de $12.00 de cómputo incluido utilizado; presupuesto adicional de Actions $0 (bloqueado). Se agrega workflow manual `.github/workflows/validate-mobile.yml` (12 minutos máximo, runner estándar, solo lectura, sin secretos, sin builds Android ni artefactos).
- Ejecución #1: instalación de Expo con lockfile aprobada, 22/22 pruebas aprobadas, typecheck detectó un único TS2353 en `agent-client.ts` (React Native no declara `RequestInit.redirect`). Corregido con extensión de tipo y conservada comprobación de origen. Segunda ejecución pendiente.
- Catálogo actual Cloudflare: Llama 3.1 8B FP8 Fast ya no aparece; se retira esa entrada para evitar intentos fallidos. Se actualiza allowlist a Gemma 4 26B A4B, Llama 4 Scout, Llama 3.3 70B FP8 y Qwen 3.8 27B, modelos alojados por Cloudflare, dentro del plan Free mientras la cuenta no tenga facturación de inferencia adicional. Referencias: https://developers.cloudflare.com/workers-ai/platform/pricing/ y https://developers.cloudflare.com/changelog/post/2026-11-05-planned-model-deprecations/ . No se habilita uso de imágenes aún; solo texto. Se diversifica el orden por tarea y se conservan 40 intentos/día, 4/min, hasta 3 por solicitud. 
- 22/22 pruebas locales después de estas modificaciones. Despliegue automático de la actualización y prueba autenticada aún pendientes. URL estable y código privado se conservan; `keep_vars=true`, previews de Worker deshabilitadas. No se cambia APK estable en main.

### 27-12-2026 — Pruebas de integración y despliegue automático aprobados
- GitHub Actions [ejecución #2](https://github.com/Anippon/anime-watch-planner/actions/runs/52055265669): instalación con lockfile, 22 pruebas (16 servidor + 6 protocolo) y TypeScript de Expo nativo y web aprobados. La corrección de TS2353 queda verificada. Código móvil validado en `adaaa167e48ee5e82ad61411b44dba5b8bb6ea20`; no es una compilación APK ni una prueba del teléfono.
- Cloudflare [build #51f31947](https://dash.cloudflare.com/13cf65ea72487c14fb9bf48c768f62be/workers/services/view/anime-watch-planner-agent/production/builds/51f31947-0f83-400e-b7d3-a56f1aa5d1d3): commit `8186818edbc16f99013f83eaeaf3a01172348163`, despliegue automático exitoso y bindings confirmados. El servidor puede actualizar sus modelos sin reinstalar la app. No confundir esto con OTA del código móvil.
- Se habilita la integración del PR #17 tras las pruebas y se deja el PR #16 independiente. El avance de fase 6 pasa a 15% estimado (antes 10%), sin modificar las otras fases ni certificar inferencia, correcciones automáticas o Android. Pendiente primer APK firmado como el original, vinculación de la clave privada desde Cuenta, prueba real y desarrollo de validación visual, episodios/canciones y actualizaciones OTA. No se contrata ningún servicio pagado.

### 27-12-2026 — Activación OpenRouter y diagnóstico de catálogo
- [A parcial] El propietario instaló el APK y vinculó su Worker: confirmó cuatro modelos Cloudflare y una prueba de inferencia con Gemma. OpenRouter: clave añadida como Secret `OPENROUTER_API_KEY` (no como Variable); captura posterior muestra catálogo actualizado a las 09:41 hora de Chile, todavía con cuatro modelos Cloudflare y cero OpenRouter. No se ha validado la clave ni las llamadas de inferencia de OpenRouter. Revocar cualquier clave anterior que haya sido expuesta; nunca pegarla en repositorio, chat o configuración Wrangler.
- [C][P] Se detectó que el GET a OpenRouter /api/v1/models no enviaba autorización aunque el POST de inferencia sí; la documentación actual contempla HTTP 401 sin cabecera. Se corrige con Bearer privado, consulta acotada a modalidades de texto y precio de entrada cero, timeout de 12 s y sin redirects. Se conserva filtro local estricto de ID :free y costes cero, max_price de inferencia y límites existentes. Diagnóstico autenticado y log de códigos/conteos sin cuerpo, URL, clave ni mensajes privados. No se atribuye aún la falta de modelos a una causa definitiva.
- 18/18 pruebas locales del Worker aprobadas (16 anteriores + catálogo autenticado, rechazo de modelos de pago y diagnóstico seguro conservando Cloudflare). Pruebas simuladas, no inferencia remota. Cambios de servidor compatibles con el APK actual; no se modifica app, firma, calendario, MAL, cuotas ni bindings. Próximo: verificar despliegue automático, actualizar modelos desde el APK y probar OpenRouter real; si no aparecen, revisar códigos de diagnóstico de Cloudflare. Integraciones Gemini, Groq, SambaNova, NVIDIA y Cerebras aún sin confirmar; no habilitar pagos ni trials que exijan una tarjeta. No confundir catálogo con prueba de respuesta.

### 27-12-2026 — Diagnóstico real de conexión saliente del Worker
- [A / remoto] Cloudflare desplegó `f44fe24` (versión `38e9601c`, 100% de tráfico, build listo). El dueño volvió a actualizar la lista en Android a las 09:47 (hora Chile); 4 modelos nativos, 0 externos. El tail real de GET /v1/config mostró `catalogue-unreachable` y 0 entradas, sin HTTP de proveedor. Esto confirma secreto presente, pero no valida el valor ni confirma la causa técnica exacta; ocurrió antes de recibir catálogo. Se pausó tail y no se guardaron datos del dispositivo ni credenciales.
- [C][P] Se adapta el fetch saliente a Workers: wrapper con receptor global explícito, AbortController/timer compatible y limpieza tras lectura del JSON, siempre redirect:error. Aplica a catálogo, AniList y APIs directas; registra solo códigos seguros y conteos de catálogo para distinguir timeout, error de invocación, red, redirect, HTTP y filtro. Conserva precios explícitos cero, sin bypass de autenticación ni costes, cuotas y los cuatro modelos existentes. Documentación: https://developers.cloudflare.com/workers/observability/errors/ .
- 20/20 pruebas unitarias locales aprobadas, incluidas simulaciones de fetch con receptor obligatorio, ausencia de timeout estático y diagnósticos que no revelan el mensaje de error. No equivalen a una prueba real de proveedores. Pendiente desplegar y observar una nueva actualización de modelos en el APK antes de dar OpenRouter por activo.

### 27-12-2026 — Cuotas gratuitas independientes y eliminación del techo móvil de 100
- [C][P] El propietario solicita eliminar el tope artificial del APK y recompilar. El servidor suma presupuestos de proveedores realmente habilitados (Cloudflare 40/día, OpenRouter 50/día, Groq 40/día, demás 20/día por proveedor; valores conservadores de aplicación, no garantía de cuota real). No hay nuevo techo agregado de 100 para el protocolo móvil ampliado; el dueño puede imponer un límite inferior y configurar presupuestos directos tras confirmar exclusivamente el plan gratuito. Protección de 10/min global; hasta tres intentos reales por petición, omitiendo proveedores agotados. Contador transaccional único, sin reinicio; imputación conservadora del consumo previo no atribuido hasta el cambio de ventana UTC. Sin cambios de cuenta, facturación, bindings ni autorización.
- [C][P] El nuevo cliente envía X-Agent-Quota-Protocol: 2 y acepta enteros seguros superiores a 100, presenta desglose y diagnóstico seguro de OpenRouter. El APK anterior sigue usando límite compatible de hasta 100; no se modifica identificación de paquete, firma, SecureStore, cachés ni biblioteca. Se conservaron los controles de precio cero y no se habilitan nuevos proveedores directos sin confirmación.
- 34/34 pruebas locales (27 Worker, 7 protocolo móvil) aprobadas, incluidas persistencia, migración, límites por proveedor, fallback, respuestas >100, compatibilidad previa. Pendientes typecheck completo de Expo, despliegue Cloudflare e instalación del APK recompilado con la misma firma; no se afirma que OpenRouter funcione ni que la suma sea alcanzable en producción.

### 27-12-2026 — Requisito de fase 5: noticias y navegación con bloqueo publicitario
- [Pend] Se añade al alcance permanente la protección multicapa descrita en Fase 5, solicitada por el propietario porque el DNS privado por sí solo no elimina todos los anuncios y utiliza bloqueadores de Samsung Internet. Lector nativo prioritario, navegador integrado protegido y opción de abrir original externamente. No se modifica código móvil en este bloque, no se considera implementado ni se aumenta el avance de fase; solo documentación del requisito y criterios de aceptación.
- Estado observado de la entrega anterior: servidor Cloudflare activo `b9d6cf89` al 100%, GitHub Actions run 52111971806 exitoso (pruebas y typecheck Expo), cambios sincronizados en Lovable; compilación Android iniciada allí. Validación de instalación/funcionamiento aún pendiente.

### 27-12-2026 — Continuidad de distribución Android y pruebas nativas
- [Pend] Se añaden los requisitos de distribución futura, control de firma, registro personal gratuito, respaldo web y evaluación de pruebas nativas automatizadas a Fase 1, coordinadas con Fase 6 OTA. No se ha registrado cuenta, pagado tarifa, cambiado identificador, recibido clave de firma ni instalado un emulador. El entorno de ejecución actual no tiene ADB ni SDK Android/emulador. No se altera código ni avance estimado.
- [Remoto] Lovable confirmó que la compilación iniciada después de sincronizar los cambios de cuotas terminó: disponibilidad de «Install current version» y QR de instalación. Lovable advierte de versión posterior por cambios de documentación; no hubo cambios móviles después de iniciar esa compilación. Instalación y comportamiento real del APK en Android pendientes.

### 27-12-2026 — Laboratorio Android reutilizable en GitHub Actions
- [C/R parcial] Se añadió `.github/workflows/android-emulator-smoke.yml` (ejecución manual, Ubuntu 24.04 estándar, 12 min de duración máxima, concurrencia única, sin checkout, tokens de escritura ni credenciales de la aplicación). Reutilizable en otros repositorios; máquinas temporales, no emulador permanente. Sin cambios de lógica móvil, APK, firma o cuenta. Presupuesto observado antes de pruebas: GitHub Free, 0,04 USD de 12,00 USD de cómputo incluido; comprobar saldo y límites antes de ejecuciones adicionales; no contratar servicios pagados.
- [R] Run 52115661193: KVM disponible, ADB ausente; run 52115913666: KVM disponible, rutas SDK no completas. Run 52116112431: instalación oficial SDK/emulador, imagen Android 15 x86_64, `adb`, `avdmanager` y comprobación `KVM (version 12) is installed and usable` exitosas; arranque falló porque no encontró `awp-ci.ini`. El run 4 registró un error de sintaxis introducido al editar; corregido en `cecd59cc5015f37af2cd12c5b88c8f3e11632b3c` y YAML más scripts Bash comprobados localmente. Se fija ruta AVD y se verifica existencia/listado antes de iniciar; se evita esperar indefinidamente si termina el proceso.
- [Pend] Nueva ejecución manual 52116836337: https://github.com/Anippon/anime-watch-planner/actions/runs/52116836337. Arranque completo y ADB de interacción aún no certificados; a continuación probar un APK propio de forma autorizada, utilizando datos sintéticos, instalación, capturas, navegación, persistencia y actualización. No declarar validado el APK actual ni subir avances porcentuales. Se mantiene la versión original del APK disponible vía Lovable.

### 27-12-2026 — Corrección de OpenRouter y respuesta visible de acciones IA
- [R] Captura Android 10:46 del propietario: APK del protocolo ampliado instalado y vinculado; cuatro modelos Cloudflare, 40 intentos/día, 4/min, OpenRouter «Redirección rechazada». El límite refleja únicamente el proveedor habilitado. No hay evidencia de que la clave sea inválida; el código rechazaba toda redirección de la API.
- [C][P] Se permite seguir manualmente, hasta dos saltos dentro del mismo plazo, únicamente HTTPS a los dominios oficiales openrouter.ai/www.openrouter.ai y a la misma ruta API (catálogo o chat, con o sin / final), sin usuario/contraseña, fragmento ni filtros desconocidos/duplicados. Inferencia POST solo 307/308; se usa origen oficial observado en catálogo. Rechazar otros destinos, no registrar URL ni claves, no usar modelos pagos ni relajar filtro cero, allowlist, cuotas o identidad del Worker. Si el destino real es distinto, seguirá bloqueado; no se garantiza activación remota hasta observar catálogo/inferencia.
- [C][P] En Cuenta y fichas de IA: bloqueo síncrono de operación para evitar dobles pulsaciones, estado concreto en el botón, indicador visible junto a acciones y mensajes de error/éxito antes del listado. Inicialización y refresco automático compartidos con operación manual. Catálogo con plazo cliente de 15 s y conservación de lista guardada en fallo; inferencia sigue con 70 s y aviso de posible intento consumido. No se alteran calendario, progreso, firma, ID, datos, SecureStore ni cuotas. No se afirma que todas las acciones de otras pantallas respondan ya inmediatamente.
- 40/40 pruebas locales Node (32 Worker + 8 protocolo), simulación de redirección y rechazo de transferencia a destinos no autorizados, fallback gratuito y cierre de doble pulsación. CI 52118831903 aprobó pruebas, instalación bloqueada y typecheck Expo nativo/web. Cloudflare versión a2c3543c del commit 78cd3e3 al 100% Ready; el catálogo/inferencia OpenRouter real sigue pendiente de una consulta autenticada del propietario. Lovable sincronizado, APK nuevo en «Preparing your app» al 18%; no declarar compilado hasta que muestre instalación. El editor también mostró la vista previa desactualizada/compilación fallida, separada de la compilación Android en marcha; no afirmar que esta última terminó. Los cambios posteriores a la compilación iniciada son solo documentación.
- [R] La prueba de laboratorio anterior run 52116836337 terminó exitosa: KVM, herramientas, Android 15, apertura de Ajustes e interacción ADB. No se instaló todavía el APK de Anime Watch Planner en CI. No cambiar estimaciones de avance sin validar.

### 27-12-2026 — Capacidad gratuita y calidad del asistente (prioridad autorizada)
- [Pend] Sustituir techo fijo Cloudflare de 40 por reservas conservadoras de neuronas por modelo, usando tarifas oficiales vigentes, límites de entrada/salida, contabilización atómica y reconciliación de uso cuando esté disponible. Mantener plan gratuito, margen de seguridad, cierre ante costes desconocidos y compatibilidad del protocolo; comprobar consumo externo y reinicio. OpenRouter conserva precio cero y cuota real. No elevar contador sin protección ni afirmar capacidad garantizada.
- [Pend] Coordinador por tarea y dificultad: fuentes verificables por adaptación, memoria personal local con consentimiento, selección por evaluación real de exactitud, español, razonamiento, latencia y consumo. No aceptar JSON válido como garantía de calidad. Validar evidencia y abstenerse ante hechos no comprobados; segunda opinión selectiva dentro de presupuesto. Modo automático y análisis profundo, pruebas de regresión con casos reales (incluido Dragon Ball Super: Beerus), métricas por modelo sin guardar consultas privadas. No permitir escrituras autónomas ni introducir costes. Validar CI y despliegue antes de anunciar cambios activos.

## Quinta intervención Lovable — 2026-12-27 (registro histórico de cambios de Fase 2, presupuesto 6,8 créditos)

Sin rediseño ni diagnósticos masivos. Porcentajes sin cambios (Fase 2 sigue en 71 %): son ajustes sobre funciones ya existentes y nada está validado en Android.

### Revisado y ya implementado (no se tocó)
- Sinopsis en español con traducción guardada (`TranslatedText` en serie, ficha de catálogo, ficha ampliada y biografías; Google ML Kit + caché permanente).
- Enlaces TV/Full: solo se rotulan «TV»/«Full» cuando la fuente (AnimeThemes) entrega enlace; si no, el botón dice «Buscar TV/Full» y abre una búsqueda, no un enlace inventado.
- Filtro por votantes reales de MAL en SQL antes de paginar; orden por votantes, seguidores, nota, fecha y A–Z; sin ponderación bayesiana.
- Obras relacionadas navegables desde serie y ficha, sin agregarse solas; «Añadir al calendario/banca» queda como decisión posterior.

### Implementado [C][P]
- **Canciones:** `Theme.original` (src y expo). `parseTheme` separa «Título romanizado (日本語)» cuando MAL trae ambos; `combineTracks` conserva el original japonés y prefiere artista romanizado al fusionar fuentes. La serie muestra «Original: …» bajo el título romanizado. Sin romanización generada.
- **Filtro de nota:** la nota mínima usa **solo la nota original de MyAnimeList** (SQL y lista visible); las obras con nota de otra fuente no pasan ese filtro. Etiquetas «Nota MAL mín.» y «Votantes mín.». Los dos filtros siguen siendo independientes y combinables.
- **Hype inicial:** en la lista del catálogo los seguidores MAL solo aparecen como «Hype inicial» cuando la obra no tiene nota.
- **Relacionadas:** al abrir una ficha desde una relación se indica «Secuela/Precuela… de «X»» y que es solo consulta sin cambios en el calendario.

### Pruebas (entorno Lovable; ninguna en Android)
- `bun test` (expo) 57/57 (1 nueva de canciones), `tests/catalog-local.cjs` PASS (expectativa actualizada: la obra con nota AniList queda fuera del filtro de nota MAL), vitest 45/45, `tsgo --noEmit` limpio.

### Pendiente real
- APK nuevo para ver estos cambios en el teléfono. Canciones ya guardadas sin original no lo muestran hasta que se vuelva a consultar la fuente.
- Sinopsis/descripciones de episodios y artista original japonés como complemento: sin revisar en esta intervención.
- PR #16 sigue sin integrar; incidencias #11–#15 sin validar en Android.

## Sexta intervención Lovable — 2026-12-27 (canciones guardadas y artista original; presupuesto ~3 créditos)

Porcentajes sin cambios. Nada validado en Android.

- **Ya implementado, no se tocó:** descripción de cada episodio en español (`AnimeProfile.tsx`, `TranslatedText` con la caché permanente).
- **Canciones guardadas [C][P]:** `savedTracks` separa «Romanizado (日本語)» al leer lo guardado, sin consultas nuevas; la actualización normal de fuentes sigue fusionando y conserva enlaces TV/Full.
- **Valoraciones [C][P]:** `songRatingIds` busca la nota con el título actual y con los anteriores («Romanizado (日本語)» y solo japonés), así un cambio de título no deja notas huérfanas. Las notas no se reescriben ni se migran.
- **Artista [C][P]:** `Theme.artistOriginal`; se muestra «Artista (日本語)» solo cuando la fuente trae ambos.
- **Pruebas:** `bun test` 58/58 (1 nueva), vitest 45/45, `tsgo --noEmit` limpio.
- **Pendiente:** APK nuevo. Si la fuente solo entrega el nombre romanizado (caso habitual en AnimeThemes), no hay original que mostrar. PR #16 e incidencias #11–#15 siguen igual.


## Futuro — Integración Apple TV y seguimiento automático del visionado
- [Pend] Priorizar Apple TV porque el usuario ve la mayoría de anime, series y películas en televisión, tanto directamente como mediante transmisión desde el móvil Android.
- Investigar pyatv y alternativas compatibles con Android/tvOS: descubrimiento en red local, emparejamiento autorizado, control remoto, apertura de aplicaciones y enlaces profundos cuando sean compatibles. No confundir Google Cast con AirPlay ni intentar eludir DRM.
- Prototipo local sin servidor de pago ni IA: detectar aplicación activa, título, episodio, posición, duración, pausa y finalización únicamente si el reproductor expone esos datos. Evaluar necesidad de puente local y funcionamiento cuando Android está en segundo plano.
- Probar individualmente Crunchyroll, Disney+, Netflix, Prime Video y otros servicios utilizados en Chile; documentar datos disponibles y limitaciones reales, incluso cuando la reproducción se inicia directamente en Apple TV.
- Botón futuro «Ver en Apple TV» con identidad visual de la plataforma, si se verifica apertura compatible; no prometer apertura de episodio específico sin pruebas.
- Vincular obras y episodios por identidad verificable, evitar duplicados, guardar progreso local y actualizar calendario. No marcar visto solo por abrir un enlace o detener la reproducción. Si no hay evidencia suficiente, ofrecer confirmación manual y permitir corregir/deshacer.
- Permisos explícitos, credenciales de emparejamiento protegidas, opción de desconectar y desactivar seguimiento; no pedir contraseñas de streaming. Evaluar sincronización opcional con MAL/Trakt/SIMKL sin asumir que detectan servicios comerciales.
- Alcance futuro, no implementado ni validado; no modificar prioridades actuales ni porcentajes de avance.

### 27-12-2026 — Distinción conservadora entre enlaces directos y búsquedas
- [C][P] `streamLinks` solo marca directo un URL HTTPS cuyo dominio oficial coincide con la plataforma y cuya ruta no es una búsqueda; si servicio/dominio no coinciden, conserva la búsqueda existente. El calendario web anuncia «Abrir en» o «Buscar en» con el nombre del proveedor.
- Cobertura local: `seed` tiene un solo `streamUrl` explícito (Fruits Basket/Crunchyroll). AniList entrega enlaces globales sin región; la regla valida host/ruta, no disponibilidad chilena. No se consultaron catálogos de proveedores ni se añadieron enlaces o disponibilidad.
- Pruebas: `npm test -- src/test/stream-links.test.ts src/test/schedule.test.ts` (17/17); `tsc --noEmit` raíz y Expo nativo/web; builds Vite y Expo web aprobados. No hubo validación Android.
- Vista previa autenticada pendiente: la ruta de auth requiere un secreto ausente del entorno; no se modificó ni leyó ningún valor.
- Siguiente: verificar enlaces de Chile con una fuente regional autorizada o confirmación manual, luego evaluar corrección manual/restablecimiento y respaldo.

## 27-12-2026 — Estructura de evidencia territorial de licencias
- [C][P] Añadido un esquema por serie para claim, servicio, variante, alcance, exclusiones, URL fuente y fecha de consulta. La normalización se aplica al estado web, móvil y respaldo importado; la reconciliación offline y la exportación conservan los registros.
- La ausencia de una referencia HTTPS fechada y un territorio reduce el claim a `unknown`. No se añadió ninguna fuente ni dato de licencia real; las fixtures usan únicamente el dominio reservado `.invalid`. El esquema no incluye ni deduce disponibilidad.
- Pruebas: Vitest 52/52; Bun 61/61; `npx tsc --noEmit` y `cd expo && npm run typecheck` aprobados; copias de lógica alineadas.
- Límite y siguiente: no hay fuente regional autorizada ni interfaz para capturar claims reales; mantenerlos desconocidos hasta definir la fuente y revisar su contenido. La auditoría de disponibilidad y enlaces sigue pendiente por separado.
- Publicación para revisión: rama `replit/territorial-license-evidence`, commit `d752024`, PR #22 hacia `main`; no se reportan checks remotos todavía. PR18–21 siguen separados y no son dependencias de código.

## 27-12-2026 — Integración controlada de PR18–22
- Rama `replit/integration-pr18-22` desde `main` (`f1c083d`), con merge commits de PR #18, #19, #20, #21 y #22; los PR originales siguen abiertos. Único conflicto textual: este ROADMAP. PR #16 no forma parte de este bloque.
- Correcciones de integración: un solo botón de servicio (`ServiceLink`) para calendario y ficha; marca elegida por servicio o dominio; etiquetas accesibles con obra/canción; la cuenta atrás del catálogo vuelve a una línea; el índice de personajes se actualiza de a una transacción.
- [C][P] Vitest 58/58, Bun 68/68, agente 32/32, 4 scripts Node, `tsc` raíz y Expo nativo/web, build Vite, export Expo web y bundle Android. [Q] Expo web: calendario y ficha como invitado, sin red externa. Nada validado en Android; la búsqueda por personajes requiere SQLite y no se recorrió; no se recorrió la web autenticada. ESLint ya señala formato Prettier en archivos tocados; sin otros errores con esa regla desactivada.
- Por decidir: desde PR #21 un enlace manual fuera del dominio oficial de la plataforma (o con plataforma «Otra») se conserva guardado pero no se abre; se muestra la búsqueda. Revisar junto con la corrección manual de enlaces.

## 27-12-2026 — Infraestructura de actualización (apilada sobre PR #23)
- [C][P] Aviso de APK nuevo desde GitHub Releases: manifiesto firmado Ed25519, solo versiones superiores, descarga restringida al repositorio y confirmación del usuario y de Android. Desactivado sin `EXPO_PUBLIC_UPDATE_PUBLIC_KEY`.
- [C] `expo-updates` con `runtimeVersion` por huella, OTA desactivada sin servidor y certificado. Plantillas de CI en PR (pruebas, tipos, APK) y de release manual con aprobación en `docs/ci-pendiente/`: **inactivas**, porque el token no tiene permiso `workflow`; nunca ejecutadas.
- Ya existía y no se duplicó: sincronización en primer y segundo plano, copia local offline, respaldo y versión mínima de API.
- [C][P] La descarga del APK ahora se hace a caché y solo abre el instalador tras validar tamaño y SHA-256; usa `expo-file-system` incluido, sin dependencia nueva. El manifiesto también rechaza base64/longitudes inválidas, fechas no canónicas y APK mayores a 250 MiB; pruebas de rechazo y limpieza añadidas.
- [C] Auditoría de identidad: el paquete `app.animewatchplanner.rmzg3s` consta en el proyecto; no hay APK instalado/certificado original para comparar aquí. No se accedió a claves ni se generó una clave definitiva. Guía de comparación pública de huellas y respaldo/restauración: `docs/actualizaciones.md`.
- [Pend] CI y release siguen inactivos; permiso mínimo por plantilla: `contents:read` para CI/build, `actions:read` adicional para la comprobación de entorno y `contents:write` solo en el trabajo que crea el release borrador. Subir plantillas requiere el scope `workflow` de GitHub. Pendientes: compilar APK con Gradle, confirmar certificado original, configurar entorno/variables/secretos y probar actualización y conservación/restauración de datos en Android; OTA sigue sin servidor ni certificado. Detalle: `docs/actualizaciones.md`.
- Aviso: el repositorio figura ahora como **público** (el 26-12 era privado); el envío de incidencias con títulos se rechaza mientras siga así.

## 27-12-2026 — Preparación de APK debug manual desde PR24
- [C] Plantilla inactiva `docs/ci-pendiente/build-android-debug-pr24.yml`: `workflow_dispatch` compila la rama PR24 (con PR23), usa Java 17/Node 24/Bun 1.4.5, Android SDK API/build-tools 36/37, NDK 27.1.12297006 y CMake 3.22.1; Gradle 9.4.1 con SHA-256 verificado. Genera `assembleDebug`, verifica ID de paquete y firma de prueba, y guarda artefacto por un día. Solo `contents:read`; variables públicas Lovable, sin secretos ni Release.
- [C/R] `expo prebuild --platform android --no-install` pasó en local; el proyecto generado conserva `app.animewatchplanner.rmzg3s`, configura firma debug y fija Gradle 9.4.1. Se validó el YAML y la sintaxis bash de los pasos. No se ejecutó Gradle ni existe APK: este entorno no tiene Java/Android SDK/ADB.
- [Bloqueado] El workflow sigue en `docs/ci-pendiente/`; la credencial GH_TOKEN no tiene scope `workflow`. El dispatch manual requiere que el archivo esté primero en `main`; no se cambió `.github/workflows`, no se fusionó PR24. Tampoco se ejecutó Actions: aunque el runner estándar del repositorio público no cobra cómputo, los artefactos usan la cuota de 500 MB y no se pudo comprobar el uso actual. En un repo público el artefacto es accesible a lectores.
- [Pend] Acción del propietario si quiere ejecutarlo: autorizar `workflow` para subir un workflow a la rama por defecto, mover solo esta plantilla (no las plantillas de release) y revisar que quede cuota de artefactos bajo el límite incluido antes de iniciar. Después podrá despachar el workflow para crear un APK debug; no reemplaza la prueba de actualización con certificado original.
- [R] `main` permanece en `f1c083d`; PR23 y PR24 siguen abiertos. No hay evidencia de un APK Lovable generado desde el commit actual de PR24; el registro histórico de QR/instalación de Lovable corresponde a una compilación anterior. Sin llevar estos cambios a la rama por defecto o a una compilación de rama desde Lovable, no se puede certificar que su APK incluya PR24; no se fusionó ni se inició esa compilación.

## 27-12-2026 — Estado verificado del APK local-only PR24
- [R] El run [52166108449](https://github.com/Anippon/anime-watch-planner/actions/runs/52166108449) terminó con fallo en `Build local-only debug APK without Lovable configuration`. Según los logs compartidos por el usuario, `assembleDebug` finalizó con `BUILD SUCCESSFUL` (22m34s, 898 tareas) y el paso salió con código 1 cuatro segundos después. El endpoint de logs devuelve 403 desde este entorno y la vista pública 404; no está confirmado cuál validación posterior falló ni si dejó un APK temporal. No hay descarga porque el workflow no sube artefactos. El build completo sigue pendiente de las cuatro variables públicas Lovable de Actions.

## 27-12-2026 — Artefacto y caché opt-in PR24
- [C] Añadí fragmento de upload con opt-in explícito y retención mínima de un día, más prueba estática; no se activó. `bun pm cache` confirmó que Bun usa una ruta bajo `HOME`, temporal en este script. Bun/Gradle siguen sin caché activa porque no se pudo verificar la cuota; el run 52166108449 no se modificó.

## 27-12-2026 — Validación post-build con diagnósticos por etapa
- [C] Separé la validación del APK en una rutina comprobable sin Android SDK: captura completa de `aapt2`/`apksigner`, comparación del package con `expo/app.json`, rechazo de rutas ausentes, vacías o symlink y validación de firma, huella SHA-256, hash APK y tamaño. Los errores ahora nombran la etapa, incluidos resumen y limpieza.
- [Tests] Casos positivos y negativos con herramientas simuladas, incluido output grande sin recompilar; `bash -n`, prueba del opt-in de caché/artefacto, YAML y `git diff --check` aprobados. No se recompiló ni se generó APK; el commit usará `[skip ci]`.
- [R] La salida de `aapt2 | grep -q` bajo `pipefail` y un posible mismatch siguen como hipótesis, no causa confirmada. El `android.package` de `expo/app.json` coincide con el esperado; el APK del run no está disponible para inspección.

## 27-12-2026 — Segundo diagnóstico autorizado; almacenamiento no habilitado
- [R] La API del repositorio informa cero artefactos y una caché activa de 50,544,727 bytes. Las APIs de facturación devuelven 403, por lo que no se puede confirmar el uso total de almacenamiento ni una protección contra cargos; artefactos y caché permanecen desactivados.
- [C] El push del commit `a52eb6e` inició un solo build local-only: [run 52171004216](https://github.com/Anippon/anime-watch-planner/actions/runs/52171004216), en curso al consultarlo. No publica un artefacto ni cambia servicios.

## 27-12-2026 — Reparación del parser de huella SHA-256 PR24
- [C] El parser ahora tolera mayúsculas y espacios en el label SHA-256, y normaliza solo 32 bytes hexadecimales contiguos, colonados o separados por espacios. Rechaza label desconocido, huella malformada, duplicados, más de un firmante o un firmante distinto de #1; al fallar conserva la salida pública de `apksigner`.
- [Tests] `bash -n` y pruebas sintéticas positivas/negativas pasan sin Gradle; incluyen label con espacios, duplicados, varios firmantes, número inesperado y label no reconocido. YAML parseado y job sin Gradle comprobado.
- [C] Añadido diagnóstico push limitado a `replit/update-infrastructure`: Build Tools 37.0.0, `aapt2` crea APK mínimo, `apksigner` lo firma con clave temporal y el helper verifica el resultado. `contents:read`; sin secretos, artifacts, Gradle ni release.
- [R] El entorno local no tiene Android SDK ni `apksigner`. La salida real de Build Tools 37 queda pendiente del run ligero; no se inicia una tercera compilación completa.

## 27-12-2026 — Formato V3.0 de apksigner en el parser PR24
- [R] El log del run 52176144896 (job 161342516247), leído por el usuario con ChatGPT, mostró `apksigner` exit 0, un firmante y la etiqueta `V3.0 Signer: certificate SHA-256 digest:`; el parser solo admitía `Signer #1`.
- [C] Se aceptan el formato versionado (exige exactamente un `Number of signers: 1`) y el legacy `#1`. Se rechazan huellas en conflicto, vacías o malformadas, formatos mezclados y la huella de clave pública como sustituto.
- [Tests] `bash -n` y todas las regresiones sintéticas pasan sin Gradle. El fixture usa la línea de certificado exacta reportada; la huella de clave pública es sintética.
- [R] La validación real queda a cargo del diagnóstico ligero que activa este push; no hay tercera compilación completa.
- [Tests] Diagnóstico real aprobado en el commit `9299dad`: [run 52177438059](https://github.com/Anippon/anime-watch-planner/actions/runs/52177438059), job 161346721108, con todos los pasos en `success` (incluido APK mínimo firmado con clave temporal y verificado por el helper con Build Tools 37). Esto sustituye la validación pendiente anterior. Los logs no se pudieron leer (HTTP 403), así que la evidencia es la conclusión de los pasos. 0 artefactos; no se compiló Gradle.

## 27-12-2026 — APK debug PR24 con límite y retención corta
- [C] El usuario confirmó el panel de Actions con facturación en $0 y almacenamiento incluido disponible, y autorizó un solo APK debug por run. Se añadió subida del APK verificado únicamente cuando su tamaño es ≤200,000,000 bytes, con retención de 1 día y `actions/upload-artifact` fijada a `v7.0.2`. Si excede el límite se omite la subida.
- [C] El artefacto incluye solo `app-debug.apk`; permanece `contents:read`, sin secretos, caché, firma release ni publicación.
- [Tests] YAML parseado; `bash -n`, regresiones del verificador y `git diff --check` pasan. Se probó el límite exacto de 200,000,000 bytes y el rechazo a 200,000,001 bytes.
- [Tests] El único run completo activado fue [52180385600](https://github.com/Anippon/anime-watch-planner/actions/runs/52180385600) sobre el commit `1b8d2cd`; terminó `success`, incluida la compilación y verificación del APK.
- [C] La validación de tamaño terminó y la subida quedó omitida; conforme a la condición del workflow, el APK superó 200,000,000 bytes. El run no produjo artefactos y no hay APK descargable. El tamaño exacto no está disponible en la salida consultable.
- [C] La tercera compilación fue la única iniciada. No se modificaron permisos ni presupuesto; no hubo caché, release ni publicación.

## 27-12-2026 — PR24 ARM64-only local-only APK para Galaxy S23
- [R] El APK universal del run 52180385600 midió 370,277,771 bytes y superó el límite de subida de 200 MB. El usuario autorizó un único build ARM64 con máximo de 400,000,000 bytes y retención de un día, según su panel de almacenamiento incluido.
- [C] Solo cambia el script local-only: pasa `-PreactNativeArchitectures=arm64-v8a`, confirma que React Native y Hermes instalados reconocen la propiedad, inspecciona `lib/` en el APK y falla si hay otras ABI o no hay bibliotecas ARM64. La comprobación original de paquete, firma y SHA-256 sigue activa; no se toca configuración Android de producción.
- [C] La acción sube solo el APK verificado bajo 400,000,000 bytes, con retención de un día. Permisos continúan `contents:read`; sin caché, secretos, release ni publicación.
- [Tests] YAML, sintaxis shell, regresiones de paquete/firma y casos positivos/negativos de ABI pasan. Se comprobó la frontera de tamaño en 400,000,000/400,000,001 bytes.
- [R] El siguiente push al branch PR24 activa exactamente un build completo local-only; se anotará su run y artefacto al terminar.

### 2026-12-27 — APK independiente con conexión Lovable (ChatGPT)
- [C] Cuatro variables públicas configuradas en GitHub Actions sin cambiar secretos ni permisos. El workflow PR24 utiliza un modo conectado explícito; el script local sigue aislado por defecto.
- [P] Sintaxis Bash, mapeo YAML, rechazo de variables ausentes/HTTP y verificación de valores distintos en un APK sintético. El workflow conserva la comprobación de certificado previo, paquete, ABI y tamaño, y rechaza el APK conectado si faltan valores en su bundle.
- [Pend] Compilación CI de esta revisión, acceso real con Google, sincronización y servicios existentes en Android. Sin publicación, migración ni cambio de firma.


### 2026-12-27 — Restauración por cuenta antes del siguiente APK (#26)
- [C] Rama de trabajo independiente sobre PR24: el login Lovable existente valida el identificador opaco de cuenta para el mismo Worker privado; vinculación IA e historial por adaptación guardados en el almacenamiento durable existente, sin guardar código maestro ni claves de proveedores en la nube del usuario. Invitado conserva almacenamiento local.
- [C] Reintento de persistencia mediante comprobante autenticado, idempotente, sin repetir inferencias; aislamiento por propietario y adaptación; borrado impide reaparición de comprobantes anteriores.
- [C] Preferencias de traducción sincronizadas en user_states.data; estructura y reconciliación de selección de arte preparadas para integrar la rama UI. Las valoraciones y recordatorios reconcilian cambios por clave. Clientes antiguos que omiten personalPreferences conservan ese campo en la API de estado.
- [P] 39 pruebas Node pasan (32 antiguas, 7 nuevas): identidad, cambio de token, aislamiento, historial, paginación, borrado, recuperación idempotente, preferencias y precios previos; TypeScript estricto en módulos puros y sintaxis TS/TSX de 14 archivos. Sin llamadas a modelos reales. Falta typecheck integral Expo/web.
- [Pend] Integrar UI cuando esté publicada en Git, recuperar preferencias de arte en el hook real; comprobar identidad con sesión real, backend y Worker (LOVABLE_IDENTITY_URL debe apuntar exclusivamente al endpoint HTTPS /api/public/agent-identity de este proyecto); el estado histórico que nunca se sincronizó no puede reconstruirse. Probar reinstalación/dispositivo y guest, sin iniciar otro APK mientras no se complete la integración. No se publica, mezcla main, cambia firma, permisos, secretos ni proveedor. El almacenamiento y consultas del Worker deben mantenerse dentro de la cuota gratuita existente; no se ha verificado el consumo real.

- [C] URL pública del backend de identidad configurada en wrangler.toml, conservando keep_vars; sin cambios de secretos o despliegue. La API de estado rechaza guardados con ID de cuenta esperado distinto al autenticado y evita que una inicialización concurrente sobrescriba datos previamente guardados. Preferencias de traducción anteriores se migran solo si el indicador local confirma el mismo perfil. No se reconstruye información desinstalada.
- [P] 47/47 pruebas Node (39 servidor/preferencias y 8 protocolo Expo); aún falta prueba de extremo a extremo con servicios reales y sincronización del hook de arte.


### 2026-12-27 — Integración cuenta, portadas y APK conectado independiente
- [C] Rama build/account-ui-20261227 parte del último commit de PR27. La rama remota UI de Replit sigue en 4442462: sus cambios nuevos se rescataron directamente del workspace (no se solicitó otro trabajo de Power). Contador compacto, título romaji/inglés, galería y rotación por obra, fichas y tarjetas, botones de enlace y metadatos. 13 PNG derivados de los SVG originales de Replit, con atribución. Cinco binarios de logos (Disney+, HIDIVE, Prime Video, Universal+, AnimeThemes) no transferibles por conector; se conservan etiquetas sin marcas inventadas. No se altera evidencia territorial ni se afirma disponibilidad por enlaces manuales.
- [C] Favorita y rotación se guardan en personalPreferences por ID verificado y propietario, con alias AniList/MAL y aislamiento de conflictos. Caché de imágenes públicas separada de decisiones de usuario. Restauración de favorita incluso con galería vacía, sin usar temporada equivocada. El modo invitado conserva su estado local. Compatible con backend antiguo: mantiene las preferencias pendientes localmente sin presentarlas como sincronizadas; revisión optimista cuando el backend anuncia soporte. La web reconcilia cambios por cuenta antes de escribir.
- [P] 51/51 pruebas Node (incluidas 4 nuevas de restauración de portadas e identidad); 47 archivos TS/TSX sin diagnóstico de sintaxis, TypeScript estricto en módulos puros, 13 PNG válidos, YAML/Bash válidos. Preflight Expo nativo/web antes de Gradle en el único workflow de la nueva rama. No se llamó a modelos de IA reales.
- [R] Únicamente compilación conectada ARM64 con la misma firma de diagnóstico, variables públicas ya configuradas y artefacto de un día; no se toca main ni PR24. Los dos servicios de cuenta (backend Lovable y Worker privado) aún no se desplegaron: son necesarios para la vinculación IA y restauración de preferencias en otro dispositivo. Se requiere prueba real Android y autorización separada para desplegarlos; no se publicará la aplicación ni se generará firma nueva.

### 2026-12-28 — OTA: configuración y publicación firmada preparadas (Lovable)
- [C] `scripts/build-android-debug-local-only.sh` ya transmite `AWP_OTA_URL`, `AWP_OTA_CERTIFICATE`, `AWP_VERSION_CODE` y `AWP_VERSION_NAME` al entorno limpio y los valida (HTTPS, certificado público PEM en ruta absoluta, nunca una clave privada). Con OTA activo comprueba en el APK la URL y la huella `assets/fingerprint`, y la anota en el resumen como versión de ejecución para publicar.
- [C] `expo/app.config.js` rechaza un archivo con clave privada. `scripts/ota-publish.mjs` genera el manifiesto del protocolo expo-updates v1 y lo firma con RSA-SHA256, rechazando una clave que no sea la del certificado. `ota/worker.mjs` (Workers Free, archivos estáticos) solo entrega manifiestos firmados de la versión pedida.
- [P] `node --test ota/ota.test.mjs` 3/3 con claves de un solo uso; `app.config.js` probado con y sin variables. La validación nueva del script de compilación solo tiene comprobación de sintaxis: en este entorno no hay Java ni SDK de Android.
- [Pend] Nada desplegado ni probado en real. No hay acceso a Cloudflare desde Lovable ni existe un Worker de OTA (el de `agent/` es de IA). Falta: generar certificado y clave (`npx expo-updates codesigning:generate`, clave solo como secreto `AWP_OTA_PRIVATE_KEY` del entorno `release` en GitHub), desplegar `ota/` con wrangler, añadir las variables al workflow, compilar e instalar una vez el APK base con la misma firma y publicar una actualización para su huella. El package y la firma no se tocaron.
- [Pend] La vista previa de Lovable reportó errores de tipos al cerrar esta intervención; no se revisaron por falta de créditos.

### 2026-12-28 — Revisión estática posterior a Lovable
- Correcciones candidatas de TypeScript estricto en preferencias, reconciliación y API de estado; requieren typecheck y pruebas antes de fusionar. OTA sigue sin desplegar.

- Usuario autoriza desarrollo directo en main; no publicar APK sin validación. Correcciones incorporadas, pruebas pendientes.

### 2026-12-28 — Validación de main y preparación APK OTA
- [P] GitHub Actions 52227272078: OTA unit tests, bash syntax, TypeScript web y Vitest aprobados en 5bafbc7. No equivale a validación Android.
- [C] ed36654: compilación manual desde main con URL y certificado público OTA obligatorios; requiere configurar variables y verificar firma Android.
- [Pend] Cloudflare, certificado definitivo, publicación firmada, prueba OTA real y regresiones visuales.

- [C] Calendario y ficha Android: seleccionar emisión futura confirmada más próxima, mostrar horario por confirmar si falta. Validación Android pendiente.

- **Regla visual obligatoria del usuario (2026-12-28):** [Diseño aprobado](docs/diseno-aprobado.md). Solo logos oficiales verificados en toda la app; prohibidos sustitutos y rediseños improvisados. Validación visual pendiente.


### 2026-12-28 — Corrección de botones y logos oficiales
- [C] Android y web: botones de plataforma anchos con forma cápsula, degradado por marca, logo oficial sin recolorear dentro de un contenedor compacto y enlace externo.
- [C] Eliminados los reemplazos con iniciales/abreviaturas de logos que no están disponibles como recurso oficial; esos servicios quedan como enlaces de texto.
- [R] Publicado directamente en `main` para que Lovable use la misma fuente visual.


### 2026-12-28 — OTA desplegada; activación en la app pendiente
- [C] Worker `awp-ota` publicado en Cloudflare desde `main`; GitHub Actions run [52285395469](https://github.com/Anippon/anime-watch-planner/actions/runs/52285395469) terminó correctamente. Variables OTA y secretos de despliegue configurados; `ota/public` preparado sin bundle.
- [C] No se generó APK base. La instalación existente se compiló con OTA desactivada, por lo que no puede recibir actualizaciones remotas. El endpoint no tiene un manifiesto firmado publicado todavía.
- [Pend] Para aplicar cambios OTA a una instalación se necesita primero una compilación nativa con `AWP_OTA_URL` y `AWP_OTA_CERTIFICATE_PEM`, instalada con su certificado de firma original. Después, publicar desde el workflow usando el fingerprint exacto de esa compilación. No ejecutar la publicación con un runtime supuesto.
- [R] Esta entrada actualiza el estado de las notas OTA anteriores: el servidor sí está desplegado; la activación OTA en la app y el primer bundle siguen pendientes.


### 2026-12-28 — OTA habilitada para la próxima APK de Lovable
- [C] `expo/app.config.js` deja OTA encendida por defecto con la URL del Worker y el certificado público guardado en `expo/ota-codesign-cert.pem`; `scripts/build-android-debug-local-only.sh` transmite la misma configuración y verifica el fingerprint del APK.
- [C] El certificado es público y está destinado a incluirse en la app; la clave privada permanece solo como secreto en GitHub.
- [R] La siguiente compilación Android descargada desde Lovable llevará OTA habilitada. No se compiló ni se dejó APK base en esta intervención. El primer bundle requiere el fingerprint exacto que informe esa compilación.


### 2026-12-28 — OTA publicada y panel operativo
- [C] La compilación de main del run 52291064815 pasó verificación de APK, configuración Lovable, endpoint OTA y runtime fingerprint 810c975938b085064b5c71c25ae5039e1e99d77d; APK ARM64 firmado con el certificado existente.
- [C] El run 52307947451 publicó con éxito el bundle Expo firmado para ese runtime en el Worker awp-ota; publicación incluye 47 recursos.
- [C] expo/components/app/UpdatePanel.tsx separa “OTA · código y recursos” de “APK completa · cambios nativos”; el control OTA consulta, descarga y permite reiniciar para aplicar.
- [C] ota-publish.yml ahora valida el manifiesto firmado y la URL del bundle mediante una consulta real al Worker después del despliegue.
- [R] El dispositivo debe tener una compilación nativa OTA habilitada para recibir bundles. Una APK instalada antes de habilitar OTA no puede actualizarse mediante Expo OTA.


### 2026-12-28 — APK OTA 1.0.1 / compilación 2 (ChatGPT)
- [C][P] Se incrementó la versión Android de 1 a 2 (versión 1.0.1) en `expo/app.json` y se preparó una nueva APK desde `main`. El workflow verifica la versión real con aapt2 y bloquea la subida si el bundle no contiene el panel «Buscar e instalar OTA». El nombre del APK es único; se conserva la firma Android anterior y el identificador de paquete `app.animewatchplanner.rmzg3s` para actualizar sin desinstalar.
- [P] [Compilación 52310420878](https://github.com/Anippon/anime-watch-planner/actions/runs/52310420878) correcta, artefacto [18055139862](https://github.com/Anippon/anime-watch-planner/actions/runs/52310420878/artifacts/18055139862), APK `Mi-anime-OTA-v1.0.1-b2-52310420878.apk`, 59.319.781 bytes, SHA-256 `e9045b64c802911a3df94c9506383d2538a2cbbb8eed962c62622696bc9f67b3`. Retención de 7 días. Archivo extraído y su hash verificado antes de entregarlo al usuario.
- [C][P] La publicación OTA automática se activa al terminar correctamente el workflow Android de main; obtiene la huella nativa del APK y exporta el código del commit exacto. Verifica criptográficamente el manifiesto servido; conserva publicaciones de runtimes diferentes con firmas y hashes comprobados. Prueba simulada de conservación y rechazo de un recurso alterado superada.
- [P] [Publicación automática 52312992524](https://github.com/Anippon/anime-watch-planner/actions/runs/52312992524) correcta: runtime `810c975938b085064b5c71c25ae5039e1e99d77d` (igual al anterior), actualización `86dfa0f8-609a-4323-88af-cc1d7ac61798`; el Worker devolvió un manifiesto de ese runtime con firma RSA válida. La nueva APK contiene el panel sin necesitar una OTA inicial.
- [P] [Validación 52311117187](https://github.com/Anippon/anime-watch-planner/actions/runs/52311117187) correcta, incluidas las nuevas pruebas de configuración OTA, descarga firmada de APK, tipos Expo y web, y regresiones.
- [A] Captura del usuario en Android (28 dic, 11:39): compilación 2 instalada, pantalla Ajustes con el panel OTA visible y estado «OTA habilitada». [Pend] Confirmar el resultado de la búsqueda manual, descarga y reinicio OTA, y conservación de datos. El canal separado de APK completa todavía no tiene manifiesto publicado; no confundirlo con el canal OTA firmado. No es necesario generar otra APK para cambios JS/recursos compatibles.


### 2026-12-28 — Corrección visual de enlaces y prueba OTA en Android
- [C] Se conserva la referencia aprobada: botón compacto redondeado (14 dp) con degradado oscuro propio de la plataforma, logo Crunchyroll blanco en una pequeña placa naranja. El radio se aplica directamente al LinearGradient nativo y también a su contenedor; se unifica con web. Se mantienen los iconos de salida y los enlaces existentes.
- [C] Se revisaron los 13 vectores originales de Simple Icons y sus PNG monocromáticos; se aplica contraste y color de marca de forma explícita. Se incorporaron los cinco logos faltantes (Prime Video, Disney+, HIDIVE, Universal+ y AnimeThemes) con fuentes documentadas y originales en el repo. Prime Video y Universal+ usan arte de sus desarrolladores en App Store, no los favicons de 16 px. Los enlaces manuales no muestran marca de terceros. La revisión visual local de 18 recursos confirmó que no se usan símbolos inventados; Android aún debe comprobar el render final.
- [P] [Validación 52328943964](https://github.com/Anippon/anime-watch-planner/actions/runs/52328943964): 72 pruebas web aprobadas (4 pruebas de marcas y render) y tipos Expo Android/web correctos. Los 18 PNG locales tienen dimensiones 64×64 y las cinco fuentes nuevas se verificaron con sus SHA-256.
- [P] [OTA 52329299224](https://github.com/Anippon/anime-watch-planner/actions/runs/52329299224) publicada correctamente a las 12:47 de Chile: actualización `9bb75c24-ed5f-4be8-9635-34bb34b0592e`, runtime `810c975938b085064b5c71c25ae5039e1e99d77d`. Exportación incluyó los cinco nuevos PNG; Worker devolvió manifiesto con firma RSA comprobada. No se compiló otra APK ni se modificaron código nativo, dependencias o versión 1.0.1 (compilación 2).
- [P] Búsqueda y aplicación OTA confirmadas en la compilación 3; [Pend] esquinas del degradado y colores de cada marca en el teléfono.


### 2026-12-28 — Corrección del rechazo de firma OTA en Android (compilación 2)
- Evidencia del dispositivo: Expo rechazó el manifiesto porque el certificado X509 carecía de Digital Signature y Code Signing. Se confirmó el defecto dentro del APK real, no solamente en configuración fuente.
- Reemitido el certificado público con la misma clave RSA, CA:FALSE, KU digitalSignature, EKU codeSigning. SHA-256 6c407dae41b025c42e92415250dc0410a8034595eb442bd72a2cf325cb7794c9. La variable PEM antigua ya no dirige los flujos de CI; la fuente única es el certificado público versionado. Clave privada permanece en secretos; la firma Android y el ID de aplicación se conservan.
- Gates: rechazo de certificados inválidos antes de firmar/compilar, comprobación equivalente a Android en Java, verificación del certificado dentro del AndroidManifest compilado, comprobación de firma y hash de todos los recursos servidos por el Worker. Ajustes mostrará origen del código OTA/embebido e identificador activo.
- Versión 1.0.2, compilación 3: reconstrucción nativa mínima obligatoria para reemplazar la confianza local, conservando las correcciones visuales de botones y logos. Pendiente resultado del pipeline y comprobación final en el teléfono. Canal APK completa separado aún no configurado.

**Resultado:** compilación 3 validada y descargada, Actions 52339348632; SHA256 del APK 968b9b31df84ee701a7862fc9b3b8de620a8284a636aae52c96a43fc30e34d5c, firma Android idéntica a compilación 2. Runtime 536594cb2874020939a9e7a93b5a090128bf6c3f. Publicación Worker 52341936001 desplegó OTA 2ffdbe76-019f-4254-9aaa-bab84c15f5c6; la comprobación inmediata falló antes de que propagara. Consulta posterior: HTTP 200; firma contrastada con certificado extraído de APK real y 49/49 recursos verificados por hash SHA-256. Añadida espera acotada de propagación, exigencia de ID exacto y verificador independiente de servidor sin recompilación. Prueba real de aplicación/reinicio confirmada en la sección siguiente.

### 2026-12-28 — OTA comprobada de extremo a extremo en teléfono real
- [P] 14:30 (Chile): compilación 3, código incluido en APK `c534ae15`. La búsqueda manual descargó y verificó la actualización; el diálogo ofreció reiniciar.
- [P] 14:31 (Chile): después del reinicio, Ajustes muestra «Código activo: OTA aplicada · 2ffdbe76», coincidente con la actualización publicada `2ffdbe76-019f-4254-9aaa-bab84c15f5c6`. Segunda consulta informa que no hay una OTA más reciente. Compilación Android permanece en 3 (1.0.2).
- [P] [Verificador independiente de servidor](https://github.com/Anippon/anime-watch-planner/actions/runs/52342558598): firma válida y 49/49 recursos verificados. Queda cerrada la incidencia de firma, descarga, aplicación y consulta OTA; no se requiere otra APK para cambios compatibles de código y recursos.
- [Pend] Confirmar visualmente los botones y logos en las fichas y la conservación de los datos de usuario (las capturas sólo comprueban OTA). Configurar por separado el canal APK completa para cambios nativos. No se ha ejecutado una nueva compilación ni publicado otra OTA por este registro.

### 2026-12-28 — Historial de cambios OTA
- [C] Ajustes incorpora historial desplegable de versiones publicadas y notas de la actualización disponible antes de descargar (desde esta versión del cliente). El manifiesto firmado transporta las notas. Se conserva el historial en `expo/ota-history.json`; añadir una entrada por publicación. No equivale a un registro de instalaciones individuales.
- [C] Publicación por cambio de historial en main para runtime comprobado de compilación 3 `536594cb2874020939a9e7a93b5a090128bf6c3f`, con comprobación de tipos previa. No se cambia APK ni dependencias. [Pend] Resultado Actions y comprobación en teléfono.


### 2026-12-28 — Peso OTA y seis niveles futuros
- [C] El manifiesto firmado incluye la suma exacta en bytes del bundle y recursos OTA; antes de descargar, Ajustes muestra MB, bytes, cantidad de archivos y resumen de cambios.
- [C] Ajustes ofrece «Futuras actualizaciones» con seis niveles alineados a las fases 1–6 del roadmap y sus pendientes registrados. Es una vista informativa; no anuncia fechas ni compromisos de entrega.
- [R] Cambios registrados en main. Pendiente pipeline de publicación y verificación en el servidor; sin cambios nativos ni APK nueva.


### 2026-12-28 — Revisión de PR #16 y avance de Fase 1
- [R] Revisado PR #16: abierto, obsoleto (179 commits detrás de main), con conflictos y cambios mezclados de fases 1–3. No se integró como bloque. Los cambios de Fase 1 que seguían siendo válidos se recuperaron selectivamente en main; los de otras fases quedan para su fase correspondiente.
- [C][P] Portadas de temporada: web y Expo ahora exigen identidad exacta y no heredan la portada principal para temporadas posteriores sin ID coincidente. Pruebas de regresión, validación OTA/web 52372857188 correcta.
- [C][P] Reparación de temporadas: las series continuas ya no reciben filtro de año de estreno al buscar; se añadieron pruebas de contrato. Validación OTA/web 52373116442 correcta.
- [R][P] OTA 2026.12.28.5 publicada en runtime 536594cb2874020939a9e7a93b5a090128bf6c3f; manifiesto firmado verificado en vivo, 49/49 archivos y 8.729.034 bytes confirmados. Publicación 52374035067.
- [R] Automatización virtual PR #29: Playwright sobre UI Expo real y 71 pruebas pasaron; el typecheck falla por errores en preferencias/sincronización de la base apilada PR #28. Los trabajos Android y release-gate quedaron omitidos. No se considera todavía prueba Android ni barrera de APK válida; PR #29 sigue draft y apilado sobre PR #28/#27.
- [Pend] Para cerrar Fase 1 falta verificación funcional en teléfono Android ARM64 físico: reparación por títulos alternativos, portada de otra fuente y selección de obras ambiguas; WorkManager; respaldo/restauración; reconexión y solo Wi-Fi; rendimiento; continuidad de firma, paquete e instalación/actualización conservando datos. No ejecutar emuladores ni Maestro por decisión del usuario.


### 2026-12-28 — Resalte visual para episodios pendientes
- [C][P] El resumen de «Pendientes» en Calendario muestra una miniatura vertical de la obra a la izquierda del título, usando solo portada verificada por IDs exactos de obra/temporada; el bloque sigue apareciendo únicamente si hay episodios pendientes.
- [C][P] Encabezado «Pendientes» con color de énfasis, indicador y distintivo con la cantidad sin ver. Validación OTA/web `52378851576` correcta.
- [R][P] OTA 2026.12.28.7 publicada; runtime `536594cb2874020939a9e7a93b5a090128bf6c3f`, manifiesto firmado verificado en vivo, 49/49 archivos y 8.731.403 bytes confirmados. Publicación `52378851239` correcta.
- [Pend] Falta revisar visualmente la sección en Android después de instalar la OTA.


### 2026-12-28 — QA automática Android y web en main
- [P] PR #33 integrado en main (merge `2825812ac6f6dd3c2cbc03b8807c095601f26513`). CI ejecutó suites de protocolo/fixture, web/Expo, typechecks y export real Expo Web; Playwright verificó acciones, calendario y sesión invitada.
- [P] Android 15/KVM construyó e instaló un APK temporal x86_64; Maestro recorrió las seis secciones y verificó la sesión invitada después de reiniciar. Evidencia run `52387073162`, artefactos con retención de tres días. No es APK de distribución ni prueba de ARM/firma/OTA.
- [Pend] En dispositivo real: reparación por títulos alternativos, portada de otra fuente y selección de obras ambiguas; WorkManager; respaldo/restauración; red y solo Wi-Fi; rendimiento; continuidad de firma/paquete e instalación OTA sobre la versión vigente.

### 2026-12-28 — Tamaño OTA dentro del diálogo previo
- [P] Captura Android detectó que Expo exponía el resumen de cambios pero no el campo numérico del tamaño en el objeto de actualización. El tamaño ahora se inserta en el texto firmado de notas, que la app sí muestra en el diálogo previo.
- [P] Publicación `3b54f7c0-1176-4ba7-8c06-f3674682608f`, runtime `536594cb2874020939a9e7a93b5a090128bf6c3f`: firma válida, 49/49 archivos verificados y tamaño contrastado de 8.728.666 bytes. Validación `52369409779` correcta.
- [Pend] Confirmación visual del tamaño en Android tras buscar esta nueva OTA.


### 2026-12-28 — APK separadas para teléfono y emulador
- [C][P] PR #34 integrado en main (bdb1943b687049e7dcbd64ef8aef947603462137). El build produce artefactos independientes ARM64 para teléfono y x86_64 para emulador desde el mismo commit, mismo package ID, versión, certificado de firma y runtime OTA. El artefacto ARM64 sigue siendo el único que consume la publicación OTA.
- [P] Build 52398987919: ARM64 59.348.193 bytes, SHA-256 37b48bd6e569039b9b69b22d56f33dba0d6e34dcffc667a0d713c6a1719910e9; x86_64 62.332.758 bytes, SHA-256 14a57261004469d64903985da8ee37c52d09ced480fe50822f38513d847ec940. Ambos verificados bajo runtime 536594cb2874020939a9e7a93b5a090128bf6c3f. Artefactos retenidos hasta 04-01-2027.
- [P] Maestro instaló y recorrió el APK x86_64 exacto en Android 15, incluidas seis secciones y persistencia tras reinicio; run 52398987919 terminó correctamente.
- [R] El disparador actual del build volvió a publicar una OTA sin cambios Expo en el mismo runtime (52402530415; 49 recursos, 8.731.403 bytes). No introduce cambios visibles; evitar que builds de infraestructura generen OTAs idénticas en futuras ejecuciones.

### 2026-12-28 — Política de pruebas OTA proporcional al riesgo
- [C] Workflow de publicación clasifica el diff acumulado desde el SHA de origen del último manifiesto OTA firmado (por runtime). Notas/documentación: nivel 0; visual: 1; pantallas/lógica móvil acotada: 2; cuenta, sincronización, IA, OTA, nativo, dependencias, infraestructura, rutas desconocidas o baseline no verificable: 3. Primera OTA con esta política requiere validación completa.
- [C] Perfiles QA visual/móvil/completo: Playwright y suites pertinentes para web/lógica; el nivel Android virtual y Maestro se retiró por decisión del usuario el 29 dic. No reintroducirlo. Los controles de APK, firma y OTA siguen activos; validación visual nativa solo en teléfono ARM64 físico.
- [C] Se registra el SHA de origen en el manifiesto firmado; guardia contra publicación obsoleta o cambio de baseline. Notas OTA solas no duplican el workflow de validación independiente. Evidencia de CI disponible para revisión IA solo cuando haga falta, sin llamadas automáticas a modelos.
- [P local] 7/7 tests del clasificador (incluye rango Git acumulado, firmas inválidas, degradación conservadora y cambios críticos). YAML y Bash analizados localmente. [Pend] Confirmar perfiles y barrera con Actions en ejecuciones reales; medir ahorro; no se ha publicado una OTA ni compilado APK en este bloque. No cambia estimaciones de fases.
- Detalles: `docs/qa-ota-riesgo.md`. Siguiente: comparar minutos de varios runs y ampliar la cobertura Android/OTA real sin usar cuentas personales.


## Android — corrección de botones de streaming (29-12-2026)
- [C] La selección Multi dejó de estar limitada a Crunchyroll, Netflix y Disney+: construye los botones a partir de los proveedores enlazados en la ficha AniList y la plataforma seleccionada, sin duplicar nombres canónicos.
- [C] Se incorporó YouTube como proveedor reconocible para los enlaces detectados.
- [C] La regla territorial Android reconoce únicamente Crunchyroll, Netflix, Prime Video, Disney+ y HBO Max como plataformas oficiales LATAM; HIDIVE ya no cuenta como licencia oficial para ocultar la alternativa.
- [C] El texto de ayuda del enlace alternativo se ajustó a la lista definitiva de cinco servicios y el botón deja de etiquetarse como «One Piece».
- [C] Se ajustó el wordmark vectorial nativo de Prime Video.
- Commit: c65e6c9238eb01302348d4bf89539c2aef46a1ec (main).
- [Pend] QA: ejecutar typecheck Expo, pruebas de streaming y build/instalación Android. No declarar OTA ni APK publicado hasta verificar la canalización de distribución.


## Android — plataformas de streaming adicionales (29-12-2026)
- [C] Se incluyen todos los proveedores de streaming que la fuente de datos asocia al anime, sin limitarse a los servicios más conocidos.
- [C] Los proveedores desconocidos conservan su nombre y reciben un distintivo de inicial con paleta legible.
- [C] Se enlaza cada botón con la URL del proveedor correspondiente y se excluyen enlaces genéricos de fuentes informativas.
- [Pend] Typecheck, pruebas automatizadas, compilación Android y verificación visual/OTA pendientes.


## Android — estilo genérico para servicios de streaming poco conocidos
- [C] Los proveedores sin logotipo registrado mantienen el mismo botón redondeado, degradado oscuro, borde de acento y tipografía de los servicios conocidos.
- [C] Se reemplazó la inicial sobre una baldosa blanca por un icono neutro de reproducción/televisión dentro de la identidad cromática calculada del proveedor.
- [Pend] Ejecutar typecheck, pruebas y build Android antes de publicar OTA.


## Solicitud de compilación Android — 29-12-2026
- Se activa el workflow existente `APK Android con OTA` mediante un cambio inocuo en su propio archivo de workflow para compilar el estado actual de `main` y ejecutar sus controles, sin cambiar los pasos de seguridad ni publicar un APK sin verificación.
- La publicación OTA queda condicionada a que la compilación verificada finalice correctamente y a que estén configurados los secretos/variables de publicación.

## Criterio transversal — procesamiento local en Android (29-12-2026)
- [Plan para las seis fases] Priorizar que cada operación que pueda resolverse de forma correcta y segura con datos ya disponibles en el dispositivo se ejecute localmente, aprovechando el procesador, almacenamiento y conexión del teléfono para reducir consumo de Lovable Cloud.
- [Candidatos] Cálculos y reglas de calendario, filtros, búsquedas sobre catálogos sincronizados, normalización/preparación de datos, caché persistente y trabajo offline que no requiera coordinación global.
- [Backend] Mantener en servicios centrales lo que sí requiere identidad verificable, sincronización entre dispositivos, respaldo de cuenta, secretos, datos compartidos o tareas que deban ejecutarse aunque la app esté cerrada.
- [Criterios de implementación] Aplicar por fase al tocar cada capacidad; evitar duplicar reglas entre web y Android, conservar una única fuente de verdad para datos de cuenta, y diseñar fallbacks para memoria, batería, almacenamiento y conectividad variables. Gama alta del dispositivo del usuario permite priorizar esta estrategia, pero la app debe seguir funcionando en equipos modestos.
- [Objetivo operativo] Reducir Compute y lecturas/escrituras Cloud cuando sea viable sin degradar sincronización, seguridad, consistencia ni experiencia. Medir el consumo real tras cada bloque antes de decidir migraciones de infraestructura o costos adicionales.

### 2026-12-30 — Revisión de cierre de Fase 1
- [P] El flujo GitHub Actions `52631013867` finalizó correctamente en el commit `3e7ec5361e21d837d2b0adadca3e14f59b0a0821`: pruebas de restauración de cuenta, arte y protocolo móvil; verificaciones locales del APK ARM64; certificado/configuración OTA; build autónomo conectado y controles de versión/UI OTA. Se confirmó que el workflow omite explícitamente pruebas virtuales.
- [Pend] Estos resultados comprueban código, empaquetado y compilación; no demuestran la experiencia en el teléfono. El cierre funcional requiere el dispositivo Android ARM64 físico para ejecutar la lista del bloque Fase 1. No se reactiva ni programa Android 15, AVD, KVM ni Maestro.
- [Pend] Sin cambios de código en esta revisión: los puntos abiertos restantes son verificaciones del dispositivo y continuidad de distribución, no tareas de computación adicionales.

### 2026-12-30 — Comprobación local del teléfono y OTA de Fase 1
- [C] Ajustes incorpora en Android el botón «Comprobar este teléfono». Ejecuta lecturas locales: estructura del calendario/respaldo en memoria (sin restaurar ni escribir), `PRAGMA quick_check` de SQLite, espacio libre, tamaño/conteo de caché de imágenes, conectividad, preferencia Wi‑Fi, módulo/último estado de tarea en segundo plano y estado de sincronización que informa la app. No fuerza red, descarga imágenes, repara ni modifica el calendario.
- [Límite explícito] La comprobación de imágenes solo lee métricas de caché; no abre todas las imágenes. El estado de WorkManager no fuerza una ejecución. La prueba de respaldo valida formato en memoria, no una restauración destructiva. Se mantienen estos resultados diferenciados como «Sin dato» o «No disponible» cuando Android no puede confirmarlos.
- [P] OTA de commit `c56ffdaa7de2d43b3d1b73f78de74015d7b01d39` publicada y verificada en vivo por Actions `52645957524`: manifiesto firmado `02d7d10b-e141-4206-a48a-70f4acfc8aa3`, runtime `536594cb2874020939a9e7a93b5a090128bf6c3f`, 49/49 recursos y 8.752.586 bytes. Regresiones Android, tipos y protocolo OTA pasaron.
- [R] El build de APK Actions `52645957455` se canceló al confirmar el usuario que solo se deben compilar APK cuando un cambio no pueda publicarse por OTA. No se generó ni distribuyó una APK para este cambio.
- [Pend] En el teléfono, abrir Ajustes → Diagnóstico → «Comprobar este teléfono» y revisar sus resultados. Las comprobaciones reales de ejecución en segundo plano y de instalación/actualización conservando datos requieren el dispositivo físico; no se deben ejecutar emuladores ni Maestro.
- [C] Para respetar la distribución OTA, el workflow de APK queda exclusivamente bajo `workflow_dispatch`; una edición compatible ya no inicia compilación de APK. La vía de OTA permanece automática y se verificó en Actions `52647071878`: manifiesto firmado `d4e60f92-2f4a-462a-bbcb-8eed03be6d01`, runtime `536594cb2874020939a9e7a93b5a090128bf6c3f`, 49 recursos y 8.752.767 bytes.
- [C] Se eliminó `.github/workflows/android-emulator-smoke.yml`, que todavía ofrecía manualmente Android 15/KVM/Maestro; no queda disponible como workflow de CI.

### 2026-12-30 — Reemplazo desde toda la banca y notas OTA actuales
- [C] `src/lib/replacement.ts` y `expo/lib/replacement.ts` ya no filtran candidatas por tipo de serie, estreno, emisión, retraso o episodio visto. Cualquier serie con estado `banca` puede reemplazar el cupo; los días y bloque de la serie retirada se conservan. El orden usa la nota cuando se selecciona ese criterio y hay puntuaciones, con hype/popularidad como respaldo.
- [P][R] OTA 2026.12.30.1 publicada en Actions `52661487009`: validaciones de regresión y tipos, manifiesto firmado y runtime verificado; 49 recursos, 8.752.889 bytes. El historial que genera el diálogo previo de OTA ahora anuncia el cambio de banca en vez de repetir las notas del 29 dic.
- [Pend] Observar el flujo en el teléfono real cuando ocurra otro descarte; no usar emulador.

### 2026-12-30 — Verificaciones profundas automáticas del teléfono
- [C] «Comprobar este teléfono» compara el recorrido serialize/parse del respaldo en memoria para IDs, estado/días, progreso, notas y ajustes; no restaura ni escribe datos.
- [C] Comprueba disponibilidad del scheduler Android, si la tarea está registrada y el último resultado guardado; no fuerza ejecución ni reprograma.
- [C] Añade al mismo informe la revisión profunda local existente: integridad SQLite, catálogo descargado, cabeceras de portadas y duplicados. Se puede cancelar; no descarga ni modifica el calendario.
- [P][R] Regresiones de Android, typecheck Expo y protocolo de firma pasaron; OTA verificada en Actions 52663425714 (manifiesto firmado 86673f0f-1106-4d98-b98b-65254cd01b31, runtime Android 79478580694d44f678d795293957430bd2b366f3, 49 recursos, 8.757.748 bytes). Notas actualizadas a OTA 2026.12.30.2.
- [Pend] El dispositivo confirma sus resultados al abrir Ajustes → «Comprobar este teléfono» tras recibir la OTA. No usar Android 15 ni emuladores.


### 2026-12-30 — HIDIVE: descarte territorial y marca oficial
- [C] Los estrenos con HIDIVE y sin proveedor oficial LATAM identificado se guardan en «Descartadas»; el alta desde temporada y desde catálogo ya no los pasa a banca o calendario.
- [C] Al actualizar datos de una obra ya registrada, se corrige el estado si solo se confirma HIDIVE. El selector de reemplazo excluye esas obras.
- [C] El botón utiliza el recurso oficial de HIDIVE en presentación horizontal.
- [P] Código publicado y manifiesto firmado verificado por Actions `52670015340` (commit `1cf9b2dedd0ddb8103ce2f7820a264a60adb67da`, manifiesto `c63bac8b-2585-47b0-a784-fc708f45b7bd`, runtime Android `79478580694d44f678d795293957430bd2b366f3`, 49 recursos, 8.792.636 bytes). Regresiones, protocolo OTA y typecheck pasaron.
- [C] Historial de OTA actualizado a `2026.12.30.5` para mostrar el cambio; su publicación final corre con este commit.


### 2026-12-30 — Seguimiento del descarte HIDIVE
- [C] La programación diaria y «Pendientes» omiten una obra HIDIVE-only incluso si quedó una copia antigua planificada con otro ID. Al descartar se limpian los días; `place()` también devuelve la obra a «Descartadas» si solo se confirma HIDIVE.
- [C] El botón HIDIVE pasa a un wordmark horizontal legible. El botón alternativo conserva la calavera con sombrero y ahora muestra claramente los huesos cruzados.
- [P] OTA `2026.12.30.5` verificada por Actions `52672089612`: manifiesto firmado `c93e9ecf-a14b-46c2-b96d-9a5ee2401b93`, runtime Android `79478580694d44f678d795293957430bd2b366f3`, 49 recursos y 8.795.882 bytes. Regresiones, protocolo OTA y typecheck pasaron.
- [Pend] Confirmar en el teléfono tras recibir la OTA que Kyouran Reijou Nia Liston ya no aparece en «Pendientes» y que el botón pirata se distingue como calavera y huesos cruzados. No usar emuladores.


## 2026-12-30 — Reconciliación de cierre de Fase 2
- [C][P] Se reemplaza el 71 % heredado por estado por bloque: filtros y rankings; notas personales y por episodio; edición de días; «Ponerme al día»; reemplazos sin filtros indebidos; fichas y relaciones; canciones y valoraciones; galerías disponibles; notificaciones locales. La OTA 2026.12.30.7 y las suites/validaciones de Actions son la evidencia remota. Esto no certifica gestos ni permisos del teléfono.
- [C] Notificaciones: el plan local de episodios ya está en código (antes/en/después, silenciosas, no vistos y acción de marcar visto). Requiere comprobación en teléfono para entrega/permiso/deduplicación. Retrasos externos no se conocen automáticamente si la app no sincroniza o una fuente no los publica.
- [B] Fuente regional verificable por obra/país, retratos por temporada y arte histórico con autoría/episodio siguen fuera de cierre de datos: no hay una fuente autorizada integrada que cubra esos campos. No inventar ni etiquetar como completo.
- [B] La verificación visual/interactiva final requiere el teléfono físico; queda excluida toda prueba de emulador por decisión del usuario. El widget nativo permanece fuera del alcance Expo actual.
- [C][P][R] El botón y la llamada «Enviar a GitHub» se eliminaron de Ajustes; el análisis sigue generando un informe JSON local compartible, que no se envía a ningún repositorio.
- [C] El catálogo permite filtrar por plataformas informadas por MAL/AniList entre los resultados cargados; rotula claramente que esos datos no confirman disponibilidad ni licencia para Chile.
- [P][R] OTA final de Fase 2 2026.12.30.7 publicada por Actions `52674867604`: manifiesto firmado `de2b06a8-3b6a-455b-b5ee-94f8c21b0d87`, runtime `79478580694d44f678d795293957430bd2b366f3`, 49 recursos y 8.796.550 bytes. Pruebas de regresión, protocolo OTA, typecheck y verificación en vivo de firma/hashes aprobados.


## Diagnóstico ampliado de Fase 2 — 2026-12-30
- [C] La comprobación local ahora revisa permisos y programación de recordatorios, cobertura de plataformas del catálogo y retratos de personajes por adaptación/temporada. Lee cachés existentes, no baja imágenes ni modifica calendario o ajustes.
- [C] Los retratos se comprueban contra IDs exactos y archivos presentes. Falta de caché o falta de ID se informa como «sin dato», no como daño. Los archivos locales inválidos sí quedan como incidencia revisable.
- [C][R] Las ilustraciones históricas por episodio quedan explícitamente sin dato verificable mientras no exista una fuente autorizada que permita confirmar obra, episodio, autoría y fecha.
- [C] La comprobación de recordatorios compara permisos y registros programados. Android no ofrece a la app confirmación de que un aviso se haya mostrado al usuario.
- [P][R] OTA acumulativa 2026.12.30.8 publicada por Actions `52677420538`: manifiesto firmado `61c3b8cd-21e6-463f-9956-140e1c3e039c`, runtime `79478580694d44f678d795293957430bd2b366f3`, 49 recursos y 8.809.207 bytes. Pasaron regresión Android, protocolo OTA, TypeScript, publicación y verificación en vivo de firma/hashes.


## Rankings «Lo mejor» y logos compactos — 2026-12-30
- [Código] Se habilita «Lo mejor» desde Calendario. La pantalla permite elegir temporada/año y alternar nota MAL, ranking personal y títulos por descubrir.
- [Código] Los rankings MAL y personal incluyen títulos guardados en Calendario, Banca y Descartadas; cada fila muestra su estado. En obras con varias partes, se usa el ID exacto de temporada y la nota personal de temporada cuando existe.
- [Código] Las filas muestran logos de streaming pequeños, sin etiquetas: solo se muestran servicios con marca identificada; el enlace alternativo se representa con el Jolly Roger. Se agrega actualización manual de notas MAL; el ranking personal reacciona a las notas guardadas.
- [P][R] OTA 2026.12.30.9 publicada por Actions `52740422391`: manifiesto firmado `d5ff065a-c38a-4471-bc76-2d4366762d1d`, runtime `79478580694d44f678d795293957430bd2b366f3`, 51 recursos y 8.887.206 bytes. Pasaron regresión Android, protocolo OTA, TypeScript, publicación y verificación en vivo de firma/hashes.


## Ranking descargable sin conexión — 2026-12-30
- [C] «Lo mejor» permite guardar en el teléfono el ranking MAL de la temporada o año seleccionado, incluyendo metadatos, notas, votos e información de portada/enlaces. La pantalla usa la copia persistente cuando no hay conexión o la consulta falla.
- [C] La descarga consulta páginas secuencialmente y anuncia el avance; conserva una copia previa si la API interrumpe la actualización y registra las páginas nuevas disponibles. La descarga no incluye los archivos de imagen de las portadas.
- [P][R] OTA 2026.12.30.10 publicada por Actions `52744042911`: manifiesto firmado `4101c4bc-4c87-460d-9b67-5fe5a68e1871`, runtime `79478580694d44f678d795293957430bd2b366f3`, 51 recursos y 8.894.383 bytes. Pasaron regresión Android, protocolo OTA, TypeScript, publicación Cloudflare y verificación en vivo de firma/hashes.


## Tarjetas de Banca — 2026-12-30
- [C] Las listas En banca, En calendario y Descartadas usan el formato visual de «Lo mejor»: portada, título, nota personal, datos MAL con votos disponibles, popularidad, logos compactos y metadatos de temporada/formato. Se preservan la navegación, las pestañas y el orden por hype.
- [P][R] OTA 2026.12.30.11 publicada por Actions `52745870517`: manifiesto firmado `e3e8d1b9-c459-4289-a99a-3ec0d88222bb`, runtime `79478580694d44f678d795293957430bd2b366f3`, 51 recursos y 8.896.825 bytes. Pasaron regresión Android, protocolo OTA, TypeScript, publicación Cloudflare y verificación en vivo de firma/hashes.


## Variantes copiables de idioma — 2026-12-30
- [C] Las tarjetas de personajes, seiyuus y equipo permiten copiar por separado el nombre romanizado (`name.full`), el nativo y las variantes alternativas que AniList entrega. Sin variantes inventadas.
- [C] Las fichas de episodios permiten copiar el título que entrega MAL/Jikan y el título japonés cuando está disponible. Los temas musicales permiten copiar por separado el título, el original japonés y el nombre del artista de fuente; los estudios quedan copiables desde datos de la ficha.
- [B parcial] La fuente no proporciona en todos los casos un rōmaji separado para artistas, estudios y episodios. Se conserva el texto de fuente y el original nativo, sin generar transliteraciones. La verificación de copia en Android queda pendiente del teléfono físico.
- [P][R] OTA 2026.12.30.12 publicada por Actions `52776090170`: manifiesto firmado `da66db52-e576-48b7-95a0-a1bb09b0cf1d`, runtime `79478580694d44f678d795293957430bd2b366f3`, 51 recursos y 8.900.746 bytes. Pasaron regresión Android, protocolo OTA, TypeScript, publicación Cloudflare y verificación en vivo de firma/hashes.


## Traducción local japonesa y española — 2026-12-30
- [C] Se alineó el envío con los modelos que Ajustes descarga: los textos japoneses pasan explícitamente de japonés a inglés y luego de inglés a español, sin solicitar descargas durante la traducción. Los textos ingleses pasan a español en un solo paso.
- [C] Ajustes explica el recorrido local japonés→inglés→español. El original se mantiene disponible y la atribución de Google permanece visible.
- [B] La operación real, calidad de ja→es, modo avión y persistencia después de reiniciar requieren el teléfono físico; no usar emulador.
- [P][R] OTA 2026.12.30.13 publicada por Actions `52776906284`: manifiesto firmado `205dfd5e-3ed7-43db-a183-8c28dc1006df`, runtime `79478580694d44f678d795293957430bd2b366f3`, 51 recursos y 8.901.967 bytes. Pasaron regresión Android, protocolo OTA, TypeScript, publicación Cloudflare y verificación en vivo de firma/hashes.


## Diagnóstico automático del traductor local — 2026-12-30
- [C] «Comprobar este teléfono» y el análisis profundo leen si ML Kit está incluido, los estados instalados de los modelos español/japonés, el conteo de traducciones de SQLite/respaldo, errores de guardado y el estado de la cola.
- [C] Si ambos modelos están instalados, ejecuta muestras fijas en inglés y japonés por ML Kit con `download:false`. No usa red, cuota ni textos personales y no guarda las traducciones; si falta un modelo, lo informa sin descargarlo.
- [Límite] La comprobación no reinicia la app, no confirma supervivencia real después de reiniciar, ni fuerza/reanuda/cancela la cola. Esas conductas se verifican con el teléfono en uso y quedan separadas del estado local que sí puede leer el diagnóstico.
- [P][R] OTA 2026.12.30.14 publicada por Actions `52825660641`: manifiesto firmado `0be7fbbb-146b-4cf3-9086-710c068b92f1`, runtime `79478580694d44f678d795293957430bd2b366f3`, 51 recursos y 8.908.043 bytes. Pasaron regresión Android, protocolo OTA, TypeScript, publicación Cloudflare y verificación en vivo de firma/hashes.


## Fase 4 — enlaces editables de canciones — 2026-12-30
- [C] La ficha permite editar y guardar enlaces HTTPS separados para la versión TV y Full de cada tema musical. Los cambios se guardan en la ficha local de la obra y aparecen en sus botones existentes.
- [C] Si un campo queda vacío, se mantiene el botón de búsqueda externa. Se rechazan direcciones que no sean HTTPS o que incluyan credenciales. No hay descarga ni reproductor de audio dentro de la app.
- [Pend] La cobertura de enlaces exactos oficiales y evidencia de disponibilidad territorial sigue dependiendo de fuentes verificables; la comprobación visual en teléfono real queda pendiente. No usar emulador.


## Fase 4 — fuentes de música y respaldo MAL — 2026-12-30
- [C] AnimeThemes conserva la consulta por ID verificado de MAL/AniList para completar títulos y artistas de OP/ED. Tenrai completa los nombres de temas cuando la API oficial MAL no los entrega; al combinar fuentes se conservan nombres romanizados de MAL y artistas de AnimeThemes.
- [C] Se reemplazó la API pública Jikan, ya discontinuada, por Tenrai en las rutas de respaldo Expo y web para catálogo, ficha, episodios, relaciones, nota/seguidores y temas. La API oficial de MAL sigue siendo preferida cuando responde.
- [Límite] Tenrai es un servicio externo gratuito sin SLA; documenta límites públicos de 4 solicitudes por segundo y 120 por minuto. La app conserva cachés y gestión de límites del proveedor. El cambio no garantiza disponibilidad continua.
- [Límite] Las fuentes de metadata no prueban derechos ni disponibilidad territorial de música. No se descargan ni reproducen los videos de AnimeThemes. Enlaces exactos TV/Full siguen requiriendo una URL externa oficial o edición manual.
- [P][R] OTA 2026.12.30.20 publicada tras regresión Android, protocolo OTA, TypeScript, firma y verificación en vivo de los recursos. Runtime Android conservado; consulta el historial de OTA para ID de manifiesto y tamaño de esta publicación.


## Fase 4 — catálogo de canciones Taizen — 2026-12-30
- [C] Se agrega Taizen como fuente complementaria OP/ED por ID exacto de AniList/MAL; los resultados se mezclan con MAL/Tenrai y AnimeThemes sin sustituir enlaces TV/Full guardados por el usuario.
- [C] La ficha permite abrir el enlace externo entregado para cada canción y muestra «Data from Taizen» enlazado a Taizen en la vista que presenta estos datos. Las URLs se aceptan solo por HTTPS, sin credenciales. No se descarga ni reproduce audio.
- [Límite de uso] Taizen indica que sus datos se pueden usar en bibliotecas personales privadas, pero pide contactar al mantenedor para un tracker distribuido. Esta integración se limita al uso personal de esta app; una distribución pública a otros usuarios requiere autorización del mantenedor.
- [Pend] Confirmar cobertura y enlaces en el teléfono físico. No usar emulador.


## Fase 4 — romanización prioritaria de temas — 2026-12-30
- [C] Se usa el título romanizado que entrega Taizen con prioridad por secuencia OP/ED, incluso si MAL o AnimeThemes guardaron el título en japonés; el título original se conserva cuando la fuente lo entrega.
- [C] Las fichas con canciones guardadas antes de Taizen vuelven a consultar los temas automáticamente al abrirse; una consulta exitosa queda fechada aunque Taizen no tenga temas para esa obra, y los fallos se reintentan con pausa.
- [Límite] La romanización de artistas solo puede corregirse si una fuente entrega una variante romanizada; no se transliteran kanji a ciegas ni se inventan lecturas.


## Fase 4 — romanización prioritaria de temas — 2026-12-30
- [C] Se usa el título romanizado que entrega Taizen con prioridad por secuencia OP/ED, incluso si MAL o AnimeThemes guardaron el título en japonés; el título original se conserva cuando la fuente lo entrega.
- [C] Las fichas con canciones guardadas antes de Taizen vuelven a consultar los temas automáticamente al abrirse; una consulta exitosa queda fechada aunque Taizen no tenga temas para esa obra, y los fallos se reintentan con pausa.
- [Límite] La romanización de artistas solo puede corregirse si una fuente entrega una variante romanizada; no se transliteran kanji a ciegas ni se inventan lecturas.


## Corrección de «Lo mejor» en Android

- «Nota MAL» debe mostrar todos los resultados del catálogo para el año o temporada elegidos, incluidos títulos sin nota al final, y no solo las series de la biblioteca personal.
- Cada resultado abre su ficha de catálogo por ID exacto; se muestra si ya está en calendario, banca, descartadas o si aún no está guardado.
- «Mi ranking» sigue mostrando solo obras de la biblioteca con la valoración personal.
- La descarga local conserva hasta 40 páginas por año y 20 por temporada; la pantalla reutiliza la copia cuando está sin conexión y permite actualizarla en línea.
- Este bloque no incorpora proveedor de IA ni genera texto o imágenes.
- Verificación/publicación: workflow OTA automático en el commit de main; revisar pruebas de regresión y resultado de publicación antes de anunciar la OTA.


## Corrección de cierre al abrir «Lo mejor» — 2026-12-31
- [C] «Nota MAL» y «Por descubrir» usan claves de obra del catálogo; «Mi ranking» usa el ID de serie de la biblioteca. Esto evita claves vacías al abrir la lista de resultados MAL.
- [V] El workflow de publicación ejecuta la verificación del cliente y despliega una OTA correctiva; no usar el emulador Android 15.


## OTA correctiva — 2026-12-31
- [Implementado] Prime Video usa el distintivo vectorial de marca y las listas de servicios deduplican alias equivalentes para evitar marcas repetidas.
- [Implementado] «Lo mejor de…» muestra disponibilidad/insignias de streaming en las filas y, al abrir una obra histórica, distintivos compactos y botones de servicio cuando hay datos de plataforma.
- [Implementado] Las tarjetas de calendario, banca, catálogo, colección y fichas compartidas incorporan «Animación:» con el logotipo del estudio cuando Tenrai/MAL entrega una imagen segura; el nombre queda como respaldo.
- [Implementado] El planificador llena cupos simulcast libres con series elegibles de banca según sus días y bloque, ordenadas por hype. Las series siguen en banca; solo entran después de su estreno y se excluyen las disponibles únicamente en HIDIVE para LATAM. Los episodios finalizados conservan su cupo reservado.
- [Verificación] Regresión de planificación añadida al test canónico. Pendiente resultado de CI/OTA y revisión visual en teléfono; no se declara validación manual del dispositivo.

- [CI, 2026-12-31] La prueba de planificación pasó (17/17 y OTA protocol 4/4). La primera exportación se detuvo en typecheck por tres errores de tipado introducidos al añadir fichas/estudios; corregidos en el commit de seguimiento. Pendiente nueva ejecución.


## Streaming de «Lo mejor» y previsión de episodios — 2026-12-31
- [Implementado] Las tarjetas de «Lo mejor» consultan en lote los servicios publicados por Tenrai para hasta 25 obras de la página y muestran los logos reconocidos en Nota MAL, Mi ranking y Por descubrir. Las fichas históricas agregan estos servicios a los enlaces completos; la pantalla de serie usa la misma fuente.
- [Implementado] El catálogo de streaming conserva caché local por siete días; el detalle invalida la caché anterior para volver a consultar datos enriquecidos.
- [Implementado] Las previsiones semanales sin total de episodios se detienen en el episodio 13. Las series continuas y las que tienen un total confirmado mayor mantienen sus excepciones; un episodio confirmado que exceda el total conocido se descarta.
- [Verificación] Añadida regresión para extrapolación sin total y emisión confirmada incompatible. Pendiente CI y publicación OTA.


## Corrección OTA: marcas y disponibilidad territorial (2026-12-31)

- Prime Video usa una marca compacta azul dentro de una ficha cuadrada, al tamaño del resto de plataformas.
- HBO Max usa la marca actual y se ordena después de Prime Video, antes de Disney+; dejó de depender del recurso gráfico antiguo de Max.
- Los logos de estudios se muestran más grandes, redondos y con borde de color sobre el fondo oscuro en calendario, banca, Lo mejor, catálogo y ficha. Se conserva el rótulo «Animación».
- Calendario, banca, ranking y ficha ya no mezclan listas globales sin país. En Chile se muestran servicios con evidencia local o el servicio asignado a la ficha; fuera de Chile se aceptan hasta dos servicios explícitos con código de país.
- Para Dragon Ball Super: Beerus, el orden local es Crunchyroll, Netflix, Prime Video y HBO Max. Se retiraron Disney+, ADN, U-NEXT, Hulu, Wacha, Catchplay y Timvision de la ficha.
- El botón manual de Luffy permanece intacto.
- La exploración de catálogos de streaming desde cuentas personales no está implementada. Para datos de capítulos e imágenes, evaluar una fuente pública de metadatos; para disponibilidad regional, usar una fuente con país explícito.


## Ajuste de disponibilidad Disney+ para Beerus (2026-12-31)

- Disney+ vuelve a figurar para Chile junto con Crunchyroll, Netflix, Prime Video y HBO Max. Se agregó la ficha oficial regional de Disney+ como fuente.
- Orden de la ficha: Crunchyroll, Netflix, Prime Video, HBO Max y Disney+.
- Fuentes alternativas: JustWatch ofrece API de disponibilidad por país para partners mediante contrato; Watchmode ofrece plan Developer gratuito no comercial con atribución y cobertura de hasta tres países. No se requiere conectar credenciales personales de streaming para consultar esos catálogos.
