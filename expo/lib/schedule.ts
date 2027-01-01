// Copia de src/lib/schedule.ts: edita ese archivo y vuelve a copiarlo aquí.
import type { Block, Film, FilmType, LiveInfo, MalInfo, Series, UserState } from "./types";
import { isHidiveOnlyForLatam, licensedOtherTerritoryServices, localStreamingServices } from "./territorial-licenses";

export const DAY_NAMES = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
export const DAY_SHORT = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
export const MONTH_SHORT = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
export const MONTH_LONG = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
export const BLOCK_LABEL: Record<Block, string> = { dia: "Lun–Vie", manana: "Mañana", tarde: "Tarde", noche: "Noche" };
export const SEASON_START = "2027-01-04";
export const EP_MINUTES = 24;

export function parseISO(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1, 12);
}
export function toISO(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
export function addDays(iso: string, n: number): string {
  const d = parseISO(iso);
  d.setDate(d.getDate() + n);
  return toISO(d);
}
export function diffDays(a: string, b: string): number {
  return Math.round((parseISO(a).getTime() - parseISO(b).getTime()) / 864e5);
}
/** 0 = lunes … 6 = domingo */
export function weekday(iso: string): number {
  return (parseISO(iso).getDay() + 6) % 7;
}
export function weekStart(iso: string): string {
  return addDays(iso, -weekday(iso));
}
export function isValidISO(s: unknown): s is string {
  return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(parseISO(s).getTime());
}
export function shortDate(iso: string): string {
  const d = parseISO(iso);
  return `${d.getDate()} ${MONTH_SHORT[d.getMonth()] ?? ""}`;
}
export function longDate(iso: string): string {
  const d = parseISO(iso);
  return `${d.getDate()} de ${MONTH_LONG[d.getMonth()] ?? ""} de ${d.getFullYear()}`;
}
function endOfDay(iso: string): number {
  const d = parseISO(iso);
  d.setHours(23, 59, 59);
  return d.getTime() / 1000;
}
function isoFromUnix(sec: number): string {
  return toISO(new Date(sec * 1000));
}

export interface EpisodeInfo {
  /** Número de episodio que toca; null cuando hay retraso. */
  ep: number | null;
  delayed: boolean;
  nextAir: string | null;
  /** true cuando el número se calcula desde el estreno y no desde la emisión real. */
  estimated: boolean;
  partName: string | null;
  partEp: number | null;
  partTotal: number | null;
}

const NO_PART = { partName: null, partEp: null, partTotal: null };

export function effectivePremiere(s: Series, live: LiveInfo | undefined): string | null {
  if (s.kind === "finalizado") return s.premiere;
  const first = live?.schedule[0];
  if (first && first.episode === 1) return isoFromUnix(first.at);
  if (!s.continuing && live?.startDate) return live.startDate;
  return s.premiere;
}

/** Qué episodio de la serie toca ver en esa fecha; null si no toca (sin estrenar o terminada). */
/** Fecha de inicio de cada parte al ver episodios en secuencia, respetando los días asignados. */
export function seasonStartDate(s: Series, index: number): string | null {
  if (!s.premiere) return null;
  const days = s.days.length ? s.days : [0, 1, 2, 3, 4];
  let date = s.premiere;
  for (let part = 0; part < index; part++) {
    let remaining = s.parts[part]?.episodes ?? 0;
    while (remaining > 0) {
      if (days.includes(weekday(date))) remaining--;
      if (remaining > 0) date = addDays(date, 1);
    }
    date = addDays(date, 1);
    while (!days.includes(weekday(date))) date = addDays(date, 1);
  }
  return date;
}

export function episodeFor(s: Series, date: string, live: LiveInfo | undefined): EpisodeInfo | null {
  if (s.kind === "finalizado") {
    if (!s.premiere || date < s.premiere || !s.days.includes(weekday(date))) return null;
    let n = 0;
    for (let d = s.premiere; d <= date; d = addDays(d, 1)) if (s.days.includes(weekday(d))) n++;
    if (s.totalEpisodes != null && n > s.totalEpisodes) return null;
    let rest = n;
    for (const p of s.parts) {
      if (rest <= p.episodes) return { ep: n, delayed: false, nextAir: null, estimated: false, partName: p.name, partEp: rest, partTotal: p.episodes };
      rest -= p.episodes;
    }
    return { ep: n, delayed: false, nextAir: null, estimated: false, partName: null, partEp: n, partTotal: s.totalEpisodes };
  }

  const rawTotal = s.totalEpisodes ?? live?.episodes ?? null;
  const hasLongRunEvidence = s.kind === "finalizado" || s.continuing || live?.status === "FINISHED" ||
    s.parts.length > 1 || (live?.schedule ?? []).some((episode) => episode.episode > 13);
  const total = rawTotal != null && rawTotal > 13 && !hasLongRunEvidence ? null : rawTotal;
  const sched = live?.schedule ?? [];
  if (sched.length > 0) {
    const end = endOfDay(date);
    const start = end - 7 * 86400;
    const aired = sched.filter((e) => e.at <= end);
    const last = aired[aired.length - 1];
    if (!last) return null;
    const inWindow = aired.filter((e) => e.at > start);
    const latest = inWindow[inWindow.length - 1];
    if (latest) return total != null && latest.episode > total ? null : { ep: latest.episode, delayed: false, nextAir: null, estimated: false, ...NO_PART };
    const next = sched.find((e) => e.at > end && (total == null || e.episode <= total));
    if (next) return { ep: null, delayed: true, nextAir: isoFromUnix(next.at), estimated: false, ...NO_PART };
    if (total != null && last.episode >= total) return null;
    if (live?.status === "FINISHED" || live?.status === "CANCELLED") return null;
    const ep = last.episode + Math.floor((end - last.at) / (7 * 86400));
    if (ep > (total ?? (s.continuing ? Number.POSITIVE_INFINITY : 13))) return null;
    return { ep, delayed: false, nextAir: null, estimated: true, ...NO_PART };
  }

  const premiere = effectivePremiere(s, live);
  if (!premiere || date < premiere) return null;
  const week = weekStart(date);
  if (s.delays.includes(week)) return { ep: null, delayed: true, nextAir: null, estimated: true, ...NO_PART };
  const skipped = s.delays.filter((w) => w >= weekStart(premiere) && w < week).length;
  const ep = s.startEpisode + Math.floor(diffDays(date, premiere) / 7) - skipped;
  if (ep < s.startEpisode) return null;
  if (ep > (total ?? (s.continuing ? Number.POSITIVE_INFINITY : 13))) return null;
  return { ep, delayed: false, nextAir: null, estimated: true, ...NO_PART };
}

export interface LiveCtx {
  live: Record<number, LiveInfo>;
  mal: Record<number, MalInfo>;
}

export interface PremiereWaitItem { series: Series; premiere: string }

/** Solo una serie escogida manualmente como reemplazo puede mostrar un aviso previo al estreno. */
export function manualPremiereWaitItems(series: Series[], date: string, ctx: LiveCtx): PremiereWaitItem[] {
  const day = weekday(date);
  return series.flatMap((item) => {
    if (item.status !== "plan" || !item.manualReplacementWait || !item.days.includes(day)) return [];
    const premiere = effectivePremiere(item, liveOf(item, ctx));
    return premiere && date < premiere ? [{ series: item, premiere }] : [];
  });
}

export function liveOf(s: Series, ctx: LiveCtx): LiveInfo | undefined {
  return s.anilistId != null ? ctx.live[s.anilistId] : undefined;
}
export function malOf(s: Series, ctx: LiveCtx): MalInfo | undefined {
  const id = s.malId ?? liveOf(s, ctx)?.malId ?? null;
  return id != null ? ctx.mal[id] : undefined;
}

export interface Hype {
  value: number;
  source: "MAL" | "AniList";
}
export function hypeOf(s: Series, ctx: LiveCtx): Hype {
  const members = malOf(s, ctx)?.members;
  if (members != null) return { value: members, source: "MAL" };
  return { value: s.hype, source: "AniList" };
}
/** Ordena de menor a mayor hype. Usa seguidores de MAL solo si todas las series del grupo los tienen. */
export function sortByHype(list: Series[], ctx: LiveCtx): Series[] {
  const allMal = list.length > 0 && list.every((s) => malOf(s, ctx)?.members != null);
  const key = (s: Series) => (allMal ? (malOf(s, ctx)?.members ?? 0) : s.hype);
  return [...list].sort((a, b) => key(a) - key(b));
}

export interface PlanItem {
  series: Series;
  info: EpisodeInfo;
  watched: boolean;
  star: boolean;
  fromBank?: boolean;
}
export interface PlanGroup {
  key: string;
  label: string;
  items: PlanItem[];
}
export interface DayPlan {
  date: string;
  groups: PlanGroup[];
  overflow: Series[];
  total: number;
  watched: number;
  delayed: number;
}

export function isWatched(state: UserState, id: string, ep: number | null): boolean {
  return ep != null && (state.watched[id] ?? []).includes(ep);
}

/** Lo que toca ver un día: 4 entre semana (con 1 finalizada), 12 el fin de semana en 3 bloques de 4. */
export function dayPlan(state: UserState, date: string, ctx: LiveCtx): DayPlan {
  // Legacy accounts can contain duplicate records for one work. A discarded HIDIVE
  // record must suppress every matching active copy so it cannot leak into pending.
  const discarded = state.series.filter((item) => item.status === "descartado");
  const discardedAni = new Set(discarded.map((item) => item.anilistId).filter((id): id is number => id != null));
  const discardedMal = new Set(discarded.map((item) => item.malId).filter((id): id is number => id != null));
  const discardedTitles = new Set(discarded.map((item) => item.title.toLowerCase().replace(/[^a-z0-9]/g, "")).filter(Boolean));
  const isSuppressed = (item: Series) => {
    const title = item.title.toLowerCase().replace(/[^a-z0-9]/g, "");
    const live = liveOf(item, ctx);
    return (item.anilistId != null && discardedAni.has(item.anilistId))
      || (item.malId != null && discardedMal.has(item.malId))
      || (!!title && discardedTitles.has(title))
      || isHidiveOnlyForLatam(live?.links.map((link) => link.site) ?? [], item.platform, item.territorialLicenseEvidence);
  };
  const wd = weekday(date);
  const weekend = wd >= 5;
  const { weekdayTotal, finishedPerDay, weekendPerBlock, liveActionPerDay } = state.settings;
  const due: { s: Series; info: EpisodeInfo }[] = [];
  for (const s of state.series) {
    if (s.status !== "plan" || isSuppressed(s) || !s.days.includes(wd)) continue;
    const info = episodeFor(s, date, liveOf(s, ctx));
    if (info) due.push({ s, info });
  }
  const infoOf = new Map(due.map((d) => [d.s.id, d.info]));
  const overflow: Series[] = [];
  const cap = (list: Series[], n: number): Series[] => {
    const sorted = sortByHype(list, ctx);
    const cut = Math.max(0, sorted.length - Math.max(0, n));
    overflow.push(...sorted.slice(0, cut));
    return sorted.slice(cut);
  };
  const toItems = (list: Series[], star: boolean): PlanItem[] =>
    list.flatMap((s, i) => {
      const info = infoOf.get(s.id);
      if (!info) return [];
      return [{ series: s, info, watched: isWatched(state, s.id, info.ep), star: star && i === list.length - 1 && list.length > 1, fromBank: s.status === "banca" }];
    });

  const sims = due.filter((d) => d.s.kind === "simulcast" && d.s.status === "plan").map((d) => d.s);
  const bankSims = due.filter((d) => d.s.kind === "simulcast" && d.s.status === "banca").map((d) => d.s);
  const fins = due.filter((d) => d.s.kind === "finalizado").map((d) => d.s);
  const groups: PlanGroup[] = [];
  const finCapped = cap(fins, finishedPerDay);
  if (weekend) {
    for (const b of ["manana", "tarde", "noche"] as const) {
      const active = sims.filter((s) => (s.block === "dia" ? "manana" : s.block) === b);
      const bank = bankSims.filter((s) => (s.block === "dia" ? "manana" : s.block) === b);
      const selected = cap(active, weekendPerBlock);
      const fill = sortByHype(bank, ctx).slice(0, Math.max(0, weekendPerBlock - selected.length));
      const items = toItems(sortByHype([...selected, ...fill], ctx), true);
      if (items.length) groups.push({ key: b, label: BLOCK_LABEL[b], items });
    }
  } else {
    const limit = Math.max(0, weekdayTotal - finCapped.length);
    const selected = cap(sims, limit);
    const fill = sortByHype(bankSims, ctx).slice(0, Math.max(0, limit - selected.length));
    const items = toItems(sortByHype([...selected, ...fill], ctx), true);
    if (items.length) groups.push({ key: "sim", label: "Simulcasts", items });
  }
  const finItems = toItems(finCapped, false);
  if (finItems.length) groups.push({ key: "fin", label: "Cupo finalizado", items: finItems });
  const las = due.filter((d) => d.s.kind === "liveaction").map((d) => d.s);
  const laItems = toItems(cap(las, liveActionPerDay), false);
  if (laItems.length) groups.push({ key: "live", label: "Live action", items: laItems });

  const all = groups.flatMap((g) => g.items);
  return {
    date,
    groups,
    overflow,
    total: all.filter((i) => i.info.ep != null).length,
    watched: all.filter((i) => i.watched).length,
    delayed: all.filter((i) => i.info.delayed).length,
  };
}

export interface PendingItem extends PlanItem {
  date: string;
}

/** Episodios que ya tocaban (antes de hoy) y siguen sin verse. */
export function pendingItems(state: UserState, today: string, ctx: LiveCtx): PendingItem[] {
  const out: PendingItem[] = [];
  const seen = new Set<string>();
  const from = addDays(SEASON_START, -14);
  for (let d = from; d < today; d = addDays(d, 1)) {
    for (const g of dayPlan(state, d, ctx).groups) {
      for (const it of g.items) {
        const key = `${it.series.id}:${it.info.ep}`;
        if (it.info.ep == null || it.watched || seen.has(key)) continue;
        seen.add(key);
        out.push({ ...it, date: d });
      }
    }
  }
  return out;
}

export function seasonOf(iso: string): { season: "WINTER" | "SPRING" | "SUMMER" | "FALL"; year: number; label: string } {
  const d = parseISO(iso);
  const q = Math.floor(d.getMonth() / 3);
  const season = (["WINTER", "SPRING", "SUMMER", "FALL"] as const)[q] ?? "WINTER";
  const label = ["Invierno", "Primavera", "Verano", "Otoño"][q] ?? "Invierno";
  return { season, year: d.getFullYear(), label: `${label} ${d.getFullYear()}` };
}

const SEARCH: Record<string, (q: string) => string> = {
  Crunchyroll: (q) => `https://www.crunchyroll.com/es/search?q=${q}`,
  Netflix: (q) => `https://www.netflix.com/search?q=${q}`,
  "Amazon Prime Video": (q) => `https://www.primevideo.com/search/?phrase=${q}`,
  "Disney+": (q) => `https://www.disneyplus.com/search?q=${q}`,
  "HBO Max": (q) => `https://play.hbomax.com/search?q=${q}`,
  "Paramount+": (q) => `https://www.paramountplus.com/search/?q=${q}`,
  "Universal+": (q) => `https://www.universalplus.com/search?q=${q}`,
  HIDIVE: (q) => `https://www.hidive.com/search?q=${q}`,
  YouTube: (q) => `https://www.youtube.com/results?search_query=${q}`,
};
const SERVICE_BY_KEY: Record<string, string> = {
  crunchyroll: "Crunchyroll",
  netflix: "Netflix",
  amazonprimevideo: "Amazon Prime Video",
  primevideo: "Amazon Prime Video",
  disney: "Disney+",
  disneyplus: "Disney+",
  hbomax: "HBO Max",
  max: "HBO Max",
  paramount: "Paramount+",
  paramountplus: "Paramount+",
  universal: "Universal+",
  universalplus: "Universal+",
  hidive: "HIDIVE",
  youtube: "YouTube",
};
const OFFICIAL_STREAM_HOSTS: Record<string, string[]> = {
  Crunchyroll: ["crunchyroll.com"],
  Netflix: ["netflix.com"],
  "Amazon Prime Video": ["primevideo.com"],
  "Disney+": ["disneyplus.com"],
  "HBO Max": ["max.com", "hbomax.com"],
  "Paramount+": ["paramountplus.com"],
  "Universal+": ["universalplus.com"],
  HIDIVE: ["hidive.com"],
  YouTube: ["youtube.com", "youtu.be"],
};
function canonicalStreamSite(value: string): string | null {
  const key = value.toLowerCase().replace(/[^a-z0-9]/g, "");
  return SERVICE_BY_KEY[key] ?? null;
}
function safeHttpsStreamUrl(rawUrl: string): URL | null {
  if (!rawUrl.trim()) return null;
  try {
    const url = new URL(rawUrl.trim());
    if (url.protocol !== "https:" || !url.hostname || url.username || url.password) return null;
    return url;
  } catch {
    return null;
  }
}
function hasOfficialStreamHost(site: string, url: URL): boolean {
  const canonical = canonicalStreamSite(site);
  const hosts = canonical ? OFFICIAL_STREAM_HOSTS[canonical] : undefined;
  if (!hosts || url.port) return false;
  const host = url.hostname.toLowerCase();
  return hosts.some((domain) => host === domain || host.endsWith(`.${domain}`));
}
/** Valida HTTPS, dominio oficial y ruta no-búsqueda; no prueba catálogo regional. */
function isOfficialStreamPage(site: string, rawUrl: string): boolean {
  const url = safeHttpsStreamUrl(rawUrl);
  if (!url || !hasOfficialStreamHost(site, url)) return false;
  const path = url.pathname.toLowerCase();
  if (!path.split("/").some(Boolean) || /(?:^|\/)(?:search|find|browse)(?:\/|$)/.test(path)) return false;
  return ![...url.searchParams.keys()].some((key) => /^(?:q|query|term|phrase|search)$/i.test(key));
}
export const PLATFORMS = ["Crunchyroll", "Netflix", "Amazon Prime Video", "Disney+", "HBO Max", "Paramount+", "Universal+", "HIDIVE", "Multi", "Otra"];

export interface StreamLink {
  site: string;
  url: string;
  /** true = host oficial y ruta no-búsqueda; no implica disponibilidad en Chile. */
  direct: boolean;
  /** true = URL HTTPS manual fuera del host oficial, o proveedor sin dominio oficial conocido. */
  manual: boolean;
  territoryCode?: string;
}
export function streamLinkLabel(link: StreamLink): string {
  if (link.manual) return "Manual · no verificado";
  return `${link.direct ? "Abrir en" : "Buscar en"} ${link.site}${link.territoryCode ? ` (${link.territoryCode})` : ""}`;
}
export function streamLinkAccessibilityLabel(link: StreamLink, title: string): string {
  if (link.manual) return `Abrir enlace manual no verificado de ${title}`;
  return `${link.direct ? "Abrir" : "Buscar"} ${title} en ${link.site}${link.territoryCode ? ` (${link.territoryCode})` : ""}`;
}
/** Usa solo disponibilidad local confirmada; live.links puede mezclar territorios. */
export function streamLinks(s: Series, live: LiveInfo | undefined, _extraSites: readonly string[] = []): StreamLink[] {
  const local = localStreamingServices(s.territorialLicenseEvidence, s.platform);
  const other = local.length ? [] : licensedOtherTerritoryServices(s.territorialLicenseEvidence, s.platform);
  const entries: Array<{ site: string; territoryCode?: string }> = [...local.map(site => ({ site, territoryCode: undefined })), ...other.map(item => ({ site: item.service, territoryCode: item.countryCode }))];
  const q = encodeURIComponent(s.title.replace(/\s*(Season \d+|Part \d+|S\d+)\b.*$/i, "").trim() || s.title);
  const out: StreamLink[] = [];
  if (!entries.length && s.streamUrl) {
    const manualUrl = safeHttpsStreamUrl(s.streamUrl);
    if (manualUrl) return [{ site: s.platform, url: manualUrl.href, direct: false, manual: true }];
  }
  entries.forEach(({ site, territoryCode }, i) => {
    const savedUrl = i === 0 && s.streamUrl ? safeHttpsStreamUrl(s.streamUrl) : null;
    const direct = savedUrl && isOfficialStreamPage(site, savedUrl.href) ? savedUrl.href : null;
    const manual = savedUrl && !hasOfficialStreamHost(site, savedUrl) ? savedUrl.href : null;
    const found = live?.links.find(l => (canonicalStreamSite(l.site) ?? l.site.trim().toLowerCase()) === (canonicalStreamSite(site) ?? site.trim().toLowerCase()) && !!safeHttpsStreamUrl(l.url))?.url ?? null;
    const build = SEARCH[site];
    const data = { site, ...(territoryCode ? { territoryCode } : {}) };
    if (direct) out.push({ ...data, url: direct, direct: true, manual: false });
    else if (manual) out.push({ ...data, url: manual, direct: false, manual: true });
    else if (found && !territoryCode) out.push({ ...data, url: found, direct: true, manual: false });
    else out.push({ ...data, url: build ? build(q) : `https://www.google.com/search?q=${q}+ver+anime+online`, direct: false, manual: false });
  });
  return out;
}

export function youtubeSearch(q: string): string {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;
}

export const FILM_ORDER: FilmType[] = ["anime", "ova"];
export const FILM_LABEL: Record<FilmType, string> = { anime: "Película anime", ova: "OVA", ona: "ONA", special: "Especial", live: "Película live action" };
const FIRST_FRIDAY = "2027-01-08";

/** Qué tipo toca cada viernes: película anime → OVA, y se repite. */
export function fridayType(date: string): FilmType | null {
  if (weekday(date) !== 4) return null;
  const i = ((Math.round(diffDays(date, FIRST_FRIDAY) / 7) % FILM_ORDER.length) + FILM_ORDER.length) % FILM_ORDER.length;
  return FILM_ORDER[i] ?? null;
}

export interface FridaySlot {
  type: FilmType;
  film: Film | null;
}
/** Primer viernes estrictamente posterior. El viernes de finalización nunca cuenta. */
export function nextFridayAfter(date: string) {
  return addDays(date, (4 - weekday(date) + 7) % 7 || 7);
}

export function toggleEpisode(state: UserState, id: string, ep: number, today: string, live?: LiveInfo): UserState {
  const before = state.watched[id] ?? [];
  const list = before.includes(ep) ? before.filter(n=>n!==ep) : [...before,ep];
  const series = state.series.map(s=>{
    if (s.id !== id) return s;
    const total = totalFor(s,live);
    if (!total) return s;
    const finishedOn = complete(s,list,total) ? s.finishedOn ?? today : null;
    return { ...s, finishedOn };
  });
  return { ...state, series, watched: { ...state.watched, [id]:list } };
}

function totalFor(s:Series, live?:LiveInfo) {
  return s.totalEpisodes ?? (s.parts.length ? s.parts.reduce((n,p)=>n+p.episodes,0) : live?.episodes);
}

function complete(s:Series, list:number[], total:number) {
  const first = s.kind==="finalizado" ? 1 : s.startEpisode;
  const seen = new Set(list);
  if (first>total || total-first+1>seen.size) return false;
  for(let n=first;n<=total;n++) if(!seen.has(n)) return false;
  return true;
}

function seriesEnd(s:Series, state:UserState, ctx:LiveCtx, today:string) {
  const live = liveOf(s,ctx);
  const total = totalFor(s,live);
  const list = state.watched[s.id] ?? [];
  if (s.finishedOn && (!total || complete(s,list,total))) return s.finishedOn;
  if (!total || s.status!=="plan" || !s.days.length) return null;
  const first = effectivePremiere(s,live);
  if (!first) return null;
  let end:string;
  if (s.kind === "finalizado") {
    const order = [...new Set(s.days)].map(d=>(d-weekday(first)+7)%7).sort((a,b)=>a-b);
    end = addDays(first, Math.floor((total-1)/order.length)*7 + (order[(total-1)%order.length] ?? 0));
  } else {
    const last = live?.schedule.find(e=>e.episode===total);
    const air = last ? isoFromUnix(last.at) : addDays(first,7*(total-s.startEpisode+s.delays.length));
    end = addDays(air,Math.min(...s.days.map(d=>(d-weekday(air)+7)%7)));
  }
  if (end < today && !complete(s,list,total)) return null;
  return end;
}

export function linkedFridays(state:UserState,ctx:LiveCtx,today:string) {
  const scheduled = new Map<string,string>();
  const occupied = new Set<string>();
  const dates = new Map<string,string>();
  for (const s of state.series) {
    const end = seriesEnd(s,state,ctx,today);
    if (end) dates.set(s.id,end);
  }
  for (const film of state.films) {
    if (film.watched && film.date) {
      occupied.add(film.date);
      dates.set(film.id,film.date);
    }
  }
  const pending = state.films.filter(f=>!f.watched && f.afterId);
  for (;;) {
    const ready = pending.flatMap(f=>{
      const end = dates.get(f.afterId!);
      if (!end) return [];
      let date = nextFridayAfter(end);
      const release = f.releaseDate ?? (f.anilistId ? ctx.live[f.anilistId]?.startDate : null);
      const min = release && release > today ? release : today;
      if (date < min) date = nextFridayAfter(addDays(min,-1));
      while(occupied.has(date)) date=addDays(date,7);
      return [{f,date,end}];
    }).sort((a,b)=>a.date.localeCompare(b.date) || a.end.localeCompare(b.end));
    const entry = ready[0];
    if (!entry) break;
    const {f,date} = entry;
    pending.splice(pending.indexOf(f),1);
    occupied.add(date);
    scheduled.set(f.id,date);
    dates.set(f.id,date);
  }
  return scheduled;
}

export function fridaySlot(state:UserState,date:string,ctx:LiveCtx={live:{},mal:{}},today=toISO(new Date())):FridaySlot|null {
  const type = fridayType(date);
  if(!type) return null;
  const done = state.films.find(f=>f.watched && f.date===date);
  if(done) return { type:done.type,film:done };
  const schedule = linkedFridays(state,ctx,today);
  const linked = state.films.find(f=>schedule.get(f.id)===date);
  if(linked) return {type:linked.type,film:linked};
  const film = state.films.find(f=>!f.afterId && !f.watched &&
    (f.type===type || (type==="ova" && (f.type==="ona" || f.type==="special"))) &&
    (!f.releaseDate || f.releaseDate<=date)) ?? null;
  return {type:film?.type ?? type, film};
}

export function openUrl(platform: string, title: string): string {
  const q = encodeURIComponent(title);
  const build = SEARCH[platform];
  return build ? build(q) : `https://www.google.com/search?q=${q}+ver+online`;
}
