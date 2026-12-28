import type { ArtworkCandidate } from "@/lib/work-media";

export function WorkArtworkGallery({
  images, title, selectedUrl, favoriteUrl, rotateDaily, onSelect, onToggleFavorite, onToggleRotation,
}: {
  images: readonly ArtworkCandidate[];
  title: string;
  selectedUrl: string | null;
  favoriteUrl: string | null;
  rotateDaily: boolean;
  onSelect: (url: string) => void;
  onToggleFavorite: () => void;
  onToggleRotation: () => void;
}) {
  const unique = [...new Map(images.map((image) => [image.url, image])).values()].slice(0, 10);
  if (!unique.length) return null;
  const selectedFavorite = favoriteUrl === selectedUrl;
  return (
    <section aria-label={`Portadas verificadas de ${title}`} className="space-y-2">
      <div>
        <h3 className="font-semibold">Imágenes de esta obra · {unique.length}</h3>
        <p className="text-xs text-muted-foreground">AniList y MyAnimeList; identificadas por ID exacto. No se mezclan temporadas ni imágenes sin fuente.</p>
      </div>
      <div className="flex gap-2 overflow-x-auto pb-1" role="list" aria-label="Portadas verificadas">
        {unique.map((image, index) => (
          <button
            key={image.url}
            type="button"
            role="listitem"
            aria-label={`${title}, imagen ${index + 1} de ${unique.length}, fuente ${image.source}${image.url === favoriteUrl ? ", favorita" : ""}`}
            aria-pressed={image.url === selectedUrl}
            onClick={() => onSelect(image.url)}
            className={`w-20 shrink-0 overflow-hidden rounded-xl border bg-secondary text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${image.url === selectedUrl ? "border-primary" : "border-transparent"}`}
          >
            <img src={image.url} alt="" loading="lazy" className="h-28 w-full object-cover" />
            <span className="block truncate px-1 py-1 text-center text-[10px] text-muted-foreground">{image.source}</span>
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" aria-pressed={selectedFavorite} onClick={onToggleFavorite} className="min-h-11 rounded-xl bg-secondary px-3 text-sm font-semibold">
          {selectedFavorite ? "Quitar favorita" : "Fijar portada favorita"}
        </button>
        <button type="button" aria-pressed={rotateDaily} onClick={onToggleRotation} className="min-h-11 rounded-xl bg-secondary px-3 text-sm font-semibold">
          {rotateDaily ? "Rotación diaria activada" : "Activar rotación diaria"}
        </button>
      </div>
    </section>
  );
}
