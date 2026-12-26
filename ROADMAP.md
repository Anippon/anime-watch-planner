# Roadmap permanente — Anime Watch Planner
Actualizado: 2026-12-26. Proyecto Lcr. Aplicación móvil personal para Chile.
## Continuidad y alcance
- Único objetivo: Anippon/anime-watch-planner, app móvil conectada a Lovable. No modificar Floot, versión web ni automatización del sitio antiguo.
- Leer este archivo antes de cada intervención, incluso en chats nuevos. Registrar cada mejora nueva en su fase, sin borrar requisitos previos; actualizar memoria y este archivo incluso en Instant cuando GitHub esté disponible.
- Distinguir pendiente, implementado y verificado; registrar commits, pruebas, errores, decisiones y limitaciones. No pedir al usuario repetir información ya registrada.
- Agrupar implementaciones por fase para ahorrar créditos; Instant para documentación, Medio para cambios simples, Alto para integración, Muy alto para arquitectura. No garantizar consumo exacto. Probar antes de integrar cambios funcionales a main; preservar datos personales.
## Reglas permanentes del calendario
- Chile, horario local, lunes a viernes cuatro slots: 1–3 simulcast, 4 no simulcast. Sábado y domingo 12 espacios cada día.
- Mostrar cada estreno solo desde su fecha efectiva; episodios, cuenta regresiva en vivo, retrasos/cancelaciones, actualización diaria automática y botón manual. Orden de nuevas temporadas por popularidad/seguidores MAL, no por nota.
- Licencias Chile, LATAM, Sudamérica, Américas y global según exclusiones; distinguir licencia de disponibilidad real. Enlaces directos a serie en plataforma correspondiente.
- TV, películas, OVA, ONA y especiales: fichas independientes y relacionadas; consultar relaciones no agrega al calendario. Película el primer viernes estrictamente posterior al final de la serie.
- Fruits Basket: 2019 S1 4 ene–5 feb 2027; S2 8 feb–12 mar; Final 15–31 mar; Prelude viernes 2 abr; versión 2001 solo consulta.
## Fase 1 — Infraestructura (parcialmente implementada)
- Commit previo e0c434f74953b6ebf0b724fd4c8db6d3bb7b5217: SQLite, catálogo histórico local, navegación inferior (Calendario, Banca, Pendientes, Colección, Catálogo, Ajustes), caché y actualización progresiva. Según registro anterior: TypeScript, cuatro pruebas y bundle Android correctos; falta validar en teléfono y nueva compilación nativa.
- Pendiente: verificar safe area Android, velocidad real (objetivo apertura local <1 s, no medido), persistencia offline y conservación de datos vistos.
- Descargar anticipadamente biblioteca completa al iniciar sesión, sin abrir fichas individualmente; segundo plano reanudable según Android, prioridad calendario/colección, simulcast, catálogo histórico, episodios, relaciones, personajes, reparto, producción, música, artistas, imágenes y enlaces. Progreso por categoría, almacenamiento, Wi-Fi, reintentos y sincronización incremental; conservar datos anteriores ante fallos.
- Base inicial estimada 62 MB; 5 GB fue estimación orientativa de biblioteca enriquecida, no medición ni límite. Respetar licencias y cuotas de fuentes; no hacer descarga masiva prohibida.
- Imágenes auténticas de máxima resolución disponible, caché persistente, miniaturas solo para vistas pequeñas; pantalla completa, zoom y proporciones originales para portadas, personajes, seiyuus, artistas, álbumes y episodios. No ampliar artificialmente como sustituto de HD.
## Fase 2 — Catálogo y fichas (pendiente)
- Unificar fichas de calendario y catálogo, detalles completos, carga progresiva sin bloqueos; episodios funcionales con título, fecha, duración, descripción, imagen, estado visto y enlace si disponible.
- Filtros locales persistentes: año, temporada, formato, estado, género, estudio, plataforma, puntuación mínima, votos, incluir sin nota. Mostrar notas MAL/AniList; ordenar por popularidad, nota, fecha o alfabético. No agregar obras automáticamente.
- Identidad general de personaje y representación específica por obra/adaptación/temporada: diseño, edad, vestuario, transformaciones, rol, descripción sin spoilers y seiyuu correspondiente. Priorizar imagen oficial de temporada, luego adaptación, luego general etiquetada; si no fiable, placeholder. Caso de prueba Dragon Ball Super: Beerus muestra actualmente diseños de Z.
- Relaciones navegables e independientes; consultar antes de decidir agregar. Reparto y producción completos cuando existan datos.
- Puntuaciones individuales por episodio: cuadrícula pulsable por temporada, número y nota 0–10, intensidad de color creciente según valoración (verde más intenso para notas altas; escala propuesta 0–4.9 rojo, 5–6.9 naranja, 7–7.9 amarillo, 8–8.9 verde, 9–9.4 verde intenso, 9.5–10 verde oscuro). Gris sin nota/no estrenado; no inventar datos. Mostrar fuente, votos y fecha si disponibles; distinguir nota del episodio de nota global. Evaluar IMDb u otras fuentes autorizadas, guardar y actualizar incrementalmente; verificar correspondencia exacta temporada/episodio. Referencia visual del usuario 2026-12-26: cuadrículas The Ramparts of Ice y You and I Are Polar Opposites; cifras de captura no verificadas.
## Fase 3 — Idioma e identificación (pendiente)
- Sinopsis, episodios y biografías en español automático, traducción cacheada por versión de texto, botón traducir y ver original. Proveedor por decidir.
- Nombres oficiales: romaji por defecto, japonés original, inglés/español si oficiales; no inventar traducciones de títulos. Aplicar a obras, episodios, canciones, artistas, personajes, seiyuus y estudios.
- Copia individual de cada variante japonesa/romaji/oficial y de textos originales/traducidos; búsqueda interna y externa cruzando variantes e IDs.
## Fase 4 — Multimedia (pendiente)
- Canciones solo en su sección, sin duplicados; OP/ED TV y Full, MV, trailers. Reproductor YouTube oficial integrado con fallback externo si restringido; no descargar vídeos.
- Enlaces exactos verificados a canción y versión en YouTube, YouTube Music, Apple Music, Spotify, YMusic si admite intent Android, TIDAL/Deezer cuando disponibles. Preferencia de app, abrir app instalada si compatible; búsqueda como fallback explícitamente etiquetado, no confundir con enlace directo. Fruits Basket es referencia de enlaces directos funcionales.
## Fase 5 — Perfiles y redes oficiales (pendiente)
- Fichas internas independientes de artistas y seiyuus, roles/personajes interpretados, biografía, discografía, canciones/animes relacionados y favoritos; identidad única y relaciones cruzadas.
- Enlaces oficiales de artistas, seiyuus, personajes si existen, anime, estudios y producción: webs, agencias, sellos, YouTube, X, Instagram y demás redes públicas verificadas. Múltiples cuentas por red, distinguir personal, profesional, staff, sello y proyecto; guardar usuario, URL, evidencia y fecha de verificación. Enlaces directos a perfiles musicales y apps.
- Identidad visual oficial: foto, avatar, logo o ilustración según presencia pública; no usar fotos de homónimos. Caso Minami 美波, カワキヲアメク / Kawaki wo Ameku (Domestic na Kanojo), cuentas personal y staff 373: verificar identidad mediante canciones, nombres japoneses, IDs y enlaces oficiales; no asumir URLs.
## Fuentes y calidad transversal
- Referencia funcional Meronpan: calendario con posters, hora local, episodios, cuenta regresiva, fichas, traducción, relaciones y enlaces oficiales.
- Evaluar Anime Offline Database (manami-project), AnimeAPI (nattadasu), Jikan/MAL, AniList, Kitsu, AnimeThemes, AniSongDB, MusicBrainz, Apple Music/iTunes, Spotify, YouTube, Simkl, AnimeSchedule, LiveChart, AniDB, ANN, Anime-Planet, TMDB, IMDb y fuentes oficiales. Distinguir API directa de enlaces por IDs cruzados; no afirmar integraciones inexistentes. Cumplir términos (especialmente restricciones de almacenamiento masivo de AniList), límites y atribución.
- Commit anterior bb4d2d78bb2a2b254e77fd99b065f8c5640e0b91: integración inicial y fichas; pruebas simuladas no equivalen a verificación en Android ni fuentes reales.
- Regresiones reportadas: menú inferior desaparecido, cabecera bajo barra Android, catálogo 5–8 s, fichas incompletas, capítulos no funcionales, sinopsis inglés, canciones repetidas y enlaces de búsqueda, imágenes borrosas, diseño de personajes incorrecto. Verificar explícitamente al cerrar cada fase.
- No usar hojas Excel manuales por anime como estrategia principal. Priorizar automatización fiable, datos locales, fuentes verificadas y ausencia de datos inventados.
