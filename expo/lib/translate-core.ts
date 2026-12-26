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

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Sustituye nombres propios por marcas neutras antes de traducir y los repone después, para que «Kyo Soma» no se traduzca ni se deforme. */
export function protectNames(text: string, names: string[]): { text: string; restore: (translated: string) => string } {
  const list = [...new Set(names.map((n) => n.trim()).filter((n) => n.length >= 3 && /\p{L}/u.test(n)))].sort((a, b) => b.length - a.length).slice(0, 40);
  const used: string[] = [];
  let out = text;
  for (const name of list) {
    const re = new RegExp("(?<![\\p{L}\\p{N}])" + escapeRe(name) + "(?![\\p{L}\\p{N}])", "gu");
    if (!re.test(out)) continue;
    const index = used.push(name) - 1;
    out = out.replace(re, `Qz${index}Q`);
  }
  return { text: out, restore: (translated) => translated.replace(/Q\s?z\s?(\d+)\s?Q/gi, (m, n: string) => used[Number(n)] ?? m) };
}

export const decodeEntities = (s: string) => s.replace(/&#(\d+);/g, (_, n: string) => String.fromCharCode(Number(n))).replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");

export interface TranslationEntry { hash: string; text: string; provider: string; from: Lang; at: number }
export interface TranslateDeps {
  /** Traduce un trozo. Lanza si el proveedor falla. */
  send: (chunk: string, from: Lang) => Promise<string>;
  read: (hash: string) => Promise<TranslationEntry | undefined>;
  write: (entry: TranslationEntry) => Promise<void>;
  provider: string;
  now?: () => number;
}
/** Traduce un texto una sola vez por versión del original. Si un trozo falla no se guarda nada parcial. */
export async function translateOnce(raw: string, names: string[], deps: TranslateDeps): Promise<TranslationEntry | { original: true; from: Lang }> {
  const text = canonicalText(raw);
  const from = detectLang(text);
  if (!text || from === "es") return { original: true, from };
  const hash = textHash(text);
  const hit = await deps.read(hash);
  if (hit) return hit;
  const guarded = protectNames(text, names);
  let result = "";
  for (const chunk of splitChunks(guarded.text)) {
    const translated = decodeEntities(await deps.send(chunk.text, from)).trim();
    if (!translated) throw new Error("Traducción vacía");
    result += translated + chunk.sep;
  }
  const entry: TranslationEntry = { hash, text: guarded.restore(result).trim(), provider: deps.provider, from, at: (deps.now ?? Date.now)() };
  await deps.write(entry);
  return entry;
}
