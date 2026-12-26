import { cacheDatabase, getCache } from "./cache-db";
import { catalogPage, fromWorkKey, workKey, type CatalogFormat, type CatalogStatus, type Provider, type Work, type CatalogFilters } from "./catalog";
import { normalizeTitle, searchable,catalogWhere } from "./catalog-record";
import { readDisk, writeDisk } from "./disk";
import type { UserState, LiveInfo } from "./types";
import { seasons } from "./artwork";

export type DownloadInfo={revision:string;count:number;downloadedAt:number;skipped:number};
export const OFFLINE_KEY="catalog-offline-active-v1";
export async function downloadInfo(){return getCache<DownloadInfo>(OFFLINE_KEY);}
export type StoredPage={rows:Work[];page:number;more:boolean;provider?:Provider;origin:"offline"|"saved"|"online"|"library";at:number};
export type Query={q:string;page:number;format:CatalogFormat;status:CatalogStatus;provider?:Provider;online?:boolean}&CatalogFilters;
const SIZE=20;
const mem=new Map<string,StoredPage>();
const workMemory=new Map<string,Work>();
const active=new Map<string,Promise<StoredPage>>();
const key=(q:Query)=>"catalog-page-v3:"+JSON.stringify([normalizeTitle(q.q),q.page,q.format,q.status,q.provider??"auto",q.year??"",q.season??"",q.minScore??"",q.minVotes??"",q.order??""]);
const rememberRows=(rows:Work[])=>{for(const w of rows){workMemory.set(workKey(w),w);if(workMemory.size>300)workMemory.delete(workMemory.keys().next().value!);}};
const remember=(k:string,p:StoredPage)=>{mem.set(k,p);rememberRows(p.rows);if(mem.size>100)mem.delete(mem.keys().next().value!);};
export const freshPage=(p:StoredPage,q:Query)=>Date.now()-p.at<(q.status==="all"?86400000:15*60000);
async function sqlPage(q:Query, info?:DownloadInfo):Promise<StoredPage|undefined>{
  try {
    const db=await cacheDatabase();if(!db)return;
    const {criteria,params}=catalogWhere(q);
    if(info){criteria.unshift("revision=?");params.unshift(info.revision);}
    if(q.year&&/^\d{4}$/.test(q.year)){criteria.push("COALESCE(json_extract(payload,'$.year'),substr(json_extract(payload,'$.startDate'),1,4))=?");params.push(Number(q.year)); criteria[criteria.length-1]="CAST("+criteria[criteria.length-1].split("=?")[0]+" AS INTEGER)=?";}
    if(q.season&&q.season!=="all"){criteria.push("UPPER(COALESCE(json_extract(payload,'$.season'),''))=?");params.push(q.season.toUpperCase());}
    if(q.minScore&&Number(q.minScore)>0){criteria.push("CAST(json_extract(payload,'$.score') AS REAL)>=?");params.push(Number(q.minScore));}
    if(q.minVotes&&Number(q.minVotes)>0){criteria.push("CAST(json_extract(payload,'$.votes') AS INTEGER)>=?");params.push(Number(q.minVotes));}
    const rows=await db.getAllAsync<{payload:string}>(`SELECT payload FROM ${info?"offline_catalog":"catalog_seen"} ${criteria.length?"WHERE "+criteria.join(" AND "):""} ORDER BY ${q.order==="score"?"CAST(json_extract(payload,'$.score') AS REAL) DESC,":q.order==="popularity"?"CAST(json_extract(payload,'$.votes') AS INTEGER) DESC,":q.order==="followers"?"CAST(json_extract(payload,'$.popularity') AS INTEGER) DESC,":""} title,key LIMIT ? OFFSET ?`,...params,SIZE+1,(q.page-1)*SIZE);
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
  if(q.page===1){if(info&&q.online){const local=await sqlPage(q,info);if(local)return local;}return sqlPage(q);}
}
export async function rememberWorks(rows:Work[]){
  rememberRows(rows);
  try {
    const db=await cacheDatabase();if(!db)return;
    // One SQL statement per small batch; no shared transaction that can capture other writes.
    for(let i=0;i<rows.length;i+=50){
      const list=rows.slice(i,i+50).filter(w=>!!workKey(w));
      if(!list.length)continue;
      await db.runAsync("INSERT OR REPLACE INTO catalog_seen(key,mal,ani,title,search,format,status,payload) VALUES "+list.map(()=>"(?,?,?,?,?,?,?,?)").join(","),
        ...list.flatMap(w=>[workKey(w),w.malId,w.anilistId,normalizeTitle(w.romaji??w.title),searchable(w),w.format,w.status,JSON.stringify(w)]));
    }
  }catch{/* Exact page cache remains available. */}
}
export function onlinePage(q:Query):Promise<StoredPage>{
  const k=key(q);
  let job=active.get(k);
  if(!job){
    job=catalogPage(q.q,q.page,q.format,q.provider,q.status,{year:q.year,season:q.season,minScore:q.minScore,minVotes:q.minVotes,order:q.order}).then(async r=>{
      const p:StoredPage={...r,at:Date.now(),origin:"online"};remember(k,p);
      writeDisk(k,p);void rememberWorks(r.rows);
      return p;
    }).finally(()=>active.delete(k));
    active.set(k,job);
  }
  return job;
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
export async function savedWork(k:string):Promise<Work|undefined>{
  const ids=fromWorkKey(k);if(!ids)return;
  const hit=await readDisk<{at:number;value:Work}>("catalog-work:"+k);
  if(hit?.value)return hit.value;
  const memory=workMemory.get(k);if(memory)return memory;
  try {
    const db=await cacheDatabase();if(!db)return;
    const col=ids.malId?"mal":"ani",id=ids.malId??ids.anilistId;
    const current=await db.getFirstAsync<{payload:string}>(`SELECT payload FROM catalog_seen WHERE ${col}=? LIMIT 1`,id);
    if(current)return JSON.parse(current.payload);
    const info=await downloadInfo();
    if(info){const row=await db.getFirstAsync<{payload:string}>(`SELECT payload FROM offline_catalog WHERE revision=? AND ${col}=? LIMIT 1`,info.revision,id);if(row)return JSON.parse(row.payload);}
  }catch{/* Online detail still available. */}
}
