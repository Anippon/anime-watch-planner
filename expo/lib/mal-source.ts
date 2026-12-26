// MyAnimeList por su API oficial, a través del servidor de la app (la credencial nunca llega al teléfono).
// Este archivo no importa módulos nativos: la app registra el transporte al arrancar y las pruebas inyectan uno simulado.
import type { MalAnime } from "./catalog";
import { providerCall } from "./public-api";

export const MAL_OFFICIAL = "api.myanimelist.net";
export interface MalItem {
  id: number; title: string; en: string | null; ja: string | null; synonyms: string[]; picture: string | null; pictures: string[];
  mediaType: string | null; status: string | null; episodes: number | null; startDate: string | null; endDate: string | null;
  year: number | null; season: string | null; synopsis: string | null; mean: number | null; rank: number | null; popularityRank: number | null;
  members: number | null; votes: number | null; genres: string[]; studios: string[]; source: string | null; durationMin: number | null;
  openings: string[]; endings: string[]; related: { id: number; title: string; relation: string; mediaType: string | null }[];
}
export interface MalListQuery { kind: "search" | "ranking" | "season"; q?: string; ranking?: string; year?: number; season?: string; sort?: "score" | "members"; offset?: number }
export interface MalTransport {
  anime(ids: number[]): Promise<{ configured: boolean; items: MalItem[]; missing: number[] }>;
  list(q: MalListQuery): Promise<{ configured: boolean; items: MalItem[]; more: boolean }>;
}

let transport: MalTransport | undefined;
let unavailableUntil = 0;
const memory = new Map<number, { at: number; item: MalItem }>();
const TTL = 6 * 3600000;
/** `undefined` desactiva la fuente (sin sesión): todo vuelve a las fuentes de respaldo. */
export function setMalTransport(next?: MalTransport) { transport = next; unavailableUntil = 0; memory.clear(); queue.clear(); }
export const malOfficialReady = () => !!transport && Date.now() >= unavailableUntil;

const TYPE: Record<string, string> = { tv: "TV", movie: "Movie", ova: "OVA", ona: "ONA", special: "Special", tv_special: "TV Special", music: "Music", cm: "CM", pv: "PV" };
const STATUS: Record<string, string> = { finished_airing: "Finished Airing", currently_airing: "Currently Airing", not_yet_aired: "Not yet aired" };
/** Misma forma que una ficha de Jikan, para reutilizar todo el código que ya la entiende. */
export function malShape(m: MalItem): MalAnime {
  return {
    mal_id: m.id, title: m.title, title_english: m.en, title_japanese: m.ja, title_synonyms: m.synonyms,
    type: m.mediaType ? TYPE[m.mediaType] ?? m.mediaType.toUpperCase() : null, episodes: m.episodes,
    status: m.status ? STATUS[m.status] ?? "" : "", aired: { from: m.startDate }, year: m.year, season: m.season,
    synopsis: m.synopsis, images: m.picture ? { jpg: { large_image_url: m.picture, image_url: m.picture } } : undefined,
    score: m.mean, scored_by: m.votes, members: m.members, duration: m.durationMin ? m.durationMin + " min" : undefined,
    source: m.source?.replace(/_/g, " ") ?? undefined, genres: m.genres.map((name) => ({ name })), studios: m.studios.map((name) => ({ name })),
  };
}

// 401 = sin sesión; «configured: false» = falta el secreto. Ninguno es una caída de MAL: se espera sin contar fallos.
const quiet = (error: unknown) => (error as { status?: unknown } | null)?.status === 401 || /BackendUnavailable/.test(String((error as { name?: unknown } | null)?.name));
async function guarded<T extends { configured: boolean }>(run: (t: MalTransport) => Promise<T>): Promise<T | null> {
  const t = transport;
  if (!t || Date.now() < unavailableUntil) return null;
  try {
    return await providerCall(MAL_OFFICIAL, async () => {
      const value = await run(t);
      if (!value.configured) throw Object.assign(new Error("MAL sin configurar"), { unconfigured: true });
      return value;
    }, (e) => quiet(e) || !!(e as { unconfigured?: boolean } | null)?.unconfigured);
  } catch (e) {
    if (quiet(e)) unavailableUntil = Date.now() + 5 * 60000;
    else if ((e as { unconfigured?: boolean } | null)?.unconfigured) unavailableUntil = Date.now() + 30 * 60000;
    return null;
  }
}

// Las fichas pedidas en el mismo instante viajan juntas (hasta 20 por consulta).
const queue = new Map<number, { resolve: (v: MalItem | null) => void }[]>();
let timer: ReturnType<typeof setTimeout> | undefined;
async function flush() {
  timer = undefined;
  const ids = [...queue.keys()].slice(0, 20);
  const waiting = ids.map((id) => [id, queue.get(id)!] as const);
  for (const id of ids) queue.delete(id);
  if (queue.size) timer = setTimeout(() => void flush(), 0);
  const result = await guarded((t) => t.anime(ids));
  for (const [id, list] of waiting) {
    const item = result?.items.find((x) => x.id === id) ?? null;
    if (item) memory.set(id, { at: Date.now(), item });
    for (const w of list) w.resolve(item);
  }
  if (memory.size > 600) for (const key of [...memory.keys()].slice(0, 100)) memory.delete(key);
}
/** Ficha oficial o `null` si la fuente no está disponible ahora: quien llama usa entonces su respaldo. Nunca lanza. */
export function officialAnime(id: number, force = false): Promise<MalItem | null> {
  if (!malOfficialReady() || !Number.isSafeInteger(id) || id <= 0) return Promise.resolve(null);
  const hit = memory.get(id);
  if (hit && !force && Date.now() - hit.at < TTL) return Promise.resolve(hit.item);
  return new Promise((resolve) => {
    const list = queue.get(id);
    if (list) list.push({ resolve }); else queue.set(id, [{ resolve }]);
    timer ??= setTimeout(() => void flush(), 25);
  });
}
export async function officialList(q: MalListQuery): Promise<{ items: MalItem[]; more: boolean } | null> {
  const r = await guarded((t) => t.list(q));
  if (!r) return null;
  for (const item of r.items) if (!memory.has(item.id)) memory.set(item.id, { at: Date.now() - TTL / 2, item });
  return r;
}
