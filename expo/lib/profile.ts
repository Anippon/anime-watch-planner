// Copia de src/lib/profile.ts: edita ese archivo y vuelve a copiarlo aquí.
import { readDisk, writeDisk } from "./profile-cache";
import type { Series } from "./types";
import { names } from "./names";
import { castFresh, sameWork,scopeKey,type WorkScope } from "./cast-scope";
import { scheduledEpisodes,type AiringNode } from "./episode-schedule";
import { aniQuery, JIKAN, publicJson, positiveId } from "./public-api";
import { crossIds, formatMal, statusMal, type MalAnime } from "./catalog";
import { malShape, officialAnime } from "./mal-source";

type Person = { id: number; name: { full: string; native?: string }; image?: { medium?: string; large?: string }; siteUrl?: string; description?: string };
type Staff = { role: string; node: Person };
type Pair = { node: Person; voiceActors: Person[]; role: string };
type Link = { site: string; url: string };
type Media = {
  id: number; idMal?: number; provider?: string; castAiredThrough?: number | undefined; castCheckedAt?: number | undefined; castStale?: boolean | undefined; imageQualityChecked?: boolean; title: { native?: string; romaji?: string; english?: string };
  synonyms?: string[]; description?: string; hashtag?: string; countryOfOrigin?: string;
  format?: string; duration?: number; episodes?: number; source?: string; status?: string;
  seasonYear?: number; genres?: string[]; averageScore?: number; popularity?: number;
  studios?: { nodes: { name: string }[] }; externalLinks?: Link[];
  staff?: { edges: Staff[]; pageInfo: { hasNextPage: boolean } };
  characters?: { edges: Pair[]; pageInfo: { hasNextPage: boolean } };
};

const person = "id name{full native} image{large medium} siteUrl";
const core = "id idMal title{native romaji english} synonyms description(asHtml:false) hashtag countryOfOrigin format duration episodes source status seasonYear genres averageScore popularity studios(isMain:true){nodes{name}} externalLinks{site url}";
type Section = "all" | "info" | "cast" | "staff";
const castFields = `characters(page:$cast,perPage:12,sort:[ROLE,ID]){pageInfo{hasNextPage} edges{role node{${person}} voiceActors(language:JAPANESE){${person}}}}`;
const staffFields = `staff(page:$crew,perPage:25,sort:[RELEVANCE]){pageInfo{hasNextPage} edges{role node{${person}}}}`;
export const request = publicJson;
const gql = aniQuery;
class WorkMismatch extends Error {}
const norm = (s: string) => s.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
type Cached<T> = { at:number; value:T };
const memory = new Map<string,Cached<unknown>>();
const inflight = new Map<string,Promise<unknown>>();
const DAY = 86400000;

async function cached<T>(key:string, valid:(v:T, age:number)=>boolean, fetcher:()=>Promise<T>, onOld?:(value:T)=>void, accept:(value:T)=>boolean=()=>true,onFailure?:(hit:T)=>T):Promise<T> {
  const candidate = (memory.get(key) as Cached<T>|undefined) ?? await readDisk<Cached<T>>(key);
  const hit = candidate && accept(candidate.value) ? candidate : undefined;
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
    if(error instanceof WorkMismatch)throw error;
    if (hit) return onFailure?onFailure(hit.value):hit.value;
    throw error;
  }
}

