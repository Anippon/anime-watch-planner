// Copia de src/lib/sources.ts: edita ese archivo y vuelve a copiarlo aquí.
import type { MalInfo, Theme } from "./types";
import { publicJson, TENRAI } from "./public-api";
import { crossIds, fetchAniWork } from "./catalog";
import { officialAnime } from "./mal-source";

const DAY_INDEX: Record<string, number> = { Monday: 0, Tuesday: 1, Wednesday: 2, Thursday: 3, Friday: 4, Saturday: 5, Sunday: 6 };
const CHANNEL: Record<string, string> = {
  "Prime Video": "Amazon Prime Video",
  "Apple TV": "Apple TV+",
  Max: "HBO Max",
  HBO: "HBO Max",
  "Disney Plus": "Disney+",
  "Paramount Plus": "Paramount+",
};
const strip = (s: string | null | undefined) => (s ?? "").replace(/<[^>]+>/g, "").trim();

export interface ShowHit {
  id: number;
  title: string;
  platform: string;
  premiere: string | null;
  airDay: number | null;
  cover: string | null;
  genres: string[];
  summary: string;
  running: boolean;
  url: string | null;
}

interface TvShow {
  id: number;
  name: string;
  genres?: string[];
  status?: string;
  premiered?: string | null;
  officialSite?: string | null;
  schedule?: { days?: string[] };
  network?: { name: string } | null;
  webChannel?: { name: string } | null;
  image?: { medium?: string } | null;
  summary?: string | null;
}

/** Series live action (TVmaze). */
export async function searchShows(q: string): Promise<ShowHit[]> {
  const res = await fetch(`https://api.tvmaze.com/search/shows?q=${encodeURIComponent(q)}`);
  if (!res.ok) throw new Error(`TVmaze respondió ${res.status}`);
  const rows = (await res.json()) as { show: TvShow }[];
  return rows.slice(0, 10).map(({ show }) => {
    const ch = show.webChannel?.name ?? show.network?.name ?? "Otra";
    const day = show.schedule?.days?.[0];
    return {
      id: show.id,
      title: show.name,
      platform: CHANNEL[ch] ?? ch,
      premiere: show.premiered ?? null,
      airDay: day != null ? (DAY_INDEX[day] ?? null) : null,
      cover: show.image?.medium ?? null,
      genres: show.genres ?? [],
      summary: strip(show.summary),
      running: show.status === "Running",
      url: show.officialSite ?? null,
    };
  });
}

export interface MovieHit {
  id: number;
  title: string;
  director: string;
  releaseDate: string | null;
  cover: string | null;
  genre: string;
  summary: string;
}

interface ItunesMovie {
  trackId: number;
  trackName?: string;
  artistName?: string;
  releaseDate?: string;
  artworkUrl100?: string;
  primaryGenreName?: string;
  longDescription?: string;
}

/** Películas live action (catálogo de iTunes). */
export async function searchMovies(q: string): Promise<MovieHit[]> {
  const res = await fetch(`https://itunes.apple.com/search?media=movie&limit=10&country=cl&lang=es_cl&term=${encodeURIComponent(q)}`);
  if (!res.ok) throw new Error(`El catálogo de películas respondió ${res.status}`);
  const json = (await res.json()) as { results?: ItunesMovie[] };
  return (json.results ?? []).flatMap((m) =>
    m.trackName
      ? [
          {
            id: m.trackId,
            title: m.trackName,
            director: m.artistName ?? "",
            releaseDate: m.releaseDate ? m.releaseDate.slice(0, 10) : null,
            cover: m.artworkUrl100 ? m.artworkUrl100.replace("100x100", "400x400") : null,
            genre: m.primaryGenreName ?? "",
            summary: m.longDescription ?? "",
          },
        ]
      : [],
  );
}

/** Seguidores, nota y canciones desde MyAnimeList (API oficial, con respaldo Tenrai). */
export async function fetchMal(malId: number): Promise<MalInfo> {
  const o=await officialAnime(malId);
  if(o)return {members:o.members,score:o.mean,votes:o.votes,rank:o.rank,via:"API oficial de MyAnimeList",openings:o.openings,endings:o.endings,url:"https://myanimelist.net/anime/"+malId,at:Date.now()};
  const {data}=await publicJson<{data:{members?:number|null;score?:number|null;url?:string|null;theme?:{openings?:string[];endings?:string[]}}}>(TENRAI+"/anime/"+malId+"/full");
  if(!data)throw new Error("MAL devolvió datos incompletos");
  return {
    members: data.members ?? null,
    score: data.score ?? null,
    openings: data.theme?.openings ?? [],
    endings: data.theme?.endings ?? [],
    url: data.url ?? null,
    at: Date.now(),
  };
}

