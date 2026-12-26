import type { SQLiteDatabase } from "expo-sqlite";

// Preview/web keeps its previous cache behavior; SQLite is installed in the mobile build.
export async function openCacheDatabase(): Promise<SQLiteDatabase | null> { return null; }