export function profile(s:Series,cast=1,crew=1,onOld?:(v:Media)=>void,section:Section="all",options:{released?:number;force?:boolean}={}) {
  const key = ["profile3",s.anilistId || s.malId ? "" : s.title,s.anilistId,s.malId,section,section==="staff"?0:cast,section==="cast"?0:crew].join("|");
  const released=options.released??0;
  const identified=!!(s.anilistId||s.malId);
  if(section==="cast"&&!identified)return Promise.reject(new Error("Vincula esta temporada antes de consultar su reparto."));
  const matches=(v:Media)=>!identified||sameWork(s,{anilistId:v.id||null,malId:v.idMal});
  return cached<Media>(key,(v,age)=>{
    if(options.force)return false;
    if(section==="cast")return castFresh({status:v.status??(s.kind==="finalizado"?"FINISHED":null),castAiredThrough:v.castAiredThrough,hasCast:!!v.characters?.edges.length},age,released);
    const complete=section==="staff"?!!v.staff?.edges.length:!!v.title?.romaji;
    return age<(v.status==="FINISHED"&&complete?7*DAY:6*3600000);
  },async()=>{
    const m=await fetchProfile(s,cast,crew,section);
    if(!matches(m))throw new Error("Los identificadores de esta temporada no coinciden.");
    if(section!=="cast")return m;
    if(!m.characters?.edges.length)throw new Error("La fuente aún no publica el reparto de esta temporada.");
    return {...m,castAiredThrough:released,castCheckedAt:Date.now(),castStale:false};
  },onOld,matches,section==="cast"?old=>({...old,castStale:true}):undefined);
}

