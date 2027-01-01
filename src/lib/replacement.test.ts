import { expect, it } from "vitest";
import { initialState } from "./initial";
import { changeSlot, manualReplacement, replacement } from "./replacement";
import type { LiveCtx } from "./schedule";
import type { MalInfo, Series } from "./types";

const info = (members: number, score: number): MalInfo => ({
  members, score, at: 0, openings: [], endings: [], url: null,
});
const ctx: LiveCtx = { live: {}, mal: { 1: info(500, 6), 2: info(100, 9), 3: info(1000, 10) } };
const initial = initialState();
const original: Series = { ...initial.series[0]!, id: "original", days: [6], block: "tarde",
  premiere: "2027-01-03", status: "plan", kind: "simulcast", anilistId: null, malId: null };
const bench = [1,2,3].map((malId): Series => ({ ...original, malId, id: String(malId),
  status: "banca", days: [], premiere: malId === 3 ? "2027-02-07" : "2027-01-03" }));
const state = { ...initial, series: [original,...bench] };

it("excluye estrenos futuros y permite priorizar notas", () => {
  expect(replacement(state,original,ctx,"2026-12-25",true)?.series.id).toBe("2");
  expect(replacement(state,original,ctx,"2026-12-25",true)?.series.id).not.toBe("3");
  expect(replacement(state,original,ctx,"2027-01-04",true)?.series.id).toBe("2");
  expect(replacement(state,original,ctx,"2027-01-04")?.series.id).toBe("1");
});

it("conserva el bloque del domingo y revierte el reemplazo al deshacer", () => {
  const choice = replacement(state,original,ctx,"2027-01-04");
  for (const patch of [null,{status:"banca" as const},{status:"descartado" as const}]) {
    const action = changeSlot(original,choice,patch);
    const moved = action.apply(state);
    expect(moved.series.filter(x=>x.status==="plan")).toMatchObject([{id:"1",days:[6],block:"tarde"}]);
    expect(action.undo(moved).series.filter(x=>x.status==="plan")).toEqual([original]);
  }
});

it("manual selection can reserve a future series and exposes its premiere date", () => {
  const selected = manualReplacement(state, original, ctx, "2026-12-25", "3");
  expect(selected?.series.id).toBe("3");
  expect(selected?.premiere).toBe("2027-02-07");
  expect(selected?.waiting).toBe(true);
  const moved = changeSlot(original, selected, null).apply(state);
  expect(moved.series.find(x => x.id === "3")?.manualReplacementWait).toBe(true);
  expect(replacement(state, original, ctx, "2026-12-25")?.series.id).not.toBe("3");
});

it("automatic replacement excludes a bank series with no known premiere", () => {
  const unknown = { ...bench[0]!, id: "unknown", malId: 3, premiere: null };
  const candidates = { ...state, series: [original, unknown] };
  expect(replacement(candidates, original, ctx, "2026-12-25")).toBeNull();
  expect(manualReplacement(candidates, original, ctx, "2026-12-25", "unknown")?.waiting).toBe(false);
});
