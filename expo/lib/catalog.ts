import { aniQuery, TENRAI, positiveId, publicJson } from "./public-api";
import type { Series, UserState, FilmType } from "./types";
import { blankSeries } from "./season";
import { readDisk,writeDisk } from "./profile-cache";
import { seasons } from "./artwork";
import { isHidiveOnlyForLatam } from "./territorial-licenses";

const cacheMemory=new Map<string,{at:number;value:unknown}>();
const cachePending=new Map<string,Promise<unknown>>();
async function onDemand<T>(key:string,ttl:(v:T)=>number,load:()=>Promise<T>,force=false):Promise<T>{
  const hit=(cacheMemory.get(key) as {at:number;value:T}|undefined)??await readDisk<{at:number;value:T}>(key);
  if(hit&&!force&&Date.now()-hit.at<ttl(hit.value))return hit.value;
  let request=cachePending.get(key) as Promise<T>|undefined;
  if(!request){
    request=load().then(value=>{
      const entry={at:Date.now(),value};cacheMemory.set(key,entry);
      if(cacheMemory.size>150)cacheMemory.delete(cacheMemory.keys().next().value!);
      writeDisk(key,entry);return value;
    }).finally(()=>cachePending.delete(key));
    cachePending.set(key,request);
  }
  try{return await request;}catch(e){if(hit&&!force)return hit.value;throw e;}
}
const day=86400000;
import { genreOf } from "./catalog-genres";
import { malShape, officialAnime, officialList, type MalListQuery } from "./mal-source";
export { GENRES, genreOf } from "./catalog-genres";
export type Provider = "MyAnimeList" | "AniList";
export type CatalogStatus = "all" | "airing" | "upcoming";
export type CatalogFormat = "ALL" | "TV" | "MOVIE" | "OVA" | "ONA" | "SPECIAL";
export type WorkIds = { malId: number | null; anilistId: number | null };
export type Work = WorkIds & {
  title: string; romaji?: string | undefined; english?: string | null | undefined; cover: string | null; format: string | null;
  episodes: number | null; status: string; startDate: string | null; streamingSites?: string[];
  score?: number | null; votes?: number | null; popularity?: number | null; season?: string | null;
  year?: number; aliases?: string[]; synopsis?: string; genres?: string[]; studios?: string[]; nextAiring?: {episode:number; at:number}; source:Provider | "Anime Offline Database" | "Mi biblioteca";
};
export type WorkRelation = { relation:string; work:Work };
type Page = { rows:Work[]; page:number; more:boolean; provider:Provider };
export interface CatalogFilters { year?: string; season?: string; minScore?: string; minVotes?: string; genre?: string; studio?: string;
  /** Solo obras sin nota (aún sin votos suficientes). */ unscored?: boolean;
  /** Dentro o fuera de la biblioteca personal, por identificador exacto. */ library?: "in" | "out"; libraryMal?: number[]; libraryAni?: number[];
  order?: "score" | "popularity" | "followers" | "date" | "alpha"; }
