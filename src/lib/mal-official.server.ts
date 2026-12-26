// API oficial de MyAnimeList (v2). La credencial vive solo en el servidor (secreto MAL_CLIENT_ID).
import type { MalItemData } from "./api-schemas/mal";

const BASE = "https://api.myanimelist.net/v2";
const LIST_FIELDS = "id,title,main_picture,alternative_titles,start_date,end_date,synopsis,mean,rank,popularity,num_list_users,num_scoring_users,media_type,status,genres,num_episodes,start_season,source,average_episode_duration,studios";
const DETAIL_FIELDS = LIST_FIELDS + ",pictures,opening_themes,ending_themes,related_anime{id,title,media_type}";

interface RawAnime {
  id: number; title: string; main_picture?: { medium?: string; large?: string };
  alternative_titles?: { synonyms?: string[]; en?: string; ja?: string };
  start_date?: string; end_date?: string; synopsis?: string; mean?: number; rank?: number; popularity?: number;
  num_list_users?: number; num_scoring_users?: number; media_type?: string; status?: string;
  genres?: { name: string }[]; num_episodes?: number; start_season?: { year?: number; season?: string };
  source?: string; average_episode_duration?: number; studios?: { name: string }[];
  pictures?: { medium?: string; large?: string }[];
  opening_themes?: { text?: string }[]; ending_themes?: { text?: string }[];
  related_anime?: { node?: { id?: number; title?: string; media_type?: string }; relation_type?: string }[];
}

export class MalError extends Error {
  constructor(public status: number) { super("MAL " + status); }
}
export const malConfigured = () => !!process.env["MAL_CLIENT_ID"];

const int = (n: unknown) => (typeof n === "number" && Number.isFinite(n) ? Math.trunc(n) : null);
const text = (s: unknown) => (typeof s === "string" && s.trim() ? s.trim() : null);
const https = (s: unknown) => (typeof s === "string" && /^https:\/\//.test(s) ? s : null);

export function normalizeMal(a: RawAnime): MalItemData {
  const pictures = (a.pictures ?? []).map((p) => https(p.large) ?? https(p.medium)).filter((x): x is string => !!x);
  return {
    id: a.id, title: a.title, en: text(a.alternative_titles?.en), ja: text(a.alternative_titles?.ja),
    synonyms: (a.alternative_titles?.synonyms ?? []).filter((s) => typeof s === "string" && !!s.trim()).slice(0, 30),
    picture: https(a.main_picture?.large) ?? https(a.main_picture?.medium), pictures: [...new Set(pictures)].slice(0, 40),
    mediaType: text(a.media_type), status: text(a.status), episodes: a.num_episodes ? int(a.num_episodes) : null,
    startDate: text(a.start_date), endDate: text(a.end_date), year: int(a.start_season?.year), season: text(a.start_season?.season),
    synopsis: text(a.synopsis),
    // Nota original: 0 o ausente significa «sin nota», nunca un cero real.
    mean: typeof a.mean === "number" && a.mean > 0 ? a.mean : null,
    rank: int(a.rank), popularityRank: int(a.popularity), members: int(a.num_list_users),
    votes: typeof a.mean === "number" && a.mean > 0 ? int(a.num_scoring_users) : a.num_scoring_users ? int(a.num_scoring_users) : null,
    genres: (a.genres ?? []).map((g) => g.name).filter(Boolean), studios: (a.studios ?? []).map((s) => s.name).filter(Boolean),
    source: text(a.source), durationMin: a.average_episode_duration ? Math.round(a.average_episode_duration / 60) : null,
    openings: (a.opening_themes ?? []).map((t) => t.text ?? "").filter(Boolean),
    endings: (a.ending_themes ?? []).map((t) => t.text ?? "").filter(Boolean),
    related: (a.related_anime ?? []).flatMap((r) => (r.node?.id && r.node.title ? [{ id: r.node.id, title: r.node.title, relation: r.relation_type ?? "other", mediaType: text(r.node.media_type) }] : [])),
  };
}

// Caché corta por instancia: evita repetir la misma consulta a MAL en ráfagas. La caché duradera está en el teléfono.
const memory = new Map<string, { at: number; value: unknown }>();
const TTL = 6 * 3600000;
async function call<T>(path: string): Promise<T> {
  const id = process.env["MAL_CLIENT_ID"];
  if (!id) throw new MalError(503);
  const hit = memory.get(path);
  if (hit && Date.now() - hit.at < TTL) return hit.value as T;
  const res = await fetch(BASE + path, { headers: { "X-MAL-CLIENT-ID": id, Accept: "application/json" }, signal: AbortSignal.timeout(9000) });
  if (!res.ok) throw new MalError(res.status);
  const value = (await res.json()) as T;
  memory.set(path, { at: Date.now(), value });
  if (memory.size > 400) memory.delete(memory.keys().next().value!);
  return value;
}

export async function malDetails(ids: number[]): Promise<{ items: MalItemData[]; missing: number[] }> {
  const unique = [...new Set(ids)];
  const items: MalItemData[] = [], missing: number[] = [];
  let failure: MalError | undefined;
  // De a cuatro: MAL no tiene consulta por lote y limita las ráfagas.
  for (let i = 0; i < unique.length; i += 4) {
    await Promise.all(unique.slice(i, i + 4).map(async (id) => {
      try { items.push(normalizeMal(await call<RawAnime>(`/anime/${id}?fields=${DETAIL_FIELDS}`))); }
      catch (e) {
        if (e instanceof MalError && e.status === 404) missing.push(id);
        else { failure = e instanceof MalError ? e : new MalError(502); missing.push(id); }
      }
    }));
  }
  if (!items.length && failure) throw failure;
  return { items, missing };
}

const RANKINGS = ["all", "airing", "upcoming", "tv", "ova", "movie", "special", "bypopularity", "favorite"];
export async function malList(q: { kind: string; q?: string | undefined; ranking?: string | undefined; year?: number | undefined; season?: string | undefined; sort?: string | undefined; offset?: number | undefined }): Promise<{ items: MalItemData[]; more: boolean }> {
  const page = `limit=20&offset=${q.offset ?? 0}&nsfw=false&fields=${LIST_FIELDS}`;
  let path: string;
  if (q.kind === "search") {
    if (!q.q || q.q.length < 3) return { items: [], more: false };
    path = `/anime?q=${encodeURIComponent(q.q.slice(0, 64))}&${page}`;
  } else if (q.kind === "season") {
    const season = (q.season ?? "").toLowerCase();
    if (!q.year || !["winter", "spring", "summer", "fall"].includes(season)) return { items: [], more: false };
    path = `/anime/season/${q.year}/${season}?sort=${q.sort === "score" ? "anime_score" : "anime_num_list_users"}&${page}`;
  } else {
    const type = RANKINGS.includes(q.ranking ?? "") ? q.ranking : "all";
    path = `/anime/ranking?ranking_type=${type}&${page}`;
  }
  const r = await call<{ data?: { node: RawAnime }[]; paging?: { next?: string } }>(path);
  return { items: (r.data ?? []).filter((x) => x.node?.id && x.node.title).map((x) => normalizeMal(x.node)), more: !!r.paging?.next };
}
