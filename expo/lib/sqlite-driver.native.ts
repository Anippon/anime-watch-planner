import type { SQLiteDatabase } from "expo-sqlite";

export async function openCacheDatabase(): Promise<SQLiteDatabase | null> {
  try {
    const { openDatabaseAsync } = await import("expo-sqlite");
    return await openDatabaseAsync("mi-anime-public-v1.db");
  } catch {
    // Older development clients might not contain the new native module.
    return null;
  }
}