export interface MalAnime {
  mal_id:number; title:string; title_english?:string|null; title_japanese?:string|null;
  titles?:{type:string;title:string}[]; title_synonyms?:string[]; type?:string|null; episodes?:number|null;
  status?:string; airing?:boolean; aired?:{from?:string|null}; year?:number|null; season?:string|null; rating?:string;
  synopsis?:string|null; images?:{jpg?:{large_image_url?:string;image_url?:string}};
  score?:number|null; scored_by?:number|null; members?:number|null; duration?:string; source?:string;
  genres?:{name:string}[]; studios?:{name:string}[];
  external?:{name:string;url:string}[]; streaming?:{name:string;url:string}[];
}
type AniAnime = {
  id:number; idMal?:number|null; title:{romaji?:string;english?:string;native?:string};
  coverImage?:{large?:string;extraLarge?:string}; format?:string; episodes?:number; status?:string; averageScore?:number; popularity?:number; season?:string; seasonYear?:number;
  startDate?:{year?:number;month?:number;day?:number}; description?:string; genres?:string[]; studios?:{nodes:{name:string}[]};
  nextAiringEpisode?:{episode:number;airingAt:number}; externalLinks?:{site:string;type?:string|null;url?:string|null}[]; isAdult?:boolean;
};
const aniFields = "genres studios(isMain:true){nodes{name}} id idMal title{romaji english native} coverImage{extraLarge large} format episodes status averageScore popularity season seasonYear isAdult startDate{year month day} nextAiringEpisode{episode airingAt} externalLinks{site type url}";
export const formatMal = (s?:string|null) => s?.toUpperCase().replace(/ /g,"_") ?? null;
export const statusMal = (s?:string) => s==="Finished Airing" ? "FINISHED" : s==="Currently Airing" ? "RELEASING" : s==="Not yet aired" ? "NOT_YET_RELEASED" : "";
const plain = (s?:string|null) => (s ?? "").replace(/<br\s*\/?>/gi,"\n").replace(/<[^>]+>/g,"").replace(/&amp;/g,"&").trim();
const iso = (s?:string|null) => s && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0,10) : null;
export function malWork(m:MalAnime):Work {
  return { malId:m.mal_id, anilistId:null, title:m.title_english || m.title,romaji:m.title,english:m.title_english ?? null,
    cover:m.images?.jpg?.large_image_url ?? m.images?.jpg?.image_url ?? null,format:formatMal(m.type),
    episodes:m.episodes ?? null,status:statusMal(m.status),startDate:iso(m.aired?.from),year:m.year??undefined,season:m.season?.toUpperCase()??null,aliases:[m.title_japanese??"",...(m.title_synonyms??[]),...(m.titles??[]).map(t=>t.title)].filter(Boolean),
    synopsis:plain(m.synopsis),streamingSites:(m.streaming??[]).map(x=>x.name).filter(Boolean),score:m.score??null,votes:m.scored_by??null,popularity:m.members??null,
    genres:m.genres?.map(g=>g.name.toLowerCase()),studios:m.studios?.map(x=>x.name),source:"MyAnimeList" };
}
export function aniWork(m:AniAnime):Work {
  const d=m.startDate;
  return {malId:positiveId(m.idMal)?m.idMal:null,anilistId:m.id,title:m.title.english || m.title.romaji || m.title.native || "Sin título",
    romaji:m.title.romaji,english:m.title.english,aliases:[m.title.native??""].filter(Boolean),year:m.seasonYear??d?.year,cover:m.coverImage?.extraLarge ?? m.coverImage?.large ?? null,format:m.format ?? null,episodes:m.episodes ?? null,
    status:m.status ?? "",startDate:d?.year && d.month && d.day ? [d.year,String(d.month).padStart(2,"0"),String(d.day).padStart(2,"0")].join("-") : null,
    synopsis:plain(m.description),streamingSites:(m.externalLinks??[]).filter(link=>link.type==="STREAMING").map(link=>link.site).filter(Boolean),score:m.averageScore==null?null:m.averageScore/10,votes:null,popularity:m.popularity??null,season:m.season??null,nextAiring:m.nextAiringEpisode?{episode:m.nextAiringEpisode.episode,at:m.nextAiringEpisode.airingAt}:undefined,
    genres:m.genres?.map(g=>g.toLowerCase()),studios:m.studios?.nodes.map(x=>x.name),source:"AniList"};
}
export function workKey(w:WorkIds) { return positiveId(w.malId) ? "mal-"+w.malId : positiveId(w.anilistId) ? "al-"+w.anilistId : ""; }
export function fromWorkKey(key:string):WorkIds|null {
  const m=/^(mal|al)-(\d+)$/.exec(key), n=Number(m?.[2]);
  return m && positiveId(n) ? {malId:m[1]==="mal"?n:null,anilistId:m[1]==="al"?n:null}:null;
}
export const matchIds = (a:WorkIds,b:WorkIds) => !!(a.malId && b.malId===a.malId || a.anilistId && b.anilistId===a.anilistId);
export const allowedFormat = (f?:string|null) => !["MUSIC","CM","PV"].includes(f ?? "");
export function findCatalogWork(state:UserState,w:WorkIds) {
  return state.series.find(s=>matchIds(s,w)||seasons(s).some(p=>matchIds({malId:p.malId??null,anilistId:p.anilistId??null},w))) ??
    state.films.find(f=>matchIds({malId:f.malId??null,anilistId:f.anilistId??null},w));
}
const movieType = (f:string|null):FilmType|null => f==="MOVIE"?"anime":f==="OVA"?"ova":f==="ONA"?"ona":f==="SPECIAL"||f==="TV_SPECIAL"?"special":null;
export function addCatalogWork(state:UserState,w:Work):UserState {
  if (findCatalogWork(state,w) || !workKey(w) || !w.title) return state;
  const type=movieType(w.format);
  const common={id:workKey(w),title:w.romaji || w.title,anilistId:w.anilistId,malId:w.malId,cover:w.cover};
  if (!type) {
    const hidiveOnly=isHidiveOnlyForLatam(w.streamingSites??[]);
    const platform=w.streamingSites?.[0]??"Otra";
    const series:Series={...blankSeries(common.title,w.status==="FINISHED"?"finalizado":"simulcast"),...common,
      platform,status:hidiveOnly?"descartado":"banca",discardReason:hidiveOnly?"Solo HIDIVE; sin proveedor oficial LATAM":null,
      totalEpisodes:w.episodes,premiere:w.status==="FINISHED"?null:w.startDate,custom:false};
    return {...state,series:[...state.series,series]};
  }
  return {...state,films:[...state.films,{...common,type,studio:"",director:"",notes:"",platform:"Otra",
    episodes:w.episodes,releaseDate:w.startDate,watched:false,date:null,url:null,afterId:null}]};
}

