// La IA integrada es el único proveedor de traducción automática. Las traducciones quedan guardadas en el teléfono.
// Los textos traducidos antes por proveedores retirados se sustituyen cuando la IA puede procesarlos.
import { countCache, deleteCache, getCache, listCache, putCache, putCacheVerified, storageHealth, type StorageHealth } from "./cache-db";
import { deviceOffline } from "./connectivity";
import { backupKv } from "./kv-backup";
import { cleanupLegacyGoogleTranslationModels } from "./translation-cleanup";
import { hasGuestPair, translateWithGemini } from "./agent-client";
import { canonicalText, durableTranslations, NoProviderError, textHash, translateVia, type StorageFailure, type TranslationEntry, type TranslationProvider } from "./translate-core";
import { createTranslationQueue, type QueueItem, type QueueStatus } from "./translate-queue";

export type { TranslationEntry } from "./translate-core";
export type { QueueStatus } from "./translate-queue";
export const AI_TRANSLATION_PROVIDER = "IA integrada · Gemini prioritario";
const KEY = "tr1:es:", QKEY = "trq1:", SETTINGS = "tr-settings-v1", FAILURES = "tr-storage-failures-v1", GEMINI_USAGE = "tr-gemini-usage-v1", QUEUE_STATUS = "tr-queue-status-v1";
const CLEANUP_KEY = "tr-legacy-google-model-cleanup-v1";
void (async () => {
  if (await loadSmall<boolean>(CLEANUP_KEY)) return;
  if (await cleanupLegacyGoogleTranslationModels()) await saveSmall(CLEANUP_KEY, true);
})().catch(() => undefined);

/** Ajustes pequeños: se guardan en los dos almacenamientos para que ninguno dependa del otro. */
async function loadSmall<T>(key: string): Promise<T | undefined> { return (await getCache<T>(key)) ?? ((await backupKv.get(key)) as T | undefined); }
async function saveSmall(key: string, value: unknown) { const a = await putCache(key, value), b = await backupKv.put(key, value); return a || b; }

export interface TranslationSettings { auto: boolean; /** El usuario pausó la traducción de la biblioteca. */ queuePaused: boolean }
let settings: TranslationSettings | undefined;
export async function translationSettings(): Promise<TranslationSettings> {
  settings ??= { auto: true, queuePaused: false, ...((await loadSmall<Partial<TranslationSettings>>(SETTINGS)) ?? {}) };
  return settings;
}
export async function setTranslationSettings(next: Partial<TranslationSettings>) {
  settings = { ...(await translationSettings()), ...next };
  await saveSmall(SETTINGS, settings);
  return settings;
}

const today = () => new Date().toISOString().slice(0, 10);
export type GeminiUsage = { day: string; confirmedCalls: number; lastRemaining?: number; lastModel?: string; lastAt?: number };
async function recordGeminiCall(remaining:number,model:string){
  const old=await loadSmall<GeminiUsage>(GEMINI_USAGE);const day=today();
  await saveSmall(GEMINI_USAGE,{day,confirmedCalls:old?.day===day?(old.confirmedCalls??0)+1:1,lastRemaining:remaining,lastModel:model,lastAt:Date.now()});
  notify();
}
export async function geminiTranslationUsage():Promise<GeminiUsage>{const value=await loadSmall<GeminiUsage>(GEMINI_USAGE);return value?.day===today()?value:{day:today(),confirmedCalls:0};}
const gemini: TranslationProvider = {
  name: AI_TRANSLATION_PROVIDER, maxChunk: 5000,
  ready: async () => !deviceOffline() && await hasGuestPair().catch(() => false),
  send: async (chunk) => {
    try{const result=await translateWithGemini(chunk);await recordGeminiCall(result.remaining,result.model);return result.text;}
    catch(e){
      if(e instanceof Error&&/Límite gratuito alcanzado|No hay modelos gratuitos habilitados|Los proveedores no respondieron|No se pudo verificar tu cuenta/i.test(e.message))throw new NoProviderError(e.message);
      throw e;
    }
  },
};
const providers = [gemini];

