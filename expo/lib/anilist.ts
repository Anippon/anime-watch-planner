// Copia de src/lib/anilist.ts: edita ese archivo y vuelve a copiarlo aquí.
import type { LiveInfo } from "./types";

const FIELDS = `id idMal relations{edges{relationType node{id type}}} title{romaji english} synonyms description(asHtml:false) coverImage{large} popularity averageScore status episodes duration format source genres startDate{year month day} siteUrl studios(isMain:true){nodes{name}} all:airingSchedule(perPage:50){nodes{episode airingAt}} up:airingSchedule(notYetAired:true,perPage:25){nodes{episode airingAt}} externalLinks{site url type}`;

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
  siteUrl: string | null;
  studios: { nodes: { name: string }[] } | null;
  all: { nodes: Node[] } | null;
  up: { nodes: Node[] } | null;
  externalLinks: { site: string; url: string | null; type: string | null }[] | null;
}

const WEEK = 7 * 86400;

function toLive(m: Raw): LiveInfo {
  const all = m.all?.nodes ?? [];
  const up = m.up?.nodes ?? [];
  let nodes = all;
  if (all.length >= 50) {
    // Serie larga: la lista completa no cabe, se reconstruyen las últimas semanas desde lo próximo.
    const first = up[0];
    const back: Node[] = [];
    if (first) for (let i = 12; i >= 1; i--) if (first.episode - i > 0) back.push({ episode: first.episode - i, airingAt: first.airingAt - i * WEEK });
    nodes = [...back, ...up];
  }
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
    schedule: nodes.map((n) => ({ episode: n.episode, at: n.airingAt })).sort((a, b) => a.at - b.at),
    links: (m.externalLinks ?? []).flatMap((l) => (l.type === "STREAMING" && l.url ? [{ site: l.site, url: l.url }] : [])),
    siteUrl: m.siteUrl,
  };
}

async function gql<T>(query: string, variables: Record<string, unknown> = {}, retries = 3): Promise<T> {
  const res = await fetch("https://graphql.anilist.co", {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ query, variables }),
  });
  if (res.status === 429 && retries > 0) {
    // Límite de consultas por minuto: se espera lo que pide el servicio y se reintenta.
    const wait = Math.min(Number(res.headers.get("retry-after") ?? 20) || 20, 65);
    await new Promise<void>((r) => setTimeout(() => r(), (wait + 1) * 1000));
    return gql<T>(query, variables, retries - 1);
  }
  if (!res.ok) throw new Error(`AniList respondió ${res.status}`);
  const json = (await res.json()) as { data?: T; errors?: unknown[] };
  if (json.errors?.length) throw new Error("AniList devolvió datos incompletos. Intenta nuevamente.");
  if (!json.data) throw new Error("AniList no devolvió datos");
  return json.data;
}

interface PageOf {
  Page: { media: Raw[] };
}

export async function searchAnime(q: string): Promise<LiveInfo[]> {
  const d = await gql<PageOf>(`query($q:String){Page(perPage:10){media(search:$q,type:ANIME,isAdult:false){${FIELDS}}}}`, { q });
  return d.Page.media.map(toLive);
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

export async function fetchByIds(ids: number[]): Promise<LiveInfo[]> {
  const out: LiveInfo[] = [];
  for (let i = 0; i < ids.length; i += 50) {
    const d = await gql<PageOf>(`query($ids:[Int]){Page(perPage:50){media(id_in:$ids,type:ANIME){${FIELDS}}}}`, { ids: ids.slice(i, i + 50) });
    out.push(...d.Page.media.map(toLive));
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
    out.push(...d.Page.media.map(toLive));
    if (d.Page.media.length < 50) break;
  }
  return out;
}
