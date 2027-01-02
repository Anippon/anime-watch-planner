// Lógica pura de traducción (sin red ni módulos nativos): idioma, huella del texto, troceo y protección de nombres propios.
export type Lang = "es" | "en" | "ja" | "other";

const ES = /\b(el|la|los|las|una|unos|del|que|con|para|por|pero|como|más|su|sus|se|es|está|son|cuando|donde|mientras|también|sin|sobre|entre|hasta|desde|muy|ya)\b/g;
const EN = /\b(the|and|of|to|is|in|that|with|for|his|her|their|but|as|who|when|while|from|into|was|are|has|have|this|after|by|an)\b/g;
export function detectLang(text: string): Lang {
  const sample = text.slice(0, 1200).toLowerCase();
  const letters = sample.replace(/[^\p{L}]/gu, "").length || 1;
  const japanese = (sample.match(/[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/gu) ?? []).length;
  if (japanese / letters > 0.2) return "ja";
  const es = (sample.match(ES) ?? []).length + (sample.match(/[¿¡ñ]/g) ?? []).length * 2;
  const en = (sample.match(EN) ?? []).length;
  if (es >= 2 && es > en) return "es";
  if (en >= 2 && en >= es) return "en";
  return "other";
}

/** Mismo texto para todas las pantallas: sin etiquetas, con párrafos conservados. De él sale la huella de la caché. */
export function canonicalText(raw: string): string {
  return raw.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/[ \t\u00a0]+/g, " ").replace(/ ?\n[ \n]*/g, (m) => ((m.match(/\n/g) ?? []).length > 1 ? "\n\n" : "\n")).trim();
}

/** Huella estable del texto de origen: si la fuente cambia una letra, la huella cambia y se vuelve a traducir solo ese texto. */
export function textHash(text: string): string {
  let a = 0x811c9dc5, b = 0x01000193;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193) >>> 0;
    b = Math.imul(b + c, 0x5bd1e995) >>> 0; b ^= b >>> 15;
  }
  return a.toString(16).padStart(8, "0") + (b >>> 0).toString(16).padStart(8, "0") + text.length.toString(36);
}

/** Trozos de tamaño acotado, cortando por párrafo y frase. `sep` es lo que hay que volver a poner después de cada trozo. */
export function splitChunks(text: string, max = 450): { text: string; sep: string }[] {
  const out: { text: string; sep: string }[] = [];
  const paragraphs = text.split(/(\n+)/);
  for (let i = 0; i < paragraphs.length; i += 2) {
    const paragraph = paragraphs[i] ?? "", sep = paragraphs[i + 1] ?? "";
    if (!paragraph.trim()) { if (out.length) out[out.length - 1]!.sep += sep; continue; }
    const sentences = paragraph.match(/[^.!?。！？]+[.!?。！？]*\s*/g) ?? [paragraph];
    let current = "";
    const flush = (end: string) => { if (current.trim()) out.push({ text: current.trim(), sep: end }); current = ""; };
    for (const sentence of sentences) {
      if ((current + sentence).length > max) flush(" ");
      if (sentence.length > max) {
        // Frase más larga que el límite: se corta entre palabras, nunca por la mitad de una.
        let piece = "";
        for (const word of sentence.split(/(\s+)/)) {
          if ((piece + word).length > max && piece.trim()) { out.push({ text: piece.trim(), sep: " " }); piece = ""; }
          piece += word;
        }
        current = piece;
        continue;
      }
      current += sentence;
    }
    flush(sep);
    if (out.length && !current) out[out.length - 1]!.sep = sep;
  }
  return out;
}

