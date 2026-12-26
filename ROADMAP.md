# Roadmap permanente — Anime Watch Planner
Actualizado: 2026-12-26. Proyecto Lcr. Aplicación móvil personal para Chile.

## Panel visual de avance — 2026-12-26

Estimaciones recuperadas del análisis anterior, no mediciones de cobertura ni certificación Android. Promedio simple orientativo: **32,2 %**; no pondera complejidad.

| Fase | Progreso estimado | Avance | Pendientes principales |
|---|---|---|---|
| 1 — Infraestructura | `███████████████░░░░░` **73%** | Catálogo SQLite, caché, coordinador y diagnóstico parcial | Compilación Android, precarga integral, diagnóstico visual, GitHub Issues y fondo nativo |
| 2 — Catálogo y fichas | `███████████░░░░░░░░░` **55%** | Filtros, valoraciones, ranking, edición de días y galería parcial | Fichas completas, galería histórica, notas públicas por episodio, widget y validación |
| 3 — Idioma e identificación | `████░░░░░░░░░░░░░░░░` **20%** | Avance estimado previo; cobertura no auditada | Traducción persistente, romaji y variantes oficiales |
| 4 — Multimedia | `██████░░░░░░░░░░░░░░` **30%** | Enlaces y canciones parcialmente disponibles | Versiones exactas TV/Full, reproducción y enlaces verificados |
| 5 — Perfiles y redes | `███░░░░░░░░░░░░░░░░░` **15%** | Avance estimado previo; cobertura no auditada | Perfiles independientes, cuentas oficiales y noticias |
| 6 — IA integrada | `░░░░░░░░░░░░░░░░░░░░` **0%** | Planificación únicamente | Arquitectura, permisos, agente y memoria |


### Desglose visual del desarrollo por fase

Cada fila representa un bloque funcional, no una unidad de esfuerzo equivalente. Los estados se basan en el registro de este ROADMAP; no constituyen una nueva auditoría. 🟢 Verificado en el alcance indicado · 🟡 Código/parcial, sin cierre nativo · ⚪ Pendiente o por auditar. No se inventan porcentajes por bloque.

#### Fase 1 — Infraestructura

| Bloque | Estado |
|---|---|
| SQLite y catálogo histórico | 🟢 Código y pruebas locales |
| Caché, visor y precarga parcial | 🟡 Código y pruebas locales parciales |
| Coordinador y modos de conexión | 🟡 Código y pruebas locales parciales |
| Respaldo y restauración | 🟡 Código; validar Android |
| Diagnóstico y reparación de portadas | 🟡 Código parcial |
| Precarga integral, diagnóstico visual, GitHub Issues y fondo nativo | ⚪ Pendiente |
| Compilación y validación Android | ⚪ Pendiente |

#### Fase 2 — Catálogo y fichas

| Bloque | Estado |
|---|---|
| Filtros, orden y rankings | 🟡 Código; validar Android |
| Valoraciones personales y episodios | 🟡 Código; validar Android |
| Edición de días y puesta al día | 🟡 Regresiones reportadas por Claude; corrección prioritaria |
| Galería de portadas | 🟡 Código parcial |
| Fichas completas, relaciones y producción | ⚪ Pendiente de auditoría |
| Notas públicas por episodio y galería histórica | ⚪ Pendiente |
| Notificaciones | 🟡 Código parcial; validar Android |
| Widget nativo | ⚪ Pendiente |

#### Fase 3 — Idioma e identificación

| Bloque | Estado |
|---|---|
| Traducción automática y caché | ⚪ Pendiente de auditoría |
| Romaji y variantes oficiales | ⚪ Pendiente |
| Copia y búsqueda multilingüe | ⚪ Pendiente |

#### Fase 4 — Multimedia

| Bloque | Estado |
|---|---|
| Canciones y enlaces existentes | 🟡 Parcial; pendiente de auditoría |
| TV/Full, MV y reproductor | ⚪ Pendiente de auditoría |
| Enlaces exactos y streaming Chile | ⚪ Pendiente de auditoría |
| Correcciones manuales y sincronización MAL | ⚪ Pendiente |

#### Fase 5 — Perfiles y redes

| Bloque | Estado |
|---|---|
| Personajes, seiyuus y artistas existentes | 🟡 Parcial; pendiente de auditoría |
| Perfiles independientes y relaciones | ⚪ Pendiente |
| Redes oficiales e identidad visual | ⚪ Pendiente |
| Noticias y lector integrado | ⚪ Pendiente |

#### Fase 6 — IA integrada

| Bloque | Estado |
|---|---|
| Arquitectura, proveedor y privacidad | ⚪ Pendiente |
| Consultas y acciones autorizadas | ⚪ Pendiente |
| Agente de mantenimiento | ⚪ Pendiente |
| Memoria persistente | ⚪ Pendiente |

