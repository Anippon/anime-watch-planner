// Copia de src/lib/catchup.ts: edita ese archivo y vuelve a copiarlo aquí.
import { addDays, dayPlan, isValidISO, pendingItems, weekday, type LiveCtx, type PendingItem, type PlanItem } from "./schedule";
import type { CatchUpExtra, CatchUpPlan, CatchUpSlot, Series, UserState } from "./types";

/**
 * «Ponerme al día»: reubica episodios atrasados en cupos libres de días concretos.
 * El plan es temporal y vive aparte (state.catchUp): nunca cambia series[].days ni los cupos.
 */

export const CATCH_UP_SLOTS: CatchUpSlot[] = ["sim", "fin", "live", "manana", "tarde", "noche"];
export const SLOT_LABEL: Record<CatchUpSlot, string> = {
  sim: "Cupos 1–3 · simulcast",
  fin: "Cupo 4 · no simulcast",
  live: "Live action",
  manana: "Mañana",
  tarde: "Tarde",
  noche: "Noche",
};
const BLOCKS = ["manana", "tarde", "noche"] as const;
const MAX_EXTRAS = 500;

export interface CatchUpOptions {
  /** Máximo de episodios extra por día. */
  maxPerDay?: number;
  /** Cuántos días hacia adelante se buscan cupos. */
  horizonDays?: number;
}
export interface CatchUpProposal {
  plan: CatchUpPlan;
  /** Atrasados que no encontraron cupo dentro del horizonte. */
  unplaced: PendingItem[];
  total: number;
}

/** Cupos libres de un día según el calendario habitual: L–V cupos 1–3 simulcast y cupo 4 no simulcast; sábado y domingo 3 bloques (12 con el cupo por defecto). */
export function freeSlots(state: UserState, date: string, ctx: LiveCtx): Record<CatchUpSlot, number> {
  const plan = dayPlan(state, date, ctx);
  const used = (key: string) => plan.groups.find((g) => g.key === key)?.items.filter((i) => i.info.ep != null).length ?? 0;
  const { weekdayTotal, finishedPerDay, weekendPerBlock, liveActionPerDay } = state.settings;
  const weekend = weekday(date) >= 5;
  const free = (n: number) => Math.max(0, n);
  return {
    sim: weekend ? 0 : free(weekdayTotal - finishedPerDay - used("sim")),
    fin: weekend ? 0 : free(finishedPerDay - used("fin")),
    live: free(liveActionPerDay - used("live")),
    manana: weekend ? free(weekendPerBlock - used("manana")) : 0,
    tarde: weekend ? free(weekendPerBlock - used("tarde")) : 0,
    noche: weekend ? free(weekendPerBlock - used("noche")) : 0,
  };
}

/** Cupos en que puede entrar una serie, en orden de preferencia. */
function slotsFor(s: Series, date: string): CatchUpSlot[] {
  if (s.kind === "liveaction") return ["live"];
  if (weekday(date) < 5) return [s.kind === "simulcast" ? "sim" : "fin"];
  const own = s.block === "dia" ? "manana" : s.block;
  return [own, ...BLOCKS.filter((b) => b !== own)];
}

/** Calcula la vista previa. No modifica nada: hay que confirmarla con applyCatchUp. */
export function proposeCatchUp(state: UserState, today: string, ctx: LiveCtx, options: CatchUpOptions = {}): CatchUpProposal {
  const maxPerDay = Math.max(1, Math.min(12, Math.floor(options.maxPerDay ?? 2)));
  const horizon = Math.max(1, Math.min(90, Math.floor(options.horizonDays ?? 28)));
  // pendingItems recorre las fechas en orden: se conserva el orden de visionado (lo más antiguo primero).
  let queue = pendingItems(state, today, ctx).filter((p) => p.info.ep != null);
  const total = queue.length;
  const extras: CatchUpExtra[] = [];
  for (let i = 0; i < horizon && queue.length; i++) {
    const date = addDays(today, i);
    const free = freeSlots(state, date, ctx);
    const skipped = new Set<string>();
    const rest: PendingItem[] = [];
    let placed = 0;
    for (const p of queue) {
      const id = p.series.id;
      const slot = placed < maxPerDay && !skipped.has(id) ? slotsFor(p.series, date).find((k) => free[k] > 0) : undefined;
      if (!slot || p.info.ep == null) {
        // Si un episodio no cabe hoy, los siguientes de la misma serie esperan: nunca se adelantan.
        skipped.add(id);
        rest.push(p);
        continue;
      }
      free[slot]--;
      placed++;
      extras.push({ seriesId: id, episode: p.info.ep, date, slot });
    }
    queue = rest;
  }
  return { plan: { id: `cu-${today}-${extras.length}`, createdAt: today, maxPerDay, extras }, unplaced: queue, total };
}

