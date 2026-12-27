export type CachedProfileRow = { key: string; value: string };
export type CharacterIndexRow = {
  profileKey: string;
  workKey: string;
  malId: number | null;
  anilistId: number | null;
  title: string;
  characterId: string;
  fullName: string;
  nativeName: string | null;
  aliases: string[];
};
export type CharacterAnimeHit = {
  key: string;
  malId: number | null;
  anilistId: number | null;
  title: string;
  characters: string[];
};
export type CharacterSearchResult = {
  hits: CharacterAnimeHit[];
  indexedWorks: number;
  indexedCharacters: number;
  tooManyQueries: boolean;
};
export type CharacterSearchCoverage = { indexedWorks: number; indexedCharacters: number };

const validId = (value: string | undefined) => {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
};

export function normalizeCharacterText(value: string): string {
  return value.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim().replace(/\s+/g, " ");
}

function nameForms(value: string): string[] {
  const comma = value.split(",").map(x => x.trim()).filter(Boolean);
  const inputs = comma.length > 1 ? [comma.join(" "), [...comma].reverse().join(" ")] : [value];
  const forms = new Set<string>();
  for (const input of inputs) {
    const normalized = normalizeCharacterText(input);
    if (!normalized) continue;
    forms.add(normalized);
    const words = normalized.split(" ");
    if (words.length > 1) forms.add([...words].reverse().join(" "));
  }
  return [...forms];
}

function expandNameKeys(names: string[]): string[] {
  const keys = new Set<string>();
  for (const name of names) {
    for (const form of nameForms(name)) {
      keys.add(form);
      for (const word of form.split(" ")) {
        keys.add(word);
        if (word.length >= 4 && word.length <= 32) {
          for (let index = 0; index < word.length; index++) keys.add(word.slice(0, index) + word.slice(index + 1));
        }
      }
    }
  }
  return [...keys].filter(Boolean);
}

export function characterSearchTermsForNames(names: string[]): string[] {
  return expandNameKeys(names);
}

export function characterSearchLookupTerms(query: string): string[] {
  return expandNameKeys([query]);
}

export function characterSearchPrefixTerms(query: string): string[] {
  return [...new Set(nameForms(query).flatMap(form => [form, ...form.split(" ")].filter(word => word.length >= 3)))];
}

export function characterRowsFromProfileCache(entries: CachedProfileRow[]): CharacterIndexRow[] {
  const rows: CharacterIndexRow[] = [];
  for (const entry of entries) {
    const parts = entry.key.split("|");
    if (parts[0] !== "profile3" || parts.length < 7) continue;
    let media: Record<string, unknown>;
    try {
      const cached = JSON.parse(entry.value) as { value?: unknown };
      if (!cached.value || typeof cached.value !== "object") continue;
      media = cached.value as Record<string, unknown>;
    } catch {
      continue;
    }
    const cast = media.characters as { edges?: unknown[] } | undefined;
    if (!Array.isArray(cast?.edges)) continue;
    const malId = validId(parts[3]);
    const anilistId = validId(parts[2]);
    const fallbackTitle = parts[1]?.trim() ?? "";
    const titleData = media.title as { romaji?: unknown; english?: unknown; native?: unknown } | undefined;
    const title = [titleData?.romaji, titleData?.english, titleData?.native, fallbackTitle]
      .find((x): x is string => typeof x === "string" && !!x.trim())?.trim();
    if (!title) continue;
    const workKey = malId ? `mal-${malId}` : anilistId ? `al-${anilistId}` : `title:${normalizeCharacterText(title)}`;

    for (const raw of cast.edges) {
      if (!raw || typeof raw !== "object") continue;
      const edge = raw as { node?: { id?: unknown; siteUrl?: unknown; name?: { full?: unknown; native?: unknown; alternative?: unknown } } };
      const person = edge.node;
      const fullName = typeof person?.name?.full === "string" ? person.name.full.trim() : "";
      const nativeName = typeof person?.name?.native === "string" ? person.name.native.trim() : "";
      if (!fullName && !nativeName) continue;
      const aliases = Array.isArray(person?.name?.alternative)
        ? [...new Set(person.name.alternative.filter((x): x is string => typeof x === "string" && !!x.trim()).map(x => x.trim()))]
        : [];
      const siteUrl = typeof person?.siteUrl === "string" ? person.siteUrl : "";
      const characterId = siteUrl || (typeof person?.id === "number" || typeof person?.id === "string"
        ? String(person.id) : normalizeCharacterText(fullName || nativeName));
      const names = [...new Set([fullName, nativeName, ...aliases].filter(Boolean))];
      rows.push({
        profileKey: entry.key, workKey, malId, anilistId, title, characterId,
        fullName, nativeName: nativeName || null, aliases,
      });
    }
  }
  return rows;
}

