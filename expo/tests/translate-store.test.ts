import { expect, test } from "bun:test";
import { cleanBiography, durableTranslations, NoProviderError, textHash, canonicalText, translateVia, type Kv, type StorageFailure, type TranslationEntry, type TranslationProvider } from "../lib/translate-core";
import { createTranslationQueue, type QueueItem } from "../lib/translate-queue";

const EN = "Tohru Honda is an orphan who, after living in a tent, ends up staying with the Soma family. She discovers that they are cursed by the spirits of the zodiac.";
const JA = "本田透は、母を亡くしてテントで暮らしていた。草摩家の秘密を知ることになる。";
const kv = (works = true) => { const map = new Map<string, unknown>(); const k: Kv & { map: Map<string, unknown>; works: boolean } = { map, works, get: async (key) => map.get(key), put: async (key, v) => { if (!k.works) return false; map.set(key, JSON.parse(JSON.stringify(v))); return true; } }; return k; };
const provider = (name: string, ready: boolean | ((from: string) => boolean) = true, send: (c: string) => Promise<string> = async (c) => `${name}(${c})`) => {
  const sent: string[] = [];
  const p: TranslationProvider & { sent: string[] } = { name, maxChunk: 450, sent, ready: async (from) => (typeof ready === "function" ? ready(from) : ready), send: async (c) => { sent.push(c); return send(c); } };
  return p;
};
const disk = () => { const sqlite = kv(), backup = kv(), failures: StorageFailure[] = []; return { sqlite, backup, failures, open: () => durableTranslations("tr1:es:", sqlite, backup, (f) => failures.push(f), () => 1000) }; };

test("una traducción anterior de MyMemory se conserva y se sirve aunque cambie el proveedor, se agote la cuota o no haya red", async () => {
  const d = disk();
  const hash = textHash(canonicalText(EN));
  const old: TranslationEntry = { hash, text: "Tohru Honda es una huérfana…", provider: "MyMemory", from: "en", at: 1 };
  d.sqlite.map.set("tr1:es:" + hash, old);
  const local = provider("Google ML Kit"), online = provider("MyMemory", false);
  const r = await translateVia(EN, [], [local, online], d.open());
  expect(r).toEqual({ entry: old, saved: true, cached: true });
  // Ni siquiera sin ningún traductor disponible se pierde lo guardado.
  expect(await translateVia(EN, [], [provider("Google ML Kit", false), online], d.open())).toMatchObject({ cached: true, entry: { provider: "MyMemory" } });
  expect(local.sent).toEqual([]);
});

test("lo traducido sigue ahí después de reiniciar la app y no se vuelve a traducir; solo se rehace si cambia el original", async () => {
  const d = disk();
  const first = provider("Google ML Kit");
  await translateVia(EN, [], [first], d.open());
  const afterRestart = provider("Google ML Kit");
  const again = await translateVia(EN, [], [afterRestart], d.open());
  expect("entry" in again && again.cached).toBe(true);
  expect(afterRestart.sent).toEqual([]);
  await translateVia(EN + " The source added a sentence.", [], [afterRestart], d.open());
  expect(afterRestart.sent.length).toBe(1);
  expect(d.sqlite.map.size).toBe(2);
});

test("si la base de datos no guarda, la traducción va al respaldo, el fallo queda registrado y sobrevive al reinicio", async () => {
  const d = disk();
  d.sqlite.works = false;
  const r = await translateVia(EN, [], [provider("Google ML Kit")], d.open());
  expect("entry" in r && r.saved).toBe(true);
  expect(d.failures).toEqual([{ key: "tr1:es:" + textHash(canonicalText(EN)), at: 1000, where: "sqlite" }]);
  expect(d.sqlite.map.size).toBe(0);
  d.sqlite.works = true;
  const p = provider("Google ML Kit");
  expect(await translateVia(EN, [], [p], d.open())).toMatchObject({ cached: true });
  expect(p.sent).toEqual([]);
  // Lo leído del respaldo vuelve a la base de datos.
  await Promise.resolve();
  expect(d.sqlite.map.size).toBe(1);
});

test("si no se puede guardar en ningún almacenamiento se avisa en vez de callarlo", async () => {
  const d = disk();
  d.sqlite.works = false; d.backup.works = false;
  const r = await translateVia(EN, [], [provider("Google ML Kit")], d.open());
  expect("entry" in r && r.saved).toBe(false);
  expect(d.failures[0]?.where).toBe("ambos");
});

test("el traductor del teléfono va primero y traduce sin conexión; sin modelo usa el respaldo; sin ninguno espera", async () => {
  const offline = provider("MyMemory", false);
  const a = await translateVia(EN, [], [provider("Google ML Kit"), offline], disk().open());
  expect("entry" in a && a.entry.provider).toBe("Google ML Kit");
  expect(offline.sent).toEqual([]);
  // Falta el modelo de japonés: el inglés se traduce en el teléfono y el japonés va al respaldo.
  const local = provider("Google ML Kit", (from) => from !== "ja"), online = provider("MyMemory");
  const b = await translateVia(JA, [], [local, online], disk().open());
  expect("entry" in b && b.entry.provider).toBe("MyMemory");
  expect("entry" in b && b.entry.from).toBe("ja");
  expect(translateVia(JA, [], [local, offline], disk().open())).rejects.toBeInstanceOf(NoProviderError);
});