/** Qué consulta de la API oficial equivale a estos filtros; `null` si no hay equivalente exacto (se usa el catálogo local o el respaldo). */
export function officialQuery(q:string,page:number,format:CatalogFormat,status:CatalogStatus,filters:CatalogFilters={}):MalListQuery|null {
  const offset=(page-1)*20;
  if(filters.genre||filters.studio?.trim()||Number(filters.minScore)>0||Number(filters.minVotes)>0||filters.order==="date"||filters.order==="alpha"||filters.order==="popularity")return null;
  const year=filters.year&&/^\d{4}$/.test(filters.year)?Number(filters.year):undefined;
  const season=filters.season&&filters.season!=="all"?filters.season.toLowerCase():undefined;
  if(q.trim()){
    // La búsqueda oficial no admite filtros: solo se usa cuando no hay ninguno que pueda dejar la página incompleta.
    if(q.trim().length<3||year||season||status!=="all"||filters.order)return null;
    return {kind:"search",q:q.trim(),offset};
  }
  if(year||season){
    if(!year||!season||status!=="all")return null;
    return {kind:"season",year,season,sort:filters.order==="score"?"score":"members",offset};
  }
  if(status!=="all")return format==="ALL"&&!filters.order?{kind:"ranking",ranking:status==="airing"?"airing":"upcoming",offset}:null;
  if(filters.order==="score")return {kind:"ranking",ranking:format==="ALL"?"all":format.toLowerCase(),offset};
  return format==="ALL"?{kind:"ranking",ranking:"bypopularity",offset}:null;
}
const sameFormat=(format:CatalogFormat,f:string|null)=>format==="ALL"||f===format||format==="TV"&&f==="TV_SHORT"||format==="SPECIAL"&&f==="TV_SPECIAL";
async function malPage(q:string,page:number,format:CatalogFormat,status:CatalogStatus,filters:CatalogFilters={}):Promise<Page> {
  const query=officialQuery(q,page,format,status,filters);
  const official=query?await officialList(query):null;
  if(official){
    const rows=official.items.map(malShape).filter(m=>positiveId(m.mal_id)&&allowedFormat(formatMal(m.type))).map(malWork);
    return {rows:query!.kind==="ranking"?rows:rows.filter(w=>sameFormat(format,w.format)),page,more:official.more,provider:"MyAnimeList"};
  }
  // Respaldo: Tenrai, solo si la API oficial no está disponible o no tiene una consulta equivalente.
  const p=new URLSearchParams({page:String(page),limit:"20",sfw:"true"});
  if(q) p.set("q",q);
  if(filters.order||!q){p.set("order_by",filters.order==="score"?"score":filters.order==="popularity"?"scored_by":filters.order==="date"?"start_date":filters.order==="alpha"?"title":"members");p.set("sort",filters.order==="alpha"?"asc":"desc");}
  if(format!=="ALL") p.set("type",format.toLowerCase());
  if(status!=="all")p.set("status",status);
  if(filters.year && /^\d{4}$/.test(filters.year)) {
    const range:Record<string,[string,string]>={WINTER:["01-01","03-31"],SPRING:["04-01","06-30"],SUMMER:["07-01","09-30"],FALL:["10-01","12-31"]};
    const bounds=range[filters.season?.toUpperCase() ?? ""] ?? ["01-01","12-31"];
    p.set("start_date", filters.year+"-"+bounds[0]); p.set("end_date", filters.year+"-"+bounds[1]);
  }
  if(filters.minScore && Number(filters.minScore)>0) p.set("min_score", String(Number(filters.minScore)));
  const genre=genreOf(filters.genre);if(genre)p.set("genres",String(genre.mal));
  
  const r=await publicJson<{data:MalAnime[];pagination?:{has_next_page:boolean}}>(TENRAI+"/anime?"+p.toString());
  if(!Array.isArray(r.data)) throw new Error("Respuesta de MAL incompleta");
  return {rows:r.data.filter(m=>positiveId(m.mal_id)&&allowedFormat(formatMal(m.type))).map(malWork),page,more:!!r.pagination?.has_next_page,provider:"MyAnimeList"};
}
async function aniPage(q:string,page:number,format:CatalogFormat,status:CatalogStatus,filters:CatalogFilters={}):Promise<Page> {
  if(filters.order==="popularity"||Number(filters.minVotes)>0) throw new Error("AniList no ofrece cantidad de votantes; usa MAL o los datos locales.");
  const d=await aniQuery<{Page:{media:AniAnime[];pageInfo:{hasNextPage:boolean}}}>(`query($q:String,$page:Int!,$fmt:[MediaFormat],$status:MediaStatus,$season:MediaSeason,$seasonYear:Int,$genres:[String]){
    Page(page:$page,perPage:20){pageInfo{hasNextPage} media(search:$q,type:ANIME,isAdult:false,genre_in:$genres,format_in:$fmt,status:$status,season:$season,seasonYear:$seasonYear,sort:${filters.order==="alpha"?"TITLE_ROMAJI":filters.order==="date"?"START_DATE_DESC":filters.order==="score"?"SCORE_DESC":q&&!filters.order?"SEARCH_MATCH":"POPULARITY_DESC"}){${aniFields}}}}`,
    {q:q || undefined,page,genres:genreOf(filters.genre)?[genreOf(filters.genre)!.ani]:undefined,status:status==="airing"?"RELEASING":status==="upcoming"?"NOT_YET_RELEASED":undefined,season:filters.season && filters.season!=="all"?filters.season:undefined,seasonYear:filters.year && /^\d{4}$/.test(filters.year)?Number(filters.year):undefined,fmt:format==="ALL"?["TV","TV_SHORT","MOVIE","OVA","ONA","SPECIAL"]:format==="TV"?["TV","TV_SHORT"]:[format]});
  if(!d.Page?.media) throw new Error("Respuesta de AniList incompleta");
  return {rows:d.Page.media.filter(m=>positiveId(m.id)&&!m.isAdult&&allowedFormat(m.format)).map(aniWork),page,more:d.Page.pageInfo.hasNextPage,provider:"AniList"};
}
export async function catalogPage(q:string,page=1,format:CatalogFormat="ALL",provider?:Provider,status:CatalogStatus="all",filters:CatalogFilters={}):Promise<Page> {
  if(provider==="AniList")return aniPage(q,page,format,status,filters);
  if(provider==="MyAnimeList")return malPage(q,page,format,status,filters);
  if(filters.order==="popularity"||filters.order==="score"||filters.order==="followers"||Number(filters.minVotes)>0||Number(filters.minScore)>0)return malPage(q,page,format,status,filters);
  try{return await aniPage(q,page,format,status,filters);}catch{return malPage(q,page,format,status,filters);}
}

