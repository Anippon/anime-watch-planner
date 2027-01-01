import { cacheDatabase, getCache, putCache } from "./cache-db";
import { catalogPage, catalogWork, fromWorkKey, workKey, type CatalogFormat, type CatalogStatus, type Provider, type Work, type CatalogFilters } from "./catalog";
import { normalizeTitle, searchable } from "./catalog-record";
import { localCatalogQuery } from "./catalog-query";
import { readDisk, writeDisk } from "./disk";
import type { UserState, LiveInfo } from "./types";
import { seasons } from "./artwork";

export type DownloadInfo={revision:string;count:number;downloadedAt:number;skipped:number;formatVersion?:number};
export const OFFLINE_KEY="catalog-offline-active-v1";
export async function downloadInfo(){return getCache<DownloadInfo>(OFFLINE_KEY);}
export type StoredPage={rows:Work[];page:number;more:boolean;provider?:Provider;origin:"offline"|"saved"|"online"|"library";at:number};
export type Query={q:string;page:number;format:CatalogFormat;status:CatalogStatus;provider?:Provider;online?:boolean}&CatalogFilters;
export type DetailBatchProgress={total:number;processed:number;remaining:number;updated:number;skipped:number;error?:string};
type DetailBatchState={queue:string[];cursor:number;checked:Record<string,number>};
const DETAIL_BATCH_KEY="catalog-library-detail-batch-v1";
const DETAIL_CHECK_TTL=30*86400000;
const SIZE=20;
const mem=new Map<string,StoredPage>();
const workMemory=new Map<string,Work>();
const active=new Map<string,Promise<StoredPage>>();
const key=(q:Query)=>"catalog-page-v5:"+JSON.stringify([normalizeTitle(q.q),q.page,q.format,q.status,q.provider??"auto",q.year??"",q.season??"",q.minScore??"",q.minVotes??"",q.order??"",q.genre??"",q.studio??"",q.unscored?1:0,q.library??"",q.library?(q.libraryMal??[]).length+":"+(q.libraryAni??[]).length:""]);
const rememberRows=(rows:Work[])=>{for(const w of rows){workMemory.set(workKey(w),w);if(workMemory.size>300)workMemory.delete(workMemory.keys().next().value!);}};
const remember=(k:string,p:StoredPage)=>{mem.set(k,p);rememberRows(p.rows);if(mem.size>100)mem.delete(mem.keys().next().value!);};
export const freshPage=(p:StoredPage,q:Query)=>Date.now()-p.at<(q.status==="all"?86400000:15*60000);
async function sqlPage(q:Query, info?:DownloadInfo):Promise<StoredPage|undefined>{
  try {
    const db=await cacheDatabase();if(!db)return;
    const {sql,params}=localCatalogQuery(q,info?.revision,SIZE);
    const rows=await db.getAllAsync<{payload:string}>(sql,...params);
    if(!info&&!rows.length)return;
    const parsed=rows.slice(0,SIZE).map(r=>JSON.parse(r.payload) as Work);rememberRows(parsed);
    return {rows:parsed,more:rows.length>SIZE,page:q.page,origin:info?"offline":"saved",at:info?.downloadedAt??0};
  }catch{return;}
}
export async function storedPage(q:Query):Promise<StoredPage|undefined>{
  const info=await downloadInfo();
  if(info&&!q.online){const local=await sqlPage(q,info);if(local)return local;}
  const k=key(q);
  const hit=mem.get(k)??await readDisk<StoredPage>(k);
  if(hit){remember(k,hit);return {...hit,origin:"saved"};}
  if(q.page===1){if(info){const local=await sqlPage(q,info);if(local)return local;}return sqlPage(q);}
}
export async function rememberWorks(rows:Work[]){
  rememberRows(rows);
  try {
    const db=await cacheDatabase();if(!db)return;
    // One SQL statement per small batch; no shared transaction that can capture other writes.
    for(let i=0;i<rows.length;i+=50){
      const list=rows.slice(i,i+50).filter(w=>!!workKey(w));
      if(!list.length)continue;
      await db.runAsync("INSERT INTO catalog_seen(key,mal,ani,title,search,format,status,payload) VALUES "+list.map(()=>"(?,?,?,?,?,?,?,?)").join(",")+ ` ON CONFLICT(key) DO UPDATE SET
        mal=COALESCE(excluded.mal,catalog_seen.mal), ani=COALESCE(excluded.ani,catalog_seen.ani),
        title=excluded.title, search=excluded.search,
        format=COALESCE(excluded.format,catalog_seen.format),status=COALESCE(NULLIF(excluded.status,''),catalog_seen.status),
        payload=CASE WHEN json_extract(catalog_seen.payload,'$.source')='MyAnimeList' AND json_extract(excluded.payload,'$.source')<>'MyAnimeList'
          THEN json_set(catalog_seen.payload,'$.anilistId',COALESCE(catalog_seen.ani,excluded.ani))
          ELSE json_set(excluded.payload,'$.anilistId',COALESCE(excluded.ani,catalog_seen.ani)) END
        WHERE (catalog_seen.mal IS NULL OR excluded.mal IS NULL OR catalog_seen.mal=excluded.mal)
          AND (catalog_seen.ani IS NULL OR excluded.ani IS NULL OR catalog_seen.ani=excluded.ani)`,
        ...list.flatMap(w=>[workKey(w),w.malId,w.anilistId,normalizeTitle(w.romaji??w.title),searchable(w),w.format,w.status,JSON.stringify(w)]));
    }
  }catch{/* Exact page cache remains available. */}
}
/** Fills the local detail cache for saved library titles in small, resumable batches. */
export async function enrichLibraryDetails(works:Work[],onProgress?:(value:DetailBatchProgress)=>void,batchSize=6):Promise<DetailBatchProgress>{
  const now=Date.now(),limit=Math.max(1,Math.min(12,Math.floor(batchSize)||6));
  const saved=await getCache<DetailBatchState>(DETAIL_BATCH_KEY);
  const state:DetailBatchState={queue:Array.isArray(saved?.queue)?saved.queue.filter(k=>!!fromWorkKey(k)):[],cursor:Math.max(0,Math.min(saved?.cursor??0,saved?.queue?.length??0)),checked:saved?.checked&&typeof saved.checked==="object"?saved.checked:{}};
  const byKey=new Map<string,Work>(works.flatMap(w=>{const key=workKey(w);return key?[[key,w] as const]:[]}));
  for(const [key] of byKey){
    if((state.checked[key]??0)>now-DETAIL_CHECK_TTL||state.queue.includes(key))continue;
    // A rich local record needs no network request. Missing summaries/studios are queued.
    const cached=await savedWork(key);
    if(cached?.synopsis?.trim()&&(cached.studios?.length||cached.genres?.length||cached.streamingSites?.length)){
      state.checked[key]=now;
      continue;
    }
    state.queue.push(key);
  }
  const persist=async()=>{if(!await putCache(DETAIL_BATCH_KEY,state))throw new Error("No se pudo guardar el avance local del lote.");};
  await persist();
  const total=state.queue.length-state.cursor;
  let processed=0,updated=0,skipped=0,error:string|undefined;
  const report=()=>onProgress?.({total,processed,remaining:Math.max(0,state.queue.length-state.cursor),updated,skipped,...(error?{error}:{})});
  while(state.cursor<state.queue.length&&processed<limit){
    const key=state.queue[state.cursor]!;
    const ids=fromWorkKey(key);
    if(!ids||!byKey.has(key)){state.cursor++;processed++;skipped++;await persist();report();continue;}
    try{
      const detail=await catalogWork(ids,true);
      await rememberWorks([detail]);
      state.checked[key]=Date.now();state.cursor++;processed++;updated++;
      await persist();report();
    }catch(e){error=e instanceof Error?e.message:"No se pudo actualizar esta ficha.";report();break;}
  }
  const remaining=Math.max(0,state.queue.length-state.cursor);
  if(!remaining){state.queue=[];state.cursor=0;await persist();}
  const result={total,processed,remaining,updated,skipped,...(error?{error}:{})};
  report();
  return result;
}