test("si el traductor del teléfono falla se recupera con el respaldo, y rehacer una traducción que falla conserva la anterior", async () => {
  const d = disk();
  const broken = provider("Google ML Kit", true, async () => { throw new Error("modelo dañado"); });
  const r = await translateVia(EN, [], [broken, provider("MyMemory")], d.open());
  expect("entry" in r && r.entry.provider).toBe("MyMemory");
  expect(translateVia(EN, [], [broken], d.open(), { force: true })).rejects.toThrow("modelo dañado");
  await Promise.resolve();
  expect(await d.open().read(textHash(canonicalText(EN)))).toMatchObject({ provider: "MyMemory" });
  // A petición del usuario sí se rehace con el traductor actual.
  const redo = await translateVia(EN, [], [provider("Google ML Kit")], d.open(), { force: true });
  expect("entry" in redo && redo.entry.provider).toBe("Google ML Kit");
  expect("entry" in redo && redo.cached).toBe(false);
});

test("los nombres propios se protegen; si el traductor deforma las marcas se traduce sin ellas y no queda ninguna marca rota", async () => {
  const keeps = provider("Google ML Kit", true, async (c) => c.replace("is an orphan", "es una huérfana"));
  const ok = await translateVia(EN, ["Tohru Honda", "Soma"], [keeps], disk().open());
  expect(keeps.sent[0]).not.toContain("Tohru Honda");
  expect("entry" in ok && ok.entry.text).toContain("Tohru Honda es una huérfana");
  const mangles = provider("Google ML Kit", true, async (c) => c.replace(/Qz\dQ/g, "Cuarzo"));
  const fixed = await translateVia(EN, ["Tohru Honda", "Soma"], [mangles], disk().open());
  expect(mangles.sent.length).toBe(2);
  expect("entry" in fixed && fixed.entry.text).toContain("Tohru Honda");
  expect("entry" in fixed && /Qz\dQ|Cuarzo/.test(fixed.entry.text)).toBe(false);
});

test("las biografías pierden los bloques de spoiler y las marcas de formato", () => {
  const bio = cleanBiography("__Height:__ 156 cm\n\nTohru is kind. ~!She ends up with Kyo.!~ She loves [rice balls](https://anilist.co/x).");
  expect(bio).toBe("Height: 156 cm\n\nTohru is kind. She loves rice balls.");
});

const queueKit = (translate?: (i: QueueItem) => Promise<void>) => {
  const saved = new Map<string, QueueItem>(), translated: string[] = [];
  const make = () => createTranslationQueue({
    translate: translate ?? (async (i) => { translated.push(i.text); }),
    has: async (h) => translated.some((t) => textHash(t) === h),
    save: async (i) => { saved.set(i.hash, { ...i }); }, remove: async (h) => { saved.delete(h); }, load: async () => [...saved.values()],
  });
  return { saved, translated, make };
};
const text = (n: number) => `The story number ${n} is about a girl who lives with the family and learns their secret.`;

test("la cola traduce primero las obras activas, no duplica textos y omite lo que ya está en español o ya traducido", async () => {
  const k = queueKit(), q = k.make();
  expect(await q.add(text(1), [], 2)).toBe(true);
  expect(await q.add(text(2), [], 3)).toBe(true);
  expect(await q.add(text(3), [], 1)).toBe(true);
  expect(await q.add(text(1) + "<br>", [], 2)).toBe(false);
  expect(await q.add("La historia trata sobre una chica que vive con la familia y descubre su secreto.", [], 1)).toBe(false);
  expect(await q.add(null)).toBe(false);
  await q.start();
  expect(k.translated).toEqual([text(3), text(1), text(2)]);
  expect(q.status()).toMatchObject({ state: "idle", pending: 0, done: 3, failed: 0 });
  expect(k.saved.size).toBe(0);
  expect(await q.add(text(2))).toBe(false);
});

test("la cola es persistente y reanudable: tras pausar y reiniciar continúa donde quedó, y cancelar la vacía sin tocar lo traducido", async () => {
  const k = queueKit();
  let q = k.make();
  let pausing: Promise<void> | undefined;
  const slow = queueKit(async (i) => { slow.translated.push(i.text); if (slow.translated.length === 2) pausing = q.pause(); });
  q = slow.make();
  for (let n = 1; n <= 5; n++) await q.add(text(n), [], 2);
  await q.start(); await pausing;
  expect(slow.translated.length).toBe(2);
  expect(q.status()).toMatchObject({ state: "paused", pending: 3 });
  // «Reinicio»: una cola nueva sobre lo que quedó guardado.
  const reopened = slow.make();
  await reopened.restore();
  expect(reopened.status().pending).toBe(3);
  await reopened.add(text(9), [], 2);
  await reopened.cancel();
  expect(reopened.status()).toMatchObject({ state: "idle", pending: 0 });
  expect(slow.saved.size).toBe(0);
  expect(slow.translated.length).toBe(2);
});

test("sin traductor disponible la cola espera sin perder nada; un texto que falla 3 veces se descarta y los demás siguen", async () => {
  let available = false;
  const done: string[] = [];
  const saved = new Map<string, QueueItem>();
  const q = createTranslationQueue({
    translate: async (i) => { if (!available) throw new NoProviderError("Faltan los modelos."); if (i.text === text(2)) throw new Error("texto imposible"); done.push(i.text); },
    has: async () => false, save: async (i) => { saved.set(i.hash, { ...i }); }, remove: async (h) => { saved.delete(h); }, load: async () => [],
  });
  for (let n = 1; n <= 3; n++) await q.add(text(n), [], 2);
  await q.start();
  expect(q.status()).toMatchObject({ state: "waiting", pending: 3, failed: 0, message: "Faltan los modelos." });
  expect(saved.size).toBe(3);
  available = true;
  await q.start();
  expect(done).toEqual([text(1), text(3)]);
  expect(q.status()).toMatchObject({ state: "idle", pending: 0, done: 2, failed: 1 });
});