/** Por qué no se puede traducir ahora, en palabras del usuario. */
async function blockedReason(): Promise<string> {
  if (deviceOffline()) return "No hay conexión para consultar la IA integrada. El texto original sigue disponible.";
  if (!(await hasGuestPair().catch(() => false))) return "Vincula la IA integrada en Cuenta y ajustes para traducir. El texto original sigue disponible.";
  return "La IA integrada no está disponible ahora. El texto original sigue disponible.";
}

let failures: StorageFailure[] | undefined;
async function storageFailures(): Promise<StorageFailure[]> { return (failures ??= ((await backupKv.get(FAILURES)) as StorageFailure[] | undefined) ?? []); }
function reportFailure(f: StorageFailure) {
  void storageFailures().then((list) => { list.unshift(f); list.length = Math.min(list.length, 20); void backupKv.put(FAILURES, list); notify(); });
}
const store = durableTranslations(KEY, { get: (k) => getCache<unknown>(k), put: putCacheVerified }, backupKv, reportFailure);

export type TranslationResult = TranslationEntry & { /** La traducción se muestra pero no se pudo guardar en el teléfono. */ unsaved?: boolean };
/** Traducción ya guardada (sirve sin conexión y no depende de cuotas ni del proveedor). No traduce nada. */
export const savedTranslation = (raw: string): Promise<TranslationEntry | undefined> => store.read(textHash(canonicalText(raw)));

const running = new Map<string, Promise<TranslationResult | null>>();
/** Traduce y guarda. `null` si el texto ya está en español. Peticiones iguales simultáneas comparten una sola traducción. `force` rehace una traducción guardada a petición del usuario. */
export function translateText(raw: string, names: string[] = [], opts: { force?: boolean; provider?: "gemini" } = {}): Promise<TranslationResult | null> {
  const hash = textHash(canonicalText(raw)) + (opts.force ? ":f" : "") + (opts.provider ? ":"+opts.provider : "");
  const active = running.get(hash);
  if (active) return active;
  const job = translateVia(raw, names, opts.provider === "gemini" ? [gemini] : providers, store, opts)
    .then((r): TranslationResult | null => ("original" in r ? null : r.saved ? r.entry : { ...r.entry, unsaved: true }))
    .catch(async (e) => { throw e instanceof NoProviderError && opts.provider !== "gemini" ? new NoProviderError(await blockedReason()) : e; })
    .finally(() => { running.delete(hash); notify(); });
  running.set(hash, job);
  return job;
}

let last: QueueStatus = { state: "idle", pending: 0, done: 0, failed: 0, updatedAt: 0 };
void loadSmall<QueueStatus>(QUEUE_STATUS).then(saved=>{if(saved&&saved.updatedAt>last.updatedAt){last=saved;notify();}}).catch(()=>undefined);
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((fn) => fn());
export function subscribeTranslation(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; }
const queue = createTranslationQueue({
  translate: async (item: QueueItem) => {
    const r = await translateText(item.text, item.names, item.provider === "gemini" ? { force: true, provider: "gemini" } : {});
    if (r?.unsaved) throw new Error("No se pudo guardar la traducción en el teléfono.");
  },
  has: async (hash) => !!(await store.read(hash)),
  save: (item) => putCache(QKEY + item.hash, item),
  remove: (hash) => deleteCache(QKEY + hash),
  load: () => listCache<QueueItem>(QKEY),
  // Un texto cada vez y un respiro entre textos: no acapara el procesador ni la batería.
  rest: () => new Promise((r) => setTimeout(r, 60)),
  onChange: (s) => { last = s; void saveSmall(QUEUE_STATUS,s); notify(); },
});
export const queueStatus = (): QueueStatus => last;
// La cola se reanuda cuando cambia la conectividad o la cuenta vuelve a estar vinculada.

