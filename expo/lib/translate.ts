// Traducción automática al español con caché persistente en SQLite. Proveedor gratuito y sin clave: MyMemory, consultado desde el teléfono.
import { getCache, putCache } from "./cache-db";
import { publicJson } from "./public-api";
import { canonicalText, textHash, translateOnce, type Lang, type TranslationEntry } from "./translate-core";

export type { TranslationEntry } from "./translate-core";
export const TRANSLATION_PROVIDER = "MyMemory";
const KEY = "tr1:es:", SETTINGS = "tr-settings-v1", QUOTA = "tr-quota-v1";
/** Límite propio por día y teléfono, por debajo del gratuito del proveedor (5.000 caracteres). */
export const DAILY_CHARS = 4500;

export interface TranslationSettings { auto: boolean }
let settings: TranslationSettings | undefined;
export async function translationSettings(): Promise<TranslationSettings> {
  settings ??= { auto: true, ...((await getCache<Partial<TranslationSettings>>(SETTINGS)) ?? {}) };
  return settings;
}
export async function setTranslationSettings(next: TranslationSettings) { settings = next; await putCache(SETTINGS, next); }

type Quota = { day: string; used: number; pausedUntil?: number };
const today = () => new Date().toISOString().slice(0, 10);
export async function translationQuota(): Promise<Quota> {
  const q = await getCache<Quota>(QUOTA);
  return q && q.day === today() ? q : { day: today(), used: 0 };
}

async function send(chunk: string, from: Lang): Promise<string> {
  const quota = await translationQuota();
  if ((quota.pausedUntil ?? 0) > Date.now() || quota.used + chunk.length > DAILY_CHARS) throw new Error("Límite diario de traducción alcanzado; continúa mañana.");
  const r = await publicJson<{ responseData?: { translatedText?: string }; responseStatus?: number | string; quotaFinished?: boolean }>(
    "https://api.mymemory.translated.net/get?q=" + encodeURIComponent(chunk) + "&langpair=" + (from === "ja" ? "ja" : "en") + "|es", {}, 12000);
  if (r.quotaFinished || Number(r.responseStatus) !== 200 || !r.responseData?.translatedText || /MYMEMORY WARNING|QUERY LENGTH LIMIT/i.test(r.responseData.translatedText)) {
    if (r.quotaFinished || Number(r.responseStatus) === 429) await putCache(QUOTA, { ...quota, pausedUntil: Date.now() + 12 * 3600000 });
    throw new Error("El traductor no devolvió una traducción válida.");
  }
  await putCache(QUOTA, { ...quota, used: quota.used + chunk.length });
  return r.responseData.translatedText;
}

const memory = new Map<string, TranslationEntry>();
const running = new Map<string, Promise<TranslationEntry | null>>();
const read = async (hash: string) => memory.get(hash) ?? (await getCache<TranslationEntry>(KEY + hash));
/** Traducción ya guardada (sirve sin conexión). No consulta la red. */
export async function savedTranslation(raw: string): Promise<TranslationEntry | undefined> {
  const hit = await read(textHash(canonicalText(raw)));
  if (hit) memory.set(hit.hash, hit);
  return hit;
}
/** Traduce y guarda. `null` si el texto ya está en español. Peticiones iguales simultáneas comparten una sola consulta. */
export function translateText(raw: string, names: string[] = []): Promise<TranslationEntry | null> {
  const hash = textHash(canonicalText(raw));
  const active = running.get(hash);
  if (active) return active;
  const job = translateOnce(raw, names, {
    send, read, provider: TRANSLATION_PROVIDER,
    write: async (entry) => { memory.set(entry.hash, entry); if (memory.size > 200) memory.delete(memory.keys().next().value!); await putCache(KEY + entry.hash, entry); },
  }).then((r) => ("original" in r ? null : r)).finally(() => running.delete(hash));
  running.set(hash, job);
  return job;
}
/** Para la precarga: traduce en silencio si la traducción automática está activa y queda cupo. Nunca lanza. */
export async function translateQuietly(raw: string | null | undefined, names: string[] = []): Promise<boolean> {
  if (!raw || !(await translationSettings()).auto) return false;
  try { await translateText(raw, names); return true; } catch { return false; }
}