/** `1: "Again" by Beverly (eps 1-13)` → título y artista. */
const JP = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
/** «Kaikai Kitan (廻廻奇譚)» → título romanizado y original japonés, solo si la fuente trae ambos. */
type Split = { title: string; artist: string; original?: string; artistOriginal?: string };
function pair(v: string): readonly [string, string] | null {
  const m = /^(.+?)\s*[(（]([^()（）]+)[)）]$/.exec(v.trim());
  return m && m[1] && m[2] && JP.test(m[2]) && !JP.test(m[1]) ? [m[1].trim(), m[2].trim()] : null;
}
function splitOriginal(t: { title: string; artist: string }): Split {
  const a = pair(t.title), b = pair(t.artist);
  return { title: a ? a[0] : t.title, artist: b ? b[0] : t.artist, ...(a ? { original: a[1] } : {}), ...(b ? { artistOriginal: b[1] } : {}) };
}
/** Canciones guardadas antes de separar el original: se recupera sin volver a consultar la fuente. */
const upgradeTrack = (t: Theme): Theme => ({ ...t, ...splitOriginal({ title: t.title, artist: t.artist }) });
/** Claves de valoración de una canción: la actual y las que tuvo con el título anterior, para no perder notas. */
export function songRatingIds(seriesId: string, t: Pick<Theme, "kind" | "title" | "original">): string[] {
  const titles = [t.title, t.original ? `${t.title} (${t.original})` : null, t.original ?? null].filter((x): x is string => !!x);
  return [...new Set(titles)].map((x) => `${seriesId}:${t.kind}:${x}`);
}
export function parseTheme(raw: string): Split {
  return splitOriginal(parseThemeRaw(raw));
}
function parseThemeRaw(raw: string): { title: string; artist: string } {
  const m = /"(.+?)"\s*(?:\(.+?\))?\s+by\s+(.+?)(?:\s*\((?:eps?|ep)\b.*\))?$/.exec(raw);
  if (m) return { title: m[1] ?? raw, artist: (m[2] ?? "").trim() };
  const plain = /^(.+?)\s+by\s+(.+?)(?:\s*\(eps?\b.*\))?$/i.exec(raw.replace(/^#?\d+:\s*/, ""));
  if (plain) return { title: plain[1] ?? raw, artist: plain[2] ?? "" };
  return { title: raw.replace(/^#?\d+:\s*/, ""), artist: "" };
}

function malThemeTracks(m: MalInfo): Theme[] {
  return [m.openings, m.endings].flatMap((list, index) => list.map((raw, i) => ({
    kind: (index ? "ED" : "OP") + (list.length > 1 ? " " + (i + 1) : ""),
    ...parseTheme(raw), season: null, tvUrl: null, fullUrl: null, sources: { "MyAnimeList (Tenrai)": m.checkedAt??Date.now() },
  })));
}

const clean = (s: string) => s.normalize("NFKD").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
export function combineTracks(first: Theme[], rest: Theme[]): Theme[] {
  const out = [...first];
  for (const t of rest) {
    const sequence=(k:string)=>k.slice(0,2).toUpperCase()+String(Number(k.match(/\d+/)?.[0]??1));
    const japanese=(v:string)=>/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(v);
    const match = out.findIndex((x) => x.kind.slice(0, 2) === t.kind.slice(0, 2)
      && ((clean(x.title) === clean(t.title) && (!x.artist || !t.artist || clean(x.artist) === clean(t.artist))) ||
      (sequence(x.kind)===sequence(t.kind)&&(!!t.sources?.["Taizen"]||japanese(x.title)!==japanese(t.title)))));
    const prev = out[match];
    if (!prev) out.push(t);
    else out[match] = { ...prev, title:japanese(prev.title)&&!japanese(t.title)?t.title:prev.title,
      original: prev.original ?? t.original ?? (japanese(prev.title)&&!japanese(t.title)?prev.title:japanese(t.title)&&!japanese(prev.title)?t.title:null),
      artistOriginal: prev.artistOriginal ?? t.artistOriginal ?? (prev.artist&&t.artist&&japanese(prev.artist)!==japanese(t.artist)?(japanese(prev.artist)?prev.artist:t.artist):null),
      artist: prev.artist&&japanese(prev.artist)&&t.artist&&!japanese(t.artist)?t.artist:prev.artist || t.artist, tvUrl: prev.tvUrl || t.tvUrl,
      fullUrl: prev.fullUrl || t.fullUrl, sourceUrl: prev.sourceUrl ?? t.sourceUrl ?? null, sources: { ...t.sources, ...prev.sources } };
  }
  return out;
}

export function savedTracks(m?: MalInfo): Theme[] {
  return (m?.tracks ?? (m ? malThemeTracks(m) : [])).map(upgradeTrack);
}


interface TaizenTheme {
  type?: string | null;
  slug?: string | null;
  title?: string | null;
  artists?: (string | { name?: string | null })[] | string | null;
  group?: string | null;
  link?: string | null;
}
interface TaizenResponse {
  data?: { Media?: { id?: number | null; idMal?: number | null; themes?: TaizenTheme[] | null } | null };
  errors?: { message?: string }[];
}
function safeHttps(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.toString() : null;
  } catch { return null; }
}
async function taizenTracks(mal: number | null, ani: number | null): Promise<Theme[]> {
  const query = `query ($id: Int, $idMal: Int) {
    Media(id: $id, idMal: $idMal, type: ANIME) {
      id idMal themes { type slug title artists group link }
    }
  }`;
  const response = await publicJson<TaizenResponse>("https://taizen.moe/api/graphql", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ query, variables: { id: ani, idMal: mal } }),
  }, 12000);
  if (!response.data && response.errors?.length) throw new Error(response.errors[0]?.message ?? "Taizen no devolvió datos");
  const media = response.data?.Media;
  if (!media) return [];
  if ((ani && media.id !== ani) || (mal && media.idMal !== mal)) throw new Error("Taizen: identificador no coincide");
  const at = Date.now();
  return (media.themes ?? []).flatMap((theme) => {
    const type = (theme.type ?? "").toUpperCase();
    const slug = (theme.slug ?? "").toUpperCase();
    const prefix = /^(OP|ED)/.exec(slug)?.[1];
    const kindPrefix = type.includes("OPEN") || type === "OP" ? "OP" : type.includes("END") || type === "ED" ? "ED" : prefix;
    if (!kindPrefix || !theme.title?.trim()) return [];
    const sequence = Number(/^(?:OP|ED)(\d+)/.exec(slug)?.[1] ?? 0);
    const artists = Array.isArray(theme.artists)
      ? theme.artists.map((artist) => typeof artist === "string" ? artist : artist?.name ?? "").filter(Boolean).join(", ")
      : typeof theme.artists === "string" ? theme.artists : "";
    const group = (theme.group ?? "").toLowerCase();
    const link = safeHttps(theme.link);
    return [{
      kind: kindPrefix + (sequence ? " " + sequence : ""),
      ...splitOriginal({ title: theme.title.trim(), artist: artists }),
      season: null,
      tvUrl: group.includes("tv") ? link : null,
      fullUrl: group.includes("full") || !group ? link : null,
      sourceUrl: link,
      sources: { Taizen: at },
    }];
  });
}

