import { File, Paths } from "expo-file-system";
import { Platform } from "react-native";

function filename(value: string) {
  let a = 17, b = 31;
  for (let i=0; i<value.length; i++) {
    a = Math.imul(a ^ value.charCodeAt(i), 16777619);
    b = Math.imul(b + value.charCodeAt(i), 31);
  }
  return "awp-" + (a>>>0).toString(36) + "-" + (b>>>0).toString(36);
}

export async function readDisk<T>(key: string): Promise<T | undefined> {
  if (Platform.OS === "web") return;
  try {
    const file = new File(Paths.document, filename(key)+".json");
    if (file.exists) {
      const entry = JSON.parse(await file.text()) as {key:string;value:T};
      if (entry.key === key) return entry.value;
    }
  } catch { /* Se puede reconstruir desde la fuente. */ }
}

export function writeDisk(key:string, value:unknown) {
  if (Platform.OS === "web") return;
  try {
    const file = new File(Paths.document, filename(key)+".json");
    file.write(JSON.stringify({key,value}));
  } catch { /* La caché de datos públicos es independiente del registro de vistos. */ }
}

const downloading = new Map<string,Promise<string>>();
const queue: (()=>void)[] = [];
let active = 0;
async function obtain(url:string) {
  if (Platform.OS === "web" || !/^https:\/\//i.test(url)) return url;
  const file = new File(Paths.document,filename(url)+".img");
  if (file.exists && file.size > 0) return file.uri;
  if (active >= 3) await new Promise<void>(resolve=>queue.push(resolve));
  active++;
  try {
    const temp = new File(Paths.document,filename(url)+".part");
    if (temp.exists) temp.delete();
    await File.downloadFileAsync(url,temp);
    if (!temp.exists || !temp.size) return url;
    if (file.exists) file.delete();
    temp.move(file);
    return file.uri;
  } finally {
    active--;
    queue.shift()?.();
  }
}
export function savedPoster(url:string) {
  try {
    if (Platform.OS !== "web" && url.startsWith("https://")) {
      const file = new File(Paths.document,filename(url)+".img");
      if (file.exists && file.size>0) return file.uri;
    }
  } catch { /* Si no hay archivo, se usa la URL original. */ }
  return url;
}
export function storePoster(url:string) {
  const current = downloading.get(url);
  if (current) return current;
  const job = obtain(url).catch(()=>url).finally(()=>downloading.delete(url));
  downloading.set(url,job);
  return job;
}
