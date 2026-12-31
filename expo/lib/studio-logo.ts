import { readDisk, writeDisk } from "./disk";
import { TENRAI, publicJson, positiveId } from "./public-api";

export type StudioArtwork = { name: string; imageUrl: string | null };
type StudioRef = { mal_id: number; name: string };
const DAY = 86400000;
const memory = new Map<string, { at: number; value: unknown }>();
const pending = new Map<string, Promise<unknown>>();
async function cached<T>(key: string, ttl: number, load: () => Promise<T>): Promise<T> {
  const hit = (memory.get(key) as { at: number; value: T } | undefined) ?? await readDisk<{ at: number; value: T }>(key);
  if (hit && Date.now() - hit.at < ttl) return hit.value;
  let job = pending.get(key) as Promise<T> | undefined;
  if (!job) {
    job = load().then(value => {
      const entry = { at: Date.now(), value };
      memory.set(key, entry);
      writeDisk(key, entry);
      return value;
    }).finally(() => pending.delete(key));
    pending.set(key, job);
  }
  try { return await job; } catch (error) { if (hit) return hit.value; throw error; }
}
const key = (value: string) => value.normalize("NFKC").toLocaleLowerCase().replace(/[^\\p{L}\\p{N}]/gu, "");
function safeImage(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && (url.hostname === "myanimelist.net" || url.hostname.endsWith(".myanimelist.net")) ? url.toString() : null;
  } catch { return null; }
}

/** Resolve the MAL studio ID for this exact anime and fetch its credited studio mark from Tenrai. */
export async function studioArtwork(malId: number | null | undefined, preferredName?: string | null): Promise<StudioArtwork | null> {
  if (!positiveId(malId)) return null;
  const studios = await cached("studio-refs-v1:" + malId, 30 * DAY, async () => {
    const response = await publicJson<{ data?: { studios?: StudioRef[] } }>(TENRAI + "/anime/" + malId + "/full", {}, 12000);
    return (response.data?.studios ?? []).filter(item => positiveId(item.mal_id) && typeof item.name === "string");
  });
  if (!studios.length) return preferredName ? { name: preferredName, imageUrl: null } : null;
  const wanted = key(preferredName ?? "");
  const selected = (wanted ? studios.find(item => key(item.name) === wanted || key(item.name).includes(wanted) || wanted.includes(key(item.name))) : undefined) ?? studios[0]!;
  const producer = await cached("studio-logo-v1:" + selected.mal_id, 90 * DAY, async () => {
    const response = await publicJson<{ data?: { images?: { jpg?: { image_url?: string | null } } } }>(TENRAI + "/producers/" + selected.mal_id + "/full", {}, 12000);
    return safeImage(response.data?.images?.jpg?.image_url);
  });
  return { name: preferredName?.trim() || selected.name, imageUrl: producer };
}
