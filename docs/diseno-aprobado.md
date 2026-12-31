# Diseño aprobado — regla obligatoria

Referencia: capturas aportadas por el usuario el 28 de diciembre de 2026 en el proyecto Lcr.

- Exclusivamente logotipos oficiales de todas las plataformas y servicios, tanto en Android como web. Verificar procedencia y variante oficial; conservar proporciones y colores autorizados. Prohibido redibujar, generar por IA, improvisar SVG, usar letras o símbolos sustitutos o afirmar que un recurso es oficial sin verificarlo.
- Si falta un recurso oficial verificado, mantener enlace textual funcional sin logo hasta conseguirlo; registrar pendiente.
- Botón ancho con forma cápsula y degradado propio de la plataforma; logo oficial sin recolorear dentro de un recuadro compacto ajustado a su proporción; texto blanco e icono de enlace externo a la derecha. No alterar el logo al reducir el recuadro. Si no existe un recurso oficial verificado, conservar solo el enlace textual. Distinguir enlace directo de búsqueda y disponibilidad no confirmada.
- Ficha: portada dinámica con rotación y favorito; título japonés romanizado principal e inglés secundario; cuenta regresiva arriba junto a portada, compacta, digital, verde lima, en una línea; horario real o por confirmar.
- No reinterpretar el diseño ni sustituir activos aprobados. Comparar capturas Android/web con referencia del usuario antes de publicar APK. Aplicar cambios directamente a main con controles de concurrencia.

Estado: especificación registrada e implementada en Android y web; los controles CI de la actualización visual terminaron correctamente.

## Ficha superior: referencia visual definitiva

Captura ampliada aprobada por el usuario el 28-12-2026. Reproducir tal cual la composición: portada vertical con esquinas redondeadas a la izquierda; a la derecha título romaji blanco, título inglés gris, total de episodios y vistos; separador horizontal fino; etiqueta «Próximo episodio · 01» (número real con dos dígitos); contador verde lima destacado en una sola línea con formato 06d 14h 46m 26s; debajo fecha y hora local con región del usuario. Los valores de la captura son ejemplos, no datos fijos. Fondo oscuro y jerarquía visual de la referencia. Mantener portadas dinámicas y favorito.

**Corrección explícita:** omitir «Streaming por confirmar» cuando debajo ya aparece una plataforma de streaming confirmada. No duplicar ni contradecir información. Un enlace de búsqueda por sí solo no acredita disponibilidad; distinguirlo de un enlace confirmado. No fijar Chile como región universal.


## Implementación verificada el 28-12-2026

- La ficha usa el contador superior con episodio de dos dígitos, tipografía monoespaciada, verde lima y horario local.
- «Streaming por confirmar» se omite cuando existe un enlace oficial directo confirmado; los enlaces de búsqueda no se consideran confirmación.
- Los botones usan exclusivamente los activos locales oficiales disponibles en `expo/assets/service-logos`; si una plataforma aún no tiene activo oficial local, conserva el enlace textual funcional sin inventar un logo.
- El botón incluye recuadro compacto alrededor del logo e indicador de enlace externo en Android y web.


## Corrección visual de botones — 28-12-2026

- Los enlaces de plataforma usan forma cápsula, degradado de marca y logo oficial en sus colores originales.
- Se eliminan iniciales y abreviaturas inventadas como reemplazo de logos. Cuando falta un archivo oficial, queda el enlace textual funcional.
