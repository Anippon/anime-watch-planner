// Public data only. Personal watch history stays in the existing state document.
export const CACHE_SCHEMA=`
        PRAGMA journal_mode = WAL;
        CREATE TABLE IF NOT EXISTS cache_entries (key TEXT PRIMARY KEY, value TEXT NOT NULL);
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
