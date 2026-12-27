// Public data only. Personal watch history stays in the existing state document.
export const CACHE_SCHEMA=`
        PRAGMA journal_mode = WAL;
        CREATE TABLE IF NOT EXISTS cache_entries (key TEXT PRIMARY KEY, value TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS character_search (
          profile_key TEXT NOT NULL, work_key TEXT NOT NULL, mal INTEGER, ani INTEGER,
          title TEXT NOT NULL, character_id TEXT NOT NULL, full_name TEXT NOT NULL,
          native_name TEXT, aliases TEXT NOT NULL,
          PRIMARY KEY(profile_key, character_id)
        );
        CREATE INDEX IF NOT EXISTS character_search_work ON character_search(work_key);
        CREATE INDEX IF NOT EXISTS character_search_mal ON character_search(mal);
        CREATE INDEX IF NOT EXISTS character_search_ani ON character_search(ani);
        CREATE TABLE IF NOT EXISTS character_search_terms (
          term TEXT NOT NULL, profile_key TEXT NOT NULL, character_id TEXT NOT NULL,
          PRIMARY KEY(term, profile_key, character_id)
        ) WITHOUT ROWID;
        CREATE TABLE IF NOT EXISTS character_search_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS offline_catalog (
          revision TEXT NOT NULL, key TEXT NOT NULL, mal INTEGER, ani INTEGER,
          title TEXT NOT NULL, search TEXT NOT NULL, format TEXT, status TEXT NOT NULL,
          payload TEXT NOT NULL, PRIMARY KEY(revision, key)
        );
        CREATE INDEX IF NOT EXISTS offline_mal ON offline_catalog(revision, mal);
        CREATE INDEX IF NOT EXISTS offline_ani ON offline_catalog(revision, ani);
        CREATE INDEX IF NOT EXISTS offline_title ON offline_catalog(revision, title, key);
        CREATE INDEX IF NOT EXISTS offline_filter ON offline_catalog(revision, status, format, title, key);
        CREATE TABLE IF NOT EXISTS catalog_seen (
          key TEXT PRIMARY KEY, mal INTEGER, ani INTEGER, title TEXT NOT NULL,
          search TEXT NOT NULL, format TEXT, status TEXT NOT NULL, payload TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS catalog_seen_mal ON catalog_seen(mal);
        CREATE INDEX IF NOT EXISTS catalog_seen_ani ON catalog_seen(ani);
        CREATE INDEX IF NOT EXISTS catalog_seen_title ON catalog_seen(title, key);
      `;
