// Copia de src/lib/sources.ts: edita ese archivo y vuelve a copiarlo aquí.
import type { MalInfo, Theme } from "./types";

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

/** Seguidores, nota y canciones desde MyAnimeList (Jikan). */
export async function fetchMal(malId: number): Promise<MalInfo> {
  const res = await timedFetch(`https://api.jikan.moe/v4/anime/${malId}/full`);
  if (!res.ok) throw new Error(`MAL respondió ${res.status}`);
  const { data } = (await res.json()) as {
    data: { members?: number | null; score?: number | null; url?: string | null; theme?: { openings?: string[]; endings?: string[] } };
  };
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
export function parseTheme(raw: string): { title: string; artist: string } {
  const m = /"(.+?)"\s*(?:\(.+?\))?\s+by\s+(.+?)(?:\s*\((?:eps?|ep)\b.*\))?$/.exec(raw);
  if (m) return { title: m[1] ?? raw, artist: (m[2] ?? "").trim() };
  const plain = /^(.+?)\s+by\s+(.+?)(?:\s*\(eps?\b.*\))?$/i.exec(raw.replace(/^\d+:\s*/, ""));
  if (plain) return { title: plain[1] ?? raw, artist: plain[2] ?? "" };
  return { title: raw.replace(/^\d+:\s*/, ""), artist: "" };
}

async function timedFetch(url: string) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function jikanTracks(m: MalInfo): Theme[] {
  return [m.openings, m.endings].flatMap((list, index) => list.map((raw, i) => ({
    kind: (index ? "ED" : "OP") + (list.length > 1 ? " " + (i + 1) : ""),
    ...parseTheme(raw), season: null, tvUrl: null, fullUrl: null, sources: { MyAnimeList: m.at },
  })));
}

const clean = (s: string) => s.normalize("NFKD").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
export function combineTracks(first: Theme[], rest: Theme[]): Theme[] {
  const out = [...first];
  for (const t of rest) {
    const match = out.findIndex((x) => x.kind.slice(0, 2) === t.kind.slice(0, 2)
      && clean(x.title) === clean(t.title) && (!x.artist || !t.artist || clean(x.artist) === clean(t.artist)));
    const prev = out[match];
    if (!prev) out.push(t);
    else out[match] = { ...prev, artist: prev.artist || t.artist, tvUrl: prev.tvUrl || t.tvUrl,
      fullUrl: prev.fullUrl || t.fullUrl, sources: { ...t.sources, ...prev.sources } };
  }
  return out;
}

export function savedTracks(m?: MalInfo): Theme[] {
  return m?.tracks ?? (m ? jikanTracks(m) : []);
}

interface AnimeEntry {
  slug: string;
  animethemes: { type: string; slug?: string; sequence?: number;
    song?: { title?: string; artists?: { name: string }[] } }[];
}

async function animeTracks(mal: number | null, ani: number | null) {
  const query = new URLSearchParams({
    "filter[has]": "resources", "filter[site]": mal ? "MyAnimeList" : "AniList",
    "filter[external_id]": String(mal ?? ani), include: "animethemes.song.artists",
  });
  const res = await timedFetch("https://api.animethemes.moe/anime?" + query.toString());
  if (!res.ok) throw new Error("AnimeThemes " + res.status);
  const { anime } = await res.json() as { anime: AnimeEntry[] };
  if (!Array.isArray(anime) || anime.length > 1) throw new Error("Respuesta ambigua");
  const at = Date.now();
  const tracks: Theme[] = [];
  for (const a of anime) for (const t of a.animethemes) {
    if (!t.song?.title || !["OP", "ED"].includes(t.type)) continue;
    tracks.push({ title: t.song.title, artist: (t.song.artists ?? []).map(x => x.name).join(", "),
      kind: t.type + (t.sequence ? " " + t.sequence : ""), season: null, fullUrl: null,
      tvUrl: a.slug && t.slug ? "https://animethemes.moe/anime/" + encodeURIComponent(a.slug) + "/" + encodeURIComponent(t.slug) : null,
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
  const task = Promise.allSettled([animeTracks(mal, ani), mal ? fetchMal(mal) : Promise.resolve(null)] as const)
    .then(([a, j]) => {
      const failed: string[] = [];
      if (a.status === "rejected") failed.push("AnimeThemes");
      if (j.status === "rejected") failed.push("MyAnimeList");
      const data = j.status === "fulfilled" ? j.value : null;
      const at = a.status === "fulfilled" ? a.value : null;
      const tracks = combineTracks([], at?.tracks ?? []);
      const merged = combineTracks(tracks, data ? jikanTracks(data) : []);
      return {
        ...(data ?? old ?? { members: null, score: null, url: null, at: 0, openings: [], endings: [] }),
        tracks: combineTracks(merged, savedTracks(old)), failed, checkedAt: Date.now(),
        animeThemesAt: at?.at ?? old?.animeThemesAt,
      };
    }).finally(() => pending.delete(key));
  pending.set(key, task);
  return task;
}

/** El endpoint básico no solicita la ficha ampliada de canciones. */
export async function refreshRanking(id:number, old?:MalInfo):Promise<MalInfo> {
  const res = await timedFetch("https://api.jikan.moe/v4/anime/"+id);
  if (!res.ok) throw new Error("MAL respondió "+res.status);
  const {data} = await res.json() as { data: Pick<MalInfo,"members"|"score"|"url"> };
  return { openings:[], endings:[], ...old, members:data.members ?? old?.members ?? null,
    score:data.score ?? old?.score ?? null, url:data.url ?? old?.url ?? null, at:Date.now() };
}
