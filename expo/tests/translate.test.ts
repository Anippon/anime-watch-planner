import { expect, test } from "bun:test";
import { canonicalText, detectLang, protectNames, splitChunks, textHash, translateOnce, type TranslationEntry } from "../lib/translate-core";

const EN = "Tohru Honda is an orphan who, after living in a tent, ends up staying with the Soma family. She discovers that they are cursed by the spirits of the zodiac.";
const store = () => {
  const map = new Map<string, TranslationEntry>();
  const sent: string[] = [];
  return { map, sent, deps: (send: (c: string) => Promise<string> = async (c) => "ES(" + c + ")") => ({ provider: "prueba", read: async (h: string) => map.get(h), write: async (e: TranslationEntry) => { map.set(e.hash, e); }, send: async (c: string) => { sent.push(c); return send(c); } }) };
};

test("detecta el idioma original y no traduce lo que ya está en español", async () => {
  expect(detectLang(EN)).toBe("en");
  expect(detectLang("Tras perder a su madre, Tohru descubre el secreto de la familia Sōma y su vida cambia para siempre.")).toBe("es");
  expect(detectLang("本田透は、母を亡くしてテントで暮らしていた。")).toBe("ja");
  const s = store();
  expect(await translateOnce("Tohru vive con los Sōma y descubre que están malditos por el zodiaco.", [], s.deps())).toEqual({ original: true, from: "es" });
  expect(s.sent).toEqual([]);
});

test("traduce una vez por versión del texto: no repite si no cambió y vuelve a traducir si la fuente lo cambia", async () => {
  const s = store();
  const first = await translateOnce(EN, [], s.deps());
  const calls = s.sent.length;
  expect("text" in first && first.text.startsWith("ES(")).toBe(true);
  // Mismo texto con etiquetas o espacios distintos: misma huella, sin consultas nuevas.
  await translateOnce(EN.replace("tent, ", "tent,  ") + "<br>", [], s.deps());
  expect(s.sent.length).toBe(calls);
  await translateOnce(EN + " A new sentence was added by the source.", [], s.deps());
  expect(s.sent.length).toBeGreaterThan(calls);
  expect(s.map.size).toBe(2);
});

test("un error del traductor no deja nada parcial guardado y se puede reintentar", async () => {
  const s = store();
  const long = Array.from({ length: 12 }, (_, i) => `Sentence number ${i} tells what the heroine does in the story and why it matters to the family.`).join(" ");
  let n = 0;
  expect(translateOnce(long, [], s.deps(async (c) => { if (++n === 2) throw new Error("HTTP 429"); return c; }))).rejects.toThrow("HTTP 429");
  await Promise.resolve();
  expect(s.map.size).toBe(0);
  const retry = await translateOnce(long, [], s.deps());
  expect("text" in retry).toBe(true);
  expect(s.map.size).toBe(1);
});

test("los nombres propios se protegen y se reponen aunque el traductor altere la marca", () => {
  const p = protectNames("Kyo Soma fights Yuki while Tohru Honda watches. Kyo Soma leaves.", ["Kyo Soma", "Tohru Honda", "Yuki", "ab"]);
  expect(p.text).not.toContain("Kyo Soma");
  expect(p.text).not.toContain("Tohru");
  const translated = p.text.replace("fights", "pelea con").replace(/Qz(\d)Q/g, "qz $1 q");
  expect(p.restore(translated)).toContain("Kyo Soma pelea con Yuki");
  expect(p.restore(translated)).toContain("Tohru Honda");
});

test("el troceo respeta el límite del proveedor y reconstruye los párrafos", () => {
  const text = canonicalText("First paragraph. It has two sentences.<br><br>\nSecond paragraph " + "word ".repeat(150) + "end.");
  const chunks = splitChunks(text, 200);
  expect(chunks.every((c) => c.text.length <= 200)).toBe(true);
  expect(chunks.length).toBeGreaterThan(3);
  const rebuilt = chunks.map((c) => c.text + c.sep).join("").trim();
  expect(rebuilt.replace(/\s+/g, " ")).toBe(text.replace(/\s+/g, " "));
  expect(rebuilt).toContain("sentences.\n\nSecond");
  expect(textHash("a")).not.toBe(textHash("b"));
  expect(textHash(text)).toBe(textHash(text));
});
