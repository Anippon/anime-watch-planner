// Traductor local de Google ML Kit (en el teléfono, sin red ni cuota). El módulo nativo llega con el APK nuevo;
// con un APK anterior o en Quick view queda `null` y la app usa el respaldo o deja el texto original.
import { requireOptionalNativeModule } from "expo";
import { Directory, File, Paths } from "expo-file-system";
import type * as TranslationModule from "@hzblj/expo-translation";
import type { Lang } from "./translate-core";

const Native: typeof TranslationModule | null = requireOptionalNativeModule("ExpoTranslation") ? require("@hzblj/expo-translation") : null;
export const mlkitAvailable = !!Native;

export type ModelLang = "en" | "es" | "ja";
export type ModelState = "installed" | "missing" | "downloading" | "failed" | "unavailable";
export type Models = Record<ModelLang, ModelState>;
export const MODEL_NAMES: Record<ModelLang, string> = { en: "Inglés", es: "Español", ja: "Japonés" };
/** Tamaño aproximado que Google indica por modelo; se usa solo si no se puede medir en el teléfono. */
export const MODEL_ESTIMATE_BYTES = 30 * 1024 * 1024;

const busy = new Set<ModelLang>(), broken = new Map<ModelLang, string>();
let installed: Set<string> | undefined, checkedAt = 0;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((fn) => fn());
export function subscribeModels(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; }

async function downloaded(fresh = false): Promise<Set<string>> {
  if (!Native) return new Set();
  if (!installed || fresh || Date.now() - checkedAt > 60000) {
    try { installed = new Set((await Native.Translation.getDownloadedLanguagesAsync()).map((l) => l.slice(0, 2).toLowerCase())); checkedAt = Date.now(); }
    catch { installed ??= new Set(); }
  }
  return installed;
}
export async function modelStates(fresh = false): Promise<Models> {
  if (!Native) return { en: "unavailable", es: "unavailable", ja: "unavailable" };
  const got = await downloaded(fresh);
  const one = (l: "es" | "ja"): ModelState => (got.has(l) ? "installed" : busy.has(l) ? "downloading" : broken.has(l) ? "failed" : "missing");
  // El inglés viene dentro de ML Kit: es el idioma puente y no se descarga ni se borra.
  return { en: "installed", es: one("es"), ja: one("ja") };
}
export const modelError = (l: ModelLang) => broken.get(l);

/** Descarga los modelos que falten, uno tras otro. Varias llamadas comparten la misma descarga. */
let downloading: Promise<Models> | undefined;
export function downloadModels(wifiOnly: boolean, only?: ("es" | "ja")[]): Promise<Models> {
  return (downloading ??= (async () => {
    if (!Native) return modelStates();
    for (const lang of only ?? (["es", "ja"] as const)) {
      if ((await downloaded(true)).has(lang)) continue;
      busy.add(lang); broken.delete(lang); changed();
      try { await Native.Translation.downloadAsync(lang === "es" ? { from: "en", to: "es", wifiOnly } : { from: "ja", to: "en", wifiOnly }); }
      catch (e) { broken.set(lang, e instanceof Error ? e.message : "No se pudo descargar el modelo."); }
      finally { busy.delete(lang); await downloaded(true); changed(); }
    }
    return modelStates(true);
  })().finally(() => { downloading = undefined; }));
}
export async function deleteModel(lang: "es" | "ja"): Promise<boolean> {
  if (!Native) return false;
  try { const ok = await Native.Translation.deleteDownloadedLanguageAsync(lang); await downloaded(true); changed(); return ok; }
  catch { return false; }
}

const source = (from: Lang) => (from === "ja" ? "ja" : "en");
/** ¿Puede traducir ya, sin red, desde ese idioma al español? */
export async function mlkitReady(from: Lang): Promise<boolean> {
  if (!Native) return false;
  const got = await downloaded();
  return got.has("es") && (source(from) === "en" || got.has("ja"));
}
export async function mlkitSend(chunk: string, from: Lang): Promise<string> {
  if (!Native) throw new Error("Traductor local no incluido en esta instalación.");
  // `download: false`: traducir nunca descarga por sorpresa. Ajustes instala ja→en y en→es;
  // se encadenan aquí para usar exactamente esos modelos también sin conexión.
  if (from === "ja") {
    const english = (await Native.Translation.translateAsync(chunk, { from: "ja", to: "en", download: false })).text;
    return (await Native.Translation.translateAsync(english, { from: "en", to: "es", download: false })).text;
  }
  return (await Native.Translation.translateAsync(chunk, { from: "en", to: "es", download: false })).text;
}

function folderBytes(dir: Directory, depth = 0): number {
  let total = 0;
  for (const entry of dir.list()) total += entry instanceof File ? entry.size ?? 0 : depth < 4 ? folderBytes(entry, depth + 1) : 0;
  return total;
}
/** Espacio real que ocupan los modelos en el teléfono, o `undefined` si no se puede medir. */
export function modelBytes(): number | undefined {
  if (!Native) return undefined;
  try {
    const dir = new Directory(Paths.document.parentDirectory, "no_backup", "com.google.mlkit.translate.models");
    return dir.exists ? folderBytes(dir) : undefined;
  } catch { return undefined; }
}