export function onlinePage(q:Query):Promise<StoredPage>{
  const k=key(q);
  let job=active.get(k);
  if(!job){
    job=catalogPage(q.q,q.page,q.format,q.provider,q.status,{year:q.year,season:q.season,minScore:q.minScore,minVotes:q.minVotes,order:q.order,genre:q.genre,studio:q.studio,unscored:q.unscored,library:q.library,libraryMal:q.libraryMal,libraryAni:q.libraryAni}).then(async r=>{
      const p:StoredPage={...r,at:Date.now(),origin:"online"};remember(k,p);
      writeDisk(k,p);await rememberWorks(r.rows);
      return p;
    }).finally(()=>active.delete(k));
    active.set(k,job);
  }
  return job;
}

export type RankingSnapshot={rows:Work[];at:number;pages:number;complete:boolean;more:boolean;error?:string};
const rankingSnapshotKey=(q:Query)=>"ranking-snapshot-v1:"+JSON.stringify([q.provider??"MyAnimeList",q.year??"",q.season??"",q.order??"score",q.minScore??"",q.minVotes??""]);
export async function savedRankingSnapshot(q:Query):Promise<RankingSnapshot|undefined>{
  return readDisk<RankingSnapshot>(rankingSnapshotKey(q));
}
export async function downloadRankingSnapshot(q:Query,maxPages:number,onProgress?:(done:number,total:number)=>void):Promise<RankingSnapshot>{
  const total=Math.max(1,Math.min(40,Math.floor(maxPages)));
  const previous=await savedRankingSnapshot(q);
  const merged=new Map<string,Work>();
  for(const w of previous?.rows??[])merged.set(workKey(w),w);
  let pages=0,more=true,error:string|undefined;
  for(let page=1;page<=total;page++){
    try{
      const p=await onlinePage({...q,page,online:true});
      for(const w of p.rows)merged.set(workKey(w),w);
      pages=page;more=p.more;onProgress?.(page,total);
      if(!p.more){more=false;break;}
      if(page<total)await new Promise<void>(resolve=>setTimeout(resolve,700));
    }catch(e){error=e instanceof Error?e.message:"No se pudo completar la descarga.";break;}
  }
  if(pages===0&&previous)return {...previous,error:error??"Sin páginas nuevas descargadas."};
  const result:RankingSnapshot={rows:[...merged.values()],at:Date.now(),pages:pages+(previous?.pages??0),complete:!more&&!error,more,...(error?{error}:{})};
  if(pages>0)await writeDisk(rankingSnapshotKey(q),result);
  return result;
}
export function libraryWorks(state:UserState|null,live:Record<number,LiveInfo>):Work[]{
  if(!state)return [];
  const list:Work[]=[];
  for(const s of state.series){
    if(s.kind==="liveaction")continue;
    const parts=seasons(s);
    for(const p of parts.length?parts:[{name:s.title,malId:s.malId??undefined,anilistId:s.anilistId??undefined,episodes:s.totalEpisodes}]){
      const l=p.anilistId?live[p.anilistId]:undefined;
      list.push({malId:p.malId??l?.malId??null,anilistId:p.anilistId??null,title:l?.title??(parts.length?s.title+" · "+p.name:s.title),cover:l?.cover??s.cover,
        format:l?.format??"TV",episodes:p.episodes??l?.episodes??null,status:l?.status??(s.kind==="finalizado"?"FINISHED":""),startDate:l?.startDate??null,synopsis:l?.synopsis,aliases:l?.aliases,source:"Mi biblioteca"});
    }
  }
  for(const f of state.films){
    if(f.type==="live")continue;
    list.push({malId:f.malId??null,anilistId:f.anilistId??null,title:f.title,cover:f.cover,format:f.type==="anime"?"MOVIE":f.type.toUpperCase(),episodes:f.episodes??null,status:"",startDate:f.releaseDate,source:"Mi biblioteca"});
  }
  return [...new Map(list.filter(w=>workKey(w)).map(w=>[workKey(w),w])).values()];
}
export function libraryPage(rows:Work[],q:Query):StoredPage{
  rememberRows(rows);
  const matching=rows.filter(w=>(!q.q||searchable(w).includes(normalizeTitle(q.q)))&&(q.format==="ALL"||w.format===q.format||q.format==="TV"&&w.format==="TV_SHORT")&&(q.status==="all"||w.status===(q.status==="airing"?"RELEASING":"NOT_YET_RELEASED")));
  return {rows:matching.slice(0,SIZE),page:1,more:false,origin:"library",at:0};
}
function safeSavedWork(w:Work):Work{
  return {...w,votes:w.source==="MyAnimeList"&&Object.prototype.hasOwnProperty.call(w,"popularity")?w.votes??null:null,
    popularity:Object.prototype.hasOwnProperty.call(w,"popularity")?w.popularity??null:w.votes??null};
}
export async function savedWork(k:string):Promise<Work|undefined>{
  const ids=fromWorkKey(k);if(!ids)return;
  const hit=await readDisk<{at:number;value:Work}>("catalog-work-v2:"+k)??await readDisk<{at:number;value:Work}>("catalog-work:"+k);
  if(hit?.value)return safeSavedWork(hit.value);
  const memory=workMemory.get(k);if(memory)return safeSavedWork(memory);
  try {
    const db=await cacheDatabase();if(!db)return;
    const col=ids.malId?"mal":"ani",id=ids.malId??ids.anilistId;
    const current=await db.getFirstAsync<{payload:string}>(`SELECT payload FROM catalog_seen WHERE ${col}=? LIMIT 1`,id);
    if(current)return safeSavedWork(JSON.parse(current.payload));
    const info=await downloadInfo();
    if(info){const row=await db.getFirstAsync<{payload:string}>(`SELECT payload FROM offline_catalog WHERE revision=? AND ${col}=? LIMIT 1`,info.revision,id);if(row)return JSON.parse(row.payload);}
  }catch{/* Online detail still available. */}
}

