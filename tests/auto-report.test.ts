import { beforeEach, expect, mock, test } from "bun:test";

import { publicApiMock } from "./helpers/public-api-mock";
import type { LiveCtx } from "../lib/schedule";
import type { UserState } from "../lib/types";

// Dobles de los módulos nativos y de red: la prueba cubre solo la decisión de reportar.
const cache = new Map<string, unknown>();
const sent: { issues: { type: string; count: number }[]; persistent?: boolean }[] = [];
let failSend = false;
mock.module("expo-constants", () => ({ default: { expoConfig: { version: "1.0.0" } } }));
mock.module("react-native", () => ({ Platform: { OS: "android" } }));
mock.module("../lib/cache-db", () => ({ getCache: async (k: string) => cache.get(k), putCache: async (k: string, v: unknown) => { cache.set(k, JSON.parse(JSON.stringify(v))); return true; } }));
mock.module("../lib/disk", () => ({ readDisk: async () => undefined, writeDisk: () => undefined, savedPoster: (u: string) => u, posterStatus: async () => "unchecked", repairPoster: async () => false, posterFailure: async () => "archivo no verificado" }));
mock.module("../lib/local-catalog", () => ({ downloadInfo: async () => undefined }));
mock.module("../lib/public-api", publicApiMock);
mock.module("../lib/api.gen", () => ({
  reportIssues: async (input: (typeof sent)[number]) => {
    if (failSend) throw new Error("sin red");
    sent.push(input);
    return { configured: true, created: 1, updated: 0, url: "https://github.com/x/y/issues/1" };
  },
}));

const { autoDiagnose, diagnose, issueReport } = await import("../lib/diagnostics");

const state = { series: [], films: [], watched: {}, settings: {}, ratings: {} } as unknown as UserState;
const ctx = { live: { 1: {} } } as unknown as LiveCtx;
const run = (day: string, extra: { canReport?: boolean; offline?: boolean } = {}) =>
  autoDiagnose(state, ctx, { today: day, diskError: true, canReport: true, ...extra });

beforeEach(() => { cache.clear(); sent.length = 0; failSend = false; globalThis.fetch = (() => { throw new Error("la prueba no debe usar la red"); }) as unknown as typeof fetch; });

test("reporta sola una incidencia solo cuando persiste 3 días distintos", async () => {
  expect((await run("2027-01-04"))?.persistent).toBe(0);
  await run("2027-01-04"); // el mismo día no cuenta dos veces
  expect((await run("2027-01-05"))?.persistent).toBe(0);
  expect(sent).toHaveLength(0);
  const third = await run("2027-01-06");
  expect(third?.persistent).toBe(1);
  expect(sent).toHaveLength(1);
  expect(sent[0]?.persistent).toBe(true);
  expect(sent[0]?.issues.map((i) => i.type)).toEqual(["disk"]);
  expect(third?.reportUrl).toContain("/issues/1");
});

test("no repite el reporte automático antes de una semana", async () => {
  for (const d of ["2027-01-04", "2027-01-05", "2027-01-06", "2027-01-07", "2027-01-08"]) await run(d);
  expect(sent).toHaveLength(1);
});

test("sin conexión o sin cuenta no envía, y el diagnóstico local sigue funcionando", async () => {
  for (const d of ["2027-01-04", "2027-01-05"]) await run(d, { canReport: false, offline: true });
  const third = await run("2027-01-06", { canReport: false, offline: true });
  expect(third?.errors).toBe(1);
  expect(third?.persistent).toBe(1);
  expect(sent).toHaveLength(0);
  expect(third?.reportedAt).toBeUndefined();
  // Al volver la conexión, se envía en el siguiente diagnóstico diario.
  await run("2027-01-07");
  expect(sent).toHaveLength(1);
});

test("si el envío falla se reintenta otro día sin perder el diagnóstico", async () => {
  for (const d of ["2027-01-04", "2027-01-05"]) await run(d);
  failSend = true;
  const failed = await run("2027-01-06");
  expect(failed?.persistent).toBe(1);
  expect(failed?.reportedAt).toBeUndefined();
  failSend = false;
  expect((await run("2027-01-07"))?.reportedAt).toBeGreaterThan(0);
  expect(sent).toHaveLength(1);
});

test("el diagnóstico rápido no usa la red e incluye las obras afectadas", () => {
  const withSeries = { ...state, series: [{ id: "s1", title: "Mi serie secreta", status: "plan", days: [], kind: "anime" }] } as unknown as UserState;
  const issues = diagnose(withSeries, { live: {} } as unknown as LiveCtx, { offline: true, pending: true, syncError: true });
  expect(issues.map((i) => i.id)).toContain("sync");
  expect(issues.find((i) => i.id === "sync")?.detail).toContain("sin conexión");
  const report = issueReport(issues);
  expect(report.length).toBeGreaterThan(0);
  expect(JSON.stringify(report)).toContain("Mi serie secreta");
  expect(report.find(i=>i.type==="cover")?.cases?.[0]?.reason).toBe("Imagen ausente");
});
