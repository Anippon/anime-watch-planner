// Copia de src/lib/sources.ts: edita ese archivo y vuelve a copiarlo aquí.
import type { MalInfo } from "./types";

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
  const res = await fetch(`https://api.jikan.moe/v4/anime/${malId}/full`);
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
  return { title: raw.replace(/^\d+:\s*/, ""), artist: "" };
}
