// Copia de src/lib/profile.ts: edita ese archivo y vuelve a copiarlo aquí.
import { readDisk, writeDisk } from "./profile-cache";
import type { Series } from "./types";
import { names } from "./names";

type Person = { id: number; name: { full: string; native?: string }; image?: { medium?: string }; siteUrl?: string; description?: string };
type Staff = { role: string; node: Person };
type Pair = { node: Person; voiceActors: Person[]; role: string };
type Link = { site: string; url: string };
type Media = {
  id: number; idMal?: number; title: { native?: string; romaji?: string; english?: string };
  synonyms?: string[]; description?: string; hashtag?: string; countryOfOrigin?: string;
  format?: string; duration?: number; episodes?: number; source?: string; status?: string;
  seasonYear?: number; genres?: string[]; averageScore?: number; popularity?: number;
  studios?: { nodes: { name: string }[] }; externalLinks?: Link[];
  staff?: { edges: Staff[]; pageInfo: { hasNextPage: boolean } };
  characters?: { edges: Pair[]; pageInfo: { hasNextPage: boolean } };
};

const person = "id name{full native} image{medium} siteUrl description(asHtml:false)";
const query = `query Profile($id:Int,$mal:Int,$cast:Int!,$crew:Int!){
  Media(id:$id,idMal:$mal,type:ANIME){
    id idMal title{native romaji english} synonyms description(asHtml:false) hashtag countryOfOrigin
    format duration episodes source status seasonYear genres averageScore popularity studios(isMain:true){nodes{name}}
    externalLinks{site url}
    characters(page:$cast,perPage:12,sort:[ROLE,ID]){pageInfo{hasNextPage} edges{
      role node{id name{full native} image{medium} siteUrl}
      voiceActors(language:JAPANESE){${person}}
    }}
    staff(page:$crew,perPage:25,sort:[RELEVANCE]){pageInfo{hasNextPage} edges{role node{${person}}}
  }
}`;

export async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 18000);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    if (!response.ok) throw new Error(response.status === 429 ? "Límite de consultas. Intenta en un minuto." : "Respuesta " + response.status);
    return await response.json() as T;
  } finally { clearTimeout(timeout); }
}

async function gql<T>(q: string, variables: Record<string, unknown>) {
  const r = await request<{data?: T; errors?: { message: string }[]}>("https://graphql.anilist.co", {
    method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ query: q, variables }),
  });
  if (!r.data) throw new Error(r.errors?.[0]?.message || "Sin respuesta de AniList.");
  return r.data;
}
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

export function profile(s:Series,cast=1,crew=1,onOld?:(v:Media)=>void) {
  const key = ["profile2",s.anilistId || s.malId ? "" : s.title,s.anilistId,s.malId,cast,crew].join("|");
  return cached<Media>(key,(v,age)=>v.status==="FINISHED" && !!v.staff?.edges.length && !!v.characters?.edges.length || age<6*3600000,
    ()=>fetchProfile(s,cast,crew),onOld);
}

async function fetchProfile(s:Series,cast:number,crew:number):Promise<Media> {
  let id = s.anilistId;
  if (!id && !s.malId) {
    const title = s.title;
    const d = await gql<{Page:{media:Media[]}}>(`query($q:String!){ Page(perPage:8){ media(search:$q,type:ANIME,isAdult:false){id title{native romaji english} synonyms seasonYear} } }`, {q:title});
    const possible = d.Page.media.filter(m => [...Object.values(m.title), ...(m.synonyms ?? [])].some(t => t && norm(t) === norm(title)));
    if (possible.length !== 1 || !possible[0]) throw new Error("No hay una coincidencia única. Actualiza el calendario para vincular la temporada.");
    id = possible[0].id;
  }
  const data = await gql<{Media:Media}>(query, { ...(id ? {id} : {mal:s.malId}), cast, crew });
  if (!data.Media) throw new Error("Serie no encontrada en AniList.");
  if (!data.Media.characters || !data.Media.staff) throw new Error("AniList devolvió una ficha incompleta. Intenta otra vez.");
  return data.Media;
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
    ["Rōmaji", m?.title.romaji],
    ["En inglés", m?.title.english],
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
type Page = { items:Episode[]; page:number; last:number };
export function episodes(id:number, page=1, done=false, onOld?:(v:Page)=>void) {
  return cached<Page>("aired2:"+id+":"+page,
    (p,age)=> (done && p.items.length>0 && p.items.every(e=>!!e.title)) || age<6*3600000,
    async()=>{
      const res = await request<{data:Episode[]; pagination:{last_visible_page:number}}>(base+id+"/episodes?page="+page);
      return { items:res.data.filter(e=>e.aired && Date.parse(e.aired)<=Date.now()).reverse(),page,last:res.pagination.last_visible_page||1 };
    },onOld);
}
export function episodeDetail(id:number,ep:number) {
  return cached<Episode>("ep2:"+id+":"+ep,(e,age)=>!!e.synopsis || age<DAY,async()=>{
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
