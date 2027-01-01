# Catálogo y fuentes de anime — aplicación móvil

El catálogo Expo no se descarga al inicio ni altera el calendario al consultar una ficha.
Se navega en páginas de 20 obras; hay búsqueda por título, filtros por formato y estado de emisión.
Una obra no se añade a la banca o a la rotación de viernes salvo acción explícita.

- MyAnimeList vía Jikan: búsqueda, ficha, reparto japonés, producción, episodios, relaciones, temas y métricas.
- AniList GraphQL: alternativa de datos por ID exacto y horarios de emisión, cuando están publicados. Los tiempos UTC se convierten a America/Santiago en el contador; no son horarios de streaming.
- Kitsu JSON:API: alternativa para la ficha básica, usando el ID de la obra exacta.
- AnimeThemes: metadatos de canciones por recurso externo exacto. No descarga ni reproduce audio/video.
- AnimeAPI (nattadasu/animeApi): resuelve referencias cruzadas a AniDB, ANN, Anime-Planet, IMDb, Kitsu, Simkl, TMDB, MAL, AniList y LiveChart. Las referencias no son integraciones directas con sus APIs ni prueban disponibilidad regional.
- Sitios oficiales y enlaces aportados: se conservan cuando están disponibles. TV y Full son enlaces independientes; si no existe uno guardado, el botón dice Buscar.

Fuentes/documentación:
https://docs.api.jikan.moe/
https://docs.anilist.co/
https://hummingbird-me.github.io/api-docs/
https://github.com/AnimeThemes/animethemes-api-docs
https://github.com/nattadasu/animeApi/tree/v3

La consulta de datos es puntual, limitada y con caché local para las obras consultadas: no se descarga un corpus masivo de AniList ni se redistribuye una base de terceros. Revisar términos, atribución y permisos de cada proveedor antes de almacenar o redistribuir un catálogo masivo. Las referencias del agregador se atribuyen a AnimeAPI y se almacenan como caché local por obra.
Una licencia regional (LATAM, Sudamérica, Américas) y una disponibilidad actual son datos distintos. Un enlace externo no confirma que se pueda reproducir en Chile; no se infiere un territorio licenciado de la mera existencia de una ficha.

Las cinco sinopsis del piloto Fruits Basket tienen resumen editorial español asociado al ID MAL. En otras obras se presenta texto original identificado como tal cuando no existe traducción; queda pendiente un proveedor de traducción autorizado. No se sustituyen títulos japoneses arbitrariamente: se prefiere rōmaji cuando lo proporciona una fuente con coincidencia fiable.

La actualización de emisiones mantiene los datos anteriores si una fuente falla y no fabrica timestamps. Los créditos de producción, reparto y episodios se consultan independientemente. Las canciones no se consultan en masa al abrir el calendario. El ranking se actualiza en segundo plano cuando está vencido. La app actualiza mientras está abierta o al recuperar el primer plano; no hay un nuevo servidor ni un cron remoto.

Validación: tipos estrictos de módulos compartidos; tests de catálogo, identidad, calendario de viernes, contador y títulos; pruebas de red simulada con timeout y fallo de proveedor. La compilación Expo y el acceso real desde Android requieren un entorno que incluya el SDK y acceso a los proveedores externos.


## LiveChart en el feed de noticias

La app integra sus feeds RSS públicos de titulares y episodios recientes como una fuente complementaria. Los titulares usan la ficha canónica de LiveChart y conservan aparte el enlace de anuncio original (por ejemplo, YouTube o X); se muestran las imágenes RSS cuando están disponibles. Cada feed se conserva en SQLite local durante cuatro horas y se actualiza al abrir la sección o manualmente. Los datos no alteran el calendario ni determinan licencias regionales. El diseño permite sumar fuentes al feed de noticias sin depender de un endpoint privado de LiveChart.


## Feed de noticias

La vista Noticias combina titulares públicos de LiveChart y el feed de noticias de Anime News Network (https://www.animenewsnetwork.com/news/rss.xml?ann-edition=w). El feed de episodios recientes de LiveChart permanece separado. Cada fuente se cachea por cuatro horas en SQLite; si una fuente no responde, la vista conserva y muestra las que sí cargaron. Las fichas canónicas y los enlaces de anuncios originales se mantienen separados, las imágenes RSS se muestran cuando la fuente las entrega, y los titulares con coincidencia por nombre con obras guardadas permiten abrir la ficha local. El contenido se presenta en el idioma publicado por cada fuente; las noticias internacionales no confirman licencias ni disponibilidad en Chile.


## Navegación móvil y fuentes de noticias

Noticias ocupa una pestaña principal. El feed de episodios recientes se retiró porque no agrega una vista útil al calendario. La colección se abre desde Catálogo; la lista ampliada de episodios pendientes se abre desde el bloque Pendientes del Calendario. Los logos de streaming se mantienen compactos y solo se muestran cuando existe un dato local explícito de plataforma para Chile. Los botones manuales conservan su tratamiento.

Las fichas históricas pueden completarse incrementalmente: SQLite guarda los datos por ID estable y fecha/versión, la descarga se reanuda por tandas y se consulta solo lo que falta o venció. La caché de imágenes evita repetir descargas cuando portada y hash permanecen iguales. Esa carga histórica por lotes queda como fase siguiente; en este cambio no se inicia una descarga masiva.


## Completar fichas anime guardadas por tandas

Desde Catálogo se pueden enriquecer los metadatos de las obras anime ya guardadas en calendario, banca, descartadas y colección. Cada ejecución consulta como máximo seis obras por sus IDs exactos MAL/AniList y escribe el resultado a la caché local; el cursor queda en SQLite después de cada título. Al volver a ejecutar, retoma las pendientes, evita reconsultar obras completas o revisadas en los últimos 30 días y deja en cola las fallidas. Funciona con red y no bloquea las fichas locales existentes.

El lote cubre metadatos como sinopsis, formato, episodios, estudio, géneros y enlaces de streaming que entrega cada fuente. No es una descarga de todas las imágenes internas ni de metadatos live action: la portada visible se reutiliza con la caché local de imágenes y las otras fuentes requieren otro proveedor. No se guardan credenciales de streaming ni se infiere disponibilidad chilena de enlaces globales.


## Fuentes adicionales del feed

El feed de noticias móvil suma Crunchyroll News y Anime Corner a LiveChart y Anime News Network. Crunchyroll mantiene un feed RSS oficial; Anime Corner publica noticias de anime y Japón y expone su feed del sitio. Las cuatro fuentes quedan cacheadas en el teléfono por cuatro horas, con filtros individuales y fallos aislados.



## Consulta anticipada de temporadas y navegación

El calendario consulta cada semana los estrenos futuros de AniList con año, mes, temporada o fecha registrados, además de mantener la temporada actual y la siguiente. Las obras con día confirmado pueden ocupar su lugar habitual; las que solo tienen temporada o año quedan en banca con la ventana de estreno visible, sin asignarles un día inventado. Los episodios estimados sin emisión real siguen limitados a 13; una cifra superior se conserva cuando la obra ya terminó, es una continuación o la programación real contiene episodios por encima de ese límite. En el calendario móvil, «Ir a una fecha» abre el selector nativo de Android para saltar directamente a cualquier mes y año.
