// Whitelist portable personal choices; never include tokens or device caches.
export type PortableTranslation = { auto?: boolean; fallback?: boolean; queuePaused?: boolean };
export interface ArtworkPreference { favoriteUrl?: string | null; rotateDaily?: boolean; updatedAt?: number; anilistId?: number; malId?: number }
export interface AccountPreferences {
  translation?: PortableTranslation;
  artwork?: Record<string, ArtworkPreference>;
}
export const DEFAULT_PORTABLE_TRANSLATION = { auto: true, fallback: true, queuePaused: false };
const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
function booleans<K extends string>(v: unknown, keys: readonly K[]): Partial<Record<K, boolean>> {
  const out: Partial<Record<K, boolean>> = {};
  if (isRecord(v)) for (const k of keys) if (typeof v[k] === "boolean") out[k] = v[k] as boolean;
  return out;
}
function imageUrl(v: unknown): v is string {
  if (typeof v !== "string" || v.length > 2048) return false;
  try {
    const u = new URL(v);
    return u.protocol === "https:" && !u.username && !u.password && !u.port &&
      /^(?:[a-z0-9-]+\.)*(?:myanimelist\.net|anilist\.co|anilist\.net)$/.test(u.hostname);
  } catch { return false; }
}
export function normalizeAccountPreferences(raw: unknown): AccountPreferences {
  if (!isRecord(raw)) return {};
  const translation = booleans(raw["translation"], ["auto", "fallback", "queuePaused"] as const);
  const artwork: Record<string, ArtworkPreference> = {};
  if (isRecord(raw["artwork"])) for (const [key, value] of Object.entries(raw["artwork"]).slice(0, 2000)) {
    if (!/^(?:ani|mal):[1-9]\d{0,9}$/.test(key) || !isRecord(value)) continue;
    const item: ArtworkPreference = {};
    const favorite = value["favoriteUrl"];
    if (favorite === null || imageUrl(favorite)) item.favoriteUrl = favorite;
    if (typeof value["rotateDaily"] === "boolean") item.rotateDaily = value["rotateDaily"];
    if (typeof value["updatedAt"] === "number" && Number.isSafeInteger(value["updatedAt"]) && value["updatedAt"] > 0) item.updatedAt = value["updatedAt"];
    for (const id of ["anilistId","malId"] as const) {
      const n=value[id];
      if(typeof n==="number" && Number.isSafeInteger(n) && n>0 && n<=2147483647)item[id]=n;
    }
    if (Object.keys(item).length) artwork[key] = item;
  }
  return { ...(Object.keys(translation).length ? { translation } : {}), ...(Object.keys(artwork).length ? { artwork } : {}) };
}
// Preserve changes to distinct fields and works made on other devices.
function mergeFields<T extends object>(base: T, local: T, remote: T): T {
  const out = { ...remote };
  for (const k of new Set([...Object.keys(base), ...Object.keys(local)]) as Set<keyof T>) {
    if (JSON.stringify(base[k]) === JSON.stringify(local[k])) continue;
    if (local[k] === undefined) delete out[k]; else out[k] = local[k];
  }
  return out;
}
export function mergeAccountPreferences(baseRaw: unknown, localRaw: unknown, remoteRaw: unknown): AccountPreferences {
  const base = normalizeAccountPreferences(baseRaw), local = normalizeAccountPreferences(localRaw), remote = normalizeAccountPreferences(remoteRaw);
  const artwork = { ...remote.artwork };
  for (const key of new Set([...Object.keys(base.artwork ?? {}), ...Object.keys(local.artwork ?? {})])) {
    const item = mergeFields(base.artwork?.[key] ?? {}, local.artwork?.[key] ?? {}, artwork[key] ?? {});
    if (Object.keys(item).length) artwork[key] = item; else delete artwork[key];
  }
  return normalizeAccountPreferences({ translation: mergeFields(base.translation ?? {}, local.translation ?? {}, remote.translation ?? {}), artwork });
}