export interface CrossIds {
  myanimelist?:number; anilist?:number; anidb?:number; animenewsnetwork?:number; animeplanet?:string; imdb?:string;
  kitsu?:number; simkl?:number; themoviedb?:number; themoviedb_type?:string; trakt_season?:number; livechart?:number;
}
async function fetchCrossIds(ids:WorkIds):Promise<CrossIds> {
  const key=workKey(ids); if(!key) return {};
  const r=await publicJson<CrossIds>("https://animeapi.my.id/"+(ids.malId?"myanimelist/"+ids.malId:"anilist/"+ids.anilistId),{},8000);
  // Do not accept a wrong season or an ambiguous mapping.
  if ((ids.malId && r.myanimelist!==ids.malId) || (ids.anilistId && r.anilist!==ids.anilistId)) throw new Error("Identificadores no coinciden");
  return r;
}
export function crossIds(ids:WorkIds):Promise<CrossIds>{
  return onDemand("cross-ids:"+workKey(ids)+":"+String(ids.anilistId??""),()=>7*day,()=>fetchCrossIds(ids));
}
export function references(ids:WorkIds,x:CrossIds={},official:{site:string;url:string}[]=[]):{site:string;url:string}[] {
  const out=official.filter(l=>/^https:\/\//i.test(l.url)&&/^(official (site|website)|web oficial)$/i.test(l.site)).map(l=>({...l,site:"Web oficial"}));
  const n=(site:string,id:unknown,base:string)=>{if(positiveId(id))out.push({site,url:base+id});};
  n("MyAnimeList",ids.malId??x.myanimelist,"https://myanimelist.net/anime/");
  n("AniList",ids.anilistId??x.anilist,"https://anilist.co/anime/");
  n("AniDB",x.anidb,"https://anidb.net/anime/");
  n("Anime News Network",x.animenewsnetwork,"https://www.animenewsnetwork.com/encyclopedia/anime.php?id=");
  n("Kitsu",x.kitsu,"https://kitsu.app/anime/");
  n("Simkl",x.simkl,"https://simkl.com/anime/");
  n("LiveChart",x.livechart,"https://www.livechart.me/anime/");
  if(x.animeplanet && /^[a-z0-9-]+$/.test(x.animeplanet))out.push({site:"Anime-Planet",url:"https://www.anime-planet.com/anime/"+x.animeplanet});
  if(x.imdb && /^tt\d+$/.test(x.imdb))out.push({site:"IMDb",url:"https://www.imdb.com/title/"+x.imdb});
  if(positiveId(x.themoviedb)&&["tv","movie"].includes(x.themoviedb_type??"")){
    const season=x.themoviedb_type==="tv"&&positiveId(x.trakt_season)?"/season/"+x.trakt_season:"";
    out.push({site:"TMDB",url:"https://www.themoviedb.org/"+x.themoviedb_type+"/"+x.themoviedb+season});
  }
  return [...new Map(out.map(l=>[l.url,l])).values()];
}
export async function fetchAniWork(ids:WorkIds):Promise<Work>{
  const d=await aniQuery<{Media:AniAnime|null}>(`query($id:Int,$mal:Int){Media(id:$id,idMal:$mal,type:ANIME){${aniFields} description(asHtml:false)}}`,
    ids.anilistId?{id:ids.anilistId}:{mal:ids.malId});
  if(!d.Media||!positiveId(d.Media.id)||d.Media.isAdult)throw new Error("Ficha no encontrada");
  if(ids.malId&&d.Media.idMal!==ids.malId)throw new Error("MAL no coincide");
  if(ids.anilistId&&d.Media.id!==ids.anilistId)throw new Error("AniList no coincide");
  return aniWork(d.Media);
}
export function cachedAiringWork(ids:WorkIds,force=false):Promise<Work>{
  return onDemand("catalog-airing:"+workKey(ids),()=>15*60000,()=>fetchAniWork(ids),force);
}
type TenraiStreamingEntry={mal_id?:number;streaming?:{name?:string;url?:string}[]};
export function catalogStreamingSites(ids:number[]):Promise<Record<number,string[]>>{
  const normalized=[...new Set(ids.filter(id=>positiveId(id)))].slice(0,25);
  if(!normalized.length)return Promise.resolve({});
  const key="catalog-streaming:"+normalized.join(",");
  return onDemand(key,()=>7*day,async()=>{
    const [first,...rest]=normalized;
    const query=rest.length?"?ids="+rest.join(","):"";
    const payload=await publicJson<{data?:TenraiStreamingEntry;included?:TenraiStreamingEntry[]}>(TENRAI+"/anime/"+first+"/full"+query);
    const entries=[payload.data,...(payload.included??[])].filter((entry):entry is TenraiStreamingEntry=>!!entry&&positiveId(entry.mal_id));
    return Object.fromEntries(entries.map(entry=>[entry.mal_id!,[...new Set((entry.streaming??[]).map(link=>link.name?.trim()).filter((name):name is string=>!!name))]]));
  });
}
export async function fetchMalWork(id:number):Promise<Work>{
  const official=await officialAnime(id);
  if(official)return malWork(malShape(official));
  const r=await publicJson<{data:MalAnime}>(TENRAI+"/anime/"+id);
  if(r.data?.mal_id!==id)throw new Error("MAL no coincide");
  return malWork(r.data);
}
async function loadCatalogWork(ids:WorkIds):Promise<Work>{
  try{return await fetchAniWork(ids);}catch(e){
    if(!ids.malId)throw e;
    return {...await fetchMalWork(ids.malId),anilistId:ids.anilistId};
  }
}
export function catalogWork(ids:WorkIds,force=false):Promise<Work>{return onDemand("catalog-work-v3-streaming:"+workKey(ids),w=>w.status==="FINISHED"?7*day:6*3600000,async()=>{
  const work=await loadCatalogWork(ids);
  if(!work.malId)return work;
  try{
    const extra=await catalogStreamingSites([work.malId]).then(items=>items[work.malId!]??[]);
    return {...work,streamingSites:[...new Set([...(work.streamingSites??[]),...extra])]};
  }catch{return work;}
},force);}
const relationName:Record<string,string>={PREQUEL:"Precuela",SEQUEL:"Secuela",SIDE_STORY:"Historia paralela",PARENT_STORY:"Historia principal",SUMMARY:"Recopilación",ALTERNATIVE:"Versión alternativa",ALTERNATIVE_VERSION:"Versión alternativa",ALTERNATIVE_SETTING:"Universo alternativo",SPIN_OFF:"Derivada",OTHER:"Otra relación",CHARACTER:"Personaje compartido",ADAPTATION:"Adaptación",COMPILATION:"Recopilación",CONTAINS:"Contiene"};
export const relationLabel=(s:string)=>relationName[s.toUpperCase().replace(/[\s-]+/g,"_")]??s;
async function loadCatalogRelations(ids:WorkIds):Promise<WorkRelation[]>{
  try {
  const r=await aniQuery<{Media:{id:number;idMal:number;relations:{edges:{relationType:string;node:AniAnime&{type:string}}[]}}}>(`query($id:Int,$mal:Int){Media(id:$id,idMal:$mal,type:ANIME){id idMal relations{edges{relationType node{type ${aniFields}}}}}}`,
    ids.anilistId?{id:ids.anilistId}:{mal:ids.malId});
  if(!r.Media?.relations?.edges || (ids.malId&&r.Media.idMal!==ids.malId) || (ids.anilistId&&r.Media.id!==ids.anilistId)) throw new Error("Relaciones no disponibles");
  return r.Media.relations.edges.filter(e=>e.node.type==="ANIME"&&!e.node.isAdult&&allowedFormat(e.node.format)).map(e=>({relation:e.relationType,work:aniWork(e.node)}));
  } catch(e) {
    if(!ids.malId)throw e;
      const official=await officialAnime(ids.malId);
      if(official?.related.length)return official.related.filter(n=>positiveId(n.id)&&n.id!==ids.malId&&allowedFormat(n.mediaType?.toUpperCase())).map(n=>({relation:n.relation,
        work:{malId:n.id,anilistId:null,title:n.title,cover:null,format:n.mediaType?formatMal(n.mediaType==="tv"?"TV":n.mediaType):null,episodes:null,startDate:null,status:"",source:"MyAnimeList" as const}}));
      const r=await publicJson<{data:{relation:string;entry:{mal_id:number;type:string;name:string}[]}[]}>(TENRAI+"/anime/"+ids.malId+"/relations");
      if(!Array.isArray(r.data))throw new Error("Relaciones incompletas");
      return r.data.flatMap(e=>e.entry.filter(n=>n.type==="anime"&&positiveId(n.mal_id)&&n.mal_id!==ids.malId).map(n=>({relation:e.relation,
        work:{malId:n.mal_id,anilistId:null,title:n.name,cover:null,format:null,episodes:null,startDate:null,status:"",source:"MyAnimeList" as const}})));

  }
}
export function catalogRelations(ids:WorkIds):Promise<WorkRelation[]>{return onDemand("catalog-relations:"+workKey(ids),()=>day,()=>loadCatalogRelations(ids));}
export function remaining(at:number,now=Date.now()) {
  const s=Math.max(0,Math.floor((at*1000-now)/1000));
  const d=Math.floor(s/86400), h=Math.floor(s/3600)%24, m=Math.floor(s/60)%60;
  return s===0?"Hora de emisión alcanzada":(d?d+"d ":"")+[h,m,s%60].map(n=>String(n).padStart(2,"0")).join(":");
}

const fruitsSpanish:Record<number,string>={
  120:"Tohru Honda, una estudiante que ha quedado huérfana, termina viviendo con miembros de la familia Sōma. Allí descubre que esconden una antigua maldición relacionada con los animales del zodiaco chino.",
  38680:"Tras perder a su madre, Tohru Honda descubre el secreto de la familia Sōma. Su convivencia con Yuki, Kyo y Shigure cambia la vida de todos mientras conoce a los miembros del zodiaco y las heridas que ocultan.",
  40417:"Tohru profundiza sus vínculos con los Sōma. A medida que comprende el peso de la maldición y las relaciones que mantienen unida a la familia, intenta encontrar una manera de ayudar a quienes quiere.",
  42938:"La historia de Tohru y los Sōma se acerca a su desenlace. Los personajes deben enfrentar las consecuencias de sus vínculos, los secretos familiares y la posibilidad de liberarse de una maldición que ha condicionado sus vidas.",
  49310:"Una mirada a la historia de Kyoko y Katsuya Honda, los padres de Tohru, que amplía el pasado de la familia Honda y complementa el relato principal."
};
export function editorialSynopsis(id:number|null|undefined){return id?fruitsSpanish[id]:undefined;}


