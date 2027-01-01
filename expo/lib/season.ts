// Copia de src/lib/season.ts: edita ese archivo y vuelve a copiarlo aquí.
import { addDays, diffDays, effectivePremiere, episodeFor, liveOf, seasonOf, weekday, weekStart, type LiveCtx } from "./schedule";
import type { Block, LiveInfo, Series, UserState } from "./types";
import { isHidiveOnlyForLatam } from "./territorial-licenses";

export const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, "");
export const slug = (t: string) =>
  t
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48) || "serie";

/** La temporada a preparar: la que empieza dentro de las próximas tres semanas o la actual. */
export function targetSeason(today: string) {
  return seasonOf(addDays(today, 21));
}

/** Incluye la temporada próxima para que los estrenos confirmados aparezcan con antelación. */
export function seasonTargets(today: string) {
  const first = targetSeason(today);
  const order = ["WINTER", "SPRING", "SUMMER", "FALL"] as const;
  const labels = ["Invierno", "Primavera", "Verano", "Otoño"] as const;
  const index = order.indexOf(first.season);
  const nextIndex = (index + 1) % order.length;
  const nextYear = first.year + (nextIndex === 0 ? 1 : 0);
  return [
    first,
    { season: order[nextIndex], year: nextYear, label: `${labels[nextIndex]} ${nextYear}` },
  ];
}

export function seasonCheckKey(today: string) {
  return `${seasonTargets(today).map((season) => `${season.season}-${season.year}`).join("|")}|week-${weekStart(today)}`;
}

/** Elige entre los resultados de búsqueda el que corresponde a la serie; null si ninguno es seguro. */
export function pickMatch(s: Series, results: LiveInfo[]): LiveInfo | null {
  const key = (title: string) => norm(title.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/\b(?:birusu|bills|beerus)\b/gi, "beerus").replace(/\b(?:season\s*|s)(\d+)\b/gi, "season$1"));
  const wanted = key(s.title);
  if (!wanted) return null;
  const ranked = results.map((r) => {
    if (s.malId != null && r.malId != null) return { r, score: s.malId === r.malId ? 100 : 0 };
    const names = [r.title, ...(r.aliases ?? [])].map(key);
    const exact = names.includes(wanted);
    const near = !!(s.premiere && r.startDate && Math.abs(diffDays(r.startDate, s.premiere)) <= 60);
    const partial = near && wanted.length >= 8 && names.some((n) => n.length >= 8 && n.startsWith(wanted) && !/^(season|part|cour|\d)/.test(n.slice(wanted.length)));
    if ((!exact && !partial) || r.status === "CANCELLED" || r.format === "MOVIE") return { r, score: 0 };
    const active = r.status === "RELEASING";
    if (s.kind !== "finalizado" && !near && !active && r.status !== "NOT_YET_RELEASED") return { r, score: 0 };
    return { r, score: (exact ? 10 : 1) + (near ? 4 : 0) + (s.continuing && active ? 2 : 0) };
  }).filter(({ score }) => score > 0).sort((a, b) => b.score - a.score);
  return ranked[0]?.score === ranked[1]?.score ? null : ranked[0]?.r ?? null;
}

export function blankSeries(title: string, kind: Series["kind"]): Series {
  return {
    id: `${slug(title)}-${Date.now().toString(36)}`,
    title,
    kind,
    category: kind === "liveaction" ? "Live action" : kind === "finalizado" ? "Finalizado" : "Agregado a mano",
    premiere: null,
    premiereNote: null,
    continuing: false,
    airDay: null,
    studio: "",
    platform: "Otra",
    director: "",
    notes: "",
    hype: 0,
    status: "banca",
    days: [],
    block: "dia",
    totalEpisodes: null,
    startEpisode: 1,
    themes: [],
    parts: [],
    anilistId: null,
    malId: null,
    streamUrl: null,
    cover: null,
    delays: [],
    isNew: true,
    discardReason: null,
    custom: true,
  };
}

const LATAM_STREAMERS = ["Crunchyroll", "Netflix", "Disney+", "Amazon Prime Video", "Prime Video", "HBO Max"];
const STREAMERS = [...LATAM_STREAMERS, "HIDIVE"];