/** Empieza o reanuda la traducción de la biblioteca si la traducción automática está activa y el usuario no la pausó. */
export async function resumeTranslationQueue(): Promise<void> {
  const s = await translationSettings();
  await queue.restore();
  if (!s.auto || s.queuePaused) return;
  void queue.start().catch(() => undefined);
}
/** Deja un texto en la cola de la biblioteca. Nunca lanza. Prioridad: 1 obra activa del calendario, 2 resto, 3 texto secundario. */
export async function enqueueTranslation(raw: string | null | undefined, names: string[] = [], priority = 2): Promise<boolean> {
  try {
    if (!(await translationSettings()).auto) return false;
    const previous = raw ? await savedTranslation(raw) : undefined;
    const migrate = !!previous && previous.provider !== AI_TRANSLATION_PROVIDER;
    const added = await queue.add(raw, names, priority, migrate ? { force: true, provider: "gemini" } : {});
    if (added) void resumeTranslationQueue();
    return added;
  } catch { return false; }
}
/** Explicit request: retranslate one saved synopsis with Gemini and replace its cached Spanish text. */
export async function enqueueGeminiTranslation(raw:string|null|undefined,names:string[]=[],priority=2,start=true):Promise<boolean>{
  try{
    if(raw&&(await savedTranslation(raw))?.provider===gemini.name)return false;
    const added=await queue.add(raw,names,priority,{force:true,provider:"gemini"});
    if(added&&start)void queue.start().catch(()=>undefined);
    return added;
  }catch{return false;}
}
export function startGeminiTranslationQueue(){return queue.start();}
export async function pauseTranslationQueue() { await setTranslationSettings({ queuePaused: true }); await queue.pause(); }
export async function continueTranslationQueue() { await setTranslationSettings({ queuePaused: false }); await resumeTranslationQueue(); }
/** Vacía la cola pendiente. Las traducciones ya guardadas se conservan. */
export const cancelTranslationQueue = () => queue.cancel();
/** Detiene el recorrido sin cambiar la preferencia (por ejemplo al pasar la app a segundo plano). */
export const idleTranslationQueue = () => queue.pause();

export interface TranslationOverview {
  saved?: { rows: number; bytes: number }; savedInBackup: number;
  queue: QueueStatus; settings: TranslationSettings;
  health: StorageHealth; failures: StorageFailure[];
  geminiSaved: number; geminiRecent: { names: string[]; at: number }[]; geminiPending: number; geminiUsage: GeminiUsage;
}
export async function translationOverview(): Promise<TranslationOverview> {
  await queue.restore();
  const savedTranslations=await listCache<TranslationEntry>(KEY,10000);
  const geminiTranslations=savedTranslations.filter(entry=>entry.provider===gemini.name);
  const pendingTranslations=await listCache<QueueItem>(QKEY,10000);
  return {
    saved: await countCache(KEY), savedInBackup: await backupKv.count(KEY), queue: queue.status(),
    settings: await translationSettings(), health: storageHealth(), failures: [...(await storageFailures())],
    geminiSaved:geminiTranslations.length,
    geminiRecent:geminiTranslations.filter(entry=>entry.names?.length).sort((a,b)=>b.at-a.at).slice(0,8).map(entry=>({names:entry.names??[],at:entry.at})),
    geminiPending:pendingTranslations.filter(item=>item.provider==="gemini").length,
    geminiUsage:await geminiTranslationUsage(),
  };
}
/** Prueba real de guardado: escribe, relee y borra una fila en cada almacenamiento. */
export async function storageSelfTest(): Promise<{ sqlite: boolean; backup: boolean }> {
  const key = "tr-selftest", value = { at: Date.now(), text: "prueba ñ 日本語" };
  const sqlite = await putCacheVerified(key, value);
  if (sqlite) await deleteCache(key);
  const backup = await backupKv.put(key, value);
  if (backup) await backupKv.remove(key);
  if (!sqlite || !backup) reportFailure({ key, at: Date.now(), where: !sqlite && !backup ? "ambos" : !sqlite ? "sqlite" : "respaldo" });
  return { sqlite, backup };
}
