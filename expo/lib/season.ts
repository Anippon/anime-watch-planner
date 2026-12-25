// Copia de src/lib/season.ts: edita ese archivo y vuelve a copiarlo aquí.
import { addDays, diffDays, effectivePremiere, episodeFor, liveOf, seasonOf, weekday, type LiveCtx } from "./schedule";
import type { Block, LiveInfo, Series, UserState } from "./types";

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

/** Elige entre los resultados de búsqueda el que corresponde a la serie; null si ninguno es seguro. */
export function pickMatch(s: Series, results: LiveInfo[]): LiveInfo | null {
  const byPop = [...results].sort((a, b) => b.popularity - a.popularity);
  if (s.kind === "finalizado") return byPop.find((r) => r.format === "TV" && norm(r.title).includes(norm(s.title))) ?? null;
  const ok = byPop.filter((r) => {
    if (s.continuing) return r.status === "RELEASING";
    if (s.premiere && r.startDate) return Math.abs(diffDays(r.startDate, s.premiere)) <= 45;
    return r.status === "NOT_YET_RELEASED" && norm(r.title) === norm(s.title);
  });
  return ok[0] ?? null;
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

const STREAMERS = ["Crunchyroll", "Netflix", "Disney+", "HIDIVE", "Amazon Prime Video", "Prime Video"];

export function seriesFromLive(l: LiveInfo, today: string): Series {
  const finished = l.status === "FINISHED";
  const first = l.schedule[0];
  const site = l.links.map((x) => x.site).find((x) => STREAMERS.includes(x));
  const premiere = finished ? today : (l.startDate ?? null);
  return {
    ...blankSeries(l.title, finished ? "finalizado" : "simulcast"),
    id: `al-${l.anilistId}`,
    category: finished ? "Finalizado" : "Estreno nuevo",
    premiere,
    continuing: l.status === "RELEASING" && (l.startDate ?? today) < addDays(today, -60),
    airDay: finished ? null : first ? weekday(new Date(first.at * 1000).toLocaleDateString("sv-SE")) : premiere ? weekday(premiere) : null,
    studio: l.studio ?? "",
    platform: site === "Prime Video" ? "Amazon Prime Video" : (site ?? "Otra"),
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
  const names = new Set(state.series.map((s) => norm(s.title)));
  const fresh = medias
    .filter((m) => !ids.has(m.anilistId) && !names.has(norm(m.title)) && m.status !== "FINISHED" && m.status !== "CANCELLED")
    .sort((a, b) => b.popularity - a.popularity);
  let next = state;
  const live = { ...ctx.live };
  for (const m of fresh) {
    live[m.anilistId] = m;
    const placed = place(next, seriesFromLive(m, today), today, { ...ctx, live });
    next = { ...next, series: [...next.series, placed] };
  }
  return { state: next, added: fresh.length };
}
