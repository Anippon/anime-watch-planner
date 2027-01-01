// Copia de src/lib/sync.ts: edita ese archivo y vuelve a copiarlo aquí.
import { seasons } from "./artwork";
import { fetchByIds, fetchByMalIds, fetchSeason, fetchUpcoming, searchMany } from "./anilist";
import type { LiveCtx } from "./schedule";
import { addSeason, pickMatch, seasonCheckKey, seasonTargets } from "./season";
import { refreshRanking } from "./sources";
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
    try {
      const [seasonalMedia, futureMedia] = await Promise.all([
        Promise.all(targets.map((target) => fetchSeason(target.season, target.year))),
        fetchUpcoming(today),
      ]);
      const medias = [...new Map([...seasonalMedia.flat(), ...futureMedia].map((item) => [item.anilistId, item])).values()];
      if (!medias.length) throw new Error("No hay temporadas ni estrenos futuros");
      const out = addSeason(linked, medias, today, { live, mal: ctx.mal });
      added = out.state.series.slice(linked.series.length);
      for (const m of medias) if (added.some((s) => s.anilistId === m.anilistId)) live[m.anilistId] = m;
      season = checkKey;
    } catch {
      warnings.push("Las temporadas y estrenos futuros no pudieron actualizarse.");
    }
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
