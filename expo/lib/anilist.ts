// Copia de src/lib/anilist.ts: edita ese archivo y vuelve a copiarlo aquí.
import type { LiveInfo } from "./types";
import { aniQuery } from "./public-api";

const FIELDS = `id idMal relations{edges{relationType node{id type}}} title{romaji english} synonyms description(asHtml:false) coverImage{large} popularity averageScore status episodes duration format source genres startDate{year month day} season seasonYear siteUrl studios(isMain:true){nodes{name}} all:airingSchedule(perPage:50){nodes{episode airingAt}} up:airingSchedule(notYetAired:true,perPage:25){nodes{episode airingAt}} externalLinks{site url type}`;

interface Node {
  episode: number;
  airingAt: number;
}
interface Raw {
  relations?: {edges?: {relationType:string; node?:{id:number;type:string}}[]};
  synonyms?: string[];
  description?: string | null;
  id: number;
  idMal: number | null;
  title: { romaji: string | null; english: string | null };
  coverImage: { large: string | null } | null;
  popularity: number | null;
  averageScore: number | null;
  status: string | null;
  episodes: number | null;
  duration: number | null;
  format: string | null;
  source: string | null;
  genres: string[] | null;
  startDate: { year: number | null; month: number | null; day: number | null } | null;
  season: string | null;
  seasonYear: number | null;
  siteUrl: string | null;
  studios: { nodes: { name: string }[] } | null;
  all: { nodes: Node[] } | null;
  up: { nodes: Node[] } | null;
  externalLinks: { site: string; url: string | null; type: string | null }[] | null;
}

function toLive(m: Raw): LiveInfo {
  const nodes = [...new Map([...(m.all?.nodes??[]),...(m.up?.nodes??[])].map(n=>[n.episode,n])).values()];
  const sd = m.startDate;
  const p = (n: number) => String(n).padStart(2, "0");
  return {
    anilistId: m.id,
    prequels: (m.relations?.edges ?? []).flatMap(e=>e.relationType==="PREQUEL" && e.node?.type==="ANIME" ? [e.node.id] : []),
    aliases: [m.title.romaji, m.title.english, ...(m.synonyms ?? [])].filter((x): x is string => !!x),
    synopsis: (m.description ?? "").replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "")
      .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, "&").trim(),
    malId: m.idMal,
    title: m.title.english ?? m.title.romaji ?? "Sin título",
    titleRomaji: m.title.romaji,
    titleEnglish: m.title.english,
    cover: m.coverImage?.large ?? null,
    popularity: m.popularity ?? 0,
    score: m.averageScore,
    status: m.status,
    episodes: m.episodes,
    duration: m.duration,
    format: m.format,
    source: m.source,
    genres: m.genres ?? [],
    studio: m.studios?.nodes[0]?.name ?? null,
    startDate: sd?.year && sd.month && sd.day ? `${sd.year}-${p(sd.month)}-${p(sd.day)}` : null,
    season: m.season === "WINTER" || m.season === "SPRING" || m.season === "SUMMER" || m.season === "FALL" ? m.season : null,
    seasonYear: m.seasonYear ?? null,
    schedule: nodes.map((n) => ({ episode: n.episode, at: n.airingAt })).sort((a, b) => a.at - b.at),
    links: (m.externalLinks ?? []).flatMap((l) => (l.type === "STREAMING" && l.url ? [{ site: l.site, url: l.url }] : [])),
    siteUrl: m.siteUrl,
  };
}

const gql = aniQuery;

interface PageOf {
  Page: { media: Raw[]; pageInfo?: { hasNextPage?: boolean } };
}

export async function searchAnime(q: string): Promise<LiveInfo[]> {
  const d = await gql<PageOf>(`query($q:String){Page(perPage:10){media(search:$q,type:ANIME,isAdult:false){${FIELDS}}}}`, { q });
  return (d.Page?.media ?? []).filter(m=>m?.id && m.title).map(toLive);
}