/** Biografías de AniList: sin los bloques marcados como spoiler (`~!…!~`) y sin marcas de formato. */
export function cleanBiography(raw: string): string {
  return canonicalText(raw.replace(/~!([\s\S]*?)!~/g, "").replace(/\[([^\]]+)\]\((?:https?:)?[^)]*\)/g, "$1").replace(/(\*\*|__|~~~|~~)/g, "").replace(/^#+\s*/gm, ""))
    .replace(/\n{3,}/g, "\n\n").trim();
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const MARK = /Q\s?z\s?(\d+)\s?Q/gi;
/** Sustituye nombres propios por marcas neutras antes de traducir y los repone después, para que «Kyo Soma» no se traduzca ni se deforme. */
export function protectNames(text: string, names: string[]): { text: string; marks: number; restore: (translated: string) => string; intact: (translated: string) => boolean } {
  const list = [...new Set(names.map((n) => n.trim()).filter((n) => n.length >= 3 && /\p{L}/u.test(n)))].sort((a, b) => b.length - a.length).slice(0, 40);
  const used: string[] = [];
  let out = text, marks = 0;
  for (const name of list) {
    const re = new RegExp("(?<![\\p{L}\\p{N}])" + escapeRe(name) + "(?![\\p{L}\\p{N}])", "gu");
    const found = out.match(re);
    if (!found) continue;
    marks += found.length;
    const index = used.push(name) - 1;
    out = out.replace(re, `Qz${index}Q`);
  }
  return {
    text: out, marks,
    restore: (translated) => translated.replace(MARK, (m, n: string) => used[Number(n)] ?? m),
    // El traductor conservó todas las marcas: ninguna se perdió ni se inventó un número que no existe.
    intact: (translated) => { const got = translated.match(MARK) ?? []; return got.length >= marks && got.every((m) => used[Number(m.replace(/\D/g, ""))] !== undefined); },
  };
}

export const decodeEntities = (s: string) => s.replace(/&#(\d+);/g, (_, n: string) => String.fromCharCode(Number(n))).replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");

export interface TranslationEntry { hash: string; text: string; provider: string; from: Lang; at: number; names?: string[] }
export interface TranslationStore {
  read: (hash: string) => Promise<TranslationEntry | undefined>;
  /** `false` si no quedó guardada en ningún almacenamiento del teléfono. */
  write: (entry: TranslationEntry) => Promise<boolean | void>;
  now?: () => number;
}
export interface TranslationProvider {
  name: string;
  /** Tamaño máximo de cada trozo enviado. */
  maxChunk: number;
  /** `false` si ahora no puede traducir desde ese idioma (modelo sin descargar, sin red, cuota agotada…). */
  ready: (from: Lang) => Promise<boolean>;
  /** Traduce un trozo. Lanza si falla. */
  send: (chunk: string, from: Lang) => Promise<string>;
}
/** Ningún traductor puede trabajar ahora; no es un fallo del texto, así que la cola espera en vez de descartarlo. */
export class NoProviderError extends Error { constructor(message = "Ningún traductor está disponible ahora.") { super(message); this.name = "NoProviderError"; } }
export type Translated = { entry: TranslationEntry; saved: boolean; cached: boolean } | { original: true; from: Lang };

async function runProvider(text: string, names: string[], from: Lang, p: TranslationProvider): Promise<string> {
  const pass = async (source: string) => {
    let result = "";
    for (const chunk of splitChunks(source, p.maxChunk)) {
      const translated = decodeEntities(await p.send(chunk.text, from)).trim();
      if (!translated) throw new Error("Traducción vacía");
      result += translated + chunk.sep;
    }
    return result;
  };
  const guarded = protectNames(text, names);
  const first = await pass(guarded.text);
  if (!guarded.marks || guarded.intact(first)) return guarded.restore(first).trim();
  // El traductor deformó las marcas de los nombres: se traduce sin ellas antes que guardar un texto con marcas rotas.
  return (await pass(text)).trim();
}

/**
 * Traduce un texto una sola vez por versión del original, con el primer traductor disponible de la lista.
 * Una traducción guardada nunca caduca: solo se rehace si cambia el original (otra huella) o con `force`.
 * Si un trozo falla no se guarda nada parcial y la traducción anterior, si existe, se conserva.
 */
export async function translateVia(raw: string, names: string[], providers: TranslationProvider[], store: TranslationStore, opts: { force?: boolean } = {}): Promise<Translated> {
  const text = canonicalText(raw);
  const from = detectLang(text);
  if (!text || from === "es") return { original: true, from };
  const hash = textHash(text);
  if (!opts.force) {
    const hit = await store.read(hash);
    if (hit) return { entry: hit, saved: true, cached: true };
  }
  let failure: unknown;
  for (const p of providers) {
    if (!(await p.ready(from).catch(() => false))) continue;
    try {
      const entry: TranslationEntry = { hash, text: await runProvider(text, names, from, p), provider: p.name, from, at: (store.now ?? Date.now)(), names: names.filter(Boolean).slice(0, 12) };
      return { entry, saved: (await store.write(entry)) !== false, cached: false };
    } catch (e) { failure = e; }
  }
  throw failure ?? new NoProviderError();
}

export interface TranslateDeps extends TranslationStore { send: (chunk: string, from: Lang) => Promise<string>; provider: string }
/** Un solo traductor (forma anterior, se conserva para las pruebas y los llamadores simples). */
export async function translateOnce(raw: string, names: string[], deps: TranslateDeps): Promise<TranslationEntry | { original: true; from: Lang }> {
  const r = await translateVia(raw, names, [{ name: deps.provider, maxChunk: 450, ready: async () => true, send: deps.send }], deps);
  return "original" in r ? r : r.entry;
}

export interface Kv { get: (key: string) => Promise<unknown>; put: (key: string, value: unknown) => Promise<boolean> }
export type StorageFailure = { key: string; at: number; where: "sqlite" | "respaldo" | "ambos" };
/**
 * Guardado duradero de traducciones: SQLite primero (escritura comprobada por quien implementa `put`), y si falla,
 * un segundo almacenamiento del teléfono. Lo leído del respaldo se intenta devolver a SQLite. Cada fallo se informa.
 */
export function durableTranslations(prefix: string, primary: Kv, backup: Kv, report: (f: StorageFailure) => void, now: () => number = Date.now): TranslationStore & { peek: (hash: string) => TranslationEntry | undefined } {
  const memory = new Map<string, TranslationEntry>();
  const keep = (e: TranslationEntry) => { memory.set(e.hash, e); if (memory.size > 300) memory.delete(memory.keys().next().value!); return e; };
  const valid = (v: unknown): v is TranslationEntry => !!v && typeof v === "object" && typeof (v as TranslationEntry).text === "string" && typeof (v as TranslationEntry).hash === "string";
  return {
    now,
    peek: (hash) => memory.get(hash),
    async read(hash) {
      const hot = memory.get(hash);
      if (hot) return hot;
      const main = await primary.get(prefix + hash).catch(() => undefined);
      if (valid(main)) return keep(main);
      const spare = await backup.get(prefix + hash).catch(() => undefined);
      if (!valid(spare)) return undefined;
      void primary.put(prefix + hash, spare).catch(() => false);
      return keep(spare);
    },
    async write(entry) {
      keep(entry);
      if (await primary.put(prefix + entry.hash, entry).catch(() => false)) return true;
      if (await backup.put(prefix + entry.hash, entry).catch(() => false)) { report({ key: prefix + entry.hash, at: now(), where: "sqlite" }); return true; }
      report({ key: prefix + entry.hash, at: now(), where: "ambos" });
      return false;
    },
  };
}