export function splitCharacterQueries(value: string): string[] {
  return value.split(/(?:[;\n|+]|&)/u).map(name => name.trim()).filter(Boolean);
}

function distance(a: string, b: string, limit: number): number {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    let minimum = i;
    for (let j = 1; j <= b.length; j++) {
      const next = Math.min(current[j - 1] + 1, previous[j] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      current.push(next);
      minimum = Math.min(minimum, next);
    }
    if (minimum > limit) return limit + 1;
    previous = current;
  }
  return previous[b.length];
}

function adjacentSwap(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let first = -1, last = -1;
  for (let index = 0; index < a.length; index++) {
    if (a[index] === b[index]) continue;
    if (first < 0) first = index;
    last = index;
  }
  return first >= 0 && last === first + 1 && a[first] === b[last] && a[last] === b[first];
}

function closeWord(query: string, candidate: string): boolean {
  if (query === candidate) return true;
  if (query.length >= 3 && candidate.includes(query)) return true;
  if (query.length < 4 || candidate.length < 4) return false;
  if (adjacentSwap(query, candidate)) return true;
  const length = Math.min(query.length, candidate.length);
  const threshold = length >= 9 ? 2 : 1;
  return distance(query, candidate, threshold) <= threshold;
}

function matchesOne(query: string, names: string[]): boolean {
  const queryOptions = nameForms(query).map(normalizeCharacterText).filter(Boolean);
  for (const option of queryOptions) {
    const queryWords = option.split(" ");
    for (const name of names) {
      const candidateOptions = nameForms(name);
      for (const candidate of candidateOptions) {
        if (candidate.includes(option) && option.length >= 2) return true;
        const candidateWords = candidate.split(" ");
        if (queryWords.every(word => candidateWords.some(candidateWord => closeWord(word, candidateWord)))) return true;
        const compactQuery = option.replace(/\s/g, "");
        const compactCandidate = candidate.replace(/\s/g, "");
        if (compactQuery.length >= 3 && compactCandidate.length >= 3) {
          const limit = compactQuery.length >= 8 ? 2 : 1;
          if (distance(compactQuery, compactCandidate, limit) <= limit) return true;
        }
      }
    }
  }
  return false;
}

function distinctAssignment(options: number[][], index = 0, used = new Set<number>(), selected: number[] = []): number[] | undefined {
  if (index === options.length) return [...selected];
  for (const character of options[index]) {
    if (used.has(character)) continue;
    used.add(character);
    selected.push(character);
    const result = distinctAssignment(options, index + 1, used, selected);
    if (result) return result;
    selected.pop();
    used.delete(character);
  }
  return;
}

export function searchCharacterRows(rows: CharacterIndexRow[], value: string, coverage?: CharacterSearchCoverage): CharacterSearchResult {
  const indexedWorks = coverage?.indexedWorks ?? new Set(rows.map(row => row.workKey)).size;
  const indexedCharacters = coverage?.indexedCharacters ?? new Set(rows.map(row => `${row.workKey}\n${row.characterId}`)).size;
  const queries = splitCharacterQueries(value);
  const tooManyQueries = queries.length > 8;
  if (!queries.length || tooManyQueries) return { hits: [], indexedWorks, indexedCharacters, tooManyQueries };

  const works = new Map<string, Map<string, { names: Set<string> }>>();
  for (const row of rows) {
    let characters = works.get(row.workKey);
    if (!characters) works.set(row.workKey, characters = new Map());
    let character = characters.get(row.characterId);
    if (!character) characters.set(row.characterId, character = { names: new Set() });
    for (const name of [row.fullName, row.nativeName ?? "", ...row.aliases]) if (name.trim()) character.names.add(name.trim());
  }

  const hits: CharacterAnimeHit[] = [];
  for (const [key, characters] of works) {
    const people = [...characters.values()];
    const options = queries.map(query => people.flatMap((person, index) =>
      [...person.names].some(name => matchesOne(query, [name])) ? [index] : []));
    if (!options.every(option => option.length)) continue;
    const assignment = distinctAssignment(options);
    if (!assignment) continue;
    const selected = [...new Set(assignment)].map(index => [...people[index].names][0]).filter(Boolean);
    const representative = rows.find(row => row.workKey === key)!;
    hits.push({
      key, malId: representative.malId, anilistId: representative.anilistId,
      title: representative.title, characters: selected,
    });
  }
  hits.sort((a, b) => a.title.localeCompare(b.title, "es"));
  return { hits, indexedWorks, indexedCharacters, tooManyQueries };
}

/** Ejecuta las llamadas de una en una: la conexión SQLite no admite transacciones solapadas. */
export function serialized<A extends unknown[]>(task: (...args: A) => Promise<void>) {
  let tail: Promise<unknown> = Promise.resolve();
  return (...args: A): Promise<void> => {
    const run = tail.then(() => task(...args));
    tail = run.catch(() => undefined);
    return run;
  };
}
