// Copia de src/lib/sync.ts: edita ese archivo y vuelve a copiarlo aquí.
import { hasMusic, seasons } from "./artwork";
import { fetchByIds, fetchSeason, searchMany } from "./anilist";
import type { LiveCtx } from "./schedule";
import { addSeason, pickMatch, targetSeason } from "./season";
import { fetchTracks, refreshRanking } from "./sources";
import type { LiveInfo, MalInfo, Series, UserState } from "./types";

export interface SyncResult {
  patches: Record<string, Partial<Series>>;
  added: Series[];
  /** Temporada revisada en esta pasada; null si no tocaba revisar. */
  season: string | null;
  live: Record<number, LiveInfo>;
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(() => r(), ms));
const stripSeason = (t: string) => t.replace(/\s*[:：]\s*[^:：]+$/, "").replace(/\s*[:\-–]?\s*(Season \d+|Part \d+|\d+(st|nd|rd|th) Season|Cour \d+|S\d+)\b.*$/i, "").trim();
export const needsLink = (s: Series) => s.anilistId == null && (!s.noMatch || Date.now() >= (s.retryLinkAt ?? 0)) && !s.custom && s.kind !== "liveaction" && s.status !== "descartado";

export function applySync(state: UserState, r: Pick<SyncResult, "patches" | "added" | "season">): UserState {
  const have = new Set(state.series.map((s) => s.id));
  return {
    ...state,
    series: [...state.series.map((s) => (r.patches[s.id] ? { ...s, ...r.patches[s.id] } : s)), ...r.added.filter((s) => !have.has(s.id))],
    lastSeasonCheck: r.season ?? state.lastSeasonCheck,
  };
}

/** Enlaza las series con AniList, trae la emisión real y suma los estrenos de la temporada que toca. */
export async function syncLive(
  state: UserState,
  today: string,
  ctx: LiveCtx,
  opts: { season?: boolean; onPatch?: (patches: Record<string, Partial<Series>>) => void } = {},
): Promise<SyncResult> {
  const patches: Record<string, Partial<Series>> = {};
  const need = state.series.filter(needsLink);
  for (let i = 0; i < need.length; i += 8) {
    const chunk = need.slice(i, i + 8);
    const first = await searchMany(chunk.map((s) => s.title));
    const found = new Map<string, LiveInfo | null>();
    chunk.forEach((s, j) => found.set(s.id, pickMatch(s, first[j] ?? [])));
    const retry = chunk.filter((s) => !found.get(s.id) && stripSeason(s.title) !== s.title);
    if (retry.length) {
      const second = await searchMany(retry.map((s) => stripSeason(s.title)));
      retry.forEach((s, j) => found.set(s.id, pickMatch(s, second[j] ?? [])));
    }
    const part: Record<string, Partial<Series>> = {};
    for (const s of chunk) {
      const m = found.get(s.id);
      part[s.id] = m ? { noMatch: false, retryLinkAt: 0, anilistId: m.anilistId, malId: s.malId ?? m.malId, cover: s.cover ?? m.cover } : { noMatch: true, retryLinkAt: Date.now() + 86400000 };
    }
    Object.assign(patches, part);
    opts.onPatch?.(part); // se guarda de a tandas para no perder lo avanzado
    await sleep(1500);
  }
  const linked = applySync(state, { patches, added: [], season: null });
  const ids = [...new Set(linked.series.filter(s=>s.status!=="descartado").flatMap(s =>
    [s.anilistId,...seasons(s).map(p=>p.anilistId)].filter((id):id is number=>!!id)))];
  for (const f of state.films) if (f.anilistId && !ids.includes(f.anilistId)) ids.push(f.anilistId);
  const live: Record<number, LiveInfo> = { ...ctx.live };
  const due = ids.filter(id=>{
    const item = ctx.live[id];
    return !item?.cover || item.status !== "FINISHED" ||
      Date.now() - (item.checkedAtLive ?? 0) >= 7 * 86400000;
  });
  for (const l of await fetchByIds(due)) {
    const old = live[l.anilistId];
    const cover = l.cover ?? old?.cover ?? null;
    const previousCovers = [...new Set([old?.cover,...(old?.previousCovers ?? [])]
      .filter((url):url is string=>!!url && url!==cover))].slice(0,5);
    live[l.anilistId] = { ...l, cover, previousCovers, checkedAtLive:Date.now() };
  }

  const target = targetSeason(today);
  let added: Series[] = [];
  let season: string | null = null;
  if (opts.season || state.lastSeasonCheck !== target.label) {
    const medias = await fetchSeason(target.season, target.year);
    const out = addSeason(linked, medias, today, { live, mal: ctx.mal });
    added = out.state.series.slice(linked.series.length);
    for (const m of medias) if (added.some((s) => s.anilistId === m.anilistId)) live[m.anilistId] = m;
    season = target.label;
  }
  return { patches, added, season, live };
}

const MAL_STALE = 3 * 86400 * 1000;

/** Seguidores y canciones de MAL, de a una para no saturar el servicio. */
export async function syncMal(state: UserState, live: Record<number, LiveInfo>, cache: Record<number, MalInfo>, onItem: (cache: Record<number, MalInfo>) => void): Promise<void> {
  const rankedOnly = new Set<number>();
  const wanted = state.series
    .filter((s) => s.status !== "descartado")
    .flatMap((s) => {
      const id = s.malId ?? (s.anilistId != null ? live[s.anilistId]?.malId : null) ?? null;
      if (id != null && hasMusic(s,cache[id])) rankedOnly.add(id);
      return id != null ? [id] : [];
    })
    .filter((id) => rankedOnly.has(id) ? Date.now() - (cache[id]?.at ?? 0) > MAL_STALE : Date.now() - (cache[id]?.checkedAt ?? 0) > (cache[id]?.failed?.length ? 60000 : cache[id]?.tracks?.length ? MAL_STALE : 900000));
  let failures = 0;
  const acc = { ...cache };
  for (const id of [...new Set(wanted)]) {
    try {
      const result = rankedOnly.has(id) ? await refreshRanking(id,acc[id]) : await fetchTracks(id, null, acc[id]);
      acc[id] = result;
      if (!rankedOnly.has(id) && result.failed?.includes("MyAnimeList")) failures++;
      onItem({ ...acc });
    } catch {
      failures++;
    }
    await sleep(700);
  }
  if (failures) throw new Error(`Falló la actualización de ${failures} ficha(s) de MyAnimeList. Se conservaron los datos anteriores.`);
}