interface AnimeEntry {
  slug: string; resources?: {site:string;external_id:number|string}[];
  animethemes: { type: string; slug?: string; sequence?: number;
    song?: { title?: string; artists?: { name: string }[] } }[];
}

async function animeTracks(mal: number | null, ani: number | null) {
  const query = new URLSearchParams({
    "filter[has]": "resources", "filter[site]": mal ? "MyAnimeList" : "AniList",
    "filter[external_id]": String(mal ?? ani), include: "animethemes.song.artists,resources",
  });
  const {anime}=await publicJson<{anime:AnimeEntry[]}>("https://api.animethemes.moe/anime?"+query.toString());
  if(!Array.isArray(anime))throw new Error("Respuesta AnimeThemes incompleta");
  const site=mal?"myanimelist":"anilist";
  const matches=anime.filter(a=>a.resources?.some(r=>r.site.toLowerCase()===site&&String(r.external_id)===String(mal??ani)));
  if(matches.length>1 || (anime.length>0&&!matches.length))throw new Error("AnimeThemes: identificador no coincide");
  const at = Date.now();
  const tracks: Theme[] = [];
  for (const a of matches) for (const t of a.animethemes??[]) {
    if (!t.song?.title || !["OP", "ED"].includes(t.type)) continue;
    tracks.push({ title: t.song.title, artist: (t.song.artists ?? []).map(x => x.name).join(", "),
      kind: t.type + (t.sequence ? " " + t.sequence : ""), season: null, fullUrl: null,
      tvUrl: null,
      sources: { AnimeThemes: at } });
  }
  return { tracks, at };
}

