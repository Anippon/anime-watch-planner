import type { AccountPreferences, ArtworkPreference as PortableArtworkPreference } from "./account-preferences";
export type WorkMediaIds = { anilistId?: number | null; malId?: number | null };
export type ArtworkSource = "AniList" | "MyAnimeList";
export type ArtworkCandidate = {
  url: string;
  source: ArtworkSource;
  anilistId: number | null;
  malId: number | null;
};
export type ArtworkPreference = {
  images: ArtworkCandidate[];
  favoriteUrl: string | null;
  rotateDaily: boolean;
};
export type ArtworkStorage = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<unknown>;
};

const PREFIX = "anime-watch:work-art:v1:";
export function createWorkArtSession(now = Date.now(), random = Math.random()) {
  return `${now.toString(36)}-${random.toString(36).slice(2, 10)}`;
}
export const WORK_ART_SESSION = createWorkArtSession();
const positiveId = (id: number | null | undefined): id is number =>
  Number.isSafeInteger(id) && (id ?? 0) > 0 && (id ?? 0) <= 2147483647;

export function workMediaTitle(romaji?: string | null, english?: string | null, fallback = "") {
  const romanized = romaji?.trim() ?? "";
  const translated = english?.trim() ?? "";
  const primary = romanized || translated || fallback.trim();
  const same = (a: string, b: string) =>
    a.normalize("NFKC").trim().toLocaleLowerCase() === b.normalize("NFKC").trim().toLocaleLowerCase();
  return {
    primary,
    secondary: romanized && translated && !same(romanized, translated) ? translated : undefined,
  };
}