Actualizar también este desglose al cambiar el estado de cualquier bloque; añadir nuevos bloques cuando se incorporen requisitos, sin eliminar los anteriores. Registrar evidencia y alcance de cada verificación. Mantener los porcentajes generales como estimaciones separadas hasta disponer de una metodología de medición acordada.

### Mantenimiento del panel
- Actualizar barras, porcentajes, fecha y desglose de cada fase al registrar avances o regresiones; conservar historial de estimaciones y evidencias de commits/pruebas. ChatGPT, Lovable y Claude deben consultar el panel y el detalle de requisitos antes de intervenir.
- Diferenciar pendiente, implementado en código y verificado en Android; no incrementar porcentajes por documentación sola ni declarar una fase cerrada sin pruebas pertinentes. No asignar porcentajes a subtareas sin evidencia suficiente.
- Las barras son texto Markdown compatible con GitHub, sin dependencias externas. El detalle de cada fase permanece en sus secciones correspondientes.

## Continuidad y alcance
- Único objetivo: Anippon/anime-watch-planner, app móvil conectada a Lovable. No modificar Floot, versión web ni automatización del sitio antiguo.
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

## Fase 2 — Catálogo y fichas (pendiente)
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
- Revisar diariamente enlaces de streaming de Chile, incluso obras ya disponibles con botón Buscar; revalidar al estreno, guardar deep link confirmado, distinguir Abrir serie, Buscar y Próximamente; no inventar enlaces ni confundir licencia con disponibilidad.

- Corrección manual de enlaces de streaming por obra/plataforma: validar URL, guardar prioridad manual persistente sobre actualización automática, permitir restablecer enlace automático; incluir en respaldo.

- Integración MyAnimeList autenticada mediante API oficial y consentimiento: sincronizar nota general compatible (entero 1–10 o sin nota), progreso/estado según preferencias, previsualizar redondeo y conflictos, conservar precisión y valoraciones detalladas locales; no asumir soporte MAL para notas por episodio/canción/aspecto. No sobrescribir sin política explícita, proteger credenciales.

## Fase 5 — Perfiles y redes oficiales (pendiente)
- Fichas internas independientes de artistas y seiyuus, roles/personajes interpretados, biografía, discografía, canciones/animes relacionados y favoritos; identidad única y relaciones cruzadas.
- Enlaces oficiales de artistas, seiyuus, personajes si existen, anime, estudios y producción: webs, agencias, sellos, YouTube, X, Instagram y demás redes públicas verificadas. Múltiples cuentas por red, distinguir personal, profesional, staff, sello y proyecto; guardar usuario, URL, evidencia y fecha de verificación. Enlaces directos a perfiles musicales y apps.
- Identidad visual oficial: foto, avatar, logo o ilustración según presencia pública; no usar fotos de homónimos. Caso Minami 美波, カワキヲアメク / Kawaki wo Ameku (Domestic na Kanojo), cuentas personal y staff 373: verificar identidad mediante canciones, nombres japoneses, IDs y enlaces oficiales; no asumir URLs.
- Noticias contextuales en fichas de anime, seiyuus, producción y artistas musicales: fuentes oficiales y medios fiables, español original o traducción cacheada, fecha, enlace original, deduplicación, identificación inequívoca, actualización frecuente según cuotas y sin prometer tiempo real universal; evitar spoilers y rumores no confirmados. Infraestructura de noticias compartida, no feed genérico obligatorio.

- Lector de noticias integrado sin salir de la app: artículo completo solo si autorizado, resumen y enlace original en otros casos, navegador interno para página original, traducción al español cuando permitida, original, tamaño de letra, modo oscuro, guardados y lectura offline según permisos. No eludir restricciones ni paywalls.
## Fase 6 — Agente IA especializado (futura, pendiente)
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
Esta tanda se aplicó exclusivamente a `expo/` (app móvil) y a módulos compartidos permitidos; no se modificó Floot, la versión web ni migraciones de Lovable.

### Fase 1 — completado en código, pendiente de verificación nativa
- Respaldo JSON de calendario, progreso, colección, valoraciones y preferencias; restauración mediante texto pegado con validación de aplicación/versión y sin credenciales.
- Pantalla de diagnóstico en Ajustes para portadas ausentes, identificadores faltantes, plataformas y series sin días, con reintento indicado sin modificar datos.
- Sincronización offline ampliada para valoraciones y preferencias de notificaciones.
- Recuperación de portadas corruptas: si el archivo persistente no abre, se vuelve a la URL original sin perder la ficha.
- Recordatorios locales Android/iOS conectados al calendario: antes, al momento y después del episodio, sin duplicados, con hora silenciosa, permisos y cancelación implícita al marcar visto.
- Sigue pendiente probar en el teléfono una nueva compilación y, si se requiere ejecución fuera del proceso de la app, añadir/validar un servicio de background nativo; eso no se puede confirmar solo con el editor remoto.

### Fase 2 — implementado en código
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
