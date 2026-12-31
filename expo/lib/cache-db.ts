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

export type StorageHealth = { writes: number; failures: number; lastError?: string; lastKey?: string; lastAt?: number; available?: boolean };
const health: StorageHealth = { writes: 0, failures: 0 };
/** Fallos de escritura de esta sesión; antes se perdían en silencio. */
export const storageHealth = (): StorageHealth => ({ ...health });
function failed(key: string, error: unknown) {
  health.failures++; health.lastKey = key; health.lastAt = Date.now();
  health.lastError = error instanceof Error ? error.message : String(error);
  return false;
}

export async function putCache(key:string,value:unknown):Promise<boolean> {
  try {
    const db=await cacheDatabase();
    health.available=!!db;
    if(!db)return false;
    await db.runAsync("INSERT OR REPLACE INTO cache_entries (key,value) VALUES (?,?)",key,JSON.stringify(value));
    health.writes++;
    return true;
  } catch(e) { return failed(key,e); }
}

/** Escribe y vuelve a leer la fila: `true` solo si SQLite devuelve exactamente lo que se guardó. */
export async function putCacheVerified(key:string,value:unknown):Promise<boolean> {
  try {
    const db=await cacheDatabase();
    health.available=!!db;
    if(!db)return false;
    const json=JSON.stringify(value);
    await db.runAsync("INSERT OR REPLACE INTO cache_entries (key,value) VALUES (?,?)",key,json);
    const row=await db.getFirstAsync<{value:string}>("SELECT value FROM cache_entries WHERE key = ?",key);
    if(row?.value!==json)return failed(key,new Error("La fila leída no coincide con la escrita"));
    health.writes++;
    return true;
  } catch(e) { return failed(key,e); }
}

export async function deleteCache(key:string):Promise<boolean> {
  try { const db=await cacheDatabase(); if(!db)return false; await db.runAsync("DELETE FROM cache_entries WHERE key = ?",key); return true; }
  catch(e) { return failed(key,e); }
}

const range=(prefix:string)=>[prefix,prefix+"\uffff"] as const;
/** Filas cuya clave empieza por `prefix` (búsqueda por rango sobre la clave primaria). */
export async function listCache<T>(prefix:string,limit=5000):Promise<T[]> {
  try {
    const db=await cacheDatabase(); if(!db)return [];
    const rows=await db.getAllAsync<{value:string}>("SELECT value FROM cache_entries WHERE key >= ? AND key < ? LIMIT ?",...range(prefix),limit);
    const out:T[]=[];
    for(const r of rows){try{out.push(JSON.parse(r.value) as T);}catch{/* fila dañada: se ignora */}}
    return out;
  } catch { return []; }
}
export async function countCache(prefix:string):Promise<{rows:number;bytes:number}|undefined> {
  try {
    const db=await cacheDatabase(); if(!db)return;
    const r=await db.getFirstAsync<{n:number;b:number|null}>("SELECT COUNT(*) AS n, SUM(LENGTH(value)) AS b FROM cache_entries WHERE key >= ? AND key < ?",...range(prefix));
    return r?{rows:r.n,bytes:r.b??0}:undefined;
  } catch { return; }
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