export function seriesFromLive(l: LiveInfo, today: string): Series {
  const finished = l.status === "FINISHED";
  const first = l.schedule[0];
  const services = l.links.map((x) => x.site);
  const hidiveOnly = isHidiveOnlyForLatam(services);
  const site = services.find((x) => LATAM_STREAMERS.includes(x)) ?? services.find((x) => STREAMERS.includes(x));
  const premiere = finished ? today : (l.startDate ?? null);
  const seasonLabel = l.season === "WINTER" ? "Invierno" : l.season === "SPRING" ? "Primavera" : l.season === "SUMMER" ? "Verano" : l.season === "FALL" ? "Otoño" : null;
  const premiereNote = !premiere && l.seasonYear
    ? seasonLabel ? `Estreno previsto: ${seasonLabel} ${l.seasonYear} · día por confirmar` : `Estreno previsto en ${l.seasonYear} · fecha por confirmar`
    : null;
  return {
    ...blankSeries(l.title, finished ? "finalizado" : "simulcast"),
    id: `al-${l.anilistId}`,
    category: finished ? "Finalizado" : "Estreno nuevo",
    premiere,
    premiereNote,
    continuing: l.status === "RELEASING" && (l.startDate ?? today) < addDays(today, -60),
    airDay: finished ? null : first ? weekday(new Date(first.at * 1000).toLocaleDateString("sv-SE")) : premiere ? weekday(premiere) : null,
    studio: l.studio ?? "",
    platform: site === "Prime Video" ? "Amazon Prime Video" : (site ?? "Otra"),
    status: hidiveOnly ? "descartado" : "banca",
    discardReason: hidiveOnly ? "Solo HIDIVE; sin proveedor oficial LATAM" : null,
    hype: l.popularity,
    totalEpisodes: l.episodes,
    anilistId: l.anilistId,
    malId: l.malId,
    cover: l.cover,
    custom: false,
  };
}

/** ¿Sigue ocupando cupo? Sí si aún no se estrena o si le quedan episodios por delante. */
export function isActive(s: Series, today: string, ctx: LiveCtx): boolean {
  if (s.status !== "plan") return false;
  const live = liveOf(s, ctx);
  const p = effectivePremiere(s, live);
  if (!p || p > today) return true;
  for (let i = 0; i < 14; i++) {
    const d = addDays(today, i);
    if (s.days.includes(weekday(d)) && episodeFor(s, d, live)) return true;
  }
  return false;
}

function capacity(state: UserState, kind: Series["kind"], day: number): number {
  const st = state.settings;
  if (kind === "liveaction") return st.liveActionPerDay;
  if (kind === "finalizado") return day < 5 ? st.finishedPerDay : 0;
  return day < 5 ? st.weekdayTotal - st.finishedPerDay : 3 * st.weekendPerBlock;
}

/** Pone la serie en el calendario respetando el cupo; si no hay espacio queda en la banca. */
export function place(state: UserState, s: Series, today: string, ctx: LiveCtx): Series {
  const live = liveOf(s, ctx);
  if (isHidiveOnlyForLatam(live?.links.map((link) => link.site) ?? [], s.platform, s.territorialLicenseEvidence)) {
    return { ...s, status: "descartado", days: [], discardReason: "Solo HIDIVE; sin proveedor oficial LATAM" };
  }
  const others = state.series.filter((o) => o.id !== s.id && o.kind === s.kind && isActive(o, today, ctx));
  const load = (d: number) => others.filter((o) => o.days.includes(d)).length;
  const free = (d: number) => load(d) < capacity(state, s.kind, d);
  if (s.kind === "finalizado") {
    const days = [0, 1, 2, 3, 4].filter(free);
    return days.length ? { ...s, status: "plan", days, block: "dia", premiere: s.premiere ?? today } : { ...s, status: "banca", days: [] };
  }
  const pref = s.airDay ?? (s.premiere ? weekday(s.premiere) : weekday(today));
  for (let i = 0; i < 7; i++) {
    const d = (pref + i) % 7;
    if (!free(d)) continue;
    let block: Block = "dia";
    if (d >= 5 && s.kind === "simulcast") {
      const inBlock = (b: Block) => others.filter((o) => o.days.includes(d) && (o.block === "dia" ? "manana" : o.block) === b).length;
      block = (["noche", "tarde", "manana"] as const).find((b) => inBlock(b) < state.settings.weekendPerBlock) ?? "manana";
    }
    return { ...s, status: "plan", days: [d], block };
  }
  return { ...s, status: "banca", days: [] };
}

/** Suma los estrenos de una temporada que aún no están, de mayor a menor hype, hasta llenar el cupo. */
export function addSeason(state: UserState, medias: LiveInfo[], today: string, ctx: LiveCtx): { state: UserState; added: number } {
  const ids = new Set(state.series.map((s) => s.anilistId).filter((x) => x != null));
  for (const film of state.films) if (film.anilistId) ids.add(film.anilistId);
  const names = new Set([...state.series,...state.films].map((s) => norm(s.title)));
  const fresh = medias
    .filter((m) => !ids.has(m.anilistId) && !names.has(norm(m.title)) && m.status !== "FINISHED" && m.status !== "CANCELLED")
    .sort((a, b) => b.popularity - a.popularity);
  let next = state;
  const live = { ...ctx.live };
  for (const m of fresh) {
    live[m.anilistId] = m;
    const candidate = seriesFromLive(m, today);
    const placed = candidate.status === "descartado" || (!candidate.premiere && candidate.airDay == null)
      ? candidate
      : place(next, candidate, today, { ...ctx, live });
    next = { ...next, series: [...next.series, placed] };
  }
  return { state: next, added: fresh.length };
}
