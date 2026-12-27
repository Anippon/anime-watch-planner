import { test, expect } from "bun:test";
import { Database } from "bun:sqlite";
import { CACHE_SCHEMA } from "../lib/cache-schema";
import {
  characterRowsFromProfileCache, characterSearchLookupTerms, characterSearchTermsForNames, normalizeCharacterText, searchCharacterRows,
  serialized, splitCharacterQueries,
} from "../lib/character-search";

const cached = (key: string, title: string, edges: unknown[]) => ({
  key,
  value: JSON.stringify({ at: 123, value: { id: 105, title: { romaji: title }, characters: { edges } } }),
});
const person = (id: number, full: string, native: string, alternative: string[] = []) => ({
  node: { id, siteUrl: `https://anilist.co/character/${id}`, name: { full, native, alternative } },
});
const profiles = [
  cached("profile3||105|38680|cast|1|1", "Fruits Basket", [
    person(1, "Tohru Honda", "本田透", ["Tooru Honda"]),
    person(2, "Kyo Sohma", "草摩夾"),
  ]),
  cached("profile3||105|38680|cast|2|1", "Fruits Basket", [
    person(3, "Yuki Sohma", "草摩由希"),
  ]),
  cached("profile3|Cowboy Bebop|||cast|1|1", "Cowboy Bebop", [
    person(4, "Spike Spiegel", "スパイク・スピーゲル"),
  ]),
];

test("indexes only cached casts and retains alternate character names", () => {
  const rows = characterRowsFromProfileCache(profiles);
  expect(rows).toHaveLength(4);
  expect(rows.find(row => row.fullName === "Tohru Honda")?.aliases).toEqual(["Tooru Honda"]);
  expect(rows.find(row => row.title === "Cowboy Bebop")?.workKey).toBe("title:cowboy bebop");
  expect(normalizeCharacterText("  Sōma, Kyo  ")).toBe("soma kyo");
});

test("matches aliases, reordered names, typos, and multiple distinct characters", () => {
  const rows = characterRowsFromProfileCache(profiles);
  expect(searchCharacterRows(rows, "Honda, Tohru").hits.map(hit => hit.title)).toEqual(["Fruits Basket"]);
  expect(searchCharacterRows(rows, "Tooru Honda").hits).toHaveLength(1);
  expect(searchCharacterRows(rows, "Tohru Hoda").hits).toHaveLength(1);
  expect(searchCharacterRows(rows, "Tohru Hnoda").hits).toHaveLength(1);
  expect(searchCharacterRows(rows, "Tohru Honda; Kyo Sohma").hits[0]?.characters).toHaveLength(2);
  expect(searchCharacterRows(rows, "Tohru Honda; Yuki Sohma").hits[0]?.characters).toHaveLength(2);
});

test("requires a distinct character for every requested name and bounds the query", () => {
  const rows = characterRowsFromProfileCache(profiles);
  expect(searchCharacterRows(rows, "Tohru Honda; Tooru Honda").hits).toHaveLength(0);
  expect(searchCharacterRows(rows, "a;b;c;d;e;f;g;h;i").tooManyQueries).toBe(true);
  expect(splitCharacterQueries("Tohru Honda | Kyo Sohma")).toEqual(["Tohru Honda", "Kyo Sohma"]);
});

test("creates the local character index and leaves catalogue and personal state tables intact", () => {
  const db = new Database(":memory:");
  db.exec(CACHE_SCHEMA);
  const definition = db.query("SELECT sql FROM sqlite_master WHERE type='table' AND name='character_search_terms'").get() as { sql: string };
  expect(definition.sql).toContain("PRIMARY KEY(term, profile_key, character_id)");
  expect(db.query("SELECT name FROM sqlite_master WHERE type='table' AND name='offline_catalog'").get()).toBeTruthy();
  expect(db.query("SELECT name FROM sqlite_master WHERE type='table' AND name='cache_entries'").get()).toBeTruthy();
  const rows = characterRowsFromProfileCache(profiles);
  const insert = db.query("INSERT INTO character_search_terms(term,profile_key,character_id) VALUES (?,?,?)");
  for (const row of rows) {
    for (const term of characterSearchTermsForNames([row.fullName,row.nativeName??"",...row.aliases])) {
      insert.run(term,row.profileKey,row.characterId);
    }
  }
  const lookup = characterSearchLookupTerms("Tohru Hoda");
  const found = db.query(`SELECT DISTINCT profile_key,character_id FROM character_search_terms WHERE term IN (${lookup.map(()=>"?").join(",")})`).all(...lookup);
  expect(found.length).toBeGreaterThan(0);
  db.close();
});

test("serializes concurrent index synchronization calls", async () => {
  const events: string[] = [];
  let active = 0;
  let maxActive = 0;
  let releaseFirst!: () => void;
  const firstGate = new Promise<void>(resolve => { releaseFirst = resolve; });
  const sync = serialized(async (id: number) => {
    active++;
    maxActive = Math.max(maxActive, active);
    events.push(`start:${id}`);
    if (id === 1) await firstGate;
    events.push(`end:${id}`);
    active--;
  });

  const first = sync(1);
  const second = sync(2);
  await Promise.resolve();
  expect(events).toEqual(["start:1"]);
  releaseFirst();
  await Promise.all([first, second]);

  expect(maxActive).toBe(1);
  expect(events).toEqual(["start:1", "end:1", "start:2", "end:2"]);
});

test("a failed serialized sync does not block the next request", async () => {
  const calls: number[] = [];
  const sync = serialized(async (id: number) => {
    calls.push(id);
    if (id === 1) throw new Error("index sync failed");
  });

  await expect(sync(1)).rejects.toThrow("index sync failed");
  await expect(sync(2)).resolves.toBeUndefined();
  expect(calls).toEqual([1, 2]);
});
