// Copia de src/lib/profile.ts: edita ese archivo y vuelve a copiarlo aquí.
import { readDisk, writeDisk } from "./profile-cache";
import type { Series } from "./types";
import { names } from "./names";
import { aniQuery, TENRAI, publicJson, positiveId } from "./public-api";
import { crossIds, formatMal, statusMal, type MalAnime } from "./catalog";
import { malShape, officialAnime } from "./mal-source";

type Person = { id: number; name: { full: string; native?: string; alternative?: string[] }; image?: { medium?: string; large?: string }; siteUrl?: string; description?: string };
type Staff = { role: string; node: Person };
type Pair = { node: Person; voiceActors: Person[]; role: string };
type Link = { site: string; url: string };
export type Media = {
  id: number; idMal?: number; provider?: string; imageQualityChecked?: boolean; title: { native?: string; romaji?: string; english?: string };
  synonyms?: string[]; description?: string; hashtag?: string; countryOfOrigin?: string;
  format?: string; duration?: number; episodes?: number; source?: string; status?: string;
  seasonYear?: number; genres?: string[]; averageScore?: number; popularity?: number;
  studios?: { nodes: { name: string }[] }; externalLinks?: Link[];
  staff?: { edges: Staff[]; pageInfo: { hasNextPage: boolean } };
  characters?: { edges: Pair[]; pageInfo: { hasNextPage: boolean } };
};

const person = "id name{full native alternative} image{large medium} siteUrl";
const core = "id idMal title{native romaji english} synonyms description(asHtml:false) hashtag countryOfOrigin format duration episodes source status seasonYear genres averageScore popularity studios(isMain:true){nodes{name}} externalLinks{site url}";
type Section = "all" | "info" | "cast" | "staff";
const castFields = `characters(page:$cast,perPage:12,sort:[ROLE,ID]){pageInfo{hasNextPage} edges{role node{${person}} voiceActors(language:JAPANESE){${person}}}}`;
const staffFields = `staff(page:$crew,perPage:25,sort:[RELEVANCE]){pageInfo{hasNextPage} edges{role node{${person}}}}`;
export const request = publicJson;
const gql = aniQuery;
const norm = (s: string) => s.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
type Cached<T> = { at:number; value:T };
const memory = new Map<string,Cached<unknown>>();
const inflight = new Map<string,Promise<unknown>>();
const DAY = 86400000;

async function cached<T>(key:string, valid:(v:T, age:number)=>boolean, fetcher:()=>Promise<T>, onOld?:(value:T)=>void):Promise<T> {
  const hit = (memory.get(key) as Cached<T>|undefined) ?? await readDisk<Cached<T>>(key);
  if (hit) {
    memory.set(key,hit);
    if (valid(hit.value,Date.now()-hit.at)) return hit.value;
    onOld?.(hit.value);
  }
  let job = inflight.get(key) as Promise<T>|undefined;
  if (!job) {
    job = fetcher().then(value=>{
      const entry = {at:Date.now(), value};
      memory.set(key,entry);
      writeDisk(key,entry);
      return value;
    }).finally(()=>inflight.delete(key));
    inflight.set(key,job);
  }
  try { return await job; }
  catch (error) {
    if (hit) return hit.value;
    throw error;
  }
}

function profileKey(s:Pick<Series,"title"|"anilistId"|"malId">,cast:number,crew:number,section:Section) {
  return ["profile4",s.anilistId || s.malId ? "" : s.title,s.anilistId,s.malId,section,section==="staff"?0:cast,section==="cast"?0:crew].join("|");
}

/** Lee solo páginas de reparto que ya están en caché; nunca consulta la red. */
export async function inspectCachedCharacterPortraitPage(s:Pick<Series,"title"|"anilistId"|"malId">,page=1) {
  const key=profileKey(s,page,1,"cast");
  const hit=(memory.get(key) as Cached<Media>|undefined) ?? await readDisk<Cached<Media>>(key);
  const edges=hit?.value.characters?.edges??[];
  return {
    cached:!!hit,
    qualityChecked:!!hit?.value.imageQualityChecked,
    hasNextPage:!!hit?.value.characters?.pageInfo.hasNextPage,
    characters:edges.length,
    imageUrls:edges.map(edge=>edge.node.image?.large??edge.node.image?.medium??"").filter((url):url is string=>typeof url==="string"&&url.startsWith("https://")),
  };
}