const pending = new Map<number, Promise<MalInfo>>();
export function fetchTracks(mal: number | null, ani: number | null, old?: MalInfo): Promise<MalInfo> {
  const key = mal ?? -(ani ?? 0);
  if (!key) return Promise.reject(new Error("Sin identificador"));
  const running = pending.get(key);
  if (running) return running;
  const task = (async()=>{
    let resolvedMal=mal;
    const a=animeTracks(mal,ani);
    const tz=taizenTracks(mal,ani);
    // Start the independent music queries concurrently; attach rejection handlers immediately.
    const j=(async()=>{
      if(!resolvedMal&&ani){
        try{resolvedMal=(await crossIds({malId:null,anilistId:ani})).myanimelist??null;}catch{/* no mapping */}
        if(!resolvedMal)try{resolvedMal=(await fetchAniWork({malId:null,anilistId:ani})).malId;}catch{/* no MAL ID */}
      }
      if(!resolvedMal)return null;
      const o=await officialAnime(resolvedMal);
      // Las canciones vienen con la ficha oficial; Tenrai solo se consulta si la oficial no las trae.
      if(o&&(o.openings.length||o.endings.length))return {...(old??{url:"https://myanimelist.net/anime/"+resolvedMal,at:0}),members:o.members??old?.members??null,score:o.mean??old?.score??null,votes:o.votes,rank:o.rank,via:"API oficial de MyAnimeList",openings:o.openings,endings:o.endings};
      try {
        const r=await publicJson<{data:{openings:string[];endings:string[]}}>(TENRAI+"/anime/"+resolvedMal+"/themes");
        if(!r.data)throw new Error("Temas MAL incompletos");
        return {...(old??{members:null,score:null,url:"https://myanimelist.net/anime/"+resolvedMal,at:0}),openings:r.data.openings??[],endings:r.data.endings??[]};
      }catch{return fetchMal(resolvedMal);}
    })();
    const [ar,jr,tr]=await Promise.allSettled([a,j,tz] as const);
    const failed:string[]=[];
    if(ar.status==="rejected")failed.push("AnimeThemes");
    if(tr.status==="rejected")failed.push("Taizen");
    if(jr.status==="rejected"||!resolvedMal)failed.push("MyAnimeList");
    const data=jr.status==="fulfilled"?jr.value:null;
    const at=ar.status==="fulfilled"?ar.value:null;
    const taizen=tr.status==="fulfilled"?tr.value:[];
    // Prefer the MAL romanized title when known, while preserving verified links.
    const merged=combineTracks(data?malThemeTracks(data):[],at?.tracks??[]);
    return {...(data??old??{members:null,score:null,url:null,at:0,openings:[],endings:[]}),
      tracks:combineTracks(combineTracks(merged,taizen),savedTracks(old)),failed,checkedAt:Date.now(),animeThemesAt:at?.at??old?.animeThemesAt,taizenAt:tr.status==="fulfilled"?Date.now():old?.taizenAt};
  })().finally(()=>pending.delete(key));
  pending.set(key, task);
  return task;
}

/** El endpoint básico no solicita la ficha ampliada de canciones. */
export async function refreshRanking(id:number, old?:MalInfo):Promise<MalInfo> {
  const o=await officialAnime(id,true);
  if(o)return { openings:[], endings:[], ...old, members:o.members ?? old?.members ?? null, score:o.mean ?? old?.score ?? null,
    votes:o.votes, rank:o.rank, via:"API oficial de MyAnimeList", url:old?.url ?? "https://myanimelist.net/anime/"+id, at:Date.now() };
  const {data}=await publicJson<{data:Pick<MalInfo,"members"|"score"|"url">}>(TENRAI+"/anime/"+id);
  if(!data)throw new Error("Ranking MAL incompleto");
  return { openings:[], endings:[], ...old, members:data.members ?? old?.members ?? null,
    score:data.score ?? old?.score ?? null, url:data.url ?? old?.url ?? null, at:Date.now() };
}

