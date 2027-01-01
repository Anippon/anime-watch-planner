// Copia de src/lib/sync.ts: edita ese archivo y vuelve a copiarlo aquí.
import { seasons } from "./artwork";
import { fetchByIds, fetchByMalIds, fetchSeason, fetchUpcoming, searchMany } from "./anilist";
import { weekday, type LiveCtx } from "./schedule";
import { addSeason, blankSeries, norm, pickMatch, place, seasonCheckKey, seasonTargets } from "./season";
import { refreshRanking } from "./sources";
import { malOfficialReady, officialList, type MalItem } from "./mal-source";
import { isHidiveOnlyForLatam } from "./territorial-licenses";
import type { LiveInfo, MalInfo, Series, UserState } from "./types";

export interface SyncResult {
  patches: Record<string, Partial<Series>>;
  added: Series[];
  /** Temporada revisada en esta pasada; null si no tocaba revisar. */
  season: string | null;
  live: Record<number, LiveInfo>;
  warnings?:string[];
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

/** Lee temporadas futuras de MAL y conserva los IDs exactos para cruzarlos con AniList. */
async function futureMalSeasons(today: string): Promise<{ items: MalItem[]; unavailable: boolean; truncated: boolean }> {
  if (!malOfficialReady()) return { items: [], unavailable: false, truncated: false };
  const order = ["winter", "spring", "summer", "fall"] as const;
  const first = seasonTargets(today)[0];
  let index = order.indexOf(first.season.toLowerCase() as (typeof order)[number]);
  if (index < 0) index = 0;
  let year = first.year;
  const items = new Map<number, MalItem>();
  let truncated = false;
  // Ventana móvil de tres años; se pagina cada temporada para incluir también fichas menos populares.
  for (let seasonOffset = 0; seasonOffset < 12; seasonOffset++) {
    const season = order[index]!;
    let offset = 0;
    for (let page = 0; page < 20; page++) {
      const result = await officialList({ kind: "season", year, season, offset });
      if (!result) return { items: [...items.values()], unavailable: true, truncated };
      for (const item of result.items) {
        if (item.mediaType === "tv" || item.mediaType === "ona") items.set(item.id, item);
      }
      if (!result.more) break;
      offset += 20;
      if (page === 19) truncated = true;
    }
    index++;
    if (index === order.length) { index = 0; year++; }
  }
  return { items: [...items.values()], unavailable: false, truncated };
}

function mergeMalCandidate(item: LiveInfo, mal: MalItem): LiveInfo {
  const date = mal.startDate && /^\d{4}-\d{2}-\d{2}$/.test(mal.startDate) ? mal.startDate : null;
  const season = ({ winter: "WINTER", spring: "SPRING", summer: "SUMMER", fall: "FALL" } as const)[(mal.season ?? "").toLowerCase() as "winter" | "spring" | "summer" | "fall"];
  return {
    ...item,
    malId: item.malId ?? mal.id,
    title: item.title || mal.title,
    aliases: [...new Set([...(item.aliases ?? []), mal.title, mal.en, mal.ja, ...mal.synonyms].filter((x): x is string => !!x))],
    cover: item.cover ?? mal.picture,
    startDate: item.startDate ?? date,
    season: item.season ?? season ?? null,
    seasonYear: item.seasonYear ?? mal.year,
    episodes: item.episodes ?? mal.episodes,
    score: item.score ?? mal.mean,
    studio: item.studio ?? mal.studios[0] ?? null,
    format: item.format ?? (mal.mediaType === "ona" ? "ONA" : "TV"),
  };
}

function addMalOnly(state: UserState, items: MalItem[], today: string, ctx: LiveCtx): { state: UserState; added: Series[] } {
  const knownIds = new Set([...state.series.map((item) => item.malId), ...state.films.map((item) => item.malId)].filter((id): id is number => id != null));
  const knownTitles = new Set([...state.series.map((item) => item.title), ...state.films.map((item) => item.title)].map(norm));
  const months = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  const seasonNames: Record<string, string> = { winter: "Invierno", spring: "Primavera", summer: "Verano", fall: "Otoño" };
  let next = state;
  const added: Series[] = [];
  for (const item of items) {
    if (knownIds.has(item.id) || knownTitles.has(norm(item.title)) || (item.status && ["finished_airing", "cancelled"].includes(item.status))) continue;
    const exactDate = item.startDate && /^\d{4}-\d{2}-\d{2}$/.test(item.startDate) ? item.startDate : null;
    const monthMatch = item.startDate?.match(/^(\d{4})-(\d{2})$/);
    const monthNote = monthMatch ? `Estreno previsto: ${months[Number(monthMatch[2]) - 1]} de ${monthMatch[1]} · día por confirmar` : null;
    const seasonNote = item.year && item.season ? `Estreno previsto: ${seasonNames[item.season] ?? item.season} ${item.year} · día por confirmar` : item.year ? `Estreno previsto en ${item.year} · fecha por confirmar` : null;
    const candidate: Series = {
      ...blankSeries(item.title, "simulcast"),
      id: `mal-${item.id}`,
      category: "Estreno nuevo",
      premiere: exactDate,
      premiereNote: exactDate ? null : monthNote ?? seasonNote,
      continuing: item.status === "currently_airing" && !!exactDate && exactDate < today,
      airDay: exactDate ? weekday(exactDate) : null,
      studio: item.studios[0] ?? "",
      hype: item.members ?? 0,
      totalEpisodes: item.episodes,
      malId: item.id,
      cover: item.picture,
      custom: false,
    };
    const placed = exactDate ? place(next, candidate, today, ctx) : candidate;
    next = { ...next, series: [...next.series, placed] };
    added.push(placed);
    knownIds.add(item.id);
    knownTitles.add(norm(item.title));
  }
  return { state: next, added };
}

/** Enlaza las series con AniList, trae la emisión real y suma los estrenos de la temporada que toca. */
export async function syncLive(
  state: UserState,
  today: string,
  ctx: LiveCtx,
  opts: { season?: boolean; onPatch?: (patches: Record<string, Partial<Series>>) => void } = {},
): Promise<SyncResult> {
  const warnings:string[]=[];
  const patches: Record<string, Partial<Series>> = {};
  const need = state.series.filter(needsLink);
  for (let i = 0; i < need.length; i += 8) {
    const chunk = need.slice(i, i + 8);
    try {
    const exact=chunk.filter(s=>s.malId);
    const unlinked=chunk.filter(s=>!s.malId);
    const exactHits=exact.length?await fetchByMalIds(exact.map(s=>s.malId!)):[];
    const first=unlinked.length?await searchMany(unlinked.map(s=>s.title)):[];
    const found = new Map<string, LiveInfo | null>();
    exact.forEach(s=>found.set(s.id,exactHits.find(m=>m.malId===s.malId)??null));
    unlinked.forEach((s,j)=>found.set(s.id,pickMatch(s,first[j]??[])));
    const retry = unlinked.filter((s) => !found.get(s.id) && stripSeason(s.title) !== s.title);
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
    }catch{warnings.push("No se pudieron resolver algunos identificadores.");break;}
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
  let refreshed:LiveInfo[]=[];
  try{refreshed=await fetchByIds(due);}catch{warnings.push("No se pudo consultar la emisión de AniList.");}
  if(refreshed.length<due.length&&!warnings.includes("No se pudo consultar la emisión de AniList."))warnings.push("Algunas emisiones no se actualizaron.");
  for (const l of refreshed) {
    const old = live[l.anilistId];
    const cover = l.cover ?? old?.cover ?? null;
    const previousCovers = [...new Set([old?.cover,...(old?.previousCovers ?? [])]
      .filter((url):url is string=>!!url && url!==cover))].slice(0,5);
    live[l.anilistId] = { ...l, cover, previousCovers, schedule:l.schedule.length?l.schedule:(old?.schedule??[]), checkedAtLive:Date.now() };
  }
  const providerPatches: Record<string, Partial<Series>> = {};
  for (const s of linked.series) {
    const item = s.anilistId ? live[s.anilistId] : undefined;
    if (s.status !== "descartado" && item && isHidiveOnlyForLatam(item.links.map((link) => link.site), s.platform, s.territorialLicenseEvidence)) {
      providerPatches[s.id] = { status: "descartado", days: [], discardReason: "Solo HIDIVE; sin proveedor oficial LATAM" };
    }
  }
  if (Object.keys(providerPatches).length) {
    Object.assign(patches, providerPatches);
    opts.onPatch?.(providerPatches);
  }

  const targets = seasonTargets(today);
  const checkKey = seasonCheckKey(today);
  let added: Series[] = [];
  let season: string | null = null;
  if (opts.season || state.lastSeasonCheck !== checkKey) {
    let sourceSucceeded = false;
    const candidates = new Map<number, LiveInfo>();
    const malOnly = new Map<number, MalItem>();
    try {
      const [seasonalMedia, futureMedia] = await Promise.all([
        Promise.all(targets.map((target) => fetchSeason(target.season, target.year))),
        fetchUpcoming(today),
      ]);
      for (const item of [...seasonalMedia.flat(), ...futureMedia]) candidates.set(item.anilistId, item);
      sourceSucceeded = true;
    } catch {
      warnings.push("AniList no pudo actualizar sus temporadas o estrenos futuros.");
    }

    try {
      const scan = await futureMalSeasons(today);
      if (scan.unavailable) warnings.push("MAL no pudo completar la consulta de temporadas futuras.");
      if (scan.truncated) warnings.push("MAL devolvió más títulos de los que se alcanzaron a revisar en alguna temporada.");
      const malItems = scan.items;
      for (const item of malItems) malOnly.set(item.id, item);
      for (let i = 0; i < malItems.length; i += 30) {
        const chunk = malItems.slice(i, i + 30);
        const linkedMal = await fetchByMalIds(chunk.map((item) => item.id));
        const byMal = new Map(chunk.map((item) => [item.id, item]));
        for (const item of linkedMal) {
          const mal = item.malId ? byMal.get(item.malId) : undefined;
          candidates.set(item.anilistId, mal ? mergeMalCandidate(item, mal) : item);
          if (mal) malOnly.delete(mal.id);
        }
      }
      if (!scan.unavailable) sourceSucceeded = true;
    } catch {
      warnings.push("Los títulos de MAL no se pudieron cruzar con sus fichas AniList.");
    }

    const medias = [...candidates.values()];
    let mergedState = linked;
    if (medias.length) {
      const out = addSeason(mergedState, medias, today, { live, mal: ctx.mal });
      mergedState = out.state;
      added.push(...mergedState.series.slice(linked.series.length));
      for (const m of medias) if (added.some((s) => s.anilistId === m.anilistId)) live[m.anilistId] = m;
    }
    if (malOnly.size) {
      const out = addMalOnly(mergedState, [...malOnly.values()], today, { ...ctx, live });
      mergedState = out.state;
      added.push(...out.added);
      sourceSucceeded = true;
    }
    if (!sourceSucceeded) warnings.push("No se pudo consultar ninguna fuente de temporadas.");
    if (sourceSucceeded) season = checkKey;
  }
  return { patches, added, season, live, warnings };
}

const MAL_STALE = 3 * 86400 * 1000;

/** Seguidores y canciones de MAL, de a una para no saturar el servicio. */
export async function syncMal(state: UserState, live: Record<number, LiveInfo>, cache: Record<number, MalInfo>, onItem: (cache: Record<number, MalInfo>) => void): Promise<void> {
  // A catalog of thousands never fans out to thousands of music queries.
  // Only the user's collection is ranked; songs load independently when opening a work.
  const wanted = [...new Set(state.series.filter(s=>s.status!=="descartado"&&s.kind!=="liveaction")
    .flatMap(s=>{const id=s.malId??(s.anilistId?live[s.anilistId]?.malId:null);return id?[id]:[];}))]
    .filter(id=>Date.now()-(cache[id]?.at??0)>MAL_STALE);
  const acc={...cache};let failures=0,consecutive=0;
  for(const id of wanted){
    try{acc[id]=await refreshRanking(id,acc[id]);onItem({...acc});consecutive=0;}
    catch{failures++;if(++consecutive>=3)break;}
    await sleep(700);
  }
  if(failures)throw new Error("MAL: actualización parcial. Se conservaron los datos anteriores.");
}
