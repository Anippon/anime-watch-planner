// Cola de traducción de la biblioteca (lógica pura): incremental, sin duplicados, persistente, cancelable y reanudable.
import { canonicalText, detectLang, NoProviderError, textHash } from "./translate-core";

export interface QueueItem { hash: string; text: string; names: string[]; priority: number; at: number; tries: number; force?:boolean; provider?:"gemini" }
export interface QueueStatus {
  state: "idle" | "running" | "paused" | "waiting";
  pending: number; done: number; failed: number;
  /** Por qué espera o el último error, en lenguaje llano. */
  message?: string; current?: string; currentProvider?:"gemini"|"automatic"; lastCompleted?: string; lastFailed?: string; updatedAt: number;
}
export interface QueueDeps {
  /** Traduce y guarda. Lanza `NoProviderError` si ahora no hay traductor; cualquier otro error cuenta como intento fallido. */
  translate: (item: QueueItem) => Promise<void>;
  /** ¿Ya hay traducción guardada para esa huella? */
  has: (hash: string) => Promise<boolean>;
  save: (item: QueueItem) => Promise<unknown>;
  remove: (hash: string) => Promise<unknown>;
  load: () => Promise<QueueItem[]>;
  /** Pausa breve entre textos para no ocupar el teléfono de forma continua. */
  rest?: () => Promise<void>;
  onChange?: (status: QueueStatus) => void;
  now?: () => number;
  maxTries?: number;
  maxPending?: number;
}
/** Prioridades: 0 ficha abierta por el usuario, 1 obra activa del calendario, 2 resto de la biblioteca, 3 texto secundario. */
export function createTranslationQueue(deps: QueueDeps) {
  const items = new Map<string, QueueItem>();
  const now = deps.now ?? Date.now;
  let state: QueueStatus["state"] = "idle", message: string | undefined, current: string | undefined, currentProvider: "gemini" | "automatic" | undefined, lastCompleted: string | undefined, lastFailed: string | undefined, done = 0, failed = 0;
  let loop: Promise<void> | undefined, paused = false, restored: Promise<void> | undefined;
  const status = (): QueueStatus => ({ state, pending: items.size, done, failed, message, current, currentProvider, lastCompleted, lastFailed, updatedAt: now() });
  const emit = () => deps.onChange?.(status());
  const next = () => { let best: QueueItem | undefined; for (const i of items.values()) if (!best || i.priority < best.priority || (i.priority === best.priority && i.at < best.at)) best = i; return best; };

  /** Carga lo que quedó pendiente en la sesión anterior. */
  const restore = () => (restored ??= deps.load().then((saved) => { for (const i of saved) if (i?.hash && i.text && !items.has(i.hash)) items.set(i.hash, { ...i, names: i.names ?? [], tries: i.tries ?? 0 }); emit(); }).catch(() => undefined));

  /** `true` si el texto quedó en cola; `false` si no hacía falta (vacío, ya en español, ya traducido o ya en cola). */
  async function add(raw: string | null | undefined, names: string[] = [], priority = 2, options:{force?:boolean;provider?:"gemini"}={}): Promise<boolean> {
    if (!raw) return false;
    const text = canonicalText(raw);
    if (!text || detectLang(text) === "es") return false;
    const hash = textHash(text);
    await restore();
    const queued = items.get(hash);
    if (queued) {
      let changed=false;
      if(priority<queued.priority){queued.priority=priority;changed=true;}
      if(options.force&&!queued.force){queued.force=true;queued.provider=options.provider;queued.tries=0;changed=true;}
      if(changed)void deps.save(queued);
      return false;
    }
    if (!options.force && await deps.has(hash)) return false;
    if (items.size >= (deps.maxPending ?? 4000)) return false;
    const item: QueueItem = { hash, text, names: names.filter(Boolean).slice(0, 12), priority, at: now(), tries: 0, ...options };
    items.set(hash, item);
    await deps.save(item);
    emit();
    return true;
  }

  async function work() {
    await restore();
    state = "running"; message = undefined; emit();
    for (;;) {
      if (paused) { state = "paused"; break; }
      const item = next();
      if (!item) { current = undefined; currentProvider = undefined; state = "idle"; break; }
      current = item.names.find(Boolean) ?? "Sinopsis"; currentProvider = item.provider === "gemini" ? "gemini" : "automatic";
      emit();
      try {
        if (item.force || !(await deps.has(item.hash))) await deps.translate(item);
        items.delete(item.hash); await deps.remove(item.hash); lastCompleted = current; current = undefined; currentProvider = undefined; done++;
      } catch (e) {
        if (e instanceof NoProviderError) { current = undefined; currentProvider = undefined; state = "waiting"; message = e.message; break; }
        item.tries++; item.at = now();
        message = e instanceof Error ? e.message : "No se pudo traducir un texto.";
        if (item.tries >= (deps.maxTries ?? 3)) { items.delete(item.hash); await deps.remove(item.hash); lastFailed = current; current = undefined; currentProvider = undefined; failed++; }
        else await deps.save(item);
      }
      emit();
      await deps.rest?.();
    }
    current = undefined; currentProvider = undefined;
    emit();
  }
  /** Empieza o reanuda. Varias llamadas comparten el mismo recorrido. */
  function start(): Promise<void> {
    paused = false;
    return (loop ??= work().finally(() => { loop = undefined; }));
  }
  /** Detiene el recorrido tras el texto en curso; lo pendiente se conserva. */
  async function pause() { paused = true; if (loop) await loop; else { state = "paused"; emit(); } }
  /** Detiene y vacía la cola. Las traducciones ya guardadas no se tocan. */
  async function cancel() {
    paused = true; if (loop) await loop;
    await restore();
    for (const hash of [...items.keys()]) { items.delete(hash); await deps.remove(hash); }
    state = "idle"; message = undefined; emit();
  }
  return { add, start, pause, cancel, restore, status, isPaused: () => paused };
}
