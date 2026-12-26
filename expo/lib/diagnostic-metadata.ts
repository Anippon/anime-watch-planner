import type { Work, CatalogFormat } from "./catalog";
import { normalizeTitle } from "./catalog-record";
import type { Film, Series } from "./types";

export type RepairTarget = { title: string; malId: number | null; anilistId: number | null; format: CatalogFormat; year?: number; supported: boolean };
export const targetFor = (w: Series | Film): RepairTarget => ({
  title: w.title, malId: w.malId ?? null, anilistId: w.anilistId ?? null,
  format: "kind" in w ? "TV" : w.type === "anime" ? "MOVIE" : w.type === "ova" ? "OVA" : w.type === "ona" ? "ONA" : w.type === "special" ? "SPECIAL" : "ALL",
  year: "kind" in w ? (w.kind === "simulcast" && w.premiere ? Number(w.premiere.slice(0,4)) : undefined) : w.releaseDate ? Number(w.releaseDate.slice(0,4)) : undefined,
  supported: "kind" in w ? w.kind !== "liveaction" && (!w.custom || !!(w.malId || w.anilistId)) : w.type !== "live",
});
export const publicCover = (url?: string | null): string | undefined => {
  if (!url) return;
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" || u.username || u.password) return;
    // Never send private/signed URLs or arbitrary query strings to an issue.
    if (!["cdn.myanimelist.net", "myanimelist.net", "s4.anilist.co", "s3.anilist.co", "images.anilist.co", "media.kitsu.io", "media.kitsu.app", "cdn.anime-planet.com", "static.anime-planet.com"].includes(u.hostname)) return;
    return (u.origin + u.pathname).slice(0, 350);
  } catch { return; }
};
const formats = (t: RepairTarget, w: Work) => t.format === w.format || t.format === "TV" && w.format === "TV_SHORT" || t.format === "SPECIAL" && w.format === "TV_SPECIAL";
export function safeMatch(target: RepairTarget, rows: Work[]): Work | undefined {
  if (!target.supported) return;
  const exact = rows.filter(w => {
    if (target.malId && w.malId && target.malId !== w.malId || target.anilistId && w.anilistId && target.anilistId !== w.anilistId) return false;
    if (target.malId || target.anilistId) return !!(target.malId && target.malId === w.malId || target.anilistId && target.anilistId === w.anilistId);
    if (!(w.malId || w.anilistId) || !formats(target,w)) return false;
    const year = w.year ?? (w.startDate ? Number(w.startDate.slice(0,4)) : undefined);
    if (target.year && year !== target.year) return false;
    return [w.title, w.romaji, ...(w.aliases ?? [])].some(s => s && normalizeTitle(s) === normalizeTitle(target.title));
  });
  // Ambiguous matches (seasons/remakes or contradictory identifiers) need review.
  const first = exact[0];
  if (!first || exact.some(w => !(first.malId && w.malId === first.malId || first.anilistId && w.anilistId === first.anilistId) || first.malId && w.malId && first.malId !== w.malId || first.anilistId && w.anilistId && first.anilistId !== w.anilistId)) return;
  return exact.find(w => !!w.cover) ?? first;
}
