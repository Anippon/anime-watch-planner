import { Directory, File, FileMode, Paths } from "expo-file-system";
import { Platform } from "react-native";
import { getCache, putCache } from "./cache-db";
import { requireNetwork } from "./network-policy";
import { Image } from "expo-image";

function filename(value: string) {
  let a = 17, b = 31;
  for (let i=0; i<value.length; i++) {
    a = Math.imul(a ^ value.charCodeAt(i), 16777619);
    b = Math.imul(b + value.charCodeAt(i), 31);
  }
  return "awp-" + (a>>>0).toString(36) + "-" + (b>>>0).toString(36);
}

export async function readDisk<T>(key: string): Promise<T | undefined> {
  const cached=await getCache<T>(key);
  if(cached!==undefined)return cached;
  if (Platform.OS === "web") return;
  try {
    const file = new File(Paths.document, filename(key)+".json");
    if (file.exists) {
      const entry = JSON.parse(await file.text()) as {key:string;value:T};
      if (entry.key === key) { await putCache(key,entry.value); return entry.value; }
    }
  } catch { /* Se puede reconstruir desde la fuente. */ }
}

export function writeDisk(key:string,value:unknown) { void writePublicDisk(key,value); }
export async function writePublicDisk(key:string, value:unknown):Promise<boolean> {
  if(await putCache(key,value))return true;
  if (Platform.OS === "web") return false;
  try {
    const file = new File(Paths.document, filename(key)+".json");
    if(!file.exists)file.create({intermediates:true});
    await file.write(JSON.stringify({key,value}));
    return true;
  } catch { return false; }
}

const downloading = new Map<string,Promise<string>>();
const queue: (()=>void)[] = [];
let active = 0;
async function obtain(url:string) {
  if (Platform.OS === "web" || !/^https:\/\//i.test(url)) return url;
  const file = new File(Paths.document,filename(url)+".img");
  if (file.exists && file.size > 0) return file.uri;
  if (active >= 3) await new Promise<void>(resolve=>queue.push(resolve));
  else active++;
  const temp = new File(Paths.document,filename(url)+".part");
  try {
    await requireNetwork();
    const free=availableDeviceBytes();if(free!==undefined&&free<256*1024*1024)return url;
    if (temp.exists) temp.delete();
    await File.downloadFileAsync(url,temp);
    if (!temp.exists || !temp.size) return url;
    if (file.exists && file.size>0)return file.uri;
    if(file.exists)file.delete();
    await temp.move(file);
    return file.uri;
  } finally {
    try{if(temp.exists&&temp.uri!==file.uri)temp.delete();}catch{}
    const next=queue.shift();
    if(next)next();
    else active--;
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


// Reuse the image already downloaded by expo-image; never fetch every poster at startup.
export async function persistLoadedImage(url:string) {
  if(Platform.OS==="web"||!url.startsWith("https://")||savedPoster(url)!==url)return;
  try {
    const path=await Image.getCachePathAsync(url);
    if(!path)return;
    const src=new File(path.startsWith("/")?"file://"+path:path);
    const dest=new File(Paths.document,filename(url)+".img");
    if(src.exists&&src.size>0&&!dest.exists)await src.copy(dest);
  }catch{/* The regular image disk cache still works. */}
}

// Count only persistent public image files owned by this app; not SQLite or OS caches.
export function persistentImageUsage(): {bytes:number;count:number}|undefined {
  if(Platform.OS==="web")return;
  try {
    let bytes=0,count=0;
    for(const entry of new Directory(Paths.document).list()){
      if(entry instanceof File && /^awp-.*\.img$/.test(entry.name)){bytes+=entry.size??0;count++;}
    }
    return {bytes,count};
  }catch{return;}
}

export function availableDeviceBytes():number|undefined {
  if(Platform.OS==="web")return;
  try {return Paths.availableDiskSpace;}catch{return;}
}


// Header-only integrity check; the image decoder still decides whether an image can render.
export async function posterStatus(url:string):Promise<"missing"|"invalid"|"present"|"unchecked">{
  if(Platform.OS==="web"||!url.startsWith("https://"))return "unchecked";
  try{
    const file=new File(Paths.document,filename(url)+".img");
    if(!file.exists||!file.size)return "missing";
    const handle=file.open(FileMode.ReadOnly);
    try{
      const bytes=await handle.readBytes(16);
      if(bytes.length<8)return "invalid";
      const text=Array.from(bytes).map(b=>String.fromCharCode(b)).join("");
      if(bytes[0]===255&&bytes[1]===216&&bytes[2]===255||bytes[0]===137&&text.slice(1,4)==="PNG"||
        text.startsWith("GIF8")||text.startsWith("RIFF")&&text.slice(8,12)==="WEBP"||text.slice(4,8)==="ftyp")return "present";
      if(/^\s*</.test(text)||text.startsWith("{"))return "invalid";
      return "unchecked";
    }finally{handle.close();}
  }catch{return "unchecked";}
}
/** Por qué no quedó guardada una portada tras intentarlo: la fuente no entregó una imagen, o no llegó ningún archivo. */
export async function posterFailure(url:string):Promise<string>{
  const st=await posterStatus(url);
  return st==="invalid"?"la fuente devolvió un archivo que no es una imagen":st==="missing"?"sin archivo: descarga interrumpida o sin conexión":"archivo no verificado";
}
export async function repairPoster(url:string):Promise<boolean>{
  if((await posterStatus(url))==="invalid"){
    try{const file=new File(Paths.document,filename(url)+".img");if(file.exists)file.delete();}catch{return false;}
  }
  await storePoster(url);
  return (await posterStatus(url))==="present";
}