export function profile(s:Series,cast=1,crew=1,onOld?:(v:Media)=>void,section:Section="all") {
  const key = profileKey(s,cast,crew,section);
  return cached<Media>(key,(v,age)=>{
    if(section==="cast"&&s.anilistId&&!v.imageQualityChecked)return false;
    const complete=section==="cast"?!!v.characters?.edges.length:section==="staff"?!!v.staff?.edges.length:!!v.title?.romaji;
    return age<(v.status==="FINISHED"&&complete?7*DAY:6*3600000);
  },async()=>({...await fetchProfile(s,cast,crew,section),imageQualityChecked:true}),onOld);
}

type MalPerson={mal_id:number;name:string;url?:string;images?:{jpg?:{image_url?:string;large_image_url?:string}}};
const malPerson = (p:MalPerson):Person => ({id:p.mal_id,name:{full:p.name},image:{medium:p.images?.jpg?.image_url,large:p.images?.jpg?.large_image_url},siteUrl:p.url});
function asMedia(m:MalAnime):Media {
  return {id:0,idMal:m.mal_id,provider:"MyAnimeList · Tenrai",title:{romaji:m.title,english:m.title_english??undefined,native:m.title_japanese??undefined},
    synonyms:m.title_synonyms,description:m.synopsis??undefined,format:formatMal(m.type)??undefined,
    duration:Number(m.duration?.match(/\d+/)?.[0])||undefined,episodes:m.episodes??undefined,source:m.source,status:statusMal(m.status),
    seasonYear:m.year??undefined,genres:m.genres?.map(x=>x.name),averageScore:m.score?m.score*10:undefined,popularity:m.members??undefined,
    studios:{nodes:m.studios??[]},externalLinks:(m.external??[]).map(x=>({site:x.name,url:x.url}))};
}
async function malProfile(id:number,s:Series,cast:number,crew:number,section:Section):Promise<Media> {
  const minimal:Media={id:s.anilistId??0,idMal:id,provider:"MyAnimeList · Tenrai",title:{romaji:s.title},status:s.kind==="finalizado"?"FINISHED":undefined};
  const loadInfo=async()=>{
    const official=await officialAnime(id);
    if(official)return {...asMedia(malShape(official)),provider:"MyAnimeList · API oficial"};
    const r=await request<{data:MalAnime}>(TENRAI+"/anime/"+id+"/full").catch(()=>request<{data:MalAnime}>(TENRAI+"/anime/"+id));
    if(r.data?.mal_id!==id)throw new Error("Ficha MAL incorrecta");
    return asMedia(r.data);
  };
  const loadCast=async()=>{
    const r=await request<{data:{character:MalPerson;role:string;voice_actors:{person:MalPerson;language:string}[]}[]}>(TENRAI+"/anime/"+id+"/characters");
    if(!Array.isArray(r.data))throw new Error("Reparto MAL incompleto");
    return {edges:r.data.slice((cast-1)*12,cast*12).map(x=>({role:x.role.toUpperCase(),node:malPerson(x.character),
      voiceActors:(x.voice_actors??[]).filter(v=>v.language.toLowerCase()==="japanese").map(v=>malPerson(v.person))})),
      pageInfo:{hasNextPage:r.data.length>cast*12}};
  };
  const loadCrew=async()=>{
    const r=await request<{data:{person:MalPerson;positions:string[]}[]}>(TENRAI+"/anime/"+id+"/staff");
    if(!Array.isArray(r.data))throw new Error("Producción MAL incompleta");
    const edges=r.data.flatMap(x=>(x.positions??[]).map(role=>({role,node:malPerson(x.person)})));
    return {edges:edges.slice((crew-1)*25,crew*25),pageInfo:{hasNextPage:edges.length>crew*25}};
  };
  if(section==="cast")return {...minimal,characters:await loadCast()};
  if(section==="staff")return {...minimal,staff:await loadCrew()};
  if(section==="info")return loadInfo();
  const [info,c,st]=await Promise.allSettled([loadInfo(),loadCast(),loadCrew()] as const);
  if(info.status==="rejected"&&c.status==="rejected"&&st.status==="rejected")throw new Error("MAL no respondió");
  return {...(info.status==="fulfilled"?info.value:minimal),characters:c.status==="fulfilled"?c.value:undefined,staff:st.status==="fulfilled"?st.value:undefined};
}
async function aniProfile(s:Series,cast:number,crew:number,section:Section):Promise<Media>{
  let id = s.anilistId;
  if (!id && !s.malId) {
    const d = await gql<{Page:{media:Media[]}}>(`query($q:String!){Page(perPage:8){media(search:$q,type:ANIME,isAdult:false){id title{native romaji english} synonyms}}}`, {q:s.title});
    const possible = (d.Page?.media??[]).filter(m => [...Object.values(m.title), ...(m.synonyms ?? [])].some(t => t && norm(t) === norm(s.title)));
    if (possible.length !== 1) throw new Error("No hay coincidencia única para esta temporada.");
    id = possible[0].id;
  }
  const useCast=section==="all"||section==="cast",useCrew=section==="all"||section==="staff";
  const q=`query($id:Int,$mal:Int${useCast?",$cast:Int!":""}${useCrew?",$crew:Int!":""}){Media(id:$id,idMal:$mal,type:ANIME){${section==="cast"||section==="staff"?"id idMal title{romaji} status":core} ${useCast?castFields:""} ${useCrew?staffFields:""}}}`;
  const data = await gql<{Media:Media|null}>(q,{...(id?{id}:{mal:s.malId}),...(useCast?{cast}:{}),...(useCrew?{crew}:{})});
  if (!data.Media || (s.malId&&data.Media.idMal!==s.malId) || (id&&data.Media.id!==id)) throw new Error("No coincide la ficha AniList.");
  if(section==="cast"&&!data.Media.characters||section==="staff"&&!data.Media.staff)throw new Error("Sección no disponible en AniList");
  return {...data.Media,provider:"AniList"};
}
async function kitsuProfile(s:Series):Promise<Media>{
  const ids=await crossIds(s);
  if(!positiveId(ids.kitsu))throw new Error("Sin identificador Kitsu");
  const r=await request<{data:{id:string;attributes:{canonicalTitle?:string;titles?:Record<string,string>;synopsis?:string;description?:string;episodeCount?:number;episodeLength?:number;startDate?:string;subtype?:string;status?:string}}}>("https://kitsu.app/api/edge/anime/"+ids.kitsu,{headers:{Accept:"application/vnd.api+json"}});
  if(Number(r.data?.id)!==ids.kitsu)throw new Error("Kitsu no coincide");
  const a=r.data.attributes;
  return {id:ids.anilist??s.anilistId??0,idMal:ids.myanimelist??s.malId??undefined,provider:"Kitsu",title:{romaji:a.titles?.en_jp??a.canonicalTitle??s.title,english:a.titles?.en,native:a.titles?.ja_jp},
    description:a.synopsis??a.description,episodes:a.episodeCount,duration:a.episodeLength,format:formatMal(a.subtype)??undefined,
    status:a.status==="finished"?"FINISHED":a.status==="current"?"RELEASING":undefined,seasonYear:Number(a.startDate?.slice(0,4))||undefined};
}
const available = (value:unknown):boolean => {
  if(value===null||value===undefined)return false;
  if(typeof value==="string")return !!value.trim();
  if(Array.isArray(value))return value.length>0;
  if(typeof value==="object"){
    const object=value as Record<string,unknown>;
    if(Array.isArray(object.nodes))return object.nodes.length>0;
    if(Array.isArray(object.edges))return object.edges.length>0;
    return Object.values(object).some(available);
  }
  return true;
};
export function mergeMedia(primary:Media, fallbacks:Media[]):Media {
  const merged={...primary};
  const fields=["description","hashtag","countryOfOrigin","format","duration","episodes","source","status","seasonYear","genres","averageScore","popularity","studios","externalLinks","synonyms","characters","staff"] as const;
  for(const field of fields)if(!available(merged[field])) {
    const backup=fallbacks.find(candidate=>available(candidate[field]));
    if(backup)Object.assign(merged,{[field]:backup[field]});
  }
  merged.title={
    native:available(primary.title?.native)?primary.title.native:fallbacks.find(x=>available(x.title?.native))?.title.native,
    romaji:available(primary.title?.romaji)?primary.title.romaji:fallbacks.find(x=>available(x.title?.romaji))?.title.romaji,
    english:available(primary.title?.english)?primary.title.english:fallbacks.find(x=>available(x.title?.english))?.title.english,
  };
  if(!primary.idMal)merged.idMal=fallbacks.find(candidate=>positiveId(candidate.idMal))?.idMal??primary.idMal;
  merged.provider=[primary,...fallbacks].map(x=>x.provider).filter((value,index,all)=>!!value&&all.indexOf(value)===index).join(" + ");
  return merged;
}
async function fetchProfile(s:Series,cast:number,crew:number,section:Section):Promise<Media> {
  if(section==="info"||section==="all"){
    let ani:Media|undefined;
    try{ani=await aniProfile(s,cast,crew,section);}catch{/* independent field fallbacks */}
    const fields=["description","hashtag","countryOfOrigin","format","duration","episodes","source","status","seasonYear","genres","averageScore","popularity","studios","externalLinks","synonyms"] as const;
    const missing=(candidate:Media|undefined,keys:readonly (typeof fields)[number][])=>!candidate||keys.some(key=>!available(candidate[key]));
    const kitsuFields=["description","format","duration","episodes","status","seasonYear"] as const;
    const needsMal=missing(ani,fields)||(section==="all"&&(!available(ani?.characters?.edges)||!available(ani?.staff?.edges)));
    const needsKitsu=missing(ani,kitsuFields);
    const tasks:Promise<{name:string;value:Media}>[]=[];
    if(needsMal)tasks.push((async()=>{
      let id=s.malId;
      if(!id&&s.anilistId){const ids=await crossIds(s);if(positiveId(ids.myanimelist))id=ids.myanimelist;}
      if(!positiveId(id))throw new Error("Sin ID MAL exacto");
      return {name:"MyAnimeList · API oficial/Tenrai",value:await malProfile(id,s,cast,crew,section)};
    })());
    if(needsKitsu)tasks.push(kitsuProfile(s).then(value=>({name:"Kitsu",value})));
    const settled=await Promise.allSettled(tasks);
    const candidates=settled.flatMap(result=>result.status==="fulfilled"?[result.value]:[]);
    const mal=candidates.find(item=>item.name==="MyAnimeList · API oficial/Tenrai")?.value;
    const kitsu=candidates.find(item=>item.name==="Kitsu")?.value;
    if(!ani&&!mal&&!kitsu)throw new Error("No se pudo consultar esta sección. Reintenta; las otras secciones siguen disponibles.");
    const ordered=[ani,mal,kitsu].filter((item):item is Media=>!!item);
    const primary=ani??mal??kitsu!;
    return mergeMedia(primary,ordered.filter(item=>item!==primary));
  }
  try{return await aniProfile(s,cast,crew,section);}catch{/* MAL/Tenrai fallback */}
  if(s.malId)try{return await malProfile(s.malId,s,cast,crew,section);}catch{/* fall through */}
  if(!s.malId&&s.anilistId)try{const ids=await crossIds(s);if(positiveId(ids.myanimelist))return await malProfile(ids.myanimelist,s,cast,crew,section);}catch{/* fall through */}
  throw new Error("No se pudo consultar esta sección. Reintenta; las otras secciones siguen disponibles.");
}
export function social(person: Person) {
  if (person.name.native?.replace(/\s/g,"") === "石見舞菜香") return ["https://x.com/_manaka_430"];
  const matches = person.description?.match(/https?:\/\/(?:www\.)?(?:twitter\.com|x\.com|instagram\.com)\/[a-z0-9_.]+/gi) ?? [];
  return [...new Set(matches.filter(url => !/\/(?:share|i|intent|p|reel|status|explore|home)$/i.test(url)))].slice(0,2);
}
export function networks(media?: Media, fruit = false) {
  if (fruit) return [{site:"Web oficial",url:"https://fruba.jp/"},{site:"X",url:"https://x.com/fruba_PR"}];
  return (media?.externalLinks ?? []).filter(l => /^https?:\/\//i.test(l.url) &&
    /^(?:Official Site|Twitter|X|Instagram|YouTube|TikTok|Facebook|Weibo|Official Website)$/i.test(l.site));
}
export function episodeStaff(staff: Staff[], ep: number) {
  return staff.filter(({role}) => {
    const list = role.match(/\b(?:eps?\.?|episodes?)\s*([\d,\s\-–]+)/i)?.[1];
    return list?.split(",").some(part => {
      const [first, last] = part.trim().split(/[-–]/).map(Number);
      return first != null && first > 0 && first <= ep && ep <= (last ?? first);
    });
  });
}

