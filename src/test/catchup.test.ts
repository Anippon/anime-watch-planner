import { describe, expect, it } from "vitest";

import { SEED_SERIES } from "@/data/seed";
import { activeExtras, applyCatchUp, catchUpProgress, extraItems, freeSlots, normalizeCatchUp, proposeCatchUp, pruneCatchUp, undoCatchUp } from "@/lib/catchup";
import { normalizeState } from "@/lib/initial";
import { addDays, dayPlan, pendingItems, toggleEpisode, weekday } from "@/lib/schedule";
import { blankSeries } from "@/lib/season";
import { DEFAULT_SETTINGS, type Series, type UserState } from "@/lib/types";

const ctx = { live: {}, mal: {} };
const WED = "2027-01-20";
const sim = (id: string, days: number[], extra: Partial<Series> = {}): Series => ({ ...blankSeries(id, "simulcast"), id, status: "plan", premiere: "2027-01-04", days, hype: 100, ...extra });
const fin = (id: string, days: number[], extra: Partial<Series> = {}): Series => ({ ...blankSeries(id, "finalizado"), id, status: "plan", premiere: "2027-01-04", days, totalEpisodes: 60, ...extra });
const make = (series: Series[]): UserState => ({ version: 1, series, films: [], watched: {}, settings: { ...DEFAULT_SETTINGS }, lastSeasonCheck: null });
const count = <T,>(list: T[], key: (x: T) => string) => list.reduce<Record<string, number>>((m, x) => ({ ...m, [key(x)]: (m[key(x)] ?? 0) + 1 }), {});

