import { cacheDatabase } from "./cache-db";
import {
  characterRowsFromProfileCache, characterSearchLookupTerms, characterSearchPrefixTerms, characterSearchTermsForNames, searchCharacterRows, serialized, splitCharacterQueries,
  type CharacterAnimeHit, type CharacterIndexRow,
} from "./character-search";

const PROFILE_START = "profile3|";
const PROFILE_END = "profile3}";
type CachedRow = { key: string; value: string };
type Signature = { count: number; updated: number; bytes: number };

export type LocalCharacterSearch = {
  hits: CharacterAnimeHit[];
  indexedWorks: number;
  indexedCharacters: number;
  available: boolean;
  tooManyQueries: boolean;
};

async function syncIndex(db: NonNullable<Awaited<ReturnType<typeof cacheDatabase>>>) {
  const signature = await db.getFirstAsync<Signature>(
    `SELECT COUNT(*) AS count,
      COALESCE(MAX(CASE WHEN json_valid(value) THEN CAST(json_extract(value,'$.at') AS INTEGER) ELSE 0 END),0) AS updated,
      COALESCE(SUM(LENGTH(value)),0) AS bytes
     FROM cache_entries WHERE key >= ? AND key < ?`,
    PROFILE_START, PROFILE_END,
  );
  if (!signature) return;
  const stamp = `${signature.count}:${signature.updated}:${signature.bytes}`;
  const saved = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM character_search_meta WHERE key='profile-signature'",
  );
  if (saved?.value === stamp) return;

  const cached = await db.getAllAsync<CachedRow>(
    "SELECT key,value FROM cache_entries WHERE key >= ? AND key < ?",
    PROFILE_START, PROFILE_END,
  );
  const rows = characterRowsFromProfileCache(cached);
  await db.execAsync("BEGIN IMMEDIATE");
  try {
    await db.runAsync("DELETE FROM character_search");
    await db.runAsync("DELETE FROM character_search_terms");
    for (let start = 0; start < rows.length; start += 50) {
      const batch = rows.slice(start, start + 50);
      const placeholders = batch.map(() => "(?,?,?,?,?,?,?,?,?)").join(",");
      await db.runAsync(
        `INSERT OR REPLACE INTO character_search
          (profile_key,work_key,mal,ani,title,character_id,full_name,native_name,aliases)
         VALUES ${placeholders}`,
        ...batch.flatMap(row => [
          row.profileKey, row.workKey, row.malId, row.anilistId, row.title,
          row.characterId, row.fullName, row.nativeName, JSON.stringify(row.aliases),
        ]),
      );
      const terms = batch.flatMap(row => characterSearchTermsForNames([row.fullName, row.nativeName ?? "", ...row.aliases])
        .map(term => [term, row.profileKey, row.characterId] as const));
      for (let offset = 0; offset < terms.length; offset += 100) {
        const chunk = terms.slice(offset, offset + 100);
        await db.runAsync(
          `INSERT OR IGNORE INTO character_search_terms(term,profile_key,character_id) VALUES ${chunk.map(() => "(?,?,?)").join(",")}`,
          ...chunk.flat(),
        );
      }
    }
    await db.runAsync(
      "INSERT OR REPLACE INTO character_search_meta(key,value) VALUES ('profile-signature',?)",
      stamp,
    );
    await db.execAsync("COMMIT");
  } catch (error) {
    try { await db.execAsync("ROLLBACK"); } catch { /* Keep the original indexing error. */ }
    throw error;
  }
}

const ensureIndex = serialized(syncIndex);

export async function searchLocalCharacters(query: string): Promise<LocalCharacterSearch> {
  const db = await cacheDatabase();
  if (!db) return { hits: [], indexedWorks: 0, indexedCharacters: 0, available: false, tooManyQueries: false };
  await ensureIndex(db);
  const coverage = await db.getFirstAsync<{ indexedWorks: number; indexedCharacters: number }>(
    `SELECT COUNT(DISTINCT work_key) AS indexedWorks,
      COUNT(DISTINCT work_key || char(10) || character_id) AS indexedCharacters
     FROM character_search`,
  ) ?? { indexedWorks: 0, indexedCharacters: 0 };
  const queries = splitCharacterQueries(query);
  if (!queries.length || queries.length > 8) {
    return { ...searchCharacterRows([], query, coverage), available: true };
  }

  const pairs = new Map<string, { profileKey: string; characterId: string }>();
  for (const name of queries) {
    const terms = characterSearchLookupTerms(name);
    const prefixes = characterSearchPrefixTerms(name);
    const alternatives = [
      ...(terms.length ? [`term IN (${terms.map(() => "?").join(",")})`] : []),
      ...prefixes.flatMap(() => ["term>=? AND term<?"]),
    ];
    if (!alternatives.length) continue;
    const params:(string|number|null)[] = [
      ...terms,
      ...prefixes.flatMap(prefix => [prefix, prefix + "\uffff"]),
    ];
    const matches = await db.getAllAsync<{ profile_key: string; character_id: string }>(
      `SELECT DISTINCT profile_key,character_id FROM character_search_terms WHERE ${alternatives.join(" OR ")}`,
      ...params,
    );
    for (const row of matches) pairs.set(`${row.profile_key}\n${row.character_id}`, { profileKey: row.profile_key, characterId: row.character_id });
  }

  const indexed: CharacterIndexRow[] = [];
  const candidates = [...pairs.values()];
  for (let start = 0; start < candidates.length; start += 80) {
    const batch = candidates.slice(start, start + 80);
    const clauses = batch.map(() => "(profile_key=? AND character_id=?)").join(" OR ");
    const found = await db.getAllAsync<{
      profile_key: string; work_key: string; mal: number | null; ani: number | null;
      title: string; character_id: string; full_name: string; native_name: string | null;
      aliases: string;
    }>(
      `SELECT profile_key,work_key,mal,ani,title,character_id,full_name,native_name,aliases
       FROM character_search WHERE ${clauses}`,
      ...batch.flatMap(row => [row.profileKey, row.characterId]),
    );
    indexed.push(...found.map(row => ({
      profileKey: row.profile_key, workKey: row.work_key, malId: row.mal, anilistId: row.ani,
      title: row.title, characterId: row.character_id, fullName: row.full_name,
      nativeName: row.native_name,
      aliases: (() => { try { return JSON.parse(row.aliases) as string[]; } catch { return []; } })(),
    })));
  }
  return { ...searchCharacterRows(indexed, query, coverage), available: true };
}