export function details(s: Series, m?: Media) {
  const [es, jp, short, official, url] = names[s.id] ?? [];
  const alias = m?.synonyms?.filter(t => t.length > 1 && t.length <= 14 && t.length < s.title.length / 2 && !t.includes("Season")).sort((a,b)=>a.length-b.length)[0];
  return [
    ["Título original", m?.title.native || jp],
    ["Rōmaji · de la fuente, no generado", m?.title.romaji],
    ["En inglés · oficial", m?.title.english],
    ["Español · distribuidora", official || "Sin confirmar", url],
    ["Español · traducción libre", es],
    ["Nombre corto / alias", short || alias],
    ["Otros nombres", m?.synonyms?.filter(t=>t !== (short || alias)).slice(0,4).join(" · ")],
    ["Formato", [m?.format, m?.seasonYear, m?.countryOfOrigin, m?.duration && m.duration + " min", m?.episodes && m.episodes + " episodios"].filter(Boolean).join(" · ")],
    ["Obra original", m?.source?.replace(/_/g," ")],
    ["Estudios", m?.studios?.nodes.map(x=>x.name).join(" · ")],
    ["Géneros", m?.genres?.join(" · ")],
    ["Hashtag", m?.hashtag],
  ].filter(row=>row[1]) as [string,string,string?][];
}