describe("ponerme al día", () => {
  it("los días extra son temporales: no cambia los días habituales ni el calendario normal", () => {
    const state = make([sim("a", [0])]);
    const before = JSON.stringify(state.series);
    const week = Array.from({ length: 14 }, (_, i) => JSON.stringify(dayPlan(state, addDays(WED, i), ctx)));
    const { plan, unplaced } = proposeCatchUp(state, WED, ctx);
    const next = applyCatchUp(state, plan);
    expect(unplaced).toHaveLength(0);
    expect(JSON.stringify(next.series)).toBe(before);
    expect(next.settings).toEqual(state.settings);
    expect(Array.from({ length: 14 }, (_, i) => JSON.stringify(dayPlan(next, addDays(WED, i), ctx)))).toEqual(week);
    expect(plan.extras).toEqual([
      { seriesId: "a", episode: 1, date: WED, slot: "sim" },
      { seriesId: "a", episode: 2, date: WED, slot: "sim" },
      { seriesId: "a", episode: 3, date: "2027-01-21", slot: "sim" },
    ]);
  });

  it("la vista previa no aplica nada hasta confirmarla", () => {
    const state = make([sim("a", [0])]);
    proposeCatchUp(state, WED, ctx);
    expect(state.catchUp).toBeUndefined();
    expect(activeExtras(state, WED)).toEqual([]);
  });

  it("L–V: los simulcast solo usan los cupos 1–3 y el cupo 4 queda para no simulcast", () => {
    // Miércoles con 3 simulcast habituales: cupos 1–3 llenos, cupo 4 libre.
    const state = make([sim("a", [0]), sim("b", [2]), sim("c", [2]), sim("d", [2])]);
    expect(freeSlots(state, WED, ctx)).toMatchObject({ sim: 0, fin: 1 });
    const { plan } = proposeCatchUp(state, WED, ctx, { maxPerDay: 6 });
    expect(plan.extras.filter((e) => e.date === WED)).toEqual([]);
    expect(plan.extras.every((e) => weekday(e.date) >= 5 || e.slot === "sim")).toBe(true);
    expect(plan.extras[0]).toMatchObject({ seriesId: "a", episode: 1, date: "2027-01-21", slot: "sim" });
  });

  it("L–V: una serie finalizada atrasada solo entra en el cupo 4, nunca en los cupos simulcast", () => {
    // Finalizada que se ve solo los lunes: martes a viernes el cupo 4 está libre (1 por día).
    const state = make([fin("f", [0])]);
    const { plan } = proposeCatchUp(state, WED, ctx, { maxPerDay: 6 });
    const weekdays = plan.extras.filter((e) => weekday(e.date) < 5);
    expect(weekdays.every((e) => e.slot === "fin")).toBe(true);
    expect(Math.max(...Object.values(count(weekdays, (e) => e.date)))).toBe(1);
    expect(plan.extras.map((e) => e.episode)).toEqual([1, 2, 3]);
    expect(plan.extras.map((e) => e.date)).toEqual([WED, "2027-01-21", "2027-01-22"]);
  });

  it("sábado y domingo: como máximo 12 por día, 4 por bloque", () => {
    // Finalizada diaria L–V sin ver nada: ocupa su cupo 4, así que los atrasos solo caben el fin de semana.
    const state = make([fin("f", [0, 1, 2, 3, 4])]);
    const today = "2027-01-27";
    const { plan, unplaced, total } = proposeCatchUp(state, today, ctx, { maxPerDay: 12, horizonDays: 7 });
    expect(total).toBe(17);
    expect(plan.extras.filter((e) => weekday(e.date) < 5)).toEqual([]);
    expect(count(plan.extras, (e) => e.date)).toEqual({ "2027-01-30": 12, "2027-01-31": 5 });
    const blocks = count(plan.extras.filter((e) => e.date === "2027-01-30"), (e) => e.slot);
    expect(blocks).toEqual({ manana: 4, tarde: 4, noche: 4 });
    expect(unplaced).toHaveLength(0);
  });

  it("con el calendario real nunca supera los cupos de ningún día", () => {
    const state = make(structuredClone(SEED_SERIES));
    const today = "2027-02-10";
    const { plan, unplaced, total } = proposeCatchUp(state, today, ctx, { maxPerDay: 12, horizonDays: 28 });
    expect(plan.extras.length + unplaced.length).toBe(total);
    for (const [date, n] of Object.entries(count(plan.extras, (e) => e.date))) {
      const free = freeSlots(state, date, ctx);
      const used = count(plan.extras.filter((e) => e.date === date), (e) => e.slot);
      for (const [slot, m] of Object.entries(used)) expect(m).toBeLessThanOrEqual(free[slot as keyof typeof free]);
      expect(n).toBeLessThanOrEqual(12);
    }
  });

  it("respeta el máximo por día y el orden de visionado de cada serie", () => {
    const state = make([sim("a", [0]), sim("z", [1], { premiere: "2027-01-05" })]);
    const { plan } = proposeCatchUp(state, WED, ctx, { maxPerDay: 1 });
    expect(Math.max(...Object.values(count(plan.extras, (e) => e.date)))).toBe(1);
    for (const id of ["a", "z"]) {
      const mine = plan.extras.filter((e) => e.seriesId === id);
      expect(mine.map((e) => e.episode)).toEqual([...mine.map((e) => e.episode)].sort((x, y) => x - y));
      expect(mine.map((e) => e.date)).toEqual([...mine.map((e) => e.date)].sort());
    }
    expect(plan.extras.every((e) => e.date >= WED)).toBe(true);
  });

  it("no propone episodios que todavía no están disponibles", () => {
    const state = make([sim("futura", [0], { premiere: "2027-03-01" }), sim("a", [0])]);
    const { plan } = proposeCatchUp(state, WED, ctx);
    expect(plan.extras.some((e) => e.seriesId === "futura")).toBe(false);
  });

  it("las sesiones desaparecen al ver los episodios y el plan se retira al recuperar todo", () => {
    let state = make([sim("a", [0])]);
    state = applyCatchUp(state, proposeCatchUp(state, WED, ctx).plan);
    expect(extraItems(state, WED, WED).map((i) => i.info.ep)).toEqual([1, 2]);
    state = pruneCatchUp(toggleEpisode(state, "a", 1, WED), WED);
    expect(extraItems(state, WED, WED).map((i) => i.info.ep)).toEqual([2]);
    expect(catchUpProgress(state, WED)).toEqual({ total: 3, done: 1, remaining: 2, expired: 0 });
    state = toggleEpisode(state, "a", 2, WED);
    state = pruneCatchUp(toggleEpisode(state, "a", 3, WED), WED);
    expect(state.catchUp).toBeNull();
    expect(pendingItems(state, WED, ctx)).toEqual([]);
  });

  it("una sesión vencida deja de mostrarse y el episodio sigue contando como atrasado", () => {
    let state = make([sim("a", [0])]);
    state = applyCatchUp(state, proposeCatchUp(state, WED, ctx).plan);
    const later = "2027-01-23";
    expect(activeExtras(state, later)).toEqual([]);
    expect(pendingItems(state, later, ctx).map((p) => p.info.ep)).toEqual([1, 2, 3]);
    expect(pruneCatchUp(state, later).catchUp).toBeNull();
  });

  it("se puede deshacer después de cerrar y reabrir la app, sin pisar cambios posteriores", () => {
    const original = make([sim("a", [0]), sim("b", [3])]);
    const applied = applyCatchUp(original, proposeCatchUp(original, WED, ctx).plan);
    // Cierre y reapertura: el estado viaja como JSON y pasa por la validación del servidor.
    const reopened = normalizeState(JSON.parse(JSON.stringify(applied)));
    expect(reopened.catchUp?.extras).toEqual(applied.catchUp?.extras);
    // Cambio hecho después de aplicar el plan.
    const edited: UserState = { ...reopened, series: reopened.series.map((s) => (s.id === "b" ? { ...s, days: [4] } : s)) };
    const undone = undoCatchUp(edited);
    expect(undone.catchUp).toBeNull();
    expect(undone.series.find((s) => s.id === "b")?.days).toEqual([4]);
    expect(undone.series.find((s) => s.id === "a")).toEqual(original.series[0]);
    expect(activeExtras(undone, WED)).toEqual([]);
  });

  it("descarta planes guardados con datos inválidos", () => {
    expect(normalizeCatchUp(null)).toBeNull();
    expect(normalizeCatchUp({ extras: [{ seriesId: "a", episode: 0, date: "2027-01-20", slot: "sim" }] })).toBeNull();
    expect(normalizeCatchUp({ extras: [{ seriesId: "a", episode: 2, date: "ayer", slot: "sim" }, { seriesId: "a", episode: 1, date: "2027-01-20", slot: "fin" }] })?.extras).toEqual([{ seriesId: "a", episode: 1, date: "2027-01-20", slot: "fin" }]);
  });
});

describe("guardado en la cuenta", () => {
  it("conserva valoraciones, recordatorios y plan temporal al guardar y leer", () => {
    const state: UserState = { ...make([sim("a", [0])]), ratings: { "series:a:general": { score: 8.5, updatedAt: 1 } }, notificationSettings: { enabled: true, beforeMinutes: 10, afterMinutes: 5, dailyHour: 21, dailyMinute: 0, quietStart: 23, quietEnd: 7 } };
    const saved = normalizeState(JSON.parse(JSON.stringify(state)));
    expect(saved.ratings).toEqual(state.ratings);
    expect(saved.notificationSettings).toEqual(state.notificationSettings);
    expect(saved.catchUp).toBeNull();
  });
});