/** Guarda el plan temporal. El calendario habitual (días, cupos, bloques) queda intacto. */
export function applyCatchUp(state: UserState, plan: CatchUpPlan): UserState {
  return { ...state, catchUp: plan.extras.length ? plan : null };
}

/** Deshace el plan: como nunca tocó el calendario habitual, no pisa cambios hechos después. */
export function undoCatchUp(state: UserState): UserState {
  return state.catchUp ? { ...state, catchUp: null } : state;
}

const seen = (state: UserState, e: CatchUpExtra) => (state.watched[e.seriesId] ?? []).includes(e.episode);
const inPlan = (state: UserState, e: CatchUpExtra) => state.series.some((s) => s.id === e.seriesId && s.status === "plan");

/** Sesiones extra vigentes: desde hoy, de series que siguen en el calendario y con el episodio sin ver. */
export function activeExtras(state: UserState, today: string): CatchUpExtra[] {
  return (state.catchUp?.extras ?? []).filter((e) => e.date >= today && !seen(state, e) && inPlan(state, e));
}

export interface CatchUpProgress {
  total: number;
  done: number;
  /** Sin ver y con la fecha ya pasada: vuelven a contar como atrasados normales. */
  expired: number;
  remaining: number;
}
export function catchUpProgress(state: UserState, today: string): CatchUpProgress | null {
  const plan = state.catchUp;
  if (!plan) return null;
  const done = plan.extras.filter((e) => seen(state, e)).length;
  const remaining = activeExtras(state, today).length;
  return { total: plan.extras.length, done, remaining, expired: plan.extras.length - done - remaining };
}

/** Retira el plan cuando ya no queda ninguna sesión vigente (atrasos recuperados o fechas vencidas). */
export function pruneCatchUp(state: UserState, today: string): UserState {
  return state.catchUp && activeExtras(state, today).length === 0 ? { ...state, catchUp: null } : state;
}

/** Episodios extra de un día, con la forma de las filas del calendario. */
export function extraItems(state: UserState, date: string, today: string): (PlanItem & { slot: CatchUpSlot })[] {
  return activeExtras(state, today)
    .filter((e) => e.date === date)
    .flatMap((e) => {
      const series = state.series.find((s) => s.id === e.seriesId);
      if (!series) return [];
      return [{ series, slot: e.slot, watched: false, star: false, info: { ep: e.episode, delayed: false, nextAir: null, estimated: false, partName: null, partEp: null, partTotal: null } }];
    });
}

/** Fecha a la que quedó reprogramado un episodio atrasado, si tiene sesión vigente. */
export function rescheduledDate(state: UserState, seriesId: string, episode: number, today: string): string | null {
  return activeExtras(state, today).find((e) => e.seriesId === seriesId && e.episode === episode)?.date ?? null;
}

/** Valida un plan guardado (cuenta, respaldo o versión anterior). */
export function normalizeCatchUp(raw: unknown): CatchUpPlan | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Partial<CatchUpPlan>;
  if (!Array.isArray(r.extras)) return null;
  const extras = r.extras
    .filter((e): e is CatchUpExtra => !!e && typeof e === "object" && typeof e.seriesId === "string" && Number.isInteger(e.episode) && e.episode > 0 && isValidISO(e.date) && CATCH_UP_SLOTS.includes(e.slot))
    .slice(0, MAX_EXTRAS)
    .map((e) => ({ seriesId: e.seriesId, episode: e.episode, date: e.date, slot: e.slot }));
  if (!extras.length) return null;
  return {
    id: typeof r.id === "string" ? r.id : "cu",
    createdAt: isValidISO(r.createdAt) ? r.createdAt : extras[0]?.date ?? "",
    maxPerDay: typeof r.maxPerDay === "number" && r.maxPerDay > 0 ? Math.floor(r.maxPerDay) : 2,
    extras,
  };
}