type MalPerson={mal_id:number;name:string;url?:string;images?:{jpg?:{image_url?:string;large_image_url?:string}}};
const malPerson = (p:MalPerson):Person => ({id:p.mal_id,name:{full:p.name},image:{medium:p.images?.jpg?.image_url,large:p.images?.jpg?.large_image_url},siteUrl:p.url});
function asMedia(m:MalAnime):Media {
  return {id:0,idMal:m.mal_id,provider:"MyAnimeList · Jikan",title:{romaji:m.title,english:m.title_english??undefined,native:m.title_japanese??undefined},
    synonyms:m.title_synonyms,description:m.synopsis??undefined,format:formatMal(m.type)??undefined,
    duration:Number(m.duration?.match(/\d+/)?.[0])||undefined,episodes:m.episodes??undefined,source:m.source,status:statusMal(m.status),
    seasonYear:m.year??undefined,genres:m.genres?.map(x=>x.name),averageScore:m.score?m.score*10:undefined,popularity:m.members??undefined,
    studios:{nodes:m.studios??[]},externalLinks:(m.external??[]).map(x=>({site:x.name,url:x.url}))};
}
async function malProfile(id:number,s:Series,cast:number,crew:number,section:Section):Promise<Media> {
  const minimal:Media={id:s.anilistId??0,idMal:id,provider:"MyAnimeList · Jikan",title:{romaji:s.title},status:s.kind==="finalizado"?"FINISHED":undefined};
  const loadInfo=async()=>{
    const official=await officialAnime(id);
    if(official)return {...asMedia(malShape(official)),provider:"MyAnimeList · API oficial"};
    const r=await request<{data:MalAnime}>(JIKAN+"/anime/"+id+"/full").catch(()=>request<{data:MalAnime}>(JIKAN+"/anime/"+id));
    if(r.data?.mal_id!==id)throw new Error("Ficha MAL incorrecta");
    return asMedia(r.data);
  };
  const loadCast=async()=>{
    const r=await request<{data:{character:MalPerson;role:string;voice_actors:{person:MalPerson;language:string}[]}[]}>(JIKAN+"/anime/"+id+"/characters");
    if(!Array.isArray(r.data))throw new Error("Reparto MAL incompleto");
    return {edges:r.data.slice((cast-1)*12,cast*12).map(x=>({role:x.role.toUpperCase(),node:malPerson(x.character),
      voiceActors:(x.voice_actors??[]).filter(v=>v.language.toLowerCase()==="japanese").map(v=>malPerson(v.person))})),
      pageInfo:{hasNextPage:r.data.length>cast*12}};
  };
  const loadCrew=async()=>{
    const r=await request<{data:{person:MalPerson;positions:string[]}[]}>(JIKAN+"/anime/"+id+"/staff");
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
  if (!data.Media) throw new Error("Ficha no disponible en AniList.");
  if ((s.malId&&data.Media.idMal!==s.malId) || (id&&data.Media.id!==id)) throw new WorkMismatch("No coincide la ficha AniList.");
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
async function fetchProfile(s:Series,cast:number,crew:number,section:Section):Promise<Media> {
  // Metadata: AniList first, Kitsu as independent info fallback, Jikan only when needed.
  try{return await aniProfile(s,cast,crew,section);}catch(e){if(e instanceof WorkMismatch)throw e;}
  if(section==="info"||section==="all")try{return await kitsuProfile(s);}catch{/* fall through */}
  if(s.malId)try{return await malProfile(s.malId,s,cast,crew,section);}catch{/* fall through */}
  if(!s.malId && s.anilistId){
    try{const x=await crossIds(s);if(positiveId(x.myanimelist))return await malProfile(x.myanimelist,s,cast,crew,section);}catch{/* fall through */}
  }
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

export type Episode = { mal_id:number; title:string; title_japanese?:string; aired:string; score?:number; filler?:boolean; recap?:boolean; synopsis?:string; duration?:number };
const base = "https://api.jikan.moe/v4/anime/";
type Page = { items:Episode[]; page:number; last:number; source?:"Jikan"|"AniList"; partial?:boolean };
export function episodes(id:number, page=1, done=false, onOld?:(v:Page)=>void) {
  return cached<Page>("aired2:"+id+":"+page,
    (p,age)=> (done && p.items.length>0 && p.items.every(e=>!!e.title) && age<7*DAY) || age<6*3600000,
    async()=>{
      const res = await request<{data:Episode[]; pagination:{last_visible_page:number}}>(base+id+"/episodes?page="+page);
      return { items:res.data.filter(e=>e.aired ? Date.parse(e.aired)<=Date.now() : done).reverse(),page,last:res.pagination.last_visible_page||1,source:"Jikan" };
    },onOld);
}
/** Jikan only enriches an exact MAL work; an AniList broadcast schedule still works without MAL. */
export async function episodesForWork(work:WorkScope,page=1,done=false,onOld?:(v:Page)=>void,source?:"AniList"|"Jikan"):Promise<Page>{
  let prior:Page|undefined;
  if(work.malId&&source!=="AniList"){
    try{
      prior=await episodes(work.malId,page,done,onOld);
      if(prior.items.length)return prior;
    }catch{/* independent date-only fallback */}
  }
  if(!work.anilistId||source==="Jikan"&&page>1){
    if(prior)return prior;
    throw new Error("Faltan datos de episodios de esta obra.");
  }
  try{
    return await cached<Page>("aired-al:"+scopeKey(work)+":"+page,(p,age)=>age<(p.items.length?6*3600000:15*60000),async()=>{
      const d=await gql<{Media:{id:number;idMal?:number;airingSchedule:{nodes:AiringNode[];pageInfo:{lastPage:number}}}|null}>(
        "query($id:Int!,$p:Int!){Media(id:$id,type:ANIME){id idMal airingSchedule(page:$p,perPage:50,notYetAired:false){nodes{episode airingAt} pageInfo{lastPage}}}}",
        {id:work.anilistId,p:page});
      if(!d.Media||d.Media.id!==work.anilistId)throw new Error("Emisión AniList incorrecta.");
      return {items:scheduledEpisodes(work,{anilistId:d.Media.id,malId:d.Media.idMal,airingSchedule:d.Media.airingSchedule}),page,last:d.Media.airingSchedule.pageInfo.lastPage??1,source:"AniList",partial:true};
    },onOld);
  }catch(e){if(prior)return prior;throw e;}
}
export function episodeDetail(id:number,ep:number) {
  return cached<Episode>("ep2:"+id+":"+ep,(e,age)=>age<(e.synopsis?7*DAY:DAY),async()=>{
    const r = await request<{data:Episode}>(base+id+"/episodes/"+ep);
    return r.data;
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


