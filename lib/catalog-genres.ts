/** Géneros filtrables: clave interna, etiqueta, id en MAL, nombre en AniList y etiquetas equivalentes del catálogo descargado. */
export const GENRES = [
  { key: "action", label: "Acción", mal: 1, ani: "Action", tags: ["action"] },
  { key: "adventure", label: "Aventura", mal: 2, ani: "Adventure", tags: ["adventure"] },
  { key: "comedy", label: "Comedia", mal: 4, ani: "Comedy", tags: ["comedy"] },
  { key: "drama", label: "Drama", mal: 8, ani: "Drama", tags: ["drama"] },
  { key: "fantasy", label: "Fantasía", mal: 10, ani: "Fantasy", tags: ["fantasy"] },
  { key: "romance", label: "Romance", mal: 22, ani: "Romance", tags: ["romance"] },
  { key: "sci-fi", label: "Ciencia ficción", mal: 24, ani: "Sci-Fi", tags: ["sci-fi", "science fiction", "sci fi"] },
  { key: "slice of life", label: "Recuentos de la vida", mal: 36, ani: "Slice of Life", tags: ["slice of life"] },
  { key: "mystery", label: "Misterio", mal: 7, ani: "Mystery", tags: ["mystery"] },
  { key: "supernatural", label: "Sobrenatural", mal: 37, ani: "Supernatural", tags: ["supernatural"] },
  { key: "sports", label: "Deportes", mal: 30, ani: "Sports", tags: ["sports"] },
  { key: "horror", label: "Terror", mal: 14, ani: "Horror", tags: ["horror"] },
] as const;
export const genreOf = (key?: string) => GENRES.find((g) => g.key === key);
