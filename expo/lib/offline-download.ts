import { File, FileMode, Paths } from "expo-file-system";
import { cacheDatabase, putCache } from "./cache-db";
import { offlineWork, normalizeTitle, searchable, decodeUtf8 } from "./catalog-record";
import { workKey, type Work } from "./catalog";
import { downloadInfo, OFFLINE_KEY, type DownloadInfo } from "./local-catalog";
import { requireNetwork } from "./network-policy";
import { availableDeviceBytes } from "./disk";
import { publicJson } from "./public-api";

export const OFFLINE_SOURCE="https://github.com/cedya77/anime-offline-database";
const RELEASE="https://api.github.com/repos/cedya77/anime-offline-database/releases/latest";
const ASSET="anime-offline-database.jsonl";
type Release={tag_name:string;assets:{name:string;size:number;browser_download_url:string}[]};
export type Progress={stage:"checking"|"downloading"|"importing";count?:number;percent?:number};
let running:Promise<DownloadInfo>|undefined;

export function downloadOfflineCatalog(progress:(p:Progress)=>void):Promise<DownloadInfo>{
  if(running)return running;
  running=run(progress).finally(()=>{running=undefined;});
  return running;
}
async function run(progress:(p:Progress)=>void):Promise<DownloadInfo>{
  const db=await cacheDatabase();
  if(!db)throw new Error("SQLite no está disponible. Instala la nueva compilación de la app.");
  progress({stage:"checking"});
  const release=await publicJson<Release>(RELEASE,{},15000);
  const asset=release.assets?.find(a=>a.name===ASSET);
  if(!asset||!/^\d{4}-\d{1,2}$/.test(release.tag_name)||asset.size<1000000||asset.size>200000000)
    throw new Error("No se encontró una edición válida del catálogo.");
  const current=await downloadInfo();
  if(current?.revision.startsWith(release.tag_name+"-")&&current.formatVersion===3)return current;
  const expected=OFFLINE_SOURCE+"/releases/download/"+release.tag_name+"/"+ASSET;
  if(asset.browser_download_url!==expected)throw new Error("La URL de descarga no coincide con el repositorio.");
  const revision=release.tag_name+"-"+Date.now();
  const file=new File(Paths.cache,"anime-catalog-download.jsonl");
  let activated=false, skipped=0, imported=0;
  let batch:Work[]=[];
  const flush=async()=>{
    if(!batch.length)return;
    const rows=batch;batch=[];
    await db.runAsync("INSERT OR REPLACE INTO offline_catalog(revision,key,mal,ani,title,search,format,status,payload) VALUES "+rows.map(()=>"(?,?,?,?,?,?,?,?,?)").join(","),
      ...rows.flatMap(w=>[revision,workKey(w),w.malId,w.anilistId,normalizeTitle(w.title),searchable(w),w.format,w.status,JSON.stringify(w)]));
    imported+=rows.length;
  };
  try {
    // Mantener la edición activa hasta validar por completo la nueva. Las filas de
    // una descarga interrumpida no se exponen porque OFFLINE_KEY solo apunta a la edición activa.
    if(current?.revision) await db.runAsync("DELETE FROM offline_catalog WHERE revision <> ?",current.revision);
    if(file.exists)file.delete();
    progress({stage:"downloading"});
    await requireNetwork();
    const free=availableDeviceBytes();if(free!==undefined&&free<asset.size*3+256*1024*1024)throw new Error("Espacio insuficiente para importar sin perder la edición anterior.");
    await File.downloadFileAsync(expected,file);
    if(file.size!==asset.size)throw new Error("Descarga incompleta. El catálogo anterior se conserva.");
    const handle=file.open(FileMode.ReadOnly);
    let first=true, carry=new Uint8Array(0);
    const line=async (bytes:Uint8Array)=>{
      const value=decodeUtf8(bytes).trim();
      if(!value)return;
      const raw=JSON.parse(value);
      if(first){first=false;if(!raw||typeof raw!=="object"||Array.isArray(raw)||Array.isArray(raw.sources))throw new Error("Cabecera JSONL inválida.");return;}
      const w=offlineWork(raw);
      if(w){batch.push(w);if(batch.length>=60)await flush();}
      else skipped++;
    };
    try {
      while(true){
        const part=await handle.readBytes(256*1024);
        if(!part.length)break;
        const bytes=new Uint8Array(carry.length+part.length);
        bytes.set(carry);bytes.set(part,carry.length);
        let begin=0;
        for(let i=0;i<bytes.length;i++)if(bytes[i]===10){await line(bytes.subarray(begin,i));begin=i+1;}
        carry=bytes.slice(begin);
        if(carry.length>4*1024*1024)throw new Error("Registro JSONL demasiado grande.");
        progress({stage:"importing",count:imported+batch.length,percent:Math.floor(100*(handle.offset??0)/asset.size)});
        // Yield to the UI during import.
        await new Promise<void>(r=>setTimeout(r,0));
      }
      if(carry.length)await line(carry);
      await flush();
    }finally{handle.close();}
    const rows=await db.getFirstAsync<{count:number}>("SELECT count(*) AS count FROM offline_catalog WHERE revision=?",revision);
    if(!rows||rows.count<1000)throw new Error("Catálogo incompleto; se conserva la edición anterior.");
    const result:DownloadInfo={revision,count:rows.count,downloadedAt:Date.now(),skipped,formatVersion:3};
    if(!await putCache(OFFLINE_KEY,result))throw new Error("No se pudo activar el nuevo catálogo.");
    activated=true;
    // The new revision is visible only after validation; old rows may now be removed.
    try{await db.runAsync("DELETE FROM offline_catalog WHERE revision<>?",revision);}catch{/* Reclaimed on next import. */}
    return result;
  }finally{
    try{if(file.exists)file.delete();}catch{}
    if(!activated)try{await db.runAsync("DELETE FROM offline_catalog WHERE revision=?",revision);}catch{}
  }
}

