import { Cover } from "@/components/app/parts";
import { useWorkArtwork } from "@/components/app/useWorkArtwork";
import { artworkCandidate, verifiedArtwork, type ArtworkCandidate, type WorkMediaIds } from "@/lib/work-media";

export function WorkArtworkCover({
  ids, candidates, fallbackUrl, title, className,
}: {
  ids: WorkMediaIds;
  candidates: readonly ArtworkCandidate[];
  fallbackUrl: string | null;
  title: string;
  className?: string | undefined;
}) {
  const candidate=artworkCandidate(fallbackUrl,ids);
  const artwork=useWorkArtwork(ids,candidate?[...candidates,candidate]:candidates);
  // The caller may supply its exact root cover for a non-anime/manual item.
  // It is displayed only as fallback, never classified as MAL/AniList art.
  const fallback=verifiedArtwork(ids,candidate?[candidate]:[])[0]?.url ??
    (fallbackUrl && /^https:\/\//i.test(fallbackUrl) ? fallbackUrl : null);
  return <Cover src={artwork.selectedUrl ?? fallback} title={title} className={className ?? ""} />;
}