/** Busca varios títulos de una vez; devuelve los resultados en el mismo orden. */
export async function searchMany(titles: string[]): Promise<LiveInfo[][]> {
  const out: LiveInfo[][] = [];
  for (let i = 0; i < titles.length; i += 8) {
    const chunk = titles.slice(i, i + 8);
    const vars: Record<string, unknown> = {};
    chunk.forEach((t, j) => (vars[`s${j}`] = t));
    const query = `query(${chunk.map((_, j) => `$s${j}:String`).join(",")}){${chunk.map((_, j) => `q${j}:Page(perPage:6){media(search:$s${j},type:ANIME){${FIELDS}}}`).join(" ")}}`;
    const d = await gql<Record<string, { media: Raw[] }>>(query, vars);
    chunk.forEach((_, j) => out.push((d[`q${j}`]?.media ?? []).map(toLive)));
  }
  return out;
}

export async function fetchUpcoming(today: string): Promise<LiveInfo[]> {
  const year = Number(today.slice(0, 4));
  const found = new Map<number, LiveInfo>();
  const specs = [
    { query: `query($p:Int,$date:FuzzyDateInt){Page(page:$p,perPage:50){pageInfo{hasNextPage} media(type:ANIME,status:NOT_YET_RELEASED,format_in:[TV,ONA],startDate_greater:$date,sort:START_DATE,isAdult:false){${FIELDS}}}}`,
      vars: (page: number) => ({ p: page, date: year * 10000 }) },
    { query: `query($p:Int,$year:String){Page(page:$p,perPage:50){pageInfo{hasNextPage} media(type:ANIME,status:NOT_YET_RELEASED,format_in:[TV,ONA],startDate_like:$year,sort:START_DATE,isAdult:false){${FIELDS}}}}`,
      vars: (page: number) => ({ p: page, year: String(year) }) },
  ];
  for (const spec of specs) {
    for (let page = 1; page <= 20; page++) {
      const data = await gql<PageOf>(spec.query, spec.vars(page));
      if (!Array.isArray(data.Page?.media)) throw new Error("Estrenos futuros incompletos");
      for (const raw of data.Page.media) {
        if (!raw?.id || !raw.title) continue;
        const item = toLive(raw);
        if (!item.startDate || item.startDate >= today) found.set(item.anilistId, item);
      }
      if (!data.Page.pageInfo?.hasNextPage || data.Page.media.length < 50) break;
    }
  }
  return [...found.values()];
}
export async function fetchByIds(ids: number[]): Promise<LiveInfo[]> {
  const out:LiveInfo[]=[];
  for(let i=0;i<ids.length;i+=15){
    try{
      const d=await gql<PageOf>(`query($ids:[Int]){Page(perPage:15){media(id_in:$ids,type:ANIME){${FIELDS}}}}`,{ids:ids.slice(i,i+15)});
      out.push(...(d.Page?.media??[]).filter(m=>m?.id&&m.title).map(toLive));
    }catch(e){if(!out.length)throw e;break;}
  }
  return out;
}

export async function fetchSeason(season: string, year: number): Promise<LiveInfo[]> {
  const out: LiveInfo[] = [];
  for (const page of [1, 2]) {
    const d = await gql<PageOf>(
      `query($s:MediaSeason,$y:Int,$p:Int){Page(page:$p,perPage:50){media(season:$s,seasonYear:$y,type:ANIME,format_in:[TV,ONA],sort:POPULARITY_DESC,isAdult:false){${FIELDS}}}}`,
      { s: season, y: year, p: page },
    );
    if(!Array.isArray(d.Page?.media))throw new Error("Temporada incompleta");
    out.push(...d.Page.media.filter(m=>m?.id&&m.title).map(toLive));
    if(d.Page.media.length<50)break;
  }
  return out;
}


export async function fetchByMalIds(ids:number[]):Promise<LiveInfo[]> {
  if(!ids.length) return [];
  const vars:Record<string,unknown>={};
  ids.forEach((id,i)=>vars["m"+i]=id);
  const q=`query(${ids.map((_,i)=>"$m"+i+":Int!").join(",")}){${ids.map((_,i)=>"m"+i+":Media(idMal:$m"+i+",type:ANIME){"+FIELDS+"}").join(" ")}}`;
  const d=await gql<Record<string,Raw|null>>(q,vars);
  return ids.flatMap((id,i)=>{const m=d["m"+i];return m?.idMal===id&&m.title?[toLive(m)]:[];});
}