export function formatAiringCountdown(at: number, now = Date.now()) {
  const total = Math.max(0, Math.floor(at - now / 1000));
  const days = Math.floor(total / 86400);
  const hours = Math.floor(total / 3600) % 24;
  const minutes = Math.floor(total / 60) % 60;
  const seconds = total % 60;
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${pad(days)}d ${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`;
}

export function chileDayKey(now = Date.now()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Santiago", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(now);
  const value = (type: string) => parts.find((part) => part.type === type)?.value ?? "00";
  return `${value("year")}-${value("month")}-${value("day")}`;
}

function trustedArtworkUrl(value: string) {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    return value.length <= 2048 && url.protocol === "https:" && !url.username && !url.password && !url.port &&
      (host === "cdn.myanimelist.net" || host === "s4.anilist.co" || host === "s1.anilist.co" ||
        host === "s2.anilist.co" || host === "s3.anilist.co");
  } catch {
    return false;
  }
}

export function artworkCandidate(url: string | null | undefined, ids: WorkMediaIds): ArtworkCandidate | null {
  if (!url || !trustedArtworkUrl(url)) return null;
  let source: ArtworkSource;
  const host = new URL(url).hostname.toLowerCase();
  if (host === "cdn.myanimelist.net") source = "MyAnimeList";
  else source = "AniList";
  return {
    url,
    source,
    anilistId: positiveId(ids.anilistId) ? ids.anilistId : null,
    malId: positiveId(ids.malId) ? ids.malId : null,
  };
}

export function artworkStorageKeys(ids: WorkMediaIds) {
  const keys: string[] = [];
  if (positiveId(ids.anilistId)) keys.push(`${PREFIX}ani:${ids.anilistId}`);
  if (positiveId(ids.malId)) keys.push(`${PREFIX}mal:${ids.malId}`);
  return keys;
}

function matchesWork(candidate: ArtworkCandidate, ids: WorkMediaIds) {
  const hasAni = positiveId(ids.anilistId);
  const hasMal = positiveId(ids.malId);
  if (!hasAni && !hasMal) return false;
  if (candidate.anilistId != null && hasAni && candidate.anilistId !== ids.anilistId) return false;
  if (candidate.malId != null && hasMal && candidate.malId !== ids.malId) return false;
  return (hasAni && candidate.anilistId === ids.anilistId) || (hasMal && candidate.malId === ids.malId);
}

export function verifiedArtwork(
  ids: WorkMediaIds,
  candidates: readonly ArtworkCandidate[],
  limit = 10,
): ArtworkCandidate[] {
  if (limit <= 0) return [];
  const result: ArtworkCandidate[] = [];
  const seen = new Set<string>();
  for (const candidate of candidates) {
    if (!candidate || !trustedArtworkUrl(candidate.url) || !matchesWork(candidate, ids)) continue;
    const key = candidate.url.split("#", 1)[0]!;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({ ...candidate, url: key });
    if (result.length >= Math.max(0, limit)) break;
  }
  return result;
}

export function stableArtworkIndex(key: string, day: string, session: string, count: number) {
  if (count <= 1) return 0;
  let hash = 2166136261;
  for (const char of `${key}|${day}|${session}`) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % count;
}

export function chooseArtwork(
  ids: WorkMediaIds,
  candidates: readonly ArtworkCandidate[],
  preference: Pick<ArtworkPreference, "favoriteUrl" | "rotateDaily"> | null | undefined,
  day: string,
  session: string,
) {
  const images = verifiedArtwork(ids, candidates);
  const favorite = preference?.favoriteUrl;
  if (favorite && images.some((image) => image.url === favorite)) return favorite;
  if (!images.length) return null;
  if (preference?.rotateDaily === false) return images[0]!.url;
  const key = artworkStorageKeys(ids)[0] ?? "";
  return images[stableArtworkIndex(key, day, session, images.length)]!.url;
}

export function mergeArtworkPreference(
  ids: WorkMediaIds,
  current: ArtworkPreference | null | undefined,
  incoming: readonly ArtworkCandidate[],
): ArtworkPreference {
  const images = verifiedArtwork(ids, [...(current?.images ?? []), ...incoming]);
  const favoriteUrl = current?.favoriteUrl && images.some((image) => image.url === current.favoriteUrl)
    ? current.favoriteUrl
    : null;
  return { images, favoriteUrl, rotateDaily: current?.rotateDaily ?? true };
}

export async function readArtworkPreference(storage: ArtworkStorage, ids: WorkMediaIds) {
  const records: ArtworkPreference[] = [];
  for (const key of artworkStorageKeys(ids)) {
    try {
      const raw = await storage.getItem(key);
      if (!raw) continue;
      const value = JSON.parse(raw) as ArtworkPreference;
      if (!value || !Array.isArray(value.images) || typeof value.rotateDaily !== "boolean") continue;
      records.push({
        images: verifiedArtwork(ids, value.images),
        favoriteUrl: typeof value.favoriteUrl === "string" ? value.favoriteUrl : null,
        rotateDaily: value.rotateDaily,
      });
    } catch {
      // Ignore malformed local preferences and keep the official source cover.
    }
  }
  if (!records.length) return null;
  const merged = mergeArtworkPreference(ids, null, records.flatMap((record) => record.images));
  return {
    ...merged,
    favoriteUrl: records.map((record) => record.favoriteUrl).find((url) => !!url && merged.images.some((image) => image.url === url)) ?? null,
    rotateDaily: records[0]!.rotateDaily,
  };
}

export async function writeArtworkPreference(
  storage: ArtworkStorage,
  ids: WorkMediaIds,
  preference: ArtworkPreference,
) {
  const normalized = {
    ...mergeArtworkPreference(ids, preference, []),
  };
  const serialized = JSON.stringify(normalized);
  await Promise.all(artworkStorageKeys(ids).map((key) => storage.setItem(key, serialized)));
  return normalized;
}


// Personal choices are part of UserState, not the device's public artwork cache.
// Identifiers are exact and use both aliases only when both are known.
export function portableArtworkKeys(ids: WorkMediaIds) {
  return artworkStorageKeys(ids).map(key => key.slice(PREFIX.length));
}
export function portableArtworkChoice(prefs: AccountPreferences | undefined, ids: WorkMediaIds): PortableArtworkPreference | undefined {
  const records = portableArtworkKeys(ids).map(key => prefs?.artwork?.[key]).filter((item): item is PortableArtworkPreference => !!item &&
    !(item.anilistId && positiveId(ids.anilistId) && item.anilistId!==ids.anilistId) &&
    !(item.malId && positiveId(ids.malId) && item.malId!==ids.malId));
  return records.sort((a,b)=>(b.updatedAt??0)-(a.updatedAt??0))[0];
}
export function restorePortableArtwork(ids: WorkMediaIds, candidates: readonly ArtworkCandidate[], prefs: AccountPreferences | undefined): ArtworkPreference {
  const choice = portableArtworkChoice(prefs, ids);
  // A trusted URL selected in this profile is recoverable even when its public
  // gallery is still empty after reinstall. It cannot cross an unrelated ID.
  const favorite = choice?.favoriteUrl ? artworkCandidate(choice.favoriteUrl, ids) : null;
  const images = verifiedArtwork(ids, [...(favorite ? [favorite] : []), ...candidates]);
  return { images, favoriteUrl: favorite?.url ?? null, rotateDaily: choice?.rotateDaily ?? true };
}
export function changePortableArtwork(prefs: AccountPreferences | undefined, ids: WorkMediaIds, candidates: readonly ArtworkCandidate[], patch: Partial<Pick<ArtworkPreference, "favoriteUrl" | "rotateDaily">>, now = Date.now()): AccountPreferences | undefined {
  const keys = portableArtworkKeys(ids);
  if (!keys.length) return undefined;
  const current = restorePortableArtwork(ids, candidates, prefs);
  if (patch.favoriteUrl && !current.images.some(image => image.url === patch.favoriteUrl)) return undefined;
  const favoriteUrl = patch.favoriteUrl === undefined ? current.favoriteUrl : patch.favoriteUrl;
  const rotateDaily = patch.rotateDaily ?? current.rotateDaily;
  const item = { favoriteUrl, rotateDaily, updatedAt: now, ...(positiveId(ids.anilistId)?{anilistId:ids.anilistId}:{}), ...(positiveId(ids.malId)?{malId:ids.malId}:{}) };
  const artwork = { ...prefs?.artwork };
  for (const key of keys) artwork[key] = item;
  return { ...prefs, artwork };
}

// Select the earliest confirmed future airing without mutating cached schedules.
export function nextConfirmedAiring(schedule: readonly {at:number;episode:number}[] | undefined, now = Date.now()) {
  return (schedule ?? []).filter(e => Number.isFinite(e.at) && e.at > now / 1000 && Number.isSafeInteger(e.episode) && e.episode > 0).sort((a,b)=>a.at-b.at)[0];
}
