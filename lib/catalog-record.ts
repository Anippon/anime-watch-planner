import type { CatalogFormat,CatalogStatus,Work } from "./catalog";

// Only exact source identifiers: never join remakes or seasons by similar text.
export function offlineWork(raw:unknown):Work|null {
  if(!raw||typeof raw!=="object")return null;
  const r=raw as Record<string,unknown>;
  if(typeof r.title!=="string"||!r.title.trim()||!Array.isArray(r.sources))return null;
  const ids=(pattern:RegExp)=>[...new Set((r.sources as unknown[]).flatMap(s=>{
    const m=typeof s==="string"?pattern.exec(s):null;
    const n=Number(m?.[1]);return Number.isSafeInteger(n)&&n>0?[n]:[];
  }))];
  const mals=ids(/^https?:\/\/(?:www\.)?myanimelist\.net\/anime\/(\d+)(?:[/?#]|$)/i);
  const anis=ids(/^https?:\/\/(?:www\.)?anilist\.co\/anime\/(\d+)(?:[/?#]|$)/i);
  if(mals.length>1||anis.length>1||(!mals.length&&!anis.length))return null;
  const tags=Array.isArray(r.tags)?r.tags:[];
  if(tags.some(t=>typeof t==="string"&&/^(hentai|adult|pornographic)$/i.test(t.trim())))return null;
  const format=typeof r.type==="string"?r.type.toUpperCase():null;
  if(["MUSIC","PV","CM"].includes(format??""))return null;
  const status=r.status==="FINISHED"?"FINISHED":r.status==="ONGOING"?"RELEASING":r.status==="UPCOMING"?"NOT_YET_RELEASED":"";
  const year=(r.animeSeason as {year?:number}|undefined)?.year;
  const season=(r.animeSeason as {season?:string}|undefined)?.season;
  const aliases=Array.isArray(r.synonyms)?r.synonyms.filter((x):x is string=>typeof x==="string"&&!!x.trim()):[];
  const names=(v:unknown,max:number)=>Array.isArray(v)?[...new Set(v.filter((x):x is string=>typeof x==="string"&&!!x.trim()).map(x=>x.trim().toLowerCase()))].slice(0,max):[];
  return {malId:mals[0]??null,anilistId:anis[0]??null,title:r.title,aliases,genres:names(tags,60),studios:names(r.studios,8),
    cover:typeof r.picture==="string"&&/^https:\/\//i.test(r.picture)?r.picture:null,
    format,episodes:typeof r.episodes==="number"&&Number.isInteger(r.episodes)&&r.episodes>0?r.episodes:null,
    status,startDate:null,season:typeof season==="string"&&["WINTER","SPRING","SUMMER","FALL"].includes(season.toUpperCase())?season.toUpperCase():null,year:typeof year==="number"&&Number.isInteger(year)&&year>1900?year:undefined,source:"Anime Offline Database"};
}

export function normalizeTitle(s:string) {
  return s.normalize("NFKD").replace(/\p{M}/gu,"").toLowerCase().trim().replace(/\s+/g," ");
}
export function searchable(w:Work) { return [w.title,w.romaji,...(w.aliases??[])].filter(Boolean).map(x=>normalizeTitle(x!)).join("\n"); }

// Each complete JSONL line is decoded separately so a Japanese character split across
// file reads is never corrupted. Hermes provides TextDecoder on recent builds.
export function decodeUtf8(bytes:Uint8Array):string {
  const Decoder=(globalThis as unknown as {TextDecoder?:new(label:string)=>{decode(bytes:Uint8Array):string}}).TextDecoder;
  if(Decoder)return new Decoder("utf-8").decode(bytes);
  let escaped="";
  for(const b of bytes)escaped+="%"+b.toString(16).padStart(2,"0");
  return decodeURIComponent(escaped);
}

export function catalogWhere(q:{q:string;format:CatalogFormat;status:CatalogStatus}){
  const criteria:string[]=[],params:(string|number|null)[]=[];
  if(q.q.trim()){criteria.push("instr(search,?)>0");params.push(normalizeTitle(q.q));}
  if(q.format!=="ALL"){
    criteria.push(q.format==="TV"?"format IN ('TV','TV_SHORT')":q.format==="SPECIAL"?"format IN ('SPECIAL','TV_SPECIAL')":"format=?");
    if(!["TV","SPECIAL"].includes(q.format))params.push(q.format);
  }
  if(q.status!=="all"){criteria.push("status=?");params.push(q.status==="airing"?"RELEASING":"NOT_YET_RELEASED");}
  return {criteria,params};
}

