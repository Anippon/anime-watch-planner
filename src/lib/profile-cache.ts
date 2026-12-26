export async function readDisk<T>(key:string): Promise<T|undefined> {
  try {
    return JSON.parse(localStorage.getItem("awp:"+key) ?? "null") ?? undefined;
  } catch { return undefined; }
}
export function writeDisk(key:string,value:unknown) {
  try { localStorage.setItem("awp:"+key, JSON.stringify(value)); } catch { /* Cuota del navegador. */ }
}