export type Episode = { mal_id:number; title:string; title_english?:string; title_romanji?:string; title_japanese?:string; title_native?:string; title_spanish?:string; aired:string; score?:number; filler?:boolean; recap?:boolean; synopsis?:string; duration?:number; images?:{jpg?:{image_url?:string|null}}; taizenChecked?:boolean };
const base = "https://api.tenrai.org/v1/anime/";
type Page = { items:Episode[]; page:number; last:number };
type TaizenEpisode = { number:number; title?:{english?:string|null;romaji?:string|null;native?:string|null}|null; overview?:string|null; image?:string|null };
async function taizenEpisodePage(mal:number,page:number):Promise<TaizenEpisode[]> {
  return cached<TaizenEpisode[]>("taizen-episode-page:"+mal+":"+page,(_,age)=>age<6*3600000,async()=>{
    const query=`query($mal:Int!,$page:Int!){Media(idMal:$mal,type:ANIME){idMal episodeList(page:$page,perPage:100){number title{english romaji native} overview image}}}`;
    const result=await request<{data?:{Media?:{idMal?:number;episodeList?:TaizenEpisode[]}|null};errors?:{message:string}[]}>("https://taizen.moe/api/graphql",{
      method:"POST",headers:{"Content-Type":"application/json",Accept:"application/json"},
      body:JSON.stringify({query,variables:{mal,page}}),
    },12000);
    const media=result.data?.Media;
    if(media?.idMal!==mal)throw new Error("Taizen: identificador de anime no coincide");
    return media.episodeList??[];
  });
}
function mergeTaizenEpisode(item:Episode,extra?:TaizenEpisode,checked=false):Episode {
  if(!extra)return {...item,taizenChecked:checked};
  const image=extra.image?.startsWith("https://")?extra.image:null;
  return {...item,title_english:extra.title?.english?.trim()||undefined,title_native:extra.title?.native?.trim()||undefined,
    synopsis:item.synopsis?.trim()||extra.overview?.trim()||undefined,taizenChecked:checked,
    images:item.images?.jpg?.image_url?item.images:image?{jpg:{image_url:image}}:item.images};
}
async function enrichFromTaizen(mal:number,items:Episode[]):Promise<Episode[]> {
  const pages=[...new Set(items.map(item=>Math.floor((item.mal_id-1)/100)+1))];
  if(!pages.length)return items;
  const results=await Promise.allSettled(pages.map(page=>taizenEpisodePage(mal,page)));
  const byNumber=new Map<number,TaizenEpisode>();
  for(const result of results)if(result.status==="fulfilled")for(const item of result.value)byNumber.set(item.number,item);
  const checked=results.some(result=>result.status==="fulfilled");
  return items.map(item=>mergeTaizenEpisode(item,byNumber.get(item.mal_id),checked));
}
export function episodes(id:number, page=1, done=false, onOld?:(v:Page)=>void) {
  return cached<Page>("aired4:"+id+":"+page,
    (p,age)=>p.items.every(e=>e.taizenChecked) && ((done && p.items.length>0 && p.items.every(e=>!!e.title) && age<7*DAY) || age<6*3600000),
    async()=>{
      const res = await request<{data:Episode[]; pagination:{last_visible_page:number}}>(base+id+"/episodes?page="+page);
      const items=res.data.filter(e=>e.aired ? Date.parse(e.aired)<=Date.now() : done).reverse();
      return { items:await enrichFromTaizen(id,items),page,last:res.pagination.last_visible_page||1 };
    },onOld);
}
export function episodeDetail(id:number,ep:number) {
  return cached<Episode>("ep2:"+id+":"+ep,(e,age)=>!!e.taizenChecked&&age<(e.synopsis?7*DAY:DAY),async()=>{
    const [response,taizen]=await Promise.allSettled([
      request<{data:Episode}>(base+id+"/episodes/"+ep),
      taizenEpisodePage(id,Math.floor((ep-1)/100)+1),
    ]);
    if(response.status==="rejected")throw response.reason;
    const raw=response.value.data;
    const extra=taizen.status==="fulfilled"?taizen.value.find(item=>item.number===ep):undefined;
    return mergeTaizenEpisode(raw,extra,taizen.status==="fulfilled");
  });
}

export interface Relation {
  relationType:string;
  node: { id:number; idMal?:number; type:string; format?:string; title:{english?:string;romaji?:string};
    coverImage?:{large?:string}; episodes?:number; status:string; isAdult:boolean;
    startDate?:{year?:number;month?:number;day?:number} };
}
export function relatedWorks(id:number) {
  return cached<Relation[]>("links:"+id,(_,age)=>age<DAY,async()=>{
    const data = await gql<{Media:{relations:{edges:Relation[]}}}>(`query($id:Int!){
      Media(id:$id,type:ANIME){relations{edges{relationType node{
        id idMal type format title{english romaji} coverImage{large} episodes status isAdult startDate{year month day}
      }}}}
    }`,{id});
    return data.Media.relations.edges.filter(x=>x.node?.type==="ANIME" && !x.node.isAdult && x.node.status!=="CANCELLED" && x.node.format!=="MUSIC");
  });
}


