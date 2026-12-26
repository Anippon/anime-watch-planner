import { CACHE_SCHEMA } from "./cache-schema";
import { openCacheDatabase } from "./sqlite-driver";
import type { SQLiteDatabase } from "expo-sqlite";

let opening: Promise<SQLiteDatabase | null> | undefined;
export function cacheDatabase(): Promise<SQLiteDatabase | null> {
  if(opening)return opening;
  opening = (async () => {
    const db = await openCacheDatabase();
    if (!db) return null;
    try {
      await db.execAsync(CACHE_SCHEMA);
      return db;
    } catch { return null; }
  })().catch(()=>null);
  const job=opening;
  void job.then(db=>{if(!db&&opening===job)opening=undefined;});
  return job;
}

export async function getCache<T>(key:string):Promise<T|undefined> {
  try {
    const db=await cacheDatabase();
    const row=await db?.getFirstAsync<{value:string}>("SELECT value FROM cache_entries WHERE key = ?",key);
    if(row)return JSON.parse(row.value) as T;
  } catch { /* Cache can be reconstructed. */ }
}

export async function putCache(key:string,value:unknown):Promise<boolean> {
  try {
    const db=await cacheDatabase();
    if(!db)return false;
    await db.runAsync("INSERT OR REPLACE INTO cache_entries (key,value) VALUES (?,?)",key,JSON.stringify(value));
    return true;
  } catch { return false; }
}

// Logical SQLite database size; excludes WAL and shared-memory sidecars.
export async function cacheDatabaseUsage():Promise<number|undefined>{
  try {
    const db=await cacheDatabase();if(!db)return;
    const pages=await db.getFirstAsync<{page_count:number}>("PRAGMA page_count");
    const size=await db.getFirstAsync<{page_size:number}>("PRAGMA page_size");
    if(pages&&size)return pages.page_count*size.page_size;
  }catch{return;}
}
